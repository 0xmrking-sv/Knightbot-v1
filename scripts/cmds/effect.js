"use strict";
// KnightBot message effects: standard Messenger text effects only
// (love, gift_wrap, celebration, fire, ...). No avatar effects.

const CHAT_EFFECTS = ["love", "gift_wrap", "celebration", "fire", "halloween", "nom_nom_dash", "new_years", "valentines_day", "anti_valentines"];
const EFFECT_ALIASES = {
	hearts: "love", heart: "love",
	gift: "gift_wrap", "gift-box": "gift_wrap", giftwrap: "gift_wrap",
	confetti: "celebration", celebrate: "celebration",
	flame: "fire",
	nom_nom: "nom_nom_dash", nomnomdash: "nom_nom_dash", "nom-nom-dash": "nom_nom_dash",
	valentine: "valentines_day", valentines: "valentines_day",
	antivalentines: "anti_valentines", "anti-valentines": "anti_valentines"
};

module.exports = {
	config: {
		name: "effect",
		aliases: ["fx"],
		version: "2.0.0",
		author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
		countDown: 5,
		role: 0,
		description: {
			en: "Send a standard Messenger message effect (love, fire, celebration...)"
		},
		category: "fun",
		guide: {
			en: "{pn} <effect> [text]\n{pn} list - show all effects"
		}
	},

	onStart: async function ({ api, args, event, message }) {
		const name = String(args[0] || "").trim().toLowerCase();
		const text = args.slice(1).join(" ").trim();

		if (!name || name === "list" || name === "help") {
			return message.reply(
				"✦ Message effects:\n" + CHAT_EFFECTS.join(", ") +
				"\n\nUsage: effect <name> [text] (prefix + effect)"
			);
		}

		const effectName = EFFECT_ALIASES[name] || name;
		if (!CHAT_EFFECTS.includes(effectName)) {
			return message.reply("Unknown effect \"" + name + "\". Use effect list to see all effects.");
		}

		try {
			await api.sendEffect(text || effectName, event.threadID, effectName);
		} catch (e) {
			return message.reply("Effect failed: " + (e && e.message ? e.message : e));
		}
	}
};
