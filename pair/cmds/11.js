const core = require("../../pairCore.js");

const STYLE = {
	width: 1344,
	height: 756,
	background: null,
	imageName: "pair11",
	from: "#ff5b8d",
	to: "#ffb3cd",
	drawAvatars(ctx, one, two, w, h) {
		core.drawRightFlowerAvatars(ctx, one, two, w, h, ["#ff2e63", "#ffffff", "#ff8fab", "#ffe66d"]);
	},
	message(a, b, p) {
		return `✨ 𝗠𝗮𝘁𝗰𝗵 𝗠𝗮𝗱𝗲 𝗶𝗻 𝗛𝗲𝗮𝘃𝗲𝗻 ✨\n\n🎀  ${a} 💫\n🎀  ${b} 💫\n\n🌙 Under the same moon, our paths crossed 🌙\n\n💘 Compatibility: ${p}% 💘`;
	}
};

module.exports = {
	config: {
		name: "pair11",
		aliases: ["lovepair11", "match11"],
		author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
		version: "1.0.0",
		role: 0,
		category: "love",
		shortDescription: { en: "Pair with pearl ring avatars on the right side" },
		longDescription: { en: "Pair with a group member. Mention, reply, UID, Facebook URL or Messenger URL also work." },
		guide: { en: "{p}pair 11 — Pair with a random group member" }
	},
	onStart: ({ api, event, usersData }) => core.run({ api, event, usersData, style: STYLE })
};
