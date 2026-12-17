const core = require("../../pairCore.js");

const STYLE = {
	width: 1344,
	height: 756,
	background: null,
	imageName: "pair15",
	from: "#ffdde1",
	to: "#ee9ca7",
	drawAvatars(ctx, one, two, w, h) {
		core.drawRightFlowerAvatars(ctx, one, two, w, h, ["#ff7096", "#ffffff", "#ffb3c6", "#ffe66d"]);
	},
	message(a, b, p) {
		return `🌸 𝗖𝗵𝗲𝗿𝗿𝘆 𝗟𝗼𝘃𝗲 🌸\n\n🎀  ${a} ✨️\n🎀  ${b} ✨️\n\n🌸 Cherry blossoms fall, love rises 🌸\n\n💘 Compatibility: ${p}% 💘`;
	}
};

module.exports = {
	config: {
		name: "pair15",
		aliases: ["lovepair15", "match15"],
		author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
		version: "1.0.0",
		role: 0,
		category: "love",
		shortDescription: { en: "Pair with pearl ring avatars on the right side" },
		longDescription: { en: "Pair with a group member. Mention, reply, UID, Facebook URL or Messenger URL also work." },
		guide: { en: "{p}pair 15 — Pair with a random group member" }
	},
	onStart: ({ api, event, usersData }) => core.run({ api, event, usersData, style: STYLE })
};
