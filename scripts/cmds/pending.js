"use strict";
// KnightBot pending threads: list, approve or refuse by reply.

const axios = require("axios");
const fs = require("fs-extra");
const path = require("path");
const { Readable } = require("stream");
const brand = require("../../knight/brand");

const OWNER_LINE = brand.OWNER_LINE;
const IMAGE_ENDPOINT = "https://xsaim8x-xxx-api.onrender.com/api/botconnect";
const DIRECT_IMAGE_URL = "https://i.imgur.com/q1CYPUA.jpeg";
const FALLBACK_SUPPORT_LINK = "https://m.me/j/jrTU6ndVrSI-4HL3/?send_source=gc%3Acopy_invite_link_t";

function supportLink() {
	const cfg = (global.KnightBot && global.KnightBot.config) || {};
	const s = cfg.supportGroup || {};
	return String(s.inviteLink || s.link || FALLBACK_SUPPORT_LINK);
}

function getBotID(api) {
	try { return String(api.getCurrentUserID()); }
	catch (_) { return ""; }
}

function getPrefix(threadID) {
	try {
		if (global.utils && typeof global.utils.getPrefix === "function") return global.utils.getPrefix(threadID);
	} catch (_) {}
	return (global.KnightBot && global.KnightBot.config && global.KnightBot.config.prefix) || "!";
}

// Calls an API method that may use callback, Promise, or both.
function callApi(fn, args, timeoutMs = 15000) {
	return new Promise((resolve) => {
		let settled = false;
		const done = (err, data) => {
			if (settled) return;
			settled = true;
			resolve({ err: err || null, data: data === undefined ? null : data });
		};
		let returned;
		try {
			returned = fn(...args, (err, data) => done(err, data));
		} catch (err) {
			return done(err);
		}
		if (returned && typeof returned.then === "function")
			returned.then((data) => done(null, data), (err) => done(err));
		setTimeout(() => done(new Error("api timeout")), timeoutMs).unref?.();
	});
}

async function getRemoteImageStream(url) {
	if (global.utils && typeof global.utils.getStreamFromURL === "function") {
		try {
			const stream = await global.utils.getStreamFromURL(url);
			if (stream) return stream;
		} catch (_) {}
	}
	try {
		const res = await axios.get(url, {
			responseType: "arraybuffer",
			timeout: 6000,
			headers: { "User-Agent": "Mozilla/5.0" }
		});
		const buffer = Buffer.from(res.data || []);
		if (buffer.length) return Readable.from([buffer]);
	} catch (_) {}
	return null;
}

async function getConnectImage(botID, prefix) {
	const url = `${IMAGE_ENDPOINT}?botuid=${encodeURIComponent(botID)}&prefix=${encodeURIComponent(prefix)}`;
	return (await getRemoteImageStream(url)) || getRemoteImageStream(DIRECT_IMAGE_URL);
}

function buildConnectText(threadID) {
	const prefix = getPrefix(threadID);
	const botName = (global.KnightBot && global.KnightBot.config && global.KnightBot.config.nickNameBot) || brand.BRAND_NAME + " " + brand.BRAND_VERSION_LABEL;
	return [
		"𓍢ִ໋🌸✧ ── ͟͟͞͞Group Connected Successfully ── ✧🌸𓍢ִ໋🌷͙֒",
		"",
		`ᥫ᭡ 𝐁𝐨𝐭 𝐍𝐚𝐦𝐞 : ${botName}`,
		`ᥫ᭡ 𝐁𝐨𝐭 𝐏𝐫𝐞𝐟𝐢𝐱 : ${prefix}`,
		`ᥫ᭡ 𝐔𝐬𝐚𝐠𝐞 : Type ${prefix}help to see all commands`,
		"",
		`✧─────── ͟͟͞͞${brand.BRAND_NAME} ${brand.BRAND_VERSION_LABEL} ───────✧`,
		`👑 𝐎𝐰𝐧𝐞𝐫 : ${brand.OWNER_NAME}`,
		`🤖 𝐒𝐮𝐩𝐩𝐨𝐫𝐭 𝐆𝐂 : ${supportLink()}`
	].join("\n");
}

