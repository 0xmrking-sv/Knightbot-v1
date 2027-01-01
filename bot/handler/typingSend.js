'use strict';

// Wrap api.sendMessage so EVERY response - text, image, video, audio/mp3,
// sticker, file - shows the typing indicator until the send actually finishes.
// This also covers commands that call api.sendMessage directly instead of the
// message.reply() helper.

const typing = require("./typingIndicator.js");
const blockGuard = require("../login/blockGuard.js");

function withStop(promise, stop, onSuccess, onError) {
	if (!promise || typeof promise.then !== "function") {
		stop();
		return promise;
	}
	return promise.then(
		value => {
			stop();
			if (onSuccess) onSuccess(value);
			return value;
		},
		err => { stop(); if (onError) onError(err); throw err; }
	);
}

function blockedError() {
	const err = new Error(
		`Facebook temporarily blocked sending. Paused for another ${blockGuard.describe(blockGuard.remainingMs())}.`
	);
	err.code = "KNIGHTBOT_SEND_BLOCKED";
	return err;
}

// Reactions and typing packets go to the same flagged endpoints. Suppress them
// during the pause instead of poking Facebook with every command.
function wrapReaction(api, name) {
	if (!api || typeof api[name] !== "function" || api[`__${name}Wrapped`]) return;
	const original = api[name].bind(api);
	api[`__${name}Wrapped`] = true;
	// Reactions are a second GraphQL send. Commands react on nearly every
	// message, so leaving them unthrottled doubled the request rate that
	// triggers 1357001. Gate them with the same block and a light gap.
	const REACTION_GAP_MS = Math.max(300, Number(process.env.KNIGHTBOT_REACTION_GAP_MS) || 2500);
	// Duplicate reactions (same emoji on the same message inside a minute)
	// are pure spam to Facebook: many commands react ⏳/✅/🤍 on every call.
	// Answer success locally without touching the network for repeats.
	const seenReactions = new Map();
	api[name] = function (...args) {
		const emoji = args[0];
		const dedupeKey = typeof emoji === "string" && args[1] != null ? `${emoji}|${args[1]}` : null;
		if (dedupeKey) {
			const now = Date.now();
			const last = seenReactions.get(dedupeKey) || 0;
			if (now - last < 60000) {
				const cb = args.find(arg => typeof arg === "function");
				if (cb) {
					try { cb(null); } catch (_e) { /* ignore */ }
					return;
				}
				return Promise.resolve();
			}
			seenReactions.set(dedupeKey, now);
			if (seenReactions.size > 500) {
				for (const [k, v] of seenReactions) if (now - v > 60000) seenReactions.delete(k);
			}
		}
		if (blockGuard.isBlocked()) {
			const err = blockedError();
			const cb = args.find(arg => typeof arg === "function");
			if (cb) {
				try { cb(err); } catch (_e) { /* ignore */ }
				return;
			}
			return Promise.reject(err);
		}
		const invoke = () => {
			const last = args[args.length - 1];
			if (typeof last === "function") {
				args[args.length - 1] = function (err, ...rest) {
					if (!err) blockGuard.noteSuccess();
					return last(err, ...rest);
				};
			}
			let result;
			try { result = original(...args); }
			catch (err) { throw err; }
			if (result && typeof result.then === "function")
				return result.then(value => { blockGuard.noteSuccess(); return value; });
			return result;
		};
		const now = Date.now();
		const at = Math.max(now, Number(global.__knightbotNextReactionAt) || 0);
		global.__knightbotNextReactionAt = at + REACTION_GAP_MS;
		const delay = at - now;
		if (delay <= 0) return invoke();
		const cb = args.find(arg => typeof arg === "function");
		if (cb) {
			// A throw inside a timer would escape as an uncaughtException.
			setTimeout(() => {
				try { invoke(); }
				catch (err) { try { cb(err); } catch (_e) { /* ignore */ } }
			}, delay);
			return;
		}
		return new Promise((resolve, reject) => {
			setTimeout(() => {
				try { Promise.resolve(invoke()).then(resolve, reject); }
				catch (err) { reject(err); }
			}, delay);
		});
	};
}

