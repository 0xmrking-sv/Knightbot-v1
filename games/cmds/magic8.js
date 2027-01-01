"use strict";
// Magic 8-ball with sassy answers.

const OWNER_LINE = "ᴋɴꫝɢʜᴛʙᴏᴛᴍᴀᴅᴇ ʙʏ 0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ";

const ANSWERS = [
	"🎱 Hmm... definitely! (maybe)",
	"🎱 Na, kintu tumi try kortei paro 😏",
	"🎱 Ask again after eating something 🍕",
	"🎱 My sources say: bro, seriously? 🙃",
	"🎱 Yes... but only if you say please 😌",
	"🎱 Ekdom na. Bhul kotha bhabcho 💀",
	"🎱 50/50 — bhalo dike jabi jodi matha khao 🧠",
	"🎱 The stars say yes, your ex says no 🌟",
	"🎱 Ghor lage hoye jabe, wait koro ⏳",
	"🎱 Absolutely! Now go touch some grass 🌱",
	"🎱 Danger. Danger. Run. 🚨",
	"🎱 Chances ache... jodi ekhon phone rekhe utho 📵"
];

module.exports = {
	config: {
		name: "magic8",
		aliases: ["8ball", "magicball"],
		version: "1.0.0",
		author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
		countDown: 3,
		role: 0,
		category: "fun",
		shortDescription: { en: "Sassy magic 8-ball answers" },
		guide: { en: "{pn} <your question>" }
	},

	onStart: async function ({ message, event, args }) {
		const question = args.join(" ").trim() || String(event.body || "").replace(/^\S+\s*/, "").trim();
		if (!question)
			return message.reply("🎱 Ask a question first! Example: !magic8 will I be rich?");
		const answer = ANSWERS[Math.floor(Math.random() * ANSWERS.length)];
		return message.reply(`❓ ${question}\n\n${answer}\n\n${OWNER_LINE}`);
	}
};
