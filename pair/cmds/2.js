const core = require("../../pairCore.js");

const STYLE = {
	width: 800,
	height: 400,
	background: null,
	imageName: "pair2",
	from: "#ff9a9e",
	to: "#fecfef",
	drawAvatars(ctx, one, two, w) {
		core.drawAvatar(ctx, one, w - 210, 40, 150, "#ff80ab", "box", "A");
		core.drawAvatar(ctx, two, w - 210, 210, 150, "#ff80ab", "box", "B");
	},
	message(a, b, p) {
		return `💞 𝗠𝗮𝘁𝗰𝗵𝗺𝗮𝗸𝗶𝗻𝗴 𝗖𝗼𝗺𝗽𝗹𝗲𝘁𝗲 💞\n\n🎀  ${a} ✨️\n🎀  ${b} ✨️\n\n🕊️ 𝓓𝓮𝓼𝓽𝓲𝓷𝔂 𝓱𝓪𝓼 𝔀𝓻𝓲𝓽𝓽𝓮𝓷 𝔂𝓸𝓾𝓻 𝓷𝓪𝓶𝓮𝓼 𝓽𝓸𝓰𝓮𝓽𝓱𝓮𝓻  🌹 𝓜𝓪𝔂 𝔂𝓸𝓾𝓻 𝓫𝓸𝓷𝓭 𝓵𝓪𝓼𝓽 𝓯𝓸𝓻𝓮𝓿𝓮𝓻  ✨️\n\n💘 𝙲𝚘𝚖𝚙𝚊𝚝𝚒𝚋𝚒𝚕𝚒𝚝𝚢: ${p}% 💘`;
	}
};

module.exports = {
	config: {
		name: "pair2",
		aliases: ["lovepair2", "match2"],
		author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
		version: "1.0.0",
		role: 0,
		category: "love",
		countDown: 5,
		shortDescription: { en: "Generate a love match with boxed profile pictures" },
		longDescription: { en: "Pair with a group member. Mention, reply, UID, Facebook URL or Messenger URL also work." },
		guide: { en: "{p}pair 2 — Pair with a random group member" }
	},
	onStart: ({ api, event, usersData }) => core.run({ api, event, usersData, style: STYLE })
};
