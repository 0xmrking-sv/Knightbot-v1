const core = require("../../pairCore.js");

const STYLE = {
	width: 736,
	height: 414,
	background: null,
	imageName: "pair6",
	from: "#ffdde1",
	to: "#ee9ca7",
	drawAvatars(ctx, one, two) {
		core.drawAvatar(ctx, one, 180, 50, 100, "#ffb7c5", "circle", "A");
		core.drawAvatar(ctx, two, 450, 50, 100, "#ffb7c5", "circle", "B");
	},
	message(a, b, p) {
		return `🌸 𝓒𝓱𝓮𝓻𝓻𝔂 𝓑𝓵𝓸𝓼𝓼𝓸𝓶 𝓛𝓸𝓿𝓮 🌸\n\n🎀  ${a} ✨️\n🎀  ${b} ✨️\n\n🌸 𝓤𝓷𝓭𝓮𝓻 𝓽𝓱𝓮 𝓫𝓵𝓸𝓼𝓼𝓸𝓶𝓲𝓷𝓰 𝓫𝓻𝓪𝓷𝓬𝓱𝓮𝓼, 𝔂𝓸𝓾𝓻 𝓱𝓮𝓪𝓻𝓽𝓼 𝓫𝓮𝓪𝓼 𝓸𝓷𝓮  🍡\n\n💘 𝙲𝚘𝚖𝚙𝚊𝚝𝚒𝚋𝚒𝚕𝚒𝚝𝚢: ${p}% 💘`;
	}
};

module.exports = {
	config: {
		name: "pair6",
		aliases: ["lovepair6", "match6"],
		author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
		version: "1.0.0",
		role: 0,
		category: "love",
		countDown: 5,
		shortDescription: { en: "Generate a love match under cherry blossoms with circular avatars" },
		longDescription: { en: "Pair with a group member. Mention, reply, UID, Facebook URL or Messenger URL also work." },
		guide: { en: "{p}pair 6 — Pair with a random group member" }
	},
	onStart: ({ api, event, usersData }) => core.run({ api, event, usersData, style: STYLE })
};
