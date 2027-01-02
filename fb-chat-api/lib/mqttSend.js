// ============================================================
//  Made by 0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ
//  GitHub: https://github.com/0xmrking-sv
// ============================================================

"use strict";
/**
 * lib/mqttSend.js — sends messages over the Messenger MQTT connection (topic /ls_req) and waits for the
 * acknowledgement on /ls_resp. The same request also marks the thread as read ("seen").
 *
 * The request format and the helper functions (mentions, links, emoji size, id extraction) are ported from
 * pro-vao's src/sendMessage.js (MIT, pro-vao). The routing, error classes, request counter and timeout
 * are new for pro-vao.
 *
 * Options (login options): sendVia = "auto" (default) | "mqtt" | "http";  sendAckTimeout = 15000 (ms)
 *  - auto: MQTT when it is connected and the message type is supported, plain HTTP otherwise. If MQTT fails for a
 *          clear reason (not connected, publish error) the message is sent over HTTP. An ack timeout is NOT retried
 *          over HTTP, because the message may already have been delivered (a retry could double-send).
 */

const utils = require("../utils");
const log = require("npmlog");
const live = require("./liveConstants");
const { SEND_EFFECTS, effectFromStyle, resolveSendEffect } = require("./effectFields");

const EMOJI_SIZES = { small: 1, medium: 2, large: 3 };
const SUPPORTED_KEYS = ["body", "sticker", "emoji", "emojiSize", "mentions", "location", "attachment", "replyToMessage", "forwardAttachmentIds", "forwardedMessageId", "stripForwardedCaption", "effect", "caption", "musicSticker", "musicCard", "metadataDataclass"];

function toEmojiSize(size) {
	if (typeof size === "number" && !isNaN(size)) return Math.min(3, Math.max(1, size));
	if (typeof size === "string" && size in EMOJI_SIZES) return EMOJI_SIZES[size];
	return 1;
}

function hasLinks(text) {
	return /(https?:\/\/|www\.|t\.me\/|fb\.me\/|youtu\.be\/|facebook\.com\/|youtube\.com\/)/i.test(text);
}

function buildMentionData(msg, baseBody) {
	if (!Array.isArray(msg.mentions) || !msg.mentions.length) return null;
	const ids = [], offsets = [], lengths = [], types = [];
	let cursor = 0;
	for (const mention of msg.mentions) {
		const rawTag = String(mention.tag || "");
		const displayName = rawTag.replace(/^@+/, "");
		const start = Number.isInteger(mention.fromIndex) ? mention.fromIndex : cursor;
		let index = baseBody.indexOf(rawTag, start);
		let adjustment = 0;
		if (index === -1) index = baseBody.indexOf(displayName, start);
		else adjustment = rawTag.length - displayName.length;
		if (index < 0) { index = 0; adjustment = 0; }
		const offset = index + adjustment;
		ids.push(String(mention.id || 0));
		offsets.push(offset);
		lengths.push(displayName.length);
		types.push("p");
		cursor = offset + displayName.length;
	}
	return { mention_ids: ids.join(","), mention_offsets: offsets.join(","), mention_lengths: lengths.join(","), mention_types: types.join(",") };
}

function extractIdsFromPayload(payload) {
	let messageID = null, threadID = null;
	function walk(node) {
		if (!Array.isArray(node)) return;
		if (node[0] === 5 && (node[1] === "replaceOptimsiticMessage" || node[1] === "replaceOptimisticMessage")) {
			messageID = String(node[3]);
		}
		if (node[0] === 5 && node[1] === "writeCTAIdToThreadsTable") {
			const candidate = node[2];
			if (Array.isArray(candidate) && candidate[0] === 19) threadID = String(candidate[1]);
		}
		for (let i = 0; i < node.length; i++) walk(node[i]);
	}
	try { walk(payload && payload.step); } catch (_) { /* keep what was found */ }
	return { threadID, messageID };
}

function mqttError(message, code, fallbackOk) {
	const e = new Error(message);
	e.error = message;
	e.code = code;
	e.fallbackOk = Boolean(fallbackOk);
	return e;
}

