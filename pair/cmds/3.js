const core = require("../../pairCore.js");

const STYLE = {
	width: 800,
	height: 800,
	background: null,
	imageName: "pair3",
	from: "#ff9a9e",
	to: "#fad0c4",
	drawAvatars(ctx, one, two) {
		core.drawAvatar(ctx, one, 220, 620, 140, "#ff80ab", "circle", "A");
		core.drawAvatar(ctx, two, 440, 620, 140, "#ff80ab", "circle", "B");
	},
	message(a, b, p) {
		return `💞 𝗠𝗮𝘁𝗰𝗵𝗺𝗮𝗸𝗶𝗻𝗴 𝗖𝗼𝗺𝗽𝗹𝗲𝘁𝗲 💞\n\n🎀  ${a} ✨️\n🎀  ${b} ✨️\n\n🌹 𝓣𝔀𝓸 𝓼𝓽𝓻𝓪𝓷𝓰𝓮𝓻𝓼, 𝓸𝓷𝓮 𝓹𝓮𝓻𝓯𝓮𝓬𝓽 𝓶𝓪𝓽𝓬𝓱 🌹\n\n💘 𝙲𝚘𝚖𝚙𝚊𝚝𝚒𝚋𝚒𝚕𝚒𝚝𝚢: ${p}% 💘`;
	}
};

module.exports = {
	config: {
		name: "pair3",
		aliases: ["lovepair3", "match3"],
		author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
		version: "1.0.0",
		role: 0,
		category: "love",
		countDown: 5,
		shortDescription: { en: "Generate a love match with bottom pink circle avatars" },
		longDescription: { en: "Pair with a group member. Mention, reply, UID, Facebook URL or Messenger URL also work." },
		guide: { en: "{p}pair 3 — Pair with a random group member" }
	},
	onStart: ({ api, event, usersData }) => core.run({ api, event, usersData, style: STYLE })
};
