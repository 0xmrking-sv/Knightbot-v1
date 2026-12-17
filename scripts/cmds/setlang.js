const fs = require("fs-extra");
const path = require("path");

const AUTHOR = "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ";

const languageRegistry = require("../../knight/languages");
function languageExists(code) { return languageRegistry.hasLanguage(code); }

module.exports = {
	config: {
		name: "setlang",
		version: "1.0.0",
		author: AUTHOR,
		countDown: 5,
		role: 0,
		category: "config",
		shortDescription: "Set bot language globally or for this group",
		guide: {
			en: "{pn} en              set language for this group\n" +
				"{pn} default          use the global language again\n" +
				"{pn} en -g            set global language (bot admin only)"
		}
	},

	onStart: async function ({ message, event, args, threadsData, role, prefix }) {
		const raw = String(args[0] || "").toLowerCase();
		if (!raw || raw === "help") {
			const list = languageRegistry.listLanguages().map(l => `${l.code} \u2014 ${l.font} (${l.native})${l.available ? "" : " [not installed]"}`).join("\n");
			return message.reply(
				`🌐 Languages by ${AUTHOR}\n${list}\n\nUsage:\n${prefix}setlang <code>\n${prefix}setlang default\n${prefix}setlang <code> -g`
			);
		}

		const globalMode = ["-g", "-global", "all"].includes(String(args[1] || "").toLowerCase());
		const code = ["default", "reset"].includes(raw) ? null : languageRegistry.normalizeLanguage(raw);

		if (globalMode) {
			if (Number(role || 0) < 2)
				return message.reply({ body: "Only bot admins can change the global language." });
			if (code && !languageExists(code))
				return message.reply({ body: `Language "${code}" is not installed.` });
			global.KnightBot.config.language = code || "en";
			try {
				fs.writeFileSync(global.client.dirConfig, JSON.stringify(global.KnightBot.config, null, 2) + "\n", "utf8");
			}
			catch (err) {
				return message.reply({ body: `Could not save config.json: ${err.message}` });
			}
			return message.reply({ body: `Global language set to ${global.KnightBot.config.language}. A restart is recommended.` });
		}

		if (code && !languageExists(code))
			return message.reply({ body: `Language "${code}" is not installed.` });
		await threadsData.set(event.threadID, code, "data.lang");
		return message.reply(code ? `Language for this group set to ${code}.` : "This group now follows the global language.");
	}
};