/** publishes one /ls_req and resolves with { threadID, messageID } when /ls_resp answers the same request_id */
function publishLsRequestWithAck(mqttClient, content, requestId, timeoutMs) {
	return new Promise(function (resolve, reject) {
		const timer = setTimeout(function () {
			mqttClient.removeListener("message", onMessage);
			reject(mqttError("MQTT sendMessage: no acknowledgement within " + timeoutMs + " ms", "MQTT_ACK_TIMEOUT", false));
		}, timeoutMs);

		function onMessage(topic, message) {
			if (topic !== "/ls_resp") return;
			try {
				const data = JSON.parse(message.toString());
				if (String(data.request_id) === String(requestId)) {
					clearTimeout(timer);
					mqttClient.removeListener("message", onMessage);
					const ids = extractIdsFromPayload(data.payload ? JSON.parse(data.payload) : {});
					resolve({ threadID: ids.threadID, messageID: ids.messageID, timestamp: Date.now() });
				}
			} catch (_) { /* not ours / not JSON */ }
		}

		mqttClient.on("message", onMessage);
		mqttClient.publish("/ls_req", JSON.stringify(content), { qos: 1 }, function (err) {
			if (err) {
				clearTimeout(timer);
				mqttClient.removeListener("message", onMessage);
				reject(mqttError("MQTT publish failed: " + (err.message || err), "MQTT_PUBLISH_FAILED", true));
			}
		});
	});
}

const ID_KEYS = ["image_id", "video_id", "gif_id", "audio_id", "file_id", "attachment_id"];
/** the id inside an upload result: a known *_id key first, else the first key (old behaviour) */
function fbidOf(u) {
	// A rejected upload can hand back null/undefined entries; reading a
	// key on those threw "Cannot read properties of null (reading
	// 'image_id')" and killed every attachment send (e.g. voice mp3s).
	if (!u || typeof u !== "object") return null;
	for (const k of ID_KEYS) if (u[k] !== undefined && u[k] !== null) return u[k];
	const keys = Object.keys(u);
	return keys.length ? u[keys[0]] : null;
}


/**
 * Messenger message effects, built from lib/effectFields.js so the list can
 * Verified flags: LOVE, GIFT_WRAP, CELEBRATION, FIRE rendered in pro-vao's
 * same pattern and still need a live test each.
 * NOTE: sending power_up_style + dataclass alone rendered a plain bubble
 * attachment with send_type 9 (see buildContent), not just the dataclass.
 */
const EFFECTS = {};
for (const e of SEND_EFFECTS) {
	EFFECTS[e.name.toUpperCase().replace(/-/g, "_")] = {
		id: e.id,
		verified: ["LOVE", "GIFT_WRAP", "CELEBRATION", "FIRE"].includes(e.name.toUpperCase())
	};
}
const EFFECT_ALIASES = { GIFT: "GIFT_WRAP", CONFETTI: "CELEBRATION", NOM_NOM: "NOM_NOM_DASH", VALENTINES: "VALENTINES_DAY" };

/** adds or replaces an effect at run time (e.g. an id learned with captureRaw): registerEffect("fire", 1234, true) */
function registerEffect(name, id, verified) {
	const k = String(name || "").trim().toUpperCase().replace(/[\s-]+/g, "_");
	if (!k || !/^\d+$/.test(String(id))) throw new Error("registerEffect(name, numericId)");
	if (k.startsWith("AVATAR_")) throw new Error("registerEffect: avatar effects are not supported in KnightBot");
	EFFECTS[k] = { id: Number(id), verified: Boolean(verified) };
	return k.toLowerCase();
}

function effectKey(name) {
	if (name === undefined || name === null || name === "") return null;
	const k = String(name).trim().toUpperCase().replace(/[\s-]+/g, "_");
	return EFFECTS[k] ? k : (EFFECT_ALIASES[k] || null);
}

function listEffects() {
	return Object.keys(EFFECTS).map(k => ({ name: k.toLowerCase(), id: EFFECTS[k].id, verified: EFFECTS[k].verified }));
}

function onAckTimeout(ctx) {
	ctx._ackTimeouts = (ctx._ackTimeouts || 0) + 1;
	const v = ctx._lsVersion;
	if (v && v.ok && v.id && v.id !== live.DEFAULT_LS_VERSION) {
		v.ok = false; // the live id may be the problem: go back to the built-in one
		v.ts = Date.now();
		log.error("sendMessage", "a send was not acknowledged with the live LightSpeed version id; using the built-in id again");
	}
	if (ctx._ackTimeouts >= 3) {
		ctx._ackTimeouts = 0;
		if (typeof ctx._forceReconnect === "function") ctx._forceReconnect("3 sends in a row were not acknowledged");
	}
}