function wrap(api) {
	if (!api || typeof api.sendMessage !== "function" || api.__typingSendWrapped) return api;
	const original = api.sendMessage.bind(api);
	api.__typingSendWrapped = true;

	// A burst of replies is what triggers Facebook's 1357001 rate limit.
	// Reserve a slot for every outgoing message so concurrent commands cannot
	// fire at the same second. The queue is in-process and only delays sends.
	const SEND_GAP_MS = Math.max(1000, Number(process.env.KNIGHTBOT_SEND_GAP_MS) || 4000);
	// Per-thread gap on top of the global one: one busy GC must not be able to
	// monopolise every slot (and flood its own thread) while 7-8 groups run.
	const THREAD_SEND_GAP_MS = Math.max(500, Number(process.env.KNIGHTBOT_THREAD_SEND_GAP_MS) || 2000);
	const threadNextSendAt = new Map();
	// Failure circuit breaker: repeated send failures (dead socket, no-ack
	// timeouts) mean every further attempt is just knocking a dead session.
	// After 5 failures inside a minute, pause all sends for a minute instead
	// of letting every command keep trying into the void.
	const FAIL_THRESHOLD = 5;
	const FAIL_WINDOW_MS = 60000;
	const SEND_PAUSE_MS = Math.max(10000, Number(process.env.KNIGHTBOT_SEND_PAUSE_MS) || 60000);
	let sendFailStreak = 0;
	let sendFailWindowStart = 0;
	let sendPausedUntil = 0;
	function noteSendOutcome(ok) {
		if (ok) {
			sendFailStreak = 0;
			return;
		}
		const now = Date.now();
		if (now - sendFailWindowStart > FAIL_WINDOW_MS) {
			sendFailStreak = 0;
			sendFailWindowStart = now;
		}
		sendFailStreak++;
		if (sendFailStreak >= FAIL_THRESHOLD) {
			sendPausedUntil = now + SEND_PAUSE_MS;
			sendFailStreak = 0;
			console.warn(`[ᴋɴꫝɢʜᴛʙᴏᴛ] Send circuit breaker: paused outgoing messages for ${Math.round(SEND_PAUSE_MS / 1000)}s after repeated failures.`);
		}
	}
	function trackPromise(result) {
		if (result && typeof result.then === "function")
			result.then(() => noteSendOutcome(true), () => noteSendOutcome(false));
		return result;
	}
	// Do not let a busy group build an unlimited reply queue. A 60s backlog is
	// already 30 messages; beyond that the reply is dropped so the account is
	// not hammered and the process cannot run out of memory.
	const MAX_BACKLOG_MS = 60000;
	function reserveSendSlot(threadID) {
		const now = Date.now();
		const globalAt = Math.max(now, Number(global.__knightbotNextSendAt) || 0);
		let at = globalAt;
		if (threadID && typeof threadID !== "function") {
			const key = String(threadID);
			at = Math.max(at, Number(threadNextSendAt.get(key)) || 0);
			if (threadNextSendAt.size > 500) {
				for (const [k, v] of threadNextSendAt) if (v < now) threadNextSendAt.delete(k);
			}
		}
		if (at - now > MAX_BACKLOG_MS) return -1;
		global.__knightbotNextSendAt = at + SEND_GAP_MS;
		if (threadID && typeof threadID !== "function")
			threadNextSendAt.set(String(threadID), at + THREAD_SEND_GAP_MS);
		return at - now;
	}

	api.sendMessage = function (form, threadID, ...rest) {
		// Facebook answered 1357001 ("temporarily blocked from sending").
		// Keep the listener and the bot online, but do not keep hitting
		// the send endpoint until the pause expires. The guard records how
		// many times this happened and lengthens the next pause.
		if (blockGuard.isBlocked()) {
			const err = blockedError();
			const until = blockGuard.blockedUntil();
			if (global.__knightbotSendBlockWarnedUntil !== until) {
				global.__knightbotSendBlockWarnedUntil = until;
				console.warn("[ᴋɴꫝɢʜᴛʙᴏᴛ] Outgoing message suppressed: " + err.message);
			}
			if (typeof rest[0] === "function") {
				try { rest[0](err); } catch (_e) { /* caller callback must not break the bot */ }
				return;
			}
			return Promise.reject(err);
		}

		if (sendPausedUntil > Date.now()) {
			const err = new Error("Send paused: too many recent send failures. Waiting for Facebook to recover.");
			err.code = "KNIGHTBOT_SEND_PAUSED";
			if (typeof rest[0] === "function") {
				try { rest[0](err); } catch (_e) { /* ignore */ }
				return;
			}
			return Promise.reject(err);
		}

		const delay = reserveSendSlot(threadID);
		if (delay < 0) {
			const err = new Error("Send queue is full; dropping this reply to protect the account from a Facebook block.");
			err.code = "KNIGHTBOT_SEND_QUEUE_FULL";
			console.warn("[ᴋɴꫝɢʜᴛʙᴏᴛ] " + err.message);
			if (typeof rest[0] === "function") {
				try { rest[0](err); } catch (_e) { /* ignore */ }
				return;
			}
			return Promise.reject(err);
		}

		// Keep the exact original argument shape so reply IDs and isGroup still work.
		if (!typing.isEnabled("send") || !threadID || typeof threadID === "function") {
			if (delay <= 0) return trackPromise(original(form, threadID, ...rest));
			if (typeof rest[0] === "function") {
				const callback = rest[0];
				const trackedCallback = (err, info) => { noteSendOutcome(!err); callback(err, info); };
				setTimeout(() => {
					try { original(form, threadID, trackedCallback, ...rest.slice(1)); }
					catch (err) { noteSendOutcome(false); try { callback(err); } catch (_e) { /* ignore */ } }
				}, delay);
				return;
			}
			return new Promise((resolve, reject) => {
				setTimeout(() => {
					try {
						Promise.resolve(original(form, threadID, ...rest)).then(
							value => { noteSendOutcome(true); resolve(value); },
							err => { noteSendOutcome(false); reject(err); }
						);
					}
					catch (err) { noteSendOutcome(false); reject(err); }
				}, delay);
			});
		}

		const handle = typing.start(api, threadID, "send");
		let stopped = false;
		function stop() {
			if (stopped) return;
			stopped = true;
			try { typing.stopThread(threadID); } catch (_e) { /* ignore */ }
			try { handle.stop(); } catch (_e) { /* ignore */ }
		}

		if (typeof rest[0] === "function") {
			const callback = rest[0];
			const done = (err, info) => {
				stop();
				noteSendOutcome(!err);
				if (!err) blockGuard.noteSuccess();
				try { callback(err, info); } catch (_e) { /* caller callback must not break send */ }
			};
			const run = () => original(form, threadID, done, ...rest.slice(1));
			if (delay > 0) {
				setTimeout(() => {
					try { run(); }
					catch (err) { stop(); noteSendOutcome(false); try { callback(err); } catch (_e) { /* ignore */ } }
				}, delay);
				return;
			}
			try { return run(); }
			catch (err) { stop(); noteSendOutcome(false); throw err; }
		}

		const run = () => withStop(original(form, threadID, ...rest), stop, () => { blockGuard.noteSuccess(); noteSendOutcome(true); }, () => noteSendOutcome(false));
		if (delay > 0) {
			return new Promise((resolve, reject) => {
				setTimeout(() => {
					try { run().then(resolve, reject); }
					catch (err) { stop(); reject(err); }
				}, delay);
			});
		}
		try { return run(); }
		catch (err) { stop(); throw err; }
	};

	// Reactions use /webgraphql/mutation/ and are blocked by the same 1357001.
	wrapReaction(api, "setMessageReaction");
	wrapReaction(api, "setReaction");

	return api;
}

module.exports = { wrap };
