"use strict";
// Boss fight: turn-based RPG duel, win payout by remaining HP.

const eco = require("../../knight/economy");
const gameStats = require("../../knight/gameStats");
const gameCard = require("../../knight/gameCard");

const OWNER_LINE = "ᴋɴꫝɢʜᴛʙᴏᴛᴍᴀᴅᴇ ʙʏ 0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ";
const EXPIRE_MS = 240000;
const BOSSES = ["Soul Reaper", "Crimson Oni", "Cyber Warlock", "Night Hydra", "Shadow King"];

const rand = (min, max) => min + Math.floor(Math.random() * (max - min + 1));

function bar(hp, max) {
	const filled = Math.max(0, Math.round((hp / max) * 10));
	return "█".repeat(filled) + "░".repeat(10 - filled);
}

function prompt(game) {
	return `⚔️ ${game.bossName}\n` +
		`👹 Boss  ${bar(game.bossHP, game.bossMax)} ${Math.max(0, game.bossHP)}/${game.bossMax}\n` +
		`🧑 You   ${bar(game.playerHP, game.playerMax)} ${Math.max(0, game.playerHP)}/${game.playerMax}\n` +
		`Round ${game.round} • Reply: attack / defend / heal\n` +
		`Win now pays ~${(1 + Math.max(0, game.playerHP) / 100).toFixed(2)}x`;
}

function endSession(messageID) {
	try { if (global.KnightBot && global.KnightBot.onReply) global.KnightBot.onReply.delete(messageID); } catch (_) {}
}

module.exports = {
	config: {
		name: "bossfight",
		aliases: ["boss", "duel"],
		version: "1.0.0",
		author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
		countDown: 5,
		role: 0,
		category: "game",
		shortDescription: { en: "Turn-based boss duel: attack, defend or heal to survive" },
		guide: { en: "{pn} <bet> | {pn} stats | {pn} top\nEach round reply attack / defend / heal. Win payout grows with your remaining HP." }
	},

	onStart: async function ({ api, event, args, usersData, message }) {
		if (await gameCard.handleInfoCommand({ api, event, usersData, message, args, game: "bossfight", title: "BOSS FIGHT", owner: OWNER_LINE })) return;
		const bet = Math.floor(eco.parseBet(args[0]));
		if (!Number.isFinite(bet) || bet < 100 || bet > 1000000)
			return message.reply("❌ Bet must be 100 to 1,000,000 coins.");
		const taken = await eco.takeBet(usersData, event.senderID, bet);
		if (!taken.ok)
			return message.reply(`❌ You need $${eco.compact(bet)} coins (balance $${eco.compact(taken.balance)}).`);

		const bossMax = rand(110, 150);
		const game = {
			author: String(event.senderID),
			bet,
			bossName: BOSSES[rand(0, BOSSES.length - 1)],
			bossHP: bossMax,
			bossMax,
			playerHP: 100,
			playerMax: 100,
			round: 1,
			createdAt: Date.now(),
			processing: false
		};
		const info = await message.reply(`⚔️ A wild boss appeared! Bet $${eco.compact(bet)}\n\n${prompt(game)}\n\n${OWNER_LINE}`);
		if (info && info.messageID)
			global.KnightBot.onReply.set(info.messageID, { commandName: "bossfight", messageID: info.messageID, author: game.author, game });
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
				return message.reply("⏰ The boss got bored and left — bet refunded.");
			}

			const action = String(event.body || "").trim().toLowerCase();
			if (!["attack", "defend", "heal"].includes(action))
				return message.reply("Reply attack, defend or heal.");

			endSession(Reply.messageID);
			try { await api.unsendMessage(Reply.messageID); } catch (_) {}

			let log = "";
			let bossDamage = 0;

			if (action === "attack") {
				const dmg = rand(12, 26);
				game.bossHP -= dmg;
				bossDamage = rand(10, 22);
				log = `🗡️ You hit the boss for ${dmg}!`;
			} else if (action === "defend") {
				const counter = rand(3, 8);
				game.bossHP -= counter;
				bossDamage = Math.round(rand(10, 22) * 0.35);
				log = `🛡️ You blocked! Boss took ${counter} counter damage.`;
			} else {
				const healed = rand(15, 30);
				game.playerHP = Math.min(game.playerMax, game.playerHP + healed);
				bossDamage = rand(12, 24);
				log = `💊 You healed ${healed} HP, but the boss struck while you did.`;
			}

			game.playerHP -= bossDamage;
			log += `\n👹 Boss hits you for ${bossDamage}.`;
			game.round++;

			if (game.bossHP <= 0) {
				const payout = eco.capped(Math.floor(game.bet * (1 + Math.max(0, game.playerHP) / 100)));
				await eco.pay(usersData, event.senderID, payout);
				await gameStats.record(usersData, event.senderID, "bossfight", { bet: game.bet, payout });
				return message.reply(`🏆 VICTORY! ${game.bossName} falls!\n${log}\n💰 You won $${eco.compact(payout)} (HP ${Math.max(0, game.playerHP)})\n\n${OWNER_LINE}`);
			}

			if (game.playerHP <= 0) {
				await gameStats.record(usersData, event.senderID, "bossfight", { bet: game.bet, payout: 0 });
				return message.reply(`💀 You were defeated by ${game.bossName}!\n${log}\nYou lost $${eco.compact(game.bet)}.\n\n${OWNER_LINE}`);
			}

			const info = await message.reply(`${log}\n\n${prompt(game)}`);
			if (info && info.messageID)
				global.KnightBot.onReply.set(info.messageID, { commandName: "bossfight", messageID: info.messageID, author: game.author, game });
			return info;
		} finally {
			game.processing = false;
		}
	}
};
