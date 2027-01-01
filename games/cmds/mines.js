"use strict";
// Mines: reveal safe tiles, cash out before a mine. Economy bet game.

const OWNER_LINE = "ᴋɴꫝɢʜᴛʙᴏᴛᴍᴀᴅᴇ ʙʏ 0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ";
const SIZE = 25;
const EDGE = 0.92;
const WIN_CAP = 5000000;
const EXPIRE_MS = 180000;

function comb(n, k) {
	if (k < 0 || k > n) return 0;
	let r = 1;
	for (let i = 0; i < k; i++) r = (r * (n - i)) / (i + 1);
	return r;
}

function multiplierOf(game) {
	const k = game.revealed.size;
	if (!k) return 1;
	return (comb(SIZE, k) / comb(SIZE - game.mineCount, k)) * EDGE;
}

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

function renderGrid(game, revealMines) {
	const rows = [];
	for (let r = 0; r < 5; r++) {
		const cells = [];
		for (let c = 0; c < 5; c++) {
			const n = r * 5 + c + 1;
			if (game.mines.has(n) && (revealMines || game.revealed.has(n))) cells.push("💣");
			else if (game.revealed.has(n)) cells.push("💎");
			else cells.push("[" + String(n).padStart(2, "0") + "]");
		}
		rows.push(cells.join(" "));
	}
	return rows.join("\n");
}

function promptText(game) {
	const mult = multiplierOf(game);
	const payout = Math.min(WIN_CAP, Math.floor(game.bet * mult));
	return `${renderGrid(game, false)}\n\n💎 Safe: ${game.revealed.size} • Multiplier: ${mult.toFixed(2)}x • Cashout: $${compact(payout)}\nReply a tile number (1-25) or "cash"`;
}

function endSession(messageID) {
	try { if (global.KnightBot && global.KnightBot.onReply) global.KnightBot.onReply.delete(messageID); } catch (_) {}
}

module.exports = {
	config: {
		name: "mines",
		aliases: ["mine"],
		version: "1.1.0",
		author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
		countDown: 10,
		role: 0,
		category: "game",
		shortDescription: { en: "Mines gambling: reveal safe tiles, cash out before a mine" },
		guide: { en: "{pn} <bet> [mines 1-10] — e.g. {pn} 1000 3. Reply a tile 1-25, or cash to collect." }
	},

	onStart: async function ({ message, event, args, usersData, api }) {
		if (await require("../../knight/gameCard").handleInfoCommand({ api, event, usersData, message, args, game: "mines", title: "MINES", owner: OWNER_LINE })) return;
		const bet = Math.floor(parseBet(args[0]));
		const mineCount = args[1] === undefined ? 3 : parseInt(args[1], 10);
		if (!Number.isFinite(bet) || bet < 100 || bet > 1000000)
			return message.reply("❌ Bet must be 100 to 1,000,000 coins.");
		if (!Number.isFinite(mineCount) || mineCount < 1 || mineCount > 10)
			return message.reply("❌ Mines must be 1 to 10.");

		const balance = await moneyOf(usersData, event.senderID);
		if (balance < bet)
			return message.reply(`❌ You need $${compact(bet)} coins (balance $${compact(balance)}).`);

		const pool = Array.from({ length: SIZE }, (_, i) => i + 1);
		for (let i = pool.length - 1; i > 0; i--) {
			const j = Math.floor(Math.random() * (i + 1));
			[pool[i], pool[j]] = [pool[j], pool[i]];
		}
		const game = {
			author: String(event.senderID),
			threadID: String(event.threadID),
			bet,
			mineCount,
			mines: new Set(pool.slice(0, mineCount)),
			revealed: new Set(),
			createdAt: Date.now(),
			processing: false
		};
		await pay(usersData, event.senderID, -bet);

		const text = `💣 MINES\nBet $${compact(bet)} • ${mineCount} mines hidden\n\n${promptText(game)}\n\n${OWNER_LINE}`;
		const info = await message.reply(text);
		if (info && info.messageID) {
			global.KnightBot.onReply.set(info.messageID, { commandName: "mines", messageID: info.messageID, author: game.author, game });
		}
		return info;
	},

	onReply: async function ({ api, event, Reply, message, usersData }) {
		const game = Reply && Reply.game;
		if (!game || game.processing) return;
		if (String(event.senderID) !== String(game.author)) return;
		game.processing = true;
		try {
			const input = String(event.body || "").trim().toLowerCase();

			if (Date.now() - game.createdAt > EXPIRE_MS) {
				endSession(Reply.messageID);
				await pay(usersData, event.senderID, game.bet);
				return message.reply(`⏰ Game expired — bet $${compact(game.bet)} refunded.`);
			}

			if (["cash", "cashout", "out", "collect"].includes(input)) {
				if (!game.revealed.size)
					return message.reply("Reveal at least one tile first.");
				const payout = Math.min(WIN_CAP, Math.floor(game.bet * multiplierOf(game)));
				endSession(Reply.messageID);
				await pay(usersData, event.senderID, payout);
				await require("../../knight/gameStats").record(usersData, event.senderID, "mines", { bet: game.bet, payout });
				return message.reply(`💰 Cashed out $${compact(payout)} coins (${game.revealed.size} safe tiles)!\n\n${renderGrid(game, true)}\n\n${OWNER_LINE}`);
			}

			const pick = parseInt(input, 10);
			if (!Number.isFinite(pick) || pick < 1 || pick > SIZE || String(pick) !== input.replace(/^0+/, ""))
				return message.reply("Reply a tile number 1-25, or \"cash\".");
			if (game.revealed.has(pick))
				return message.reply("That tile is already revealed — pick another.");

			if (game.mines.has(pick)) {
				endSession(Reply.messageID);
				await require("../../knight/gameStats").record(usersData, event.senderID, "mines", { bet: game.bet, payout: 0 });
				try { await api.unsendMessage(Reply.messageID); } catch (_) {}
				return message.reply(`💥 BOOM! You hit a mine and lost $${compact(game.bet)}.\n\n${renderGrid(game, true)}\n\n${OWNER_LINE}`);
			}

			game.revealed.add(pick);
			endSession(Reply.messageID);
			try { await api.unsendMessage(Reply.messageID); } catch (_) {}
			const info = await message.reply(`💎 Safe!\n\n${promptText(game)}`);
			if (info && info.messageID) {
				global.KnightBot.onReply.set(info.messageID, { commandName: "mines", messageID: info.messageID, author: game.author, game });
			}
			return info;
		} finally {
			game.processing = false;
		}
	}
};
