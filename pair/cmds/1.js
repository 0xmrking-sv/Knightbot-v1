const core = require("../../pairCore.js");

const ODDS = ['21%', '67%', '19%', '37%', '17%', '96%', '52%', '62%', '76%', '83%', '100%', '99%', '0%', '48%'];

const STYLE = {
	width: 800,
	height: 450,
	background: null,
	imageName: "pair1",
	from: "#ff9a9e",
	to: "#fecfef",
	percent: () => ODDS[Math.floor(Math.random() * ODDS.length)],
	drawAvatars(ctx, one, two) {
		core.drawAvatar(ctx, one, 355, 100, 85, "#ff80ab", "circle", "A");
		core.drawAvatar(ctx, two, 250, 140, 75, "#ff80ab", "circle", "B");
	},
	mentions(senderID, matchID, senderName, matchName) {
		return [
			{ id: senderID, tag: String(senderName || "") },
			{ id: matchID, tag: String(matchName || "") }
		];
	},
	message(a, b, p) {
		return `💘 𝗣𝗮𝗶𝗿𝗶𝗻𝗴 𝗖𝗼𝗺𝗽𝗹𝗲𝘁𝗲 💘\n\n🎀  ${a}\n🎀  ${b}\n\n💞 Pair odds are: ${p}`;
	}
};

module.exports = {
	config: {
		name: "pair1",
		aliases: ["lovepair1", "match1"],
		author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
		version: "1.0.0",
		role: 0,
		category: "love",
		hasPermssion: 0,
		credits: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
		description: "Pair with people in the group",
		commandCategory: "love",
		cooldowns: 5,
		countDown: 5,
		shortDescription: { en: "Pair with people in the group" },
		longDescription: { en: "Pair with a group member. Mention, reply, UID, Facebook URL or Messenger URL also work." },
		guide: { en: "{p}pair 1 — Pair with a random group member" }
	},
	onStart: ({ api, event, usersData }) => core.run({ api, event, usersData, style: STYLE })
};
