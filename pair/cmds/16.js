const core = require("../../pairCore.js");

const STYLE = {
	width: 1344,
	height: 756,
	background: null,
	imageName: "pair16",
	from: "#a8edea",
	to: "#fed6e3",
	drawAvatars(ctx, one, two, w, h) {
		core.drawRightFlowerAvatars(ctx, one, two, w, h, ["#ff5b8d", "#ffffff", "#8affc1", "#ffd166"]);
	},
	message(a, b, p) {
		return `🌿 𝗦𝘂𝗻𝗻𝘆 𝗣𝗮𝗶𝗿 🌿\n\n🎀  ${a} ✨️\n🎀  ${b} ✨️\n\n🌞 A sunny match made to last 🌞\n\n💘 Compatibility: ${p}% 💘`;
	}
};

module.exports = {
	config: {
		name: "pair16",
		aliases: ["lovepair16", "match16"],
		author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
		version: "1.0.0",
		role: 0,
		category: "love",
		shortDescription: { en: "Pair with pearl ring avatars on the right side" },
		longDescription: { en: "Pair with a group member. Mention, reply, UID, Facebook URL or Messenger URL also work." },
		guide: { en: "{p}pair 16 — Pair with a random group member" }
	},
	onStart: ({ api, event, usersData }) => core.run({ api, event, usersData, style: STYLE })
};
