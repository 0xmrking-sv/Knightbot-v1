"use strict";
// Emoji riddle: guess the movie / thing from emojis, win 2.5x.

const eco = require("../../knight/economy");
const gameStats = require("../../knight/gameStats");
const gameCard = require("../../knight/gameCard");

const OWNER_LINE = "ᴋɴꫝɢʜᴛʙᴏᴛᴍᴀᴅᴇ ʙʏ 0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ";
const EXPIRE_MS = 120000;

const RIDDLES = [
	{ q: "🦁  👑", a: ["lion king"], hint: "Disney movie" },
	{ q: "🕷️  👨", a: ["spiderman", "spider man"], hint: "Superhero" },
	{ q: "❄️  👸", a: ["frozen", "elsa"], hint: "Let it go" },
	{ q: "🐟  🔍", a: ["finding nemo", "nemo"], hint: "Just keep swimming" },
	{ q: "🦇  👤", a: ["batman", "bat man"], hint: "Gotham hero" },
	{ q: "☂️  🎩", a: ["mary poppins"], hint: "Practically perfect" },
	{ q: "🚢  🧊", a: ["titanic"], hint: "Iceberg ahead" },
	{ q: "🐻  🍯", a: ["winnie the pooh", "winnie", "pooh"], hint: "Honey lover" },
	{ q: "👦  ⚡  🪄", a: ["harry potter"], hint: "The boy who lived" },
	{ q: "🐀  👨‍🍳", a: ["ratatouille"], hint: "Anyone can cook" },
	{ q: "🍜  🐼  🥋", a: ["kung fu panda"], hint: "Skadoosh" },
	{ q: "🧛  🌕  🐺", a: ["twilight"], hint: "Vampires vs wolves" },
	{ q: "🤖  🚗", a: ["transformers"], hint: "Robots in disguise" },
	{ q: "🦈  🌊", a: ["jaws"], hint: "You're gonna need a bigger boat" },
	{ q: "👽  🛸", a: ["alien", "et"], hint: "Extraterrestrial" }
];

function normalize(text) {
	return String(text || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function endSession(messageID) {
	try { if (global.KnightBot && global.KnightBot.onReply) global.KnightBot.onReply.delete(messageID); } catch (_) {}
}

module.exports = {
	config: {
		name: "emoji",
		aliases: ["emojiriddle", "emojiquiz"],
		version: "1.0.0",
		author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
		countDown: 5,
		role: 0,
		category: "game",
		shortDescription: { en: "Emoji riddle: guess the movie, win 2.5x" },
		guide: { en: "{pn} <bet> | {pn} stats | {pn} top\nGuess the movie from emojis. 3 tries, win 2.5x." }
	},

	onStart: async function ({ api, event, args, usersData, message }) {
		if (await gameCard.handleInfoCommand({ api, event, usersData, message, args, game: "emoji", title: "EMOJI RIDDLE", owner: OWNER_LINE })) return;
		const bet = Math.floor(eco.parseBet(args[0]));
		if (!Number.isFinite(bet) || bet < 100 || bet > 1000000)
			return message.reply("❌ Bet must be 100 to 1,000,000 coins.");
		const taken = await eco.takeBet(usersData, event.senderID, bet);
		if (!taken.ok)
			return message.reply(`❌ You need $${eco.compact(bet)} coins (balance $${eco.compact(taken.balance)}).`);

		const riddle = RIDDLES[Math.floor(Math.random() * RIDDLES.length)];
		const game = { author: String(event.senderID), bet, riddle, tries: 3, createdAt: Date.now(), processing: false };
		const info = await message.reply(
			`🎭 EMOJI RIDDLE • bet $${eco.compact(bet)}\n\n${riddle.q}\n\n` +
			`💡 Hint: ${riddle.hint}\nReply your answer. 3 tries, win 2.5x!\n\n${OWNER_LINE}`
		);
		if (info && info.messageID)
			global.KnightBot.onReply.set(info.messageID, { commandName: "emoji", messageID: info.messageID, author: game.author, game });
		return info;
	},

	onReply: async function ({ api, event, Reply, message, usersData }) {
		const game = Reply && Reply.game;
		if (!game || game.processing) return;
		if (String(event.senderID) !== String(game.author)) return;
		game.processing = true;
		try {
			if (Date.now() - game.createdAt > EXPIRE_MS) {
				endSession(Reply.messageID);
				await eco.pay(usersData, event.senderID, game.bet);
				return message.reply("⏰ Time over — bet refunded.");
			}
			const guess = normalize(event.body);
			if (!guess) return;

			endSession(Reply.messageID);
			const correct = game.riddle.a.some((ans) => normalize(ans) === guess);
			try { await api.unsendMessage(Reply.messageID); } catch (_) {}

			if (correct) {
				const payout = eco.capped(Math.floor(game.bet * 2.5));
				await eco.pay(usersData, event.senderID, payout);
				await gameStats.record(usersData, event.senderID, "emoji", { bet: game.bet, payout });
				return message.reply(`🎉 Correct! ${game.riddle.q} = ${game.riddle.a[0]}\n💰 You won $${eco.compact(payout)} (2.5x)!\n\n${OWNER_LINE}`);
			}

			game.tries--;
			if (game.tries <= 0) {
				await gameStats.record(usersData, event.senderID, "emoji", { bet: game.bet, payout: 0 });
				return message.reply(`💀 No tries left! The answer was: ${game.riddle.a[0]}\nYou lost $${eco.compact(game.bet)}.\n\n${OWNER_LINE}`);
			}
			const info = await message.reply(`❌ Wrong! ${game.tries} try left.\nHint: ${game.riddle.hint}\n${game.riddle.q}`);
			if (info && info.messageID)
				global.KnightBot.onReply.set(info.messageID, { commandName: "emoji", messageID: info.messageID, author: game.author, game });
			return info;
		} finally {
			game.processing = false;
		}
	}
};
