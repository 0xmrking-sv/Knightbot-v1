"use strict";
// Guess: funny gossip, mention who it is, 3 chances, 2x payout.

const eco = require("../../knight/economy");
const gameStats = require("../../knight/gameStats");
const gameCard = require("../../knight/gameCard");

const OWNER_LINE = "ᴋɴꫝɢʜᴛʙᴏᴛᴍᴀᴅᴇ ʙʏ 0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ";
const MIN_BET = 100;
const MAX_BET = 3000000;
const WIN_CHANCE = 0.2;
const MAX_CHANCES = 3;
const EXPIRE_MS = 180000;

const GOSSIPS = [
	"🚨 BREAKING: Kal raat 2 tar somoy ke jeno fridge khule puro chocolate kheye nijer upor dush ditse! 🍫😳",
	"📢 SHOCKING: Ei group er ekjon secret crush er profile pic din-e 47 bar khule dekhche! 📱👀",
	"😱 BIG NEWS: Ke jeno group call e ghumay ghumay boleche \"ami tomake bhalobashi\"! 💤💘",
	"🥴 GOSSIP ALERT: Ke jeno shower er vitore mobile niye video call diteche! 🚿📞",
	"🤣 HOT GOSSIP: Ke jeno nijer chobi nijei like kore munh kuttese! 😏🪞",
	"👻 MYSTERY: Ke jeno midnight e group e \"hi\" diye 12 ghonta kichu bole nai! 🕛🫥",
	"🍜 SCANDAL: Ke jeno biriyani er plate theke chicken churi kore onno plate e ditse! 🍗😋",
	"🎤 EXPOSED: Ke jeno \"5 minute\" bole 3 ghonta ghumay! 😴⏰",
	"💀 WILD: Ke jeno ex ke block kore abar onno number theke call diteche! 📞🙈",
	"🐸 OMG: Ke jeno chinte na peye nijer songsho reply diyeche! 🤡",
	"🎬 DRAMA: Ke jeno serial dekhte dekhte kanna diye nijer pillow bhijai felche! 😭🛋️",
	"🍕 CRIME: Ke jeno last slice pizza lukai kore rakhche! 🫣🍕",
	"🧿 CURSE: Ke jeno tomake 3 bar message koreo \"seen\" kore reply dey nai! 👀💀"
];

function pickGossip(used) {
	const pool = GOSSIPS.filter((g) => !used.includes(g));
	const from = pool.length ? pool : GOSSIPS;
	const chosen = from[Math.floor(Math.random() * from.length)];
	used.push(chosen);
	return chosen;
}

function prompt(game) {
	const target = game.gossip.match(/Bolo to ke\?|ke\?/i) ? "" : "\n👉 Bolo to ke?";
	return `🗯️ ${game.gossip}${target}\n\n🎯 Chance: ${game.chances}/${MAX_CHANCES} • Bet: $${eco.compact(game.bet)} • Win = 2x\nReply with a name (@ mention, @name, or reply to their message).`;
}

function endSession(messageID) {
	try { if (global.KnightBot && global.KnightBot.onReply) global.KnightBot.onReply.delete(messageID); } catch (_) {}
}