// True only when Messenger accepted the connect message.
async function sendConnect(api, threadID) {
	const botID = getBotID(api);
	const body = buildConnectText(threadID);
	let lastError = null;
	let sent = false;

	try {
		const attachment = await getConnectImage(botID, getPrefix(threadID));
		if (attachment) {
			await api.sendMessage({ body, attachment }, threadID);
			sent = true;
		}
	} catch (err) { lastError = err; }

	if (!sent) {
		const local = path.join(__dirname, "../../func/botconnect.jpeg");
		if (fs.existsSync(local)) {
			try {
				const attachment = fs.createReadStream(local);
				attachment.on("error", () => {});
				await api.sendMessage({ body, attachment }, threadID);
				sent = true;
			} catch (err) { lastError = err; }
		}
	}

	if (!sent) {
		try {
			await api.sendMessage(body, threadID);
			sent = true;
		} catch (err) { lastError = err; }
	}

	if (!sent) {
		console.warn("[KNIGHTBOT PENDING] could not send connect message to", threadID, lastError?.message || lastError);
		return false;
	}

	// Nickname AFTER the first accepted message: Facebook rejects nickname
	// changes on threads with no message yet (1357031), and that failed
	// settings call on every approve looked exactly like the abuse pattern
	// that gets accounts restricted.
	if (botID) {
		try {
			await api.changeNickname((global.KnightBot.config.nickNameBot || brand.BRAND_NAME), threadID, botID);
		} catch (_) {}
	}
	return true;
}

async function fetchThreads(api, tag) {
	const out = [];
	let before = null;
	for (let page = 0; page < 10; page++) {
		const { err, data } = await callApi(api.getThreadList.bind(api), [100, before, [tag]]);
		if (err) throw err;
		const batch = Array.isArray(data) ? data : [];
		out.push(...batch.map((thread) => ({ ...thread, pendingTag: tag })));
		if (batch.length < 100) break;
		const rawTs = batch[batch.length - 1].timestamp;
		const next = Number(rawTs);
		if (!Number.isInteger(next) || next === before) break;
		before = next;
	}
	return out;
}

function removeUser(api, userID, threadID) {
	return callApi(api.removeUserFromGroup.bind(api), [userID, threadID], 10000)
		.then(({ err }) => { if (err) throw err; });
}

const sleep = (ms) => new Promise((res) => setTimeout(res, ms));

