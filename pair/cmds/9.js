const core = require("../../pairCore.js");

const STYLE = {
	width: 546,
	height: 373,
	background: null,
	imageName: "pair9",
	from: "#fbc2eb",
	to: "#a6c1ee",
	drawAvatars(ctx, one, two) {
		core.drawAvatar(ctx, one, 35, 40, 95, "#ffffff", "circle", "A");
		core.drawAvatar(ctx, two, 35, 175, 95, "#ffffff", "circle", "B");
	},
	message(a, b, p) {
		return `✨ 𝗘𝗟𝗘𝗚𝗔𝗡𝗧 𝗟𝗢𝗩𝗘 𝗠𝗔𝗧𝗖𝗛 ✨\n\n🌸 ${a} 🤍\n🌸 ${b} 🤍\n\n⚔️ 𝗧𝘄𝗼 𝗵𝗲𝗮𝗿𝘁𝘀 𝗯𝗹𝗼𝘀𝘀𝗼𝗺𝗶𝗻𝗴 𝘁𝗼𝗴𝗲𝘁𝗵𝗲𝗿 𝗶𝗻 𝘁𝗵𝗲 𝗽𝘂𝗿𝗲𝘀𝘁 𝗴𝗮𝗿𝗱𝗲𝗻 𝗼𝗳 𝗱𝗲𝘀𝘁𝗶𝗻𝘆 🌸\n\n💘 𝗖𝗼𝗺𝗽𝗮𝘁𝗶𝗯𝗶𝗹𝗶𝘁𝘆: ${p}% 💘`;
	}
};

module.exports = {
	config: {
		name: "pair9",
		aliases: ["lovepair9", "match9"],
		author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
		version: "1.0.0",
		role: 0,
		category: "love",
		countDown: 5,
		shortDescription: { en: "Generate an elegant love match with left side vertical circular avatars" },
		longDescription: { en: "Pair with a group member. Mention, reply, UID, Facebook URL or Messenger URL also work." },
		guide: { en: "{p}pair 9 — Pair with a random group member" }
	},
	onStart: ({ api, event, usersData }) => core.run({ api, event, usersData, style: STYLE })
};
