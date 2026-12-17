const stats = require("../../knight/stats");
// Session-only in-memory command stats.

function safeCall(fn, fallback) {
	try { return fn() || fallback; } catch (e) { return fallback; }
}

function formatList(list) {
	if (!list.length) return "none recorded yet";
	return list.map((entry, index) => `${index + 1}. ${entry.name} — ${entry.count}x | avg ${entry.avgMs}ms | max ${entry.maxMs}ms | errors ${entry.errors}`).join("\n");
}

module.exports = {
	config: {
		name: "cmdstats",
		aliases: [],
		version: "1.0.0",
		author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
		countDown: 3,
		role: 2,
		category: "system",
		guide: {
			en: "   {pn}: show top command stats (session-only)\n   {pn} <command>: show stats for one command"
		}
	},

	onStart: async function ({ args, message }) {
		try {
			const target = String(Array.isArray(args) && args[0] ? args[0] : "").trim().toLowerCase();

			if (target) {
				const one = safeCall(() => stats.getCommand(target), null);
				if (!one)
					return message.reply(`No stats recorded for "${target}" yet (session-only).`);
				let text = `Command stats — ${one.name}\nCount: ${one.count}\nErrors: ${one.errors}\nAvg: ${one.avgMs}ms | Total: ${one.totalMs}ms | Max: ${one.maxMs}ms`;
				if (one.lastError)
					text += `\nLast error: ${new Date(one.lastError.at).toISOString()} — ${one.lastError.message}`;
				return message.reply(text);
			}

			const byCount = safeCall(() => stats.topByCount(10), []);
			if (!byCount.length)
				return message.reply("No command stats recorded yet (session-only).");

			const byAvg = safeCall(() => stats.topByAvgMs(10), []);
			const byErrors = safeCall(() => stats.topByErrors(10), []).filter(entry => entry.errors > 0);

			const text =
				`Command stats (session-only)\n\n` +
				`Top by count:\n${formatList(byCount)}\n\n` +
				`Slowest avg:\n${formatList(byAvg)}\n\n` +
				`Most errors:\n${byErrors.length ? formatList(byErrors) : "none"}`;
			return message.reply(text);
		} catch (e) {
			return message.reply("Could not read command stats.");
		}
	}
};
