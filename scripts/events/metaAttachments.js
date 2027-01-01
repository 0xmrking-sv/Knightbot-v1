"use strict";
/**
 * metaAttachments (KnightBot safe version) - normalizes new Messenger
 * attachment payloads (music cards, avatar stickers) and echoes the
 * useful ones back so they render properly in older clients.
 *
 * Safety vs the original: no external toolkit, no image/audio URL
 * echo spam, never reacts to our own messages, skipped while Facebook
 * sending is blocked, and rate-limited (one echo per 10s globally,
 * 30s per thread) so it can never become a suspension trigger.
 */

let blockGuard = null;
try { blockGuard = require("../../bot/login/blockGuard.js"); } catch (_e) {}

let lastEchoAt = 0;
const lastEchoByThread = new Map();

module.exports = {
	config: {
		name: "metaAttachments",
		version: "1.0.0",
		author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
		description: "Normalizes music-card / avatar-sticker attachments and echoes them back (rate-limited)",
		category: "events",
		eventType: ["message", "message_reply"],
		role: 0
	},

	onStart: async function ({ event, api }) {
		if (!event || !Array.isArray(event.attachments) || !event.attachments.length) return;
		try { if (blockGuard && blockGuard.isBlocked()) return; } catch (_e) {}

		let selfID = "";
		try { selfID = api.getCurrentUserID(); } catch (_e) {}
		if (selfID && String(event.senderID) === String(selfID)) return;

		const now = Date.now();
		const threadKey = String(event.threadID);
		if (now - lastEchoAt < 10000) return;
		if (now - (lastEchoByThread.get(threadKey) || 0) < 30000) return;

		for (const att of event.attachments) {
			if (!att || typeof att !== "object") continue;
			const type = String(att.type || "").toLowerCase();
			try {
				if (type === "sticker" && att.ID) {
					await api.sendMessage({ sticker: att.ID }, event.threadID);
					lastEchoAt = Date.now();
					lastEchoByThread.set(threadKey, lastEchoAt);
					return;
				}
				// Music card share: playableUrl + a title that is not a
				// plain page share - echo as a small text card.
				if (type === "share" && att.playableUrl && att.title) {
					await api.sendMessage(`🎵 ${att.title}\n${att.playableUrl}`, event.threadID);
					lastEchoAt = Date.now();
					lastEchoByThread.set(threadKey, lastEchoAt);
					return;
				}
			} catch (e) {
				console.error("[metaAttachments] echo failed:", e && e.message ? e.message : e);
				return;
			}
		}
	}
};
