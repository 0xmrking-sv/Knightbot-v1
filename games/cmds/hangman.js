const OWNER_LINE = "ᴋɴꫝɢʜᴛʙᴏᴛᴍᴀᴅᴇ ʙʏ 0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ";
"use strict";

// Hangman: guess the hidden word letter by letter.
//   (hangman)  -> start, reply with one letter each time
// Win: +$5k, lose: -$500.

const WORDS = [
	"knightbot", "messenger", "banana", "dragon", "cricket", "sunshine", "guitar", "mountain",
	"penguin", "rocket", "tiger", "window", "zebra", "chocolate", "diamond", "elephant",
	"firefly", "gravity", "harbor", "island", "jungle", "kitten", "ladder", "magnet",
	"needle", "ocean", "puzzle", "quartz", "rabbit", "shadow", "temple", "umbrella",
	"violet", "wizard", "yogurt", "anchor", "breeze", "cactus", "dolphin", "engine"
];
const MAX_LIVES = 7;
const WIN_REWARD = 5000;
const LOSE_PENALTY = 500;

function compact(value) {
	if (global.utils && typeof global.utils.formatCompact === "function")
		return global.utils.formatCompact(value);
	return String(Math.round(Number(value) || 0));
}

function masked(word, guessed) {
	return Array.from(word).map(ch => guessed.includes(ch) ? ch : "_").join(" ");
}

function hearts(lives) {
	return "❤️".repeat(Math.max(0, lives)) + "🖤".repeat(Math.max(0, MAX_LIVES - lives));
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

function boardText(game) {
	return `🎩 HANGMAN\n${hearts(game.lives)}\n${masked(game.word, game.guessed)}\n` +
		(game.guessed.length ? `Tried: ${game.guessed.join(" ")}\n` : "") +
		`\nReply with one letter (a-z).`;
}

module.exports = {
	config: {
		name: "hangman",
		aliases: ["hm"],
		version: "1.0.0",
		author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
		countDown: 3,
		role: 0,
		category: "game",
		shortDescription: { en: "Hangman word guessing game" },
		guide: { en: "{pn} - start a game, then reply with one letter at a time" }
	},

	onStart: async function ({ api, event, message, args, usersData }) {
		const game = {
			word: WORDS[Math.floor(Math.random() * WORDS.length)],
			guessed: [],
			lives: MAX_LIVES,
			author: String(event.senderID),
			messageID: null
		};
		const info = await message.reply(boardText(game));
		if (info && info.messageID) {
			game.messageID = info.messageID;
			global.KnightBot.onReply.set(info.messageID, {
				commandName: "hangman",
				messageID: info.messageID,
				author: game.author,
				game
			});
		}
		return info;
	},

	onReply: async function ({ api, event, Reply, message, usersData }) {
		const game = Reply && Reply.game;
		if (!game) return;
		if (String(event.senderID) !== String(game.author)) return;

		const letter = String(event.body || "").trim().toLowerCase().match(/^[a-z]$/);
		if (!letter) return message.reply("Reply with a single letter a-z.");
		const ch = letter[0];
		if (game.guessed.includes(ch))
			return message.reply(`Already guessed "${ch}".\n${masked(game.word, game.guessed)}`);

		game.guessed.push(ch);
		if (!game.word.includes(ch)) game.lives--;

		const solved = Array.from(game.word).every(c => game.guessed.includes(c));
		let text;
		let finished = false;
		if (solved) {
			finished = true;
			await pay(usersData, event.senderID, WIN_REWARD);
			await require("../../knight/gameStats").record(usersData, event.senderID, "hangman", { bet: LOSE_PENALTY, payout: WIN_REWARD });
			text = `🎉 You solved it: ${game.word}\n+$${compact(WIN_REWARD)}`;
		}
		else if (game.lives <= 0) {
			finished = true;
			await pay(usersData, event.senderID, -LOSE_PENALTY);
			await require("../../knight/gameStats").record(usersData, event.senderID, "hangman", { bet: LOSE_PENALTY, payout: 0 });
			text = `💀 Game over! The word was: ${game.word}\n-$${compact(LOSE_PENALTY)}`;
		}
		else {
			text = boardText(game);
		}

		try { if (global.KnightBot && global.KnightBot.onReply) global.KnightBot.onReply.delete(Reply.messageID); } catch (e) { /* ignore */ }
		try { await api.unsendMessage(Reply.messageID); } catch (e) { /* best effort */ }
		const info = await message.reply(text);
		if (!finished && info && info.messageID) {
			global.KnightBot.onReply.set(info.messageID, {
				commandName: "hangman",
				messageID: info.messageID,
				author: game.author,
				game
			});
		}
	}
};
