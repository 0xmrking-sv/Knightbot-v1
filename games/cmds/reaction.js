"use strict";
// Reaction: reply fast after the target emoji appears, payout by speed.

const eco = require("../../knight/economy");
const gameStats = require("../../knight/gameStats");
const gameCard = require("../../knight/gameCard");

const OWNER_LINE = "ᴋɴꫝɢʜᴛʙᴏᴛᴍᴀᴅᴇ ʙʏ 0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ";
const EXPIRE_MS = 90000;
const TARGETS = ["⚡", "🔥", "💎", "🌙", "🦋", "🎯"];

function tier(ms) {
	if (ms <= 800) return { mult: 3, label: "PERFECT" };
	if (ms <= 1500) return { mult: 2, label: "GREAT" };
	if (ms <= 2500) return { mult: 1.2, label: "OK" };
	return { mult: 0, label: "TOO SLOW" };
}

function endSession(messageID) {
	try { if (global.KnightBot && global.KnightBot.onReply) global.KnightBot.onReply.delete(messageID); } catch (_) {}
}

module.exports = {
	config: {
		name: "reaction",
		aliases: ["react", "speed"],
		version: "1.1.0",
		author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
		countDown: 10,
		role: 0,
		category: "game",
		shortDescription: { en: "Speed test: reply the target emoji fast, up to 3x" },
		guide: { en: "{pn} <bet> | {pn} stats | {pn} top\nReply exactly the emoji shown as fast as you can: <800ms 3x, <1500ms 2x, <2500ms 1.2x." }
	},

	onStart: async function ({ api, event, args, usersData, message }) {
		if (await gameCard.handleInfoCommand({ api, event, usersData, message, args, game: "reaction", title: "REACTION", owner: OWNER_LINE })) return;
		const bet = Math.floor(eco.parseBet(args[0]));
		if (!Number.isFinite(bet) || bet < 100 || bet > 1000000)
			return message.reply("❌ Bet must be 100 to 1,000,000 coins.");
		const taken = await eco.takeBet(usersData, event.senderID, bet);
		if (!taken.ok)
			return message.reply(`❌ You need $${eco.compact(bet)} coins (balance $${eco.compact(taken.balance)}).`);

		const target = TARGETS[Math.floor(Math.random() * TARGETS.length)];
		const info = await message.reply(`⚡ REACTION TEST • bet $${eco.compact(bet)}\n\nReply exactly this emoji as fast as you can:\n\n${target}\n\n⏱️ Clock starts now!`);
		if (info && info.messageID)
			global.KnightBot.onReply.set(info.messageID, {
				commandName: "reaction",
				messageID: info.messageID,
				author: String(event.senderID),
				game: { bet, target, sentAt: Date.now(), createdAt: Date.now(), processing: false }
			});
		return info;
	},

	onReply: async function ({ api, event, Reply, message, usersData }) {
		const game = Reply && Reply.game;
		if (!game || game.processing) return;
		if (String(event.senderID) !== String(Reply.author)) return;
		game.processing = true;
		try {
			endSession(Reply.messageID);
			const elapsed = Date.now() - game.sentAt;
			const body = String(event.body || "").trim();
			if (Date.now() - game.createdAt > EXPIRE_MS) {
				await eco.pay(usersData, event.senderID, game.bet);
				return message.reply("⏰ Too late — bet refunded.");
			}
			if (body !== game.target) {
				await gameStats.record(usersData, event.senderID, "reaction", { bet: game.bet, payout: 0 });
				return message.reply(`❌ Wrong emoji (you sent "${body.slice(0, 8)}", target was ${game.target}). You lost $${eco.compact(game.bet)}.\n\n${OWNER_LINE}`);
			}
			const speed = tier(elapsed);
			const payout = eco.capped(Math.floor(game.bet * speed.mult));
			if (payout > 0) await eco.pay(usersData, event.senderID, payout);
			await gameStats.record(usersData, event.senderID, "reaction", { bet: game.bet, payout });
			return message.reply(
				`${speed.mult ? "⚡" : "🐢"} ${speed.label} — ${elapsed}ms\n` +
				(payout > 0 ? `💰 You won $${eco.compact(payout)} (${speed.mult}x)!` : `💀 Too slow, you lost $${eco.compact(game.bet)}.`) +
				`\n\n${OWNER_LINE}`
			);
		} finally {
			game.processing = false;
		}
	}
};
