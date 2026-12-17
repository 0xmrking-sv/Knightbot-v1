const core = require("../../pairCore.js");

const STYLE = {
	width: 1344,
	height: 756,
	background: null,
	imageName: "pair14",
	from: "#d3cce3",
	to: "#e9e4f0",
	drawAvatars(ctx, one, two, w, h) {
		core.drawRightFlowerAvatars(ctx, one, two, w, h, ["#ff5b8d", "#ffe5ec", "#ffffff", "#ffd166"]);
	},
	message(a, b, p) {
		return `🤎 𝗦𝗶𝗱𝗲 𝗯𝘆 𝗦𝗶𝗱𝗲 🤎\n\n🎀  ${a} 🤎\n🎀  ${b} 🤎\n\n🍃 Some people just fit, forever 🍃\n\n💘 Compatibility: ${p}% 💘`;
	}
};

module.exports = {
	config: {
		name: "pair14",
		aliases: ["lovepair14", "match14"],
		author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
		version: "1.0.0",
		role: 0,
		category: "love",
		shortDescription: { en: "Pair with pearl ring avatars on the right side" },
		longDescription: { en: "Pair with a group member. Mention, reply, UID, Facebook URL or Messenger URL also work." },
		guide: { en: "{p}pair 14 — Pair with a random group member" }
	},
	onStart: ({ api, event, usersData }) => core.run({ api, event, usersData, style: STYLE })
};