/**
 * "typing..." time before a text message goes out, growing with the length of the text (like someone typing it).
 * Option humanTyping: true | { baseMs: 700, perCharMs: 30, minMs: 600, maxMs: 6000, jitter: 0.25 }.  Off by default;
 * pacing: "calm" switches it on.
 */
function humanTypingMs(ctx, msg) {
	const o = ctx.globalOptions && ctx.globalOptions.humanTyping;
	if (!o) return 0;
	const c = Object.assign({ baseMs: 700, perCharMs: 30, minMs: 600, maxMs: 6000, jitter: 0.25 }, o === true ? {} : o);
	const text = typeof msg === "string" ? msg : (msg && msg.body ? String(msg.body) : "");
	let ms = c.baseMs + c.perCharMs * text.length;
	ms = Math.max(c.minMs, Math.min(c.maxMs, ms));
	return Math.round(ms * (1 - c.jitter + Math.random() * 2 * c.jitter));
}

function nextRequestId(ctx) {
	if (!ctx._lsRequestId) ctx._lsRequestId = 1000 + Math.floor(Math.random() * 1000);
	return ++ctx._lsRequestId;
}

/** a single stream, a single ["image_id", "123"] pair, or an array of streams/pairs -> array of items */
function attachmentItems(att) {
	if (utils.isReadableStream(att)) return [att];
	if (Array.isArray(att)) {
		if (att.length >= 2 && typeof att[0] === "string") return [att];
		return att;
	}
	return [att];
}

function isAttachmentSupported(att) {
	return attachmentItems(att).every(it => utils.isReadableStream(it) || (Array.isArray(it) && it.length >= 2 && typeof it[0] === "string"));
}

/** true when this message can go over MQTT (everything else keeps using the HTTP sender) */
function canUseMqtt(msg, threadID) {
	if (Array.isArray(threadID)) return false;
	if (!/^\d+$/.test(String(threadID))) return false; // E2EE JIDs and odd ids stay on HTTP
	if (typeof msg === "string") return msg.length > 0;
	if (!msg || typeof msg !== "object") return false;
	for (const k of Object.keys(msg)) {
		if (msg[k] !== undefined && !SUPPORTED_KEYS.includes(k)) return false; // url, share, etc.
	}
	const hasContent = (msg.body !== undefined && msg.body !== null && String(msg.body) !== "") || (msg.caption !== undefined && msg.caption !== null && String(msg.caption) !== "") || msg.sticker || msg.emoji || msg.location || msg.attachment || msg.musicSticker || msg.musicCard || msg.forwardedMessageId;
	if (!hasContent) return false;
	if (msg.attachment && !isAttachmentSupported(msg.attachment)) return false;
	return true;
}

