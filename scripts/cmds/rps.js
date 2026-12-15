"use strict";

// Rock Paper Scissors vs the bot, with a bet.
//   (rps <rock|paper|scissors> [bet])
// Win: +bet, tie: nothing, lose: -bet. Default bet $1k, max $1M.

const CHOICES = ["rock", "paper", "scissors"];
const EMOJI = { rock: "🪨", paper: "📄", scissors: "✂️" };
const DEFAULT_BET = 1000;
const MAX_BET = 1000000;

function beats(a, b) {
	return (a === "rock" && b === "scissors") || (a === "paper" && b === "rock") || (a === "scissors" && b === "paper");
}

function compact(value) {
	if (global.utils && typeof global.utils.formatCompact === "function")
		return global.utils.formatCompact(value);
	return String(Math.round(Number(value) || 0));
}

async function moneyOf(usersData, id) {
	try {
		const user = await usersData.get(id);
		return Math.max(0, Math.floor(Number(user && user.money) || 0));
	}
	catch (e) { return 0; }
}

async function pay(usersData, id, delta) {
	try {
		if (typeof usersData.addMoney === "function") return await usersData.addMoney(id, delta);
	}
	catch (e) { /* fall through to set */ }
	const balance = await moneyOf(usersData, id);
	await usersData.set(id, { money: Math.max(0, balance + delta) });
}

module.exports = {
	config: {
		name: "rps",
		aliases: ["rockpaperscissors"],
		version: "1.0.0",
		author: "0x_mrking_tanin-islam",
		countDown: 3,
		role: 0,
		category: "game",
		shortDescription: { en: "Rock Paper Scissors vs the bot with a bet" },
		guide: { en: "{pn} <rock|paper|scissors> [bet]\nDefault bet $1k, max $1M." }
	},

	onStart: async function ({ api, event, args, message, usersData }) {
		const { threadID, messageID } = event;
		const reply = text => (message && typeof message.reply === "function")
			? message.reply(text)
			: api.sendMessage(text, threadID, messageID);

		const choice = String(args[0] || "").toLowerCase();
		if (!CHOICES.includes(choice))
			return reply(`🎮 Usage: (rps rock|paper|scissors [bet])\nExample: (rps paper 5k)`);

		let bet = DEFAULT_BET;
		if (args[1]) {
			const parsed = global.utils && typeof global.utils.parseMoney === "function"
				? global.utils.parseMoney(args[1])
				: Number(args[1]);
			if (!Number.isFinite(parsed) || parsed < 100)
				return reply("❌ Invalid bet. Minimum $100.");
			bet = Math.min(MAX_BET, Math.floor(parsed));
		}

		const balance = await moneyOf(usersData, event.senderID);
		if (balance < bet)
			return reply(`❌ You need $${compact(bet)} to bet. Your balance: $${compact(balance)}`);

		const bot = CHOICES[Math.floor(Math.random() * CHOICES.length)];
		let text = `🪨📄✂️\nYou: ${EMOJI[choice]} ${choice}\nBot: ${EMOJI[bot]} ${bot}\n`;
		if (choice === bot) {
			text += "🤝 Tie! Nothing lost.";
		}
		else if (beats(choice, bot)) {
			await pay(usersData, event.senderID, bet);
			text += `🎉 You win! +$${compact(bet)}`;
		}
		else {
			await pay(usersData, event.senderID, -bet);
			text += `😢 You lose! -$${compact(bet)}`;
		}
		return reply(text);
	}
};
