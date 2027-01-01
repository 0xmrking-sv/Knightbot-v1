const ringlog = require("../../knight/ringlog");
// Session-only in-memory log tail.

module.exports = {
	config: {
		name: "logtail",
		aliases: [],
		version: "1.0.0",
		author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
		countDown: 3,
		role: 2,
		category: "system",
		guide: {
			en: "   {pn} [n|error]: show recent in-memory log entries (session-only)\n   {pn} clear: clear the in-memory log buffer"
		}
	},

	onStart: async function ({ args, message }) {
		try {
			const list = Array.isArray(args) ? args : [];
			if (String(list[0] || "").toLowerCase() === "clear") {
				try { ringlog.clear(); } catch (e) { /* ignore */ }
				return message.reply("Log buffer cleared (session-only).");
			}

			let limit = 20;
			let errorOnly = false;
			for (const arg of list) {
				const value = String(arg || "").toLowerCase();
				if (value === "error") errorOnly = true;
				else if (/^\d+$/.test(value)) limit = Math.min(200, Math.max(1, parseInt(value, 10)));
			}

			let entries = [];
			try { entries = ringlog.getEntries(limit, errorOnly) || []; } catch (e) { entries = []; }
			if (!entries.length)
				return message.reply(errorOnly ? "No error entries in the session log buffer." : "No log entries yet (session-only buffer).");

			const lines = entries.map(entry => {
				const time = entry.time ? String(entry.time).slice(11, 19) : "";
				return `[${time}] [${String(entry.level || "info").toUpperCase()}] [${entry.source || "unknown"}] ${entry.message || ""}`;
			});

			return message.reply(`Log tail — showing ${lines.length} ${lines.length === 1 ? "entry" : "entries"} (session-only):\n${lines.join("\n")}`);
		} catch (e) {
			return message.reply("Could not read the log buffer.");
		}
	}
};
