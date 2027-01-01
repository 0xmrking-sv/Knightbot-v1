"use strict";

/**
 * gcscan - KnightShield group health scanner (KnightBot exclusive).
 * Grades every joined group ACTIVE / QUIET / DEAD / NO-BOT / DM from
 * the in-memory activity tracker plus stored thread records, so dead
 * and risky groups can be pruned before Facebook flags the account
 * for spam. Read-only. Bot-admin only.
 */

const AUTHOR = "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ";
let brand = {};
try { brand = require("../../knight/brand.js"); } catch (_e) {}
let activity = null;
try { activity = require("../../knight/activity.js"); } catch (_e) {}

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_SCAN = 200;
const MAX_LISTED = 12;

function callApi(fn, args, timeoutMs = 6000) {
	return new Promise(resolve => {
		let done = false;
		let timer = null;
		const finish = (err, data) => {
			if (done) return;
			done = true;
			if (timer) clearTimeout(timer);
			resolve({ err: err || null, data: data === undefined ? null : data });
		};
		let returned;
		try { returned = fn(...args, (err, data) => finish(err, data)); }
		catch (e) { return finish(e, null); }
		if (returned && typeof returned.then === "function")
			returned.then(data => finish(null, data)).catch(e => finish(e, null));
		timer = setTimeout(() => finish(null, null), timeoutMs);
	});
}

function isPrivileged(senderID, role) {
	const cfg = (global.KnightBot && global.KnightBot.config) || {};
	const ids = new Set([...(cfg.adminBot || []), ...(cfg.developer || [])].map(String));
	return ids.has(String(senderID)) || Number(role) >= 3;
}

function recordLastAt(record, tid) {
	if (activity) {
		const tracked = activity.lastAt(tid);
		if (tracked) return tracked;
	}
	for (const key of ["lastMessageAt", "lastActivity", "updatedAt", "timestamp"]) {
		const v = Number(record && record[key]);
		if (v > 0) return v > 1000000000000 ? v : v * 1000;
	}
	return 0;
}

module.exports = {
	config: {
		name: "gcscan",
		aliases: ["knightshield", "gcdoctor", "shieldscan"],
		version: "1.0.0",
		author: AUTHOR,
		countDown: 10,
		role: 0,
		category: "system",
		shortDescription: "Scan all joined groups: active / quiet / dead / no-bot (admins)",
		longDescription: "Exclusive KnightShield report. Grades each group from live activity tracking and stored records, lists dead or bot-less groups worth pruning. Read-only, bot admins only.",
		guide: { en: "{pn}" }
	},

	onStart: async function ({ api, message, event, threadsData, role }) {
		if (!isPrivileged(event.senderID, role)) {
			return message.reply("🚫 GCScan sudhu bot admin der jonno.");
		}
		await message.reply("🛡️ KnightShield scanning cholche...");

		let all = [];
		try { all = await threadsData.getAll(); } catch (_e) {}
		const botID = String(api.getCurrentUserID());
		const now = Date.now();
		const counts = { ACTIVE: 0, QUIET: 0, DEAD: 0, NOBOT: 0, DM: 0, NODATA: 0 };
		const risky = [];

		const records = (all || [])
			.filter(t => t && String(t.threadID || "").length > 8)
			.slice(0, MAX_SCAN);

		for (const record of records) {
			const tid = String(record.threadID);
			let participants = Array.isArray(record.participantIDs) ? record.participantIDs.map(String) : null;
			let isGroup = record.isGroup;
			let name = record.threadName || "";

			if (!participants || isGroup === undefined) {
				const info = await callApi(api.getThreadInfo.bind(api), [tid]);
				if (!info.err && info.data) {
					if (!participants && Array.isArray(info.data.participantIDs)) participants = info.data.participantIDs.map(String);
					if (isGroup === undefined) isGroup = info.data.isGroup;
					if (!name) name = info.data.threadName || info.data.name || "";
				}
			}

			const looksGroup = isGroup === true || (participants && participants.length > 2);
			let grade;
			if (!looksGroup) grade = "DM";
			else if (!participants || !participants.some(id => id === botID)) grade = "NOBOT";
			else {
				const last = recordLastAt(record, tid);
				if (!last) grade = "NODATA";
				else if (now - last <= 7 * DAY_MS) grade = "ACTIVE";
				else if (now - last <= 30 * DAY_MS) grade = "QUIET";
				else grade = "DEAD";
			}
			counts[grade] = (counts[grade] || 0) + 1;

			if (grade === "NOBOT" || grade === "DEAD") {
				const last = recordLastAt(record, tid);
				const age = last ? `${Math.floor((now - last) / DAY_MS)}d` : "no-data";
				risky.push({ grade, name: name || tid, tid, age });
			}
		}

		risky.sort((a, b) => {
			if (a.grade !== b.grade) return a.grade === "NOBOT" ? -1 : 1;
			return 0;
		});

		const lines = [
			`🛡️ ${brand.BRAND_NAME || "ᴋɴꫝɢʜᴛʙᴏᴛ"} KNIGHTSHIELD`,
			"----------------",
			"🛡️ GC Health Scan",
			`✅ ACTIVE : ${counts.ACTIVE}`,
			`🟡 QUIET  : ${counts.QUIET} (>7d)`,
			`💀 DEAD   : ${counts.DEAD} (>30d)`,
			`🚫 NO-BOT : ${counts.NOBOT}`,
			`💬 DM     : ${counts.DM}`,
			`❔ NO-DATA: ${counts.NODATA}`
		];
		if (risky.length) {
			lines.push("⚠️ Prune candidates:");
			for (const r of risky.slice(0, MAX_LISTED)) {
				lines.push(`${r.grade === "NOBOT" ? "🚫" : "💀"} ${String(r.name).slice(0, 28)} (${r.grade}, ${r.age})`);
			}
			if (risky.length > MAX_LISTED) lines.push(`…ar ${risky.length - MAX_LISTED}ta`);
		}
		lines.push("----------------");
		lines.push(brand.OWNER_LINE_SPACED || "ᴋɴꫝɢʜᴛʙᴏᴛ ᴍᴀᴅᴇ ʙʏ 0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ");

		return message.reply(lines.join("\n"));
	}
};