function buildContent(msg, threadID, replyToMessage, attachmentFbids, requestId, versionId, nativeIdentity, markRead) {
	const baseBody = msg.body != null ? String(msg.body) : "";
	// (body is "") — the wire text is body, else caption (AssistantX way).
	const wireText = baseBody === "" ? (msg.caption != null ? String(msg.caption) : "") : baseBody;
	const epoch = (BigInt(Date.now()) << 22n).toString();
	const payload0 = {
		thread_id: String(threadID),
		otid: utils.generateOfflineThreadingID(),
		source: 2097153,
		send_type: 1,
		sync_group: 1,
		mark_thread_read: markRead ? 1 : 0,
		text: wireText === "" ? null : wireText,
		initiating_source: 0,
		skip_url_preview_gen: 0,
		text_has_links: hasLinks(wireText) ? 1 : 0,
		multitab_env: 0,
		metadata_dataclass: JSON.stringify({ media_accessibility_metadata: { alt_text: null } })
	};
	const mentionData = buildMentionData(msg, baseBody);
	if (mentionData) payload0.mention_data = mentionData;
	if (msg.sticker) { payload0.send_type = 2; payload0.sticker_id = msg.sticker; }
	if (msg.effect !== undefined && msg.effect !== null && msg.effect !== "") {
		// by ᴋɴꫝɢʜᴛʙᴏᴛ: chat effect, AssistantX way — text_effect_id +
		// name passed as a text effect maps to its text twin (AssistantX
		if (msg.sticker || msg.location || msg.url || (attachmentFbids && attachmentFbids.length)) {
			throw mqttError("sendMessage: text effects only apply to text/emoji messages", "EFFECT_ERROR", false);
		}
		let effectDef;
		try {
			effectDef = resolveSendEffect(msg.effect);
		} catch (e) {
			throw mqttError(e.message || String(e), "INVALID_EFFECT", false);
		}
		payload0.text_effect_id = String(effectDef.textEffectId || effectDef.id);
		payload0.power_up_style = effectDef.id;
		payload0.skip_url_preview_gen = 0;
		delete payload0.text_has_links;
		delete payload0.multitab_env;
		if (effectDef.styleName) {
			payload0.metadata_dataclass = JSON.stringify({
				media_accessibility_metadata: { alt_text: null },
				power_up: { power_up_style: effectDef.styleName }
			});
		}
		try { log.info("sendMessage", "[FCA-EFFECT] text_effect_id=" + payload0.text_effect_id + " power_up_style=" + payload0.power_up_style + " thread=" + threadID); } catch (_) { /* ignore */ }
	}
	if (msg.metadataDataclass && typeof msg.metadataDataclass === "object") {
		payload0.metadata_dataclass = JSON.stringify(Object.assign(
			{ media_accessibility_metadata: { alt_text: null } }, msg.metadataDataclass));
	}
	if (msg.musicSticker && typeof msg.musicSticker === "object") {
		// Real Messenger music sticker, inferred from one captured message (2026-12-19):
		// mm dataclass xma_music_sticker_message_metadata {song_id, start_time, song_title,
		// song_subtitle, is_explicit}, delivered as an ExtensibleMessageAttachment.
		// NOT live-verified for sending yet.
		const ms = msg.musicSticker;
		payload0.source = 65537;
		payload0.initiating_source = 1;
		payload0.metadata_dataclass = JSON.stringify(Object.assign(
			process.env.FCA_FEATURE_TEST === "1" ? { media_accessibility_metadata: { alt_text: null } } : {},
			{ xma_music_sticker_message_metadata: {
				song_id: String(ms.songId || ms.song_id || ""),
				start_time: String(ms.startTimeMs != null ? ms.startTimeMs : (ms.start_time != null ? ms.start_time : 0)),
				song_title: String(ms.title || ms.song_title || ""),
				song_subtitle: String(ms.subtitle || ms.artist || ms.song_subtitle || ""),
				is_explicit: Boolean(ms.explicit != null ? ms.explicit : ms.is_explicit)
			} }));
		payload0.logging_metadata = {
			feature_tags: ["IS_NOT_DIALTONE"],
			last_answered_call_ms: "0",
			last_thread_activity_ms: String(Date.now())
		};
	}
	if (msg.musicCard && typeof msg.musicCard === "object" && msg.musicCard.url) {
		payload0.send_type = 6;
		payload0.source = 2097153;
		payload0.initiating_source = 0;
		payload0.url = String(msg.musicCard.url);
		payload0.text = msg.musicCard.title || baseBody || null;
		payload0.metadata_dataclass = JSON.stringify({ media_accessibility_metadata: { alt_text: null } });
	}
	if (msg.emoji) { payload0.send_type = 1; payload0.text = msg.emoji; payload0.hot_emoji_size = toEmojiSize(msg.emojiSize); }
	if (msg.location && msg.location.latitude != null && msg.location.longitude != null) {
		payload0.send_type = 1;
		payload0.location_data = {
			coordinates: { latitude: msg.location.latitude, longitude: msg.location.longitude },
			is_current_location: Boolean(msg.location.current),
			is_live_location: Boolean(msg.location.live)
		};
	}
	const effectiveReplyTo = replyToMessage || msg.replyToMessage;
	if (effectiveReplyTo) {
		payload0.reply_metadata = { reply_source_id: effectiveReplyTo, reply_source_type: 1, reply_type: 0 };
	}
	if (msg.forwardedMessageId) {
		payload0.send_type = 5;
		payload0.forwarded_msg_id = String(msg.forwardedMessageId);
		payload0.strip_forwarded_msg_caption = msg.stripForwardedCaption != null ? (msg.stripForwardedCaption ? 1 : 0) : (baseBody ? 0 : 1);
		payload0.source = 65544;
		payload0.initiating_source = 1;
		payload0.text = baseBody;
		if (!msg.effect && !msg.musicSticker && !msg.metadataDataclass) delete payload0.metadata_dataclass;
	}
	if (attachmentFbids && attachmentFbids.length) {
		payload0.send_type = 3;
		payload0.attachment_fbids = attachmentFbids;
	}
	let tasks = [
		{ label: "46", payload: payload0, queue_name: String(threadID), task_id: 400, failure_count: null }
	];
	// Label 21 (read watermark) only when read receipts are actually
	// wanted: every reply silently marking the thread read is a bot tell
	// no real client produces, and it bypasses autoMarkRead:false.
	if (markRead) tasks.push({ label: "21", payload: { thread_id: String(threadID), last_read_watermark_ts: Date.now(), sync_group: 1 }, queue_name: String(threadID), task_id: 401, failure_count: null });
	tasks = tasks.map(t => Object.assign({}, t, { payload: JSON.stringify(t.payload) }));
	// by ᴋɴꫝɢʜᴛʙᴏᴛ: envelope app_id always 2220391788200892 (AssistantX way).
	// The Orca app_id 256002347743983 got NO MQTT acknowledgement at all in
	return {
		app_id: "2220391788200892",
		payload: JSON.stringify({
			tasks,
			epoch_id: epoch,
			version_id: versionId || live.DEFAULT_LS_VERSION,
			data_trace_id: "#" + Buffer.from(String(Math.random())).toString("base64").replace(/=+$/, "")
		}),
		request_id: requestId,
		type: 3
	};
}

