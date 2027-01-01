"use strict";
// 24 Game: make 24 from 4 numbers, wins 3x.

const eco = require("../../knight/economy");
const gameStats = require("../../knight/gameStats");
const gameCard = require("../../knight/gameCard");

const OWNER_LINE = "ᴋɴꫝɢʜᴛʙᴏᴛᴍᴀᴅᴇ ʙʏ 0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ";
const EXPIRE_MS = 240000;

// Uses each number once and hits 24 exactly with + - * / and parentheses.
function solvable(nums) {
	if (nums.length === 1) return Math.abs(nums[0] - 24) < 1e-9;
	for (let i = 0; i < nums.length; i++) {
		for (let j = 0; j < nums.length; j++) {
			if (i === j) continue;
			const rest = nums.filter((_, k) => k !== i && k !== j);
			const a = nums[i], b = nums[j];
			for (const value of [a + b, a - b, a * b, b !== 0 ? a / b : null]) {
				if (value === null) continue;
				if (solvable([...rest, value])) return true;
			}
		}
	}
	return false;
}

function makeNumbers() {
	for (let attempt = 0; attempt < 200; attempt++) {
		const nums = Array.from({ length: 4 }, () => 1 + Math.floor(Math.random() * 9));
		if (solvable(nums)) return nums;
	}
	return [6, 6, 6, 6];
}

// Tiny safe evaluator for numbers, ( ) and + - * /.
function evaluate(expr) {
	let i = 0;
	const s = String(expr).replace(/\s+/g, "");
	function number() {
		const match = s.slice(i).match(/^\d+(\.\d+)?/);
		if (!match) throw new Error("bad expression");
		i += match[0].length;
		return Number(match[0]);
	}
	function factor() {
		if (s[i] === "(") { i++; const v = sum(); if (s[i] !== ")") throw new Error("missing )"); i++; return v; }
		if (s[i] === "-") { i++; return -factor(); }
		return number();
	}
	function product() {
		let v = factor();
		while (s[i] === "*" || s[i] === "/") {
			const op = s[i++];
			const r = factor();
			if (op === "/" && r === 0) throw new Error("divide by zero");
			v = op === "*" ? v * r : v / r;
		}
		return v;
	}
	function sum() {
		let v = product();
		while (s[i] === "+" || s[i] === "-") {
			const op = s[i++];
			const r = product();
			v = op === "+" ? v + r : v - r;
		}
		return v;
	}
	const value = sum();
	if (i !== s.length) throw new Error("unexpected character");
	return value;
}

function usedNumbers(expr) {
	return (String(expr).match(/\d+(\.\d+)?/g) || []).map(Number);
}

function sameMultiset(a, b) {
	const x = [...a].sort((p, q) => p - q).join(",");
	const y = [...b].sort((p, q) => p - q).join(",");
	return x === y;
}

function endSession(messageID) {
	try { if (global.KnightBot && global.KnightBot.onReply) global.KnightBot.onReply.delete(messageID); } catch (_) {}
}

module.exports = {
	config: {
		name: "twentyfour",
		aliases: ["24", "24game", "math24"],
		version: "1.1.0",
		author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
		countDown: 10,
		role: 0,
		category: "game",
		shortDescription: { en: "24 Game: combine 4 numbers into 24 and win 3x" },
		guide: { en: "{pn} <bet> | {pn} stats | {pn} top\nYou get 4 numbers. Reply an expression like (6+6)*(4-2) using each number once = 24." }
	},

	onStart: async function ({ api, event, args, usersData, message }) {
		if (await gameCard.handleInfoCommand({ api, event, usersData, message, args, game: "twentyfour", title: "24 GAME", owner: OWNER_LINE })) return;
		const bet = Math.floor(eco.parseBet(args[0]));
		if (!Number.isFinite(bet) || bet < 100 || bet > 1000000)
			return message.reply("❌ Bet must be 100 to 1,000,000 coins.");
		const taken = await eco.takeBet(usersData, event.senderID, bet);
		if (!taken.ok)
			return message.reply(`❌ You need $${eco.compact(bet)} coins (balance $${eco.compact(taken.balance)}).`);

		const game = {
			author: String(event.senderID),
			bet,
			numbers: makeNumbers(),
			tries: 0,
			createdAt: Date.now(),
			processing: false
		};
		const info = await message.reply(
			`🔢 24 GAME • bet $${eco.compact(bet)}\nNumbers: ${game.numbers.join("  ")}\n\n` +
			`Use each number exactly once with + - * / ( ) to make 24.\nWin 3x your bet!\n\n${OWNER_LINE}`
		);
		if (info && info.messageID)
			global.KnightBot.onReply.set(info.messageID, { commandName: "twentyfour", messageID: info.messageID, author: game.author, game });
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
				return message.reply("⏰ Time is up — bet refunded.");
			}
			const expr = String(event.body || "").trim();
			if (!expr || expr.length > 80)
				return message.reply(`Reply an expression using ${game.numbers.join(", ")}.`);

			const used = usedNumbers(expr);
			if (!sameMultiset(used, game.numbers))
				return message.reply(`❌ Use each number exactly once: ${game.numbers.join(", ")}.`);

			let value;
			try { value = evaluate(expr); }
			catch (err) { return message.reply(`❌ Invalid expression: ${err.message}. Use numbers, + - * / and ( ).`); }

			if (Math.abs(value - 24) > 1e-9) {
				game.tries++;
				if (game.tries >= 3) {
					endSession(Reply.messageID);
					await gameStats.record(usersData, event.senderID, "twentyfour", { bet: game.bet, payout: 0 });
					return message.reply(`❌ ${expr} = ${Math.round(value * 100) / 100}, not 24. You lost $${eco.compact(game.bet)}.\n\n${OWNER_LINE}`);
				}
				return message.reply(`❌ ${expr} = ${Math.round(value * 100) / 100}, not 24. Try again (${game.tries}/3).`);
			}

			endSession(Reply.messageID);
			try { await api.unsendMessage(Reply.messageID); } catch (_) {}
			const payout = eco.capped(game.bet * 3);
			await eco.pay(usersData, event.senderID, payout);
			await gameStats.record(usersData, event.senderID, "twentyfour", { bet: game.bet, payout });
			return message.reply(`🎉 Correct! ${expr} = 24\n💰 You won $${eco.compact(payout)}!\n\n${OWNER_LINE}`);
		} finally {
			game.processing = false;
		}
	}
};
