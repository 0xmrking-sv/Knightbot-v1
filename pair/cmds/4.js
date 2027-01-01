const core = require("../../pairCore.js");

const STYLE = {
	width: 800,
	height: 450,
	background: null,
	imageName: "pair4",
	from: "#a18cd1",
	to: "#fbc2eb",
	drawAvatars(ctx, one, two, w) {
		core.drawAvatar(ctx, one, 40, 150, 130, "#9c27b0", "circle", "A");
		core.drawAvatar(ctx, two, w - 170, 150, 130, "#9c27b0", "circle", "B");
	},
	message(a, b, p) {
		return `✨ 𝗟𝗼𝘃𝗲 𝗖𝗼𝗻𝗻𝗲𝗰𝘁𝗶𝗼𝗻 𝗙𝗼𝘂𝗻𝗱 ✨\n\n🎀  ${a} 💫\n🎀  ${b} 💫\n\n🌌 𝓤𝓷𝓭𝓮𝓻 𝓽𝓱𝓮 𝓼𝓽𝓪𝓻𝓻𝔂 𝓷𝓲𝓰𝓱𝓽, 𝔂𝓸𝓾𝓻 𝓱𝓮𝓪𝓻𝓽𝓼 𝓫𝓮𝓪𝓽 𝓪𝓼 𝓸𝓷𝓮  💜\n\n💘 𝙲𝚘𝚖𝚙𝚊𝚝𝚒𝚋𝚒𝚕𝚒𝚝𝚢: ${p}% 💘`;
	}
};

module.exports = {
	config: {
		name: "pair4",
		aliases: ["lovepair4", "match4"],
		author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
		version: "1.0.0",
		role: 0,
		category: "love",
		countDown: 5,
		shortDescription: { en: "Generate a love match with purple circle avatars on edges" },
		longDescription: { en: "Pair with a group member. Mention, reply, UID, Facebook URL or Messenger URL also work." },
		guide: { en: "{p}pair 4 — Pair with a random group member" }
	},
	onStart: ({ api, event, usersData }) => core.run({ api, event, usersData, style: STYLE })
};
