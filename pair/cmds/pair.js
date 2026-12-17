const core = require("../../pairCore.js");

const STYLE = {
	width: 800,
	height: 450,
	background: null,
	imageName: "pair",
	from: "#ff9a9e",
	to: "#fad0c4",
	drawAvatars(ctx, one, two, w) {
		core.drawAvatar(ctx, one, w - 210, 60, 150, "#ff80ab", "circle", "A");
		core.drawAvatar(ctx, two, w - 210, 240, 150, "#ff80ab", "circle", "B");
	},
	message(a, b, p) {
		return `𝐂𝐎𝐍𝐆𝐑𝐀𝐓𝐔𝐋𝐀𝐓𝐈𝐎𝐍𝐒\n━━━━━━━━━━━━━━━━\n${a}\n❤️ LOVE WITH ❤️\n${b}\n\nLove Match: ${p}% ❤️`;
	}
};

module.exports = {
	config: {
		name: "pair",
		author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
		version: "1.0.0",
		role: 0,
		category: "love",
		countDown: 5,
		shortDescription: { en: "Pair sender with a random user from the group" },
		longDescription: { en: "Pair sender with a random group member with a love percentage and avatar image" },
		guide: { en: "{p}pair — Pair with a random group member" }
	},
	onStart: ({ api, event, usersData }) => core.run({ api, event, usersData, style: STYLE })
};
