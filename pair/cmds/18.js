const core = require("../../pairCore.js");

const STYLE = {
	width: 719,
	height: 393,
	background: null,
	imageName: "pair18",
	from: "#fbc2eb",
	to: "#a6c1ee",
	drawAvatars(ctx, one, two, w, h) {
		core.drawRightFlowerAvatars(ctx, one, two, w, h, ["#ff5b8d", "#ffffff", "#fbc2eb", "#ffd166"]);
	},
	message(a, b, p) {
		return `🤍 𝗘𝗹𝗲𝗴𝗮𝗻𝘁 𝗣𝗮𝗶𝗿 🤍\n\n🌸 ${a} 🤍\n🌸 ${b} 🤍\n\n🤍 Pure hearts, one beautiful bond 🤍\n\n💘 Compatibility: ${p}% 💘`;
	}
};

module.exports = {
	config: {
		name: "pair18",
		aliases: ["lovepair18", "match18"],
		author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
		version: "1.0.0",
		role: 0,
		category: "love",
		shortDescription: { en: "Pair with pearl ring avatars on the right side" },
		longDescription: { en: "Pair with a group member. Mention, reply, UID, Facebook URL or Messenger URL also work." },
		guide: { en: "{p}pair 18 — Pair with a random group member" }
	},
	onStart: ({ api, event, usersData }) => core.run({ api, event, usersData, style: STYLE })
};
