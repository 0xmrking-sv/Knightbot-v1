"use strict";

// Higher or Lower: the bot shows a number, you reply higher/lower.
// Each correct guess pays $500 x streak. A wrong guess ends the round.

const OWNER_LINE = "ᴋɴꫝɢʜᴛʙᴏᴛᴍᴀᴅᴇ ʙʏ 0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ";
const MIN = 1;
const MAX = 100;
const STEP = 500;

function nextNumber(prev) {
	let n;
	do { n = MIN + Math.floor(Math.random() * (MAX - MIN + 1)); } while (n === prev);
	return n;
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
		name: "highlow",
		aliases: ["hl", "higherlower"],
		version: "1.0.0",
		author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
		countDown: 3,
		role: 0,
		category: "game",
		shortDescription: { en: "Higher or Lower - build a streak for bigger payouts" },
		guide: { en: "{pn} - start, then reply higher or lower. Each correct guess pays $500 x streak." }
	},

	onStart: async function ({ message, event, args, usersData, api }) {
		if (await require("../../knight/gameCard").handleInfoCommand({ api, event, usersData, message, args, game: "highlow", title: "HIGHER OR LOWER", owner: OWNER_LINE })) return;
		const game = { number: MIN + Math.floor(Math.random() * (MAX - MIN + 1)), streak: 0, author: String(event.senderID) };
		const text = `🔢 HIGHER OR LOWER\n\nCurrent number: ${game.number}\nIs the next one higher or lower?\nReply: higher / lower`;
		const info = await message.reply(text);
		if (info && info.messageID) {
			global.KnightBot.onReply.set(info.messageID, {
				commandName: "highlow",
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

		const guess = String(event.body || "").trim().toLowerCase();
		const higher = ["higher", "up", "h", "high", ">"].includes(guess);
		const lower = ["lower", "down", "l", "low", "<"].includes(guess);
		if (!higher && !lower) return message.reply("Reply higher or lower.");

		const next = nextNumber(game.number);
		const correct = (next > game.number && higher) || (next < game.number && lower);
		let text;
		if (correct) {
			game.streak++;
			const reward = STEP * game.streak;
			await pay(usersData, event.senderID, reward);
			await require("../../knight/gameStats").record(usersData, event.senderID, "highlow", { bet: 0, payout: reward });
			text = `✅ ${game.number} → ${next}\n🔥 Streak ${game.streak}  +$${compact(reward)}`;
			game.number = next;
		}
		else {
			text = `❌ ${game.number} → ${next}\nRound over. Streak ${game.streak}, no payout.`;
		}

		try { if (global.KnightBot && global.KnightBot.onReply) global.KnightBot.onReply.delete(Reply.messageID); } catch (e) { /* ignore */ }
		try { await api.unsendMessage(Reply.messageID); } catch (e) { /* best effort */ }
		const prompt = correct ? `\n\nCurrent number: ${game.number}\nReply higher or lower.` : "";
		const info = await message.reply(text + prompt);
		if (correct && info && info.messageID) {
			global.KnightBot.onReply.set(info.messageID, {
				commandName: "highlow",
				messageID: info.messageID,
				author: game.author,
				game
			});
		}
	}
};