/**
 * Returns a sendMessage(msg, threadID, callback?, replyToMessage?, isGroup?) that routes between MQTT and the
 * original HTTP sender. Same call shapes as the original: callback style or Promise.
 */
function createSendRouter(api, ctx, httpSend) {
	function uploadStreams(streams) {
		return new Promise((resolve, reject) => api.uploadAttachment(streams, (err, data) => (err ? reject(err) : resolve(data))));
	}

	async function sendViaMqtt(msg, threadID, replyToMessage) {
		const mqttClient = ctx.mqttClient;
		if (!mqttClient || !mqttClient.connected) throw mqttError("MQTT is not connected", "MQTT_NOT_READY", true);
		if (typeof msg === "string") msg = { body: msg };

		let fbids = [];
		if (msg.attachment) {
			const list = attachmentItems(msg.attachment);
			const streams = [];
			for (const item of list) {
				if (Array.isArray(item) && item.length >= 2 && typeof item[0] === "string") fbids.push(String(item[1]));
				else if (utils.isReadableStream(item)) streams.push(item);
			}
			if (Array.isArray(msg.forwardAttachmentIds)) fbids = fbids.concat(msg.forwardAttachmentIds.map(String));
			if (streams.length) {
				const uploaded = await uploadStreams(streams);
				for (const u of uploaded || []) {
					const id = fbidOf(u);
					if (id !== null && id !== undefined) fbids.push(String(id));
				}
				if (streams.length && !fbids.length)
					throw mqttError("Attachment upload returned no file id (Facebook rejected the file).", "ATTACHMENT_UPLOAD_FAILED", true);
			}
		} else if (Array.isArray(msg.forwardAttachmentIds) && msg.forwardAttachmentIds.length) {
			fbids = msg.forwardAttachmentIds.map(String);
		}

		const requestId = nextRequestId(ctx);
		if (ctx.globalOptions && ctx.globalOptions.liveConstants === true) live.touchLsVersion(ctx); // opt-in only: the authenticated page crawl is bursty bot-like traffic
		const content = buildContent(msg, threadID, replyToMessage, fbids, requestId, msg.musicCard ? "24804310205905615" : (ctx.globalOptions && ctx.globalOptions.liveConstants === true) ? live.lsVersionId(ctx) : undefined, ctx._nativeIdentity || process.env.FCA_NATIVE_IDENTITY === "1", !!(ctx.globalOptions && ctx.globalOptions.autoMarkRead));
		const timeout = (ctx.globalOptions && ctx.globalOptions.sendAckTimeout) || 15000;
		const info = await publishLsRequestWithAck(mqttClient, content, requestId, timeout);
		if (!info.threadID) info.threadID = String(threadID);
		return info;
	}

	return function sendMessage(msg, threadID, callback, replyToMessage, isGroup) {
		const cb = typeof callback === "function" ? callback : null;
		const replyTo = typeof callback === "string" ? callback : replyToMessage;
		const mode = (ctx.globalOptions && ctx.globalOptions.sendVia) || "auto";

		return new Promise(function (resolve, reject) {
			const finish = function (err, info) {
				if (cb) {
					try { cb(err, info); } catch (_) { /* the caller's callback errors are theirs */ }
					return resolve(err ? undefined : info);
				}
				return err ? reject(err) : resolve(info);
			};
			const viaHttp = () => { httpSend(msg, threadID, finish, replyTo, isGroup); };
			const route = function () {

			// Effects and music stickers only exist on the MQTT path; the HTTP sender would
			// silently deliver a plain/empty message, so fail loudly instead of degrading.
			const mqttOnly = msg && typeof msg === "object" && (msg.effect || msg.musicSticker || msg.forwardedMessageId);
			if (mqttOnly && (mode === "http" || !canUseMqtt(msg, threadID) || !(ctx.mqttClient && ctx.mqttClient.connected))) {
				return finish(mqttError("effect/musicSticker sends need the MQTT path (connected, numeric threadID, no unsupported keys)", "MQTT_REQUIRED", false));
			}
			if (mode === "http" || typeof threadID === "function" || !canUseMqtt(msg, threadID)) return viaHttp();
			if (mode === "auto" && !(ctx.mqttClient && ctx.mqttClient.connected)) return viaHttp();

			sendViaMqtt(msg, threadID, replyTo).then(function (info) {
				ctx._ackTimeouts = 0;
				finish(null, info);
			}, function (err) {
				if (err && err.code === "MQTT_ACK_TIMEOUT") onAckTimeout(ctx);
				// An ack timeout on a half-dead socket used to fail the send
				// outright (and cmds then error-replied into the same dead
				// socket). In auto mode, fall back to the proven HTTP sender
				// instead - exactly what 2nd-bot does for every send. Plain
				// messages only: effects/stickers still require MQTT.
				if (mode === "auto" && err && (err.fallbackOk && err.code !== "MQTT_ACK_TIMEOUT") && !(msg && typeof msg === "object" && (msg.effect || msg.musicSticker || msg.forwardedMessageId))) {
					log.warn("sendMessage", "MQTT send failed (" + err.message + "), using HTTP");
					return viaHttp();
				}
				log.error("sendMessage", err && err.message ? err.message : err);
				finish(err);
			});
			};

			// human-like typing: show "typing..." for a time that fits the text, then send
			const typingMs = (typeof threadID === "function" || Array.isArray(threadID) || mode === "http") ? 0 : humanTypingMs(ctx, msg);
			if (typingMs > 0 && typeof api.sendTypingIndicator === "function") {
				let end = null;
				try { end = api.sendTypingIndicator(String(threadID), function () { }); } catch (e) { end = null; }
				setTimeout(function () {
					route();
					setTimeout(function () { try { if (typeof end === "function") end(function () { }); } catch (e) { /* ignore */ } }, 400);
				}, typingMs);
			} else {
				route();
			}
		});
	};
}

