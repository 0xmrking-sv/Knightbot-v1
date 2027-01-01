"use strict";
// Vault: crack a 4-digit code with higher/lower hints before attempts run out.

const eco = require("../../knight/economy");
const gameStats = require("../../knight/gameStats");
const gameCard = require("../../knight/gameCard");

const OWNER_LINE = "ᴋɴꫝɢʜᴛʙᴏᴛᴍᴀᴅᴇ ʙʏ 0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ";
const MAX_ATTEMPTS = 6;
const MULTIPLIERS = [8, 6, 4, 3, 2, 1.5];
const EXPIRE_MS = 180000;

function makeCode() {
	const digits = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];
	const code = [];
	while (code.length < 4) code.push(digits.splice(Math.floor(Math.random() * digits.length), 1)[0]);
	return code;
}

function hints(code, guess) {
	return guess.split("").map((d, i) => {
		if (d === code[i]) return `${d}✅`;
		return `${d}${Number(d) < Number(code[i]) ? "⬆️" : "⬇️"}`;
	}).join(" ");
}

function board(game) {
	return game.tries.map((t, i) => `${i + 1}. ${t.guess}  ${t.hint}`).join("\n");
}

function prompt(game) {
	return `🔐 VAULT • bet $${eco.compact(game.bet)} • attempt ${game.tries.length + 1}/${MAX_ATTEMPTS}\n` +
		`Code: 4 unique digits 0-9\n${board(game) || "(no attempts yet)"}\n\n` +
		`Reply a 4-digit code. Next win pays ${MULTIPLIERS[game.tries.length]}x`;
}

function endSession(messageID) {
	try { if (global.KnightBot && global.KnightBot.onReply) global.KnightBot.onReply.delete(messageID); } catch (_) {}
}

module.exports = {
	config: {
		name: "vault",
		aliases: ["safe", "crack"],
		version: "1.1.0",
		author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
		countDown: 10,
		role: 0,
		category: "game",
		shortDescription: { en: "Crack the vault code: 4 digits, 6 attempts, up to 8x" },
		guide: { en: "{pn} <bet> | {pn} stats | {pn} top\nReply with 4 digits. ⬆️ digit is higher, ⬇️ lower, ✅ correct." }
	},

	onStart: async function ({ api, event, args, usersData, message }) {
		if (await gameCard.handleInfoCommand({ api, event, usersData, message, args, game: "vault", title: "VAULT", owner: OWNER_LINE })) return;
		const bet = Math.floor(eco.parseBet(args[0]));
		if (!Number.isFinite(bet) || bet < 100 || bet > 1000000)
			return message.reply("❌ Bet must be 100 to 1,000,000 coins.");
		const taken = await eco.takeBet(usersData, event.senderID, bet);
		if (!taken.ok)
			return message.reply(`❌ You need $${eco.compact(bet)} coins (balance $${eco.compact(taken.balance)}).`);

		const game = {
			author: String(event.senderID),
			bet,
			code: makeCode(),
			tries: [],
			createdAt: Date.now(),
			processing: false
		};
		const info = await message.reply(`🔐 VAULT • bet $${eco.compact(bet)}\n\n${prompt(game)}\n\n${OWNER_LINE}`);
		if (info && info.messageID)
			global.KnightBot.onReply.set(info.messageID, { commandName: "vault", messageID: info.messageID, author: game.author, game });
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
				return message.reply("⏰ Vault closed — bet refunded.");
			}

			const guess = String(event.body || "").trim();
			if (!/^\d{4}$/.test(guess))
				return message.reply("Reply exactly 4 digits, e.g. 5073.");
			if (new Set(guess).size !== 4)
				return message.reply("Each digit must be different.");

			endSession(Reply.messageID);
			try { await api.unsendMessage(Reply.messageID); } catch (_) {}

			if (guess === game.code.join("")) {
				const payout = eco.capped(game.bet * MULTIPLIERS[game.tries.length]);
				await eco.pay(usersData, event.senderID, payout);
				await gameStats.record(usersData, event.senderID, "vault", { bet: game.bet, payout });
				return message.reply(`🎉 VAULT CRACKED in ${game.tries.length + 1} attempt(s)!\nCode: ${game.code.join("")}\n💰 You won $${eco.compact(payout)}!\n\n${OWNER_LINE}`);
			}

			game.tries.push({ guess, hint: hints(game.code, guess) });

			if (game.tries.length >= MAX_ATTEMPTS) {
				await gameStats.record(usersData, event.senderID, "vault", { bet: game.bet, payout: 0 });
				return message.reply(`💥 Vault locked you out! The code was ${game.code.join("")}.\nYou lost $${eco.compact(game.bet)}.\n\n${OWNER_LINE}`);
			}

			const info = await message.reply(`${prompt(game)}`);
			if (info && info.messageID)
				global.KnightBot.onReply.set(info.messageID, { commandName: "vault", messageID: info.messageID, author: game.author, game });
			return info;
		} finally {
			game.processing = false;
		}
	}
};
