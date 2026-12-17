const core = require("../../pairCore.js");

const STYLE = {
	width: 1344,
	height: 756,
	background: null,
	imageName: "pair10",
	from: "#ff9a9e",
	to: "#fecfef",
	drawAvatars(ctx, one, two, w, h) {
		core.drawRightFlowerAvatars(ctx, one, two, w, h, ["#ff5b8d", "#ffffff", "#ffb3cd", "#ffd166"]);
	},
	message(a, b, p) {
		return `💞 𝗟𝗼𝘃𝗲 𝗣𝗮𝗶𝗿 💞\n\n🎀  ${a} ✨️\n🎀  ${b} ✨️\n\n⭐ Written in the stars, sealed with a smile ⭐\n\n💘 Compatibility: ${p}% 💘`;
	}
};

module.exports = {
	config: {
		name: "pair10",
		aliases: ["lovepair10", "match10"],
		author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
		version: "1.0.0",
		role: 0,
		category: "love",
		shortDescription: { en: "Pair with pearl ring avatars on the right side" },
		longDescription: { en: "Pair with a group member. Mention, reply, UID, Facebook URL or Messenger URL also work." },
		guide: { en: "{p}pair 10 — Pair with a random group member" }
	},
	onStart: ({ api, event, usersData }) => core.run({ api, event, usersData, style: STYLE })
};