/**
 * Publishes any LS task(s) over MQTT and resolves when Facebook acknowledges the request (or rejects: MQTT_NOT_READY /
 * MQTT_PUBLISH_FAILED = nothing was sent, safe to fall back; MQTT_ACK_TIMEOUT = unknown whether it went through).
 * tasks: [{ label, payload (object), queue_name }]   opts: { appId, versionId, timeout }
 * Task format as used by pro-vao's publishLsTask (MIT).
 */
function publishLsTask(ctx, tasks, opts) {
	opts = opts || {};
	const mqttClient = ctx.mqttClient;
	if (!mqttClient || !mqttClient.connected) return Promise.reject(mqttError("MQTT is not connected", "MQTT_NOT_READY", true));
	ctx._lsTaskId = ctx._lsTaskId || 500;
	const requestId = nextRequestId(ctx);
	const content = {
		app_id: opts.appId || "2220391788200892",
		payload: JSON.stringify({
			tasks: tasks.map(t => ({
				label: String(t.label),
				payload: JSON.stringify(t.payload),
				queue_name: String(t.queue_name),
				task_id: ++ctx._lsTaskId,
				failure_count: null
			})),
			epoch_id: (BigInt(Date.now()) << 22n).toString(),
			version_id: opts.versionId || ((ctx.globalOptions && ctx.globalOptions.liveConstants === false) ? live.DEFAULT_LS_VERSION : live.lsVersionId(ctx))
		}),
		request_id: requestId,
		type: 3
	};
	const timeout = opts.timeout || (ctx.globalOptions && ctx.globalOptions.sendAckTimeout) || 15000;
	return publishLsRequestWithAck(mqttClient, content, requestId, timeout);
}

module.exports = { listEffects, effectKey, registerEffect, humanTypingMs, createSendRouter, canUseMqtt, buildContent, buildMentionData, extractIdsFromPayload, publishLsTask, nextRequestId };
