"use strict";
// Memory (Simon): repeat the growing sequence, cash out any level. Economy bet game.

const OWNER_LINE = "ᴋɴꫝɢʜᴛʙᴏᴛᴍᴀᴅᴇ ʙʏ 0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ";
const SYMBOLS = ["🔴", "🔵", "🟢", "🟡", "🟣", "🟠"];
const EXPIRE_MS = 180000;
const MAX_LEVEL = 10;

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

function newSequence(level) {
	const len = 4 + level;
	return Array.from({ length: len }, () => 1 + Math.floor(Math.random() * 6));
}

function multiplierFor(completedLevel) {
	return 1.4 + (completedLevel - 1) * 0.3;
}

function promptText(game) {
	const shown = game.seq.map((d) => SYMBOLS[d - 1]).join(" ");
	const cashLine = game.completed >= 1
		? `\nReply "cash" to collect $${compact(Math.floor(game.bet * multiplierFor(game.completed)))} (${multiplierFor(game.completed).toFixed(1)}x)`
		: "";
	return `🧠 LEVEL ${game.level} — remember this:\n\n${shown}\n\nReply the digits in order (e.g. ${game.seq.join("")})${cashLine}`;
}

function endSession(messageID) {
	try { if (global.KnightBot && global.KnightBot.onReply) global.KnightBot.onReply.delete(messageID); } catch (_) {}
}

module.exports = {
	config: {
		name: "memory",
		aliases: ["simon", "memo"],
		version: "1.0.0",
		author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
		countDown: 5,
		role: 0,
		category: "game",
		shortDescription: { en: "Simon memory: repeat the growing sequence, cash out anytime after level 1" },
		guide: { en: "{pn} <bet> — memorize the emojis (1🔴 2🔵 3🟢 4🟡 5🟣 6🟠), reply the digit sequence. Each level pays more." }
	},

	onStart: async function ({ message, event, args, usersData, api }) {
		if (await require("../../knight/gameCard").handleInfoCommand({ api, event, usersData, message, args, game: "memory", title: "MEMORY", owner: OWNER_LINE })) return;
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
			level: 1,
			completed: 0,
			seq: newSequence(1),
			createdAt: Date.now(),
			processing: false
		};
		await pay(usersData, event.senderID, -bet);

		const info = await message.reply(`🧠 MEMORY BET $${compact(bet)}\nLegend: 1🔴 2🔵 3🟢 4🟡 5🟣 6🟠\n\n${promptText(game)}\n\n${OWNER_LINE}`);
		if (info && info.messageID) {
			global.KnightBot.onReply.set(info.messageID, { commandName: "memory", messageID: info.messageID, author: game.author, game });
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

			const raw = String(event.body || "").trim().toLowerCase();
			if (["cash", "cashout", "out", "collect"].includes(raw)) {
				if (game.completed < 1)
					return message.reply("Complete level 1 first, then you can cash out.");
				const payout = Math.min(5000000, Math.floor(game.bet * multiplierFor(game.completed)));
				endSession(Reply.messageID);
				await pay(usersData, event.senderID, payout);
				await require("../../knight/gameStats").record(usersData, event.senderID, "memory", { bet: game.bet, payout });
				return message.reply(`💰 Cashed out $${compact(payout)} coins at level ${game.completed} (${multiplierFor(game.completed).toFixed(1)}x)!\n\n${OWNER_LINE}`);
			}

			const digits = raw.replace(/[^1-6]/g, "");
			if (!digits)
				return message.reply("Reply the digit sequence (1-6) or \"cash\".");
			if (digits.length !== game.seq.length)
				return message.reply(`That was ${digits.length} digits — the sequence has ${game.seq.length}. Try again.`);

			const correct = digits === game.seq.join("");
			endSession(Reply.messageID);
			try { await api.unsendMessage(Reply.messageID); } catch (_) {}

			if (!correct) {
				await require("../../knight/gameStats").record(usersData, event.senderID, "memory", { bet: game.bet, payout: 0 });
				return message.reply(`❌ Wrong! Correct was: ${game.seq.map((d) => SYMBOLS[d - 1]).join(" ")} (${game.seq.join("")})\nYou lost $${compact(game.bet)}.\n\n${OWNER_LINE}`);
			}

			game.completed = game.level;
			if (game.level >= MAX_LEVEL) {
				const payout = Math.min(5000000, Math.floor(game.bet * multiplierFor(MAX_LEVEL)));
				await pay(usersData, event.senderID, payout);
				await require("../../knight/gameStats").record(usersData, event.senderID, "memory", { bet: game.bet, payout });
				return message.reply(`🏆 PERFECT MEMORY! Level ${MAX_LEVEL} complete!\n🎉 You won $${compact(payout)} coins (${multiplierFor(MAX_LEVEL).toFixed(1)}x)!\n\n${OWNER_LINE}`);
			}

			game.level++;
			game.seq = newSequence(game.level);
			const info = await message.reply(`✅ Level ${game.completed} complete!\n\n${promptText(game)}`);
			if (info && info.messageID) {
				global.KnightBot.onReply.set(info.messageID, { commandName: "memory", messageID: info.messageID, author: game.author, game });
			}
			return info;
		} finally {
			game.processing = false;
		}
	}
};
