"use strict";

/**
 * knightstat - KnightCore load/health dashboard (KnightBot exclusive).
 * Shows limiter load, Facebook block countdown, memory, loaded
 * commands, tracked groups and uptime in one card. Bot-admin only:
 * these numbers are operational, not for public groups.
 */

const AUTHOR = "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ";
let brand = {};
try { brand = require("../../knight/brand.js"); } catch (_e) {}
let blockGuard = null;
try { blockGuard = require("../../bot/login/blockGuard.js"); } catch (_e) {}
let activity = null;
try { activity = require("../../knight/activity.js"); } catch (_e) {}
let limiterStats = null;
try { limiterStats = require("../handler/handlerEvents.js").__cmdLimiterStats; } catch (_e) {}

function fmtUptime(totalSec) {
	let sec = Math.max(0, Math.floor(Number(totalSec) || 0));
	const d = Math.floor(sec / 86400); sec %= 86400;
	const h = Math.floor(sec / 3600); sec %= 3600;
	const m = Math.floor(sec / 60); const s = sec % 60;
	return [d ? d + "d" : "", h || d ? h + "h" : "", m || h || d ? m + "m" : "", s + "s"].filter(Boolean).join(" ");
}

function isPrivileged(senderID, role) {
	const cfg = (global.KnightBot && global.KnightBot.config) || {};
	const ids = new Set([...(cfg.adminBot || []), ...(cfg.developer || [])].map(String));
	return ids.has(String(senderID)) || Number(role) >= 3;
}

module.exports = {
	config: {
		name: "knightstat",
		aliases: ["kstat", "shield", "knightcore"],
		version: "1.0.0",
		author: AUTHOR,
		countDown: 5,
		role: 0,
		category: "system",
		shortDescription: "KnightCore load, shield and health dashboard (admins)",
		longDescription: "Exclusive KnightBot ops view: command limiter load, Facebook block countdown, memory, loaded commands/events, joined group count and activity tracking.",
		guide: { en: "{pn}" }
	},

	onStart: async function ({ message, event, threadsData, role }) {
		if (!isPrivileged(event.senderID, role)) {
			return message.reply("🚫 KnightStat sudhu bot admin der jonno.");
		}

		const mem = process.memoryUsage();
		const rssMb = Math.round(mem.rss / 1048576);
		const heapMb = Math.round(mem.heapUsed / 1048576);
		let limiter = null;
		try { if (typeof limiterStats === "function") limiter = limiterStats(); } catch (_e) {}
		const blocked = !!(blockGuard && blockGuard.isBlocked());
		const blockedText = blocked
			? `⛔ BLOCKED (${blockGuard.describe(blockGuard.remainingMs())} left)`
			: "✅ CLEAR";
		let gcCount = 0;
		try {
			const all = await threadsData.getAll();
			gcCount = (all || []).filter(t => t && String(t.threadID || "").length > 8).length;
		} catch (_e) {}
		const tracked = activity ? activity.stats().tracked : 0;
		const cmdsLoaded = global.KnightBot && global.KnightBot.commands ? global.KnightBot.commands.size : 0;
		const eventsLoaded = global.KnightBot && global.KnightBot.eventCommands ? global.KnightBot.eventCommands.size : 0;

		const body =
			`🛡️ ${brand.BRAND_NAME || "ᴋɴꫝɢʜᴛʙᴏᴛ"} KNIGHTCORE\n` +
			`----------------\n` +
			`⏱️ Uptime : ${fmtUptime(process.uptime())}\n` +
			`🧠 Memory : ${rssMb}MB RSS / ${heapMb}MB heap\n` +
			`⚙️ Running : ${limiter ? `${limiter.globalRunning}/${limiter.maxGlobal} cmd` : "n/a"}` +
			`${limiter ? ` (queue ${limiter.globalQueued})` : ""}\n` +
			`🛡️ Shield : ${blockedText}\n` +
			`👥 Groups : ${gcCount} joined (${tracked} active-tracked)\n` +
			`📦 Loaded : ${cmdsLoaded} cmds / ${eventsLoaded} events\n` +
			`----------------\n` +
			`${brand.OWNER_LINE_SPACED || "ᴋɴꫝɢʜᴛʙᴏᴛ ᴍᴀᴅᴇ ʙʏ 0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ"}`;

		return message.reply(body);
	}
};
