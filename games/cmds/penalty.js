"use strict";
// Penalty shootout: best of 5 kicks vs the keeper. Economy bet game.

const OWNER_LINE = "ᴋɴꫝɢʜᴛʙᴏᴛᴍᴀᴅᴇ ʙʏ 0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ";
const DIRS = ["L", "C", "R"];
const EXPIRE_MS = 180000;

function compact(v) {
	if (global.utils && typeof global.utils.formatCompact === "function") return global.utils.formatCompact(v);
	return String(Math.round(Number(v) || 0));
}

function parseBet(v) {
	if (global.utils && typeof global.utils.parseMoney === "function") return global.utils.parseMoney(v);
	return parseInt(String(v), 10);
}

async function moneyOf(usersData, id) {
	try {
		const u = await usersData.get(id);
		return Math.max(0, Math.floor(Number(u && u.money) || 0));
	} catch (_) { return 0; }
}

async function pay(usersData, id, delta) {
	try {
		if (typeof usersData.addMoney === "function") return await usersData.addMoney(id, delta);
	} catch (_) {}
	const bal = await moneyOf(usersData, id);
	await usersData.set(id, { money: Math.max(0, bal + delta) });
}

function board(game) {
	return game.history.length ? game.history.join(" ") : "(no kicks yet)";
}

function promptText(game) {
	return `⚽ PENALTY SHOOTOUT\nScoreboard: ${board(game)} • Goals: ${game.goals}/5\n\nKick ${game.history.length + 1}/5 — reply L, C or R (or 1/2/3)`;
}

function parseDir(input) {
	const s = String(input || "").trim().toLowerCase();
	if (["l", "left", "1"].includes(s)) return 0;
	if (["c", "center", "centre", "2"].includes(s)) return 1;
	if (["r", "right", "3"].includes(s)) return 2;
	return -1;
}

function endSession(messageID) {
	try { if (global.KnightBot && global.KnightBot.onReply) global.KnightBot.onReply.delete(messageID); } catch (_) {}
}

module.exports = {
	config: {
		name: "penalty",
		aliases: ["shootout"],
		version: "1.0.0",
		author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
		countDown: 5,
		role: 0,
		category: "game",
		shortDescription: { en: "Penalty shootout: outsmart the keeper in best of 5" },
		guide: { en: "{pn} <bet> — then reply L/C/R each round. 3+ goals pays 1.5x, 2 goals pays 0.4x." }
	},

	onStart: async function ({ message, event, args, usersData, api }) {
		if (await require("../../knight/gameCard").handleInfoCommand({ api, event, usersData, message, args, game: "penalty", title: "PENALTY SHOOTOUT", owner: OWNER_LINE })) return;
		const bet = Math.floor(parseBet(args[0]));
		if (!Number.isFinite(bet) || bet < 100 || bet > 1000000)
			return message.reply("❌ Bet must be 100 to 1,000,000 coins.");
		const balance = await moneyOf(usersData, event.senderID);
		if (balance < bet)
			return message.reply(`❌ You need $${compact(bet)} coins (balance $${compact(balance)}).`);

		const game = {
			author: String(event.senderID),
			threadID: String(event.threadID),
			bet,
			goals: 0,
			history: [],
			createdAt: Date.now(),
			processing: false
		};
		await pay(usersData, event.senderID, -bet);

		const info = await message.reply(`⚽ Bet $${compact(bet)} placed!\n\n${promptText(game)}\n\n${OWNER_LINE}`);
		if (info && info.messageID) {
			global.KnightBot.onReply.set(info.messageID, { commandName: "penalty", messageID: info.messageID, author: game.author, game });
		}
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
				await pay(usersData, event.senderID, game.bet);
				return message.reply(`⏰ Game expired — bet $${compact(game.bet)} refunded.`);
			}

			const dir = parseDir(event.body);
			if (dir < 0)
				return message.reply("Reply L, C or R (or 1/2/3) to shoot.");

			const keeper = Math.floor(Math.random() * 3);
			const scored = dir !== keeper;
			if (scored) game.goals++;
			game.history.push(scored ? "⚽" : "🧤");

			endSession(Reply.messageID);
			try { await api.unsendMessage(Reply.messageID); } catch (_) {}

			if (game.history.length < 5) {
				const info = await message.reply(`${scored ? "⚽ GOAL!" : "🧤 Saved!"} Keeper went ${DIRS[keeper]}.\n\n${promptText(game)}`);
				if (info && info.messageID) {
					global.KnightBot.onReply.set(info.messageID, { commandName: "penalty", messageID: info.messageID, author: game.author, game });
				}
				return info;
			}

			const payout = game.goals >= 3 ? Math.min(5000000, Math.floor(game.bet * 1.5)) : game.goals === 2 ? Math.floor(game.bet * 0.4) : 0;
			if (payout > 0) await pay(usersData, event.senderID, payout);
			await require("../../knight/gameStats").record(usersData, event.senderID, "penalty", { bet: game.bet, payout });
			return message.reply(
				`🏁 FULL TIME — ${game.goals} goals\n${board(game)}\n\n` +
				(payout > 0
					? `🎉 You won $${compact(payout)} coins!`
					: `💀 No payout. You lost $${compact(game.bet)}.` ) +
				`\n\n${OWNER_LINE}`
			);
		} finally {
			game.processing = false;
		}
	}
};