module.exports = {
	config: {
		name: "pending",
		aliases: ["pen", "পেন্ডিং"],
		version: "1.1.0",
		author: brand.OWNER_NAME,
		countDown: 5,
		role: 2,
		category: "admin",
		shortDescription: { en: "Approve or refuse pending threads" },
		longDescription: { en: "Reply with numbers to approve threads, or c[number] / cancel[number] to refuse. Bot admins only." },
		guide: { en: "{pn} — list pending threads, then reply with numbers to approve or c1 to refuse" }
	},

	langs: {
		en: {
			invalidNumber: "%1 is not a valid number",
			cancelSuccess: "Refused %1 thread(s)!",
			approveSuccess: "Connected successfully in %1 thread(s)!",
			approvePartial: "Connected %1 thread(s). Skipped/failed %2: %3",
			cancelPartial: "Refused %1 thread(s). Failed %2: %3",
			cantGetPendingList: "Can't get the pending list! Try again in a moment.",
			returnListPending:
				"𓍢ִ໋🌸✧ ── ͟͟͞͞ᴋɴꫝɢʜᴛʙᴏᴛ V1 Pending List ── ✧🌸𓍢ִ໋🌷͙֒\n\nᥫ᭡ Total Pending Threads: %1\n\n%2\n\n💡 Guide:\n- Approve: reply with numbers (e.g. 1 2 3)\n- Refuse: reply with c1 / cancel 1",
			returnListClean: "𓍢ִ໋🌸✧ Pending list is completely clean! ✧🌸"
		}
	},

	onReply: async function ({ api, event, Reply, getLang, message }) {
		if (!Reply || String(event.senderID) !== String(Reply.author)) return;
		if (!Array.isArray(Reply.pending) || Reply.pending.length === 0)
			return message.reply(getLang("returnListClean"));

		const body = String(event.body || "").trim();
		const isCancel = /^(?:c|cancel)\b/i.test(body) || /^c\d/i.test(body);
		const raw = isCancel ? body.replace(/^(?:cancel|c)\s*/i, "").trim() : body;
		const tokens = raw.split(/[\s,]+/).filter(Boolean);
		const valid = [];
		const invalid = [];

		for (const token of tokens) {
			const n = Number(token);
			if (!Number.isInteger(n) || n < 1 || n > Reply.pending.length) invalid.push(token);
			else if (!valid.includes(n)) valid.push(n);
		}

		for (const token of invalid)
			await message.reply(getLang("invalidNumber", token)).catch(() => {});

		if (valid.length === 0)
			return message.reply(isCancel
				? "Please provide at least one valid thread number to cancel."
				: "Please provide at least one valid thread number to approve.");

		const botID = getBotID(api);
		const done = [];
		const failed = [];

		// Cap one reply at 3 threads: approving many groups back-to-back
		// (approve + message each) is exactly the burst pattern Facebook
		// flags. The rest can be approved by replying again.
		let cappedNote = "";
		if (valid.length > 3) {
			cappedNote = `\nNote: ekbare ${valid.length}-ta select korecho — nirapottar jonno prothom 3-ta korlam, baki gulo abar reply kore dao.`;
			valid.length = 3;
		}

		const isAuthError = (err) => /not logged in|deleted c_user|no user cookie|1357031|checkpoint|suspend/i.test(String((err && (err.error || err.message)) || err || ""));

		const approved = new Map();
		if (!isCancel) {
			for (const index of valid) {
				const tid = String(Reply.pending[index - 1].threadID);
				try {
					await api.handleMessageRequest(tid, true);
					approved.set(index, true);
				} catch (err) {
					approved.set(index, false);
					const labelText = `${index}. ${Reply.pending[index - 1]?.name || tid || "unknown"}`;
					failed.push(`${labelText} (approve failed: ${(err && (err.error || err.message)) || "failed"})`);
					if (isAuthError(err)) {
						console.warn("[KNIGHTBOT PENDING] auth error during approve, stopping:", err.message || err);
						break;
					}
				}
				await sleep(2000);
			}
			await sleep(3000);
		}

		for (const index of valid) {
			if (!isCancel && !approved.get(index)) continue; // approve failed already recorded
			const item = Reply.pending[index - 1];
			const targetThread = String(item.threadID);
			const labelText = `${index}. ${item?.name || item?.threadID || "unknown"}`;

			if (isCancel) {
				try {
					if (botID) await removeUser(api, botID, targetThread);
					done.push(index);
				} catch (err) {
					failed.push(`${labelText} (${err.message || "failed"})`);
					if (isAuthError(err)) break;
				}
				continue;
			}

			let connected = await sendConnect(api, targetThread);
			if (!connected) {
				await sleep(3000);
				connected = await sendConnect(api, targetThread);
			}
			if (connected) done.push(index);
			else failed.push(`${labelText} (bot could not message this group)`);
			await sleep(3000);
		}

		if (failed.length === 0)
			return message.reply(getLang(isCancel ? "cancelSuccess" : "approveSuccess", done.length) + cappedNote);

		return message.reply(getLang(
			isCancel ? "cancelPartial" : "approvePartial",
			done.length,
			failed.length,
			failed.join("\n")
		) + cappedNote);
	},

	onStart: async function ({ api, event, getLang, commandName, message }) {
		try {
			const [pending, spam] = await Promise.all([
				fetchThreads(api, "PENDING"),
				fetchThreads(api, "OTHER")
			]);
			const seen = new Set();
			const list = [...pending, ...spam].filter((group) => {
				if (!group || !group.threadID || group.isGroup === false) return false;
				const id = String(group.threadID);
				if (seen.has(id)) return false;
				seen.add(id);
				return true;
			});

			if (list.length === 0)
				return message.reply(getLang("returnListClean"));

			const body = list.map((group, i) =>
				`${i + 1}. ${group.name || "Unnamed group"} (${group.threadID})`
			).join("\n");

			const info = await message.reply(getLang("returnListPending", list.length, body));
			if (info && info.messageID) {
				global.KnightBot.onReply.set(info.messageID, {
					commandName,
					messageID: info.messageID,
					author: event.senderID,
					pending: list
				});
			}
			return info;
		} catch (err) {
			console.warn("[KNIGHTBOT PENDING] list failed:", err.message || err);
			return message.reply(getLang("cantGetPendingList"));
		}
	}
};