module.exports = {
	config: {
		name: "guess",
		aliases: ["whodunit"],
		version: "1.1.0",
		author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
		countDown: 15,
		role: 0,
		category: "game",
		shortDescription: { en: "Funny gossip: mention who it is, 3 chances, win 2x" },
		guide: { en: "{pn} <bet 100-3M> | {pn} stats | {pn} top\nThe bot tells a funny gossip, reply mentioning a group member. 3 chances, 20% per try, win pays 2x." }
	},

	onStart: async function ({ api, event, args, usersData, message }) {
		if (await gameCard.handleInfoCommand({ api, event, usersData, message, args, game: "guess", title: "GUESS", owner: OWNER_LINE })) return;
		const bet = Math.floor(eco.parseBet(args[0]));
		if (!Number.isFinite(bet) || bet < MIN_BET || bet > MAX_BET)
			return message.reply(`❌ Bet must be ${eco.compact(MIN_BET)} to ${eco.compact(MAX_BET)} coins.`);
		const taken = await eco.takeBet(usersData, event.senderID, bet);
		if (!taken.ok)
			return message.reply(`❌ You need $${eco.compact(bet)} coins (balance $${eco.compact(taken.balance)}).`);

		const game = {
			author: String(event.senderID),
			bet,
			chances: MAX_CHANCES,
			gossip: pickGossip([]),
			used: [],
			createdAt: Date.now(),
			processing: false
		};
		const info = await message.reply(`🕵️ GUESS THE GOSSIP • bet $${eco.compact(bet)}\n\n${prompt(game)}\n\n${OWNER_LINE}`);
		if (info && info.messageID)
			global.KnightBot.onReply.set(info.messageID, { commandName: "guess", messageID: info.messageID, author: game.author, game });
		return info;
	},

	onReply: async function ({ api, event, Reply, message, usersData, threadsData }) {
		const game = Reply && Reply.game;
		if (!game || game.processing) return;
		if (String(event.senderID) !== String(game.author)) return;
		game.processing = true;
		try {
			if (Date.now() - game.createdAt > EXPIRE_MS) {
				endSession(Reply.messageID);
				await eco.pay(usersData, event.senderID, game.bet);
				return message.reply("⏰ Gossip time over — bet refunded.");
			}

			// A target can be a real @mention, a typed @name, or a replied message.
			let targetID = Object.keys(event.mentions || {})[0] || null;
			let targetName = targetID ? event.mentions[targetID] : null;

			if (!targetID && event.messageReply && event.messageReply.senderID) {
				targetID = String(event.messageReply.senderID);
				targetName = event.messageReply.senderName || targetID;
			}

			if (!targetID) {
				const text = String(event.body || "").toLowerCase();
				let members = [];
				try { const thread = await threadsData.get(event.threadID); members = (thread && thread.members) || []; } catch (_) {}
				if (!members.length && api && typeof api.getThreadInfo === "function") {
					try { const info = await api.getThreadInfo(event.threadID); members = (info.userInfo || []).map((u) => ({ userID: u.id, name: u.name })); } catch (_) {}
				}
				const hits = [];
				for (const member of members) {
					const name = String(member.name || "").toLowerCase();
					if (name.length >= 2 && text.includes(name) && !hits.some((h) => String(h.id) === String(member.userID)))
						hits.push({ id: member.userID, name: member.name });
				}
				if (hits.length === 1) { targetID = String(hits[0].id); targetName = hits[0].name; }
				else if (hits.length > 1) return message.reply("👉 Ekadhik naam milechhe — @ mention koro (naam select kore).");
			}

			if (!targetID)
				return message.reply("👉 Kake guess korcho? @ mention koro (nam select kore), @name likho, ba karo message e reply diye bolo.");
			const won = Math.random() < WIN_CHANCE;

			endSession(Reply.messageID);
			try { await api.unsendMessage(Reply.messageID); } catch (_) {}

			if (won) {
				const payout = eco.capped(game.bet * 2);
				await eco.pay(usersData, event.senderID, payout);
				await gameStats.record(usersData, event.senderID, "guess", { bet: game.bet, payout });
				return message.reply(`🎉 HAHAHA! @${targetName} kei chilo! Tomar guess sotti hoye gelo!\n💰 You won $${eco.compact(payout)} (2x)!\n\n${OWNER_LINE}`);
			}

			game.chances--;
			if (game.chances <= 0) {
				await gameStats.record(usersData, event.senderID, "guess", { bet: game.bet, payout: 0 });
				return message.reply(`😹 @${targetName} ke chilo na! Gossip ta onno karo chilo...\n💀 3 chance sesh, you lost $${eco.compact(game.bet)}.\n\n${OWNER_LINE}`);
			}

			game.gossip = pickGossip(game.used);
			const info = await message.reply(`😹 Naa! @${targetName} na!\n\n${prompt(game)}`);
			if (info && info.messageID)
				global.KnightBot.onReply.set(info.messageID, { commandName: "guess", messageID: info.messageID, author: game.author, game });
			return info;
		} finally {
			game.processing = false;
		}
	}
};
