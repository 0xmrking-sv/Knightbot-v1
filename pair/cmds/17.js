const core = require("../../pairCore.js");

const STYLE = {
	width: 1344,
	height: 756,
	background: null,
	imageName: "pair17",
	from: "#c2e9fb",
	to: "#abf1e4",
	drawAvatars(ctx, one, two, w, h) {
		core.drawRightFlowerAvatars(ctx, one, two, w, h, ["#ff5b8d", "#ffffff", "#a0e7e5", "#ffd166"]);
	},
	message(a, b, p) {
		return `✨ 𝗘𝘁𝗲𝗿𝗻𝗮𝗹 𝗣𝗮𝗶𝗿 ✨\n\n🌸 ${a} 🍃\n🌸 ${b} 🍃\n\n🍃 The wind brought you two together 🍃\n\n💖 Compatibility: ${p}% 💖`;
	}
};

module.exports = {
	config: {
		name: "pair17",
		aliases: ["lovepair17", "match17"],
		author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
		version: "1.0.0",
		role: 0,
		category: "love",
		shortDescription: { en: "Pair with pearl ring avatars on the right side" },
		longDescription: { en: "Pair with a group member. Mention, reply, UID, Facebook URL or Messenger URL also work." },
		guide: { en: "{p}pair 17 — Pair with a random group member" }
	},
	onStart: ({ api, event, usersData }) => core.run({ api, event, usersData, style: STYLE })
};
