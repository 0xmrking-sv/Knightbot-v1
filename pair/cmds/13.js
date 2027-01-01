const core = require("../../pairCore.js");

const STYLE = {
	width: 1344,
	height: 756,
	background: null,
	imageName: "pair13",
	from: "#ff9a9e",
	to: "#fad0c4",
	drawAvatars(ctx, one, two, w, h) {
		core.drawRightFlowerAvatars(ctx, one, two, w, h, ["#ff8fab", "#ffffff", "#ffc2d1", "#fff3b0"]);
	},
	message(a, b, p) {
		return `🌸 𝗕𝗹𝗼𝘀𝘀𝗼𝗺 𝗣𝗮𝗶𝗿 🌸\n\n🎀  ${a} ✨️\n🎀  ${b} ✨️\n\n🌺 Destiny picked you both, today 🌺\n\n💘 Compatibility: ${p}% 💘`;
	}
};

module.exports = {
	config: {
		name: "pair13",
		aliases: ["lovepair13", "match13"],
		author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
		version: "1.0.0",
		role: 0,
		category: "love",
		shortDescription: { en: "Pair with pearl ring avatars on the right side" },
		longDescription: { en: "Pair with a group member. Mention, reply, UID, Facebook URL or Messenger URL also work." },
		guide: { en: "{p}pair 13 — Pair with a random group member" }
	},
	onStart: ({ api, event, usersData }) => core.run({ api, event, usersData, style: STYLE })
};
