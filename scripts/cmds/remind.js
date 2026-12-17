// KnightBot per-thread scheduled reminders.
"use strict";

const scheduler = require("../../knight/scheduler");

const AUTHOR = "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ";
const MAX_TEXT = 500;

function getPrefix() {
	try {
		return (global.KnightBot && global.KnightBot.config && global.KnightBot.config.prefix) || "!";
	} catch (_e) {
		return "!";
	}
}

function getTimeZone() {
	try {
		return (global.KnightBot && global.KnightBot.config && global.KnightBot.config.timeZone) || null;
	} catch (_e) {
		return null;
	}
}

function formatRemaining(ms) {
	let sec = Math.max(0, Math.round(Number(ms) / 1000));
	if (sec < 60) return `${sec}s`;
	const days = Math.floor(sec / 86400);
	sec -= days * 86400;
	const hours = Math.floor(sec / 3600);
	sec -= hours * 3600;
	const minutes = Math.floor(sec / 60);
	sec -= minutes * 60;
	const parts = [];
	if (days) parts.push(`${days}d`);
	if (hours) parts.push(`${hours}h`);
	if (minutes) parts.push(`${minutes}m`);
	if (sec || !parts.length) parts.push(`${sec}s`);
	return parts.join(" ");
}

function formatDue(ts) {
	const date = new Date(ts);
	const tz = getTimeZone();
	try {
		return date.toLocaleString("en-GB", tz ? { timeZone: tz } : undefined);
	} catch (_e) {
		return date.toLocaleString("en-GB");
	}
}

function usageText(prefix, head) {
	const lines = [];
	if (head) lines.push(head);
	lines.push(
		"⏰ Usage:",
		`${prefix}remind 10m <text>`,
		`${prefix}remind 1h30m <text>`,
		`${prefix}remind at 18:30 <text>`,
		`${prefix}remind list`,
		`${prefix}remind cancel <id>`,
		"Note: reminders are stored in-memory only and will be lost if the bot restarts."
	);
	return lines.join("\n");
}

module.exports = {
	config: {
		name: "remind",
		aliases: ["reminder", "remindme"],
		version: "1.0.0",
		author: AUTHOR,
		countDown: 5,
		role: 0,
		shortDescription: { en: "Scheduled per-chat reminders" },
		longDescription: { en: "Set, list and cancel per-thread reminders that fire in this chat." },
		category: "Utility",
		guide: {
			en: "   {pn}remind 10m <text>\n" +
				"   {pn}remind 1h30m <text>\n" +
				"   {pn}remind at 18:30 <text>\n" +
				"   {pn}remind list\n" +
				"   {pn}remind cancel <id>"
		}
	},

	onStart: async function ({ api, event, args, message } = {}) {
		const prefix = getPrefix();
		const reply = text => {
			if (message && typeof message.reply === "function") return message.reply(text);
			if (api && typeof api.sendMessage === "function" && event && event.threadID != null)
				return api.sendMessage(text, event.threadID);
			return undefined;
		};

		const listArgs = Array.isArray(args) ? args : [];
		const rawThreadID = event && event.threadID != null
			? event.threadID
			: (event && event.threadId != null ? event.threadId : (message ? message.threadID : null));
		const threadID = rawThreadID === null || rawThreadID === undefined || String(rawThreadID) === ""
			? null
			: String(rawThreadID);

		if (!listArgs.length) {
			await reply(usageText(prefix));
			return;
		}

		const sub = String(listArgs[0]).toLowerCase();

		if (sub === "help" || sub === "?") {
			await reply(usageText(prefix));
			return;
		}

		if (sub === "list") {
			const items = scheduler.list(threadID === null ? undefined : threadID);
			if (!items.length) {
				await reply("⏰ No reminders in this thread.");
				return;
			}
			const now = Date.now();
			const lines = items.map(item =>
				`#${item.id} — ${item.text} (due ${formatDue(item.dueAt)}, in ${formatRemaining(item.dueAt - now)})`);
			await reply(
				`⏰ Reminders in this thread (${items.length}):\n${lines.join("\n")}\n` +
				`Use ${prefix}remind cancel <id> to cancel one.`
			);
			return;
		}

		if (sub === "cancel") {
			const idToken = listArgs[1];
			if (idToken === undefined || idToken === "") {
				await reply(`❌ | Usage: ${prefix}remind cancel <id>\nExample: ${prefix}remind cancel 3`);
				return;
			}
			const existing = scheduler.list().find(item => item.id === Number(idToken));
			const ok = scheduler.cancel(idToken);
			if (!ok) {
				await reply(`❌ | No reminder found with id ${idToken}. Use ${prefix}remind list to see ids in this thread.`);
				return;
			}
			const note = existing
				? (String(existing.threadID) !== threadID ? ` (from thread ${existing.threadID})` : ` (thread: ${existing.threadID})`)
				: "";
			await reply(`✅ Reminder #${existing ? existing.id : idToken} cancelled${note}.`);
			return;
		}

		try { scheduler.start(api); } catch (_e) {}

		if (!threadID) {
			await reply("❌ | I could not determine this thread, so I cannot set a reminder here.");
			return;
		}

		let dueAt = null;
		let text = "";

		if (sub === "at") {
			const timeToken = listArgs[1];
			if (!timeToken) {
				await reply(`❌ | Usage: ${prefix}remind at 18:30 <text>\nExample: ${prefix}remind at 18:30 Drink water`);
				return;
			}
			dueAt = scheduler.parseAtTime(timeToken, Date.now());
			if (dueAt === null) {
				await reply(`❌ | Invalid time "${timeToken}". Use HH:MM, e.g. ${prefix}remind at 18:30 Drink water`);
				return;
			}
			if (dueAt <= Date.now()) {
				await reply(`❌ | "${timeToken}" has already passed today. Pick a future time today, e.g. ${prefix}remind at 18:30 Drink water`);
				return;
			}
			text = listArgs.slice(2).join(" ").trim();
		} else {
			dueAt = scheduler.parseDuration(listArgs[0], Date.now());
			if (dueAt === null) {
				await reply(usageText(prefix, `❌ | Invalid duration "${listArgs[0]}".`));
				return;
			}
			text = listArgs.slice(1).join(" ").trim();
		}

		if (!text) {
			await reply(`❌ | Please add reminder text.\nExample: ${prefix}remind 10m Drink water`);
			return;
		}

		if (text.length > MAX_TEXT) {
			await reply(`❌ | Reminder text is too long (${text.length} characters). Please keep it to ${MAX_TEXT} characters or fewer.`);
			return;
		}

		if (dueAt <= Date.now()) {
			await reply(`❌ | That reminder time is in the past. Use a future duration or time, e.g. ${prefix}remind 10m Drink water`);
			return;
		}

		const item = scheduler.add({ threadID, text, dueAt });
		if (!item) {
			await reply(scheduler._items.length >= scheduler.MAX_PENDING
				? `❌ | Reminder list is full (max ${scheduler.MAX_PENDING}). Cancel one with ${prefix}remind cancel <id>, then try again.`
				: "❌ | Could not set that reminder. Please try again.");
			return;
		}

		await reply(
			`✅ Reminder #${item.id} set — in ${formatRemaining(item.dueAt - Date.now())} ` +
			`(due ${formatDue(item.dueAt)}): "${item.text}"\n` +
			"Note: reminders are stored in-memory only and will be lost if the bot restarts."
		);
	}
};
