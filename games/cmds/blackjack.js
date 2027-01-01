"use strict";
// Blackjack: hit, stand, double. Dealer draws to 17, natural 21 pays 1.5x.

const eco = require("../../knight/economy");
const gameStats = require("../../knight/gameStats");
const gameCard = require("../../knight/gameCard");

const OWNER_LINE = "ᴋɴꫝɢʜᴛʙᴏᴛᴍᴀᴅᴇ ʙʏ 0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ";
const EXPIRE_MS = 180000;
const SUITS = ["♠", "♥", "♦", "♣"];
const RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];

function freshDeck() {
	const deck = [];
	for (const suit of SUITS) for (const rank of RANKS) deck.push({ rank, suit });
	for (let i = deck.length - 1; i > 0; i--) {
		const j = Math.floor(Math.random() * (i + 1));
		[deck[i], deck[j]] = [deck[j], deck[i]];
	}
	return deck;
}

let deckFactory = freshDeck;
function draw(game, count = 1) {
	const cards = [];
	for (let i = 0; i < count; i++) cards.push(game.deck.pop() || { rank: "A", suit: "♠" });
	return cards;
}

function cardText(card) {
	return `${card.rank}${card.suit}`;
}

function handValue(cards) {
	let total = 0;
	let aces = 0;
	for (const card of cards) {
		if (card.rank === "A") { aces++; total += 11; }
		else if (["J", "Q", "K"].includes(card.rank)) total += 10;
		else total += Number(card.rank);
	}
	while (total > 21 && aces > 0) { total -= 10; aces--; }
	return total;
}

function isNatural(cards) {
	return cards.length === 2 && handValue(cards) === 21;
}

function handText(cards, hideSecond) {
	return cards.map((c, i) => (hideSecond && i === 1 ? "🂠" : cardText(c))).join(" ");
}

function table(game, hideDealer = true) {
	return `🃏 BLACKJACK • bet $${eco.compact(game.bet)}\n\n` +
		`👤 You:    ${handText(game.player, false)} = ${handValue(game.player)}\n` +
		`🤖 Dealer: ${handText(game.dealer, hideDealer)}${hideDealer ? "" : " = " + handValue(game.dealer)}\n`;
}

function prompt(game) {
	return table(game) + `\nReply: hit / stand / double`;
}

function endSession(messageID) {
	try { if (global.KnightBot && global.KnightBot.onReply) global.KnightBot.onReply.delete(messageID); } catch (_) {}
}

async function settle(game, usersData, event, message, reason) {
	const player = handValue(game.player);
	const dealer = handValue(game.dealer);
	const playerNatural = isNatural(game.player);
	const dealerNatural = isNatural(game.dealer);
	let payout = 0;
	let result;

	if (player > 21) result = `💥 Bust! You went over 21. Lost $${eco.compact(game.bet)}.`;
	else if (playerNatural && dealerNatural) { payout = game.bet; result = "🤝 Both blackjack — push, bet returned."; }
	else if (playerNatural) { payout = eco.capped(Math.floor(game.stake * 2.5)); result = `🎉 BLACKJACK! You won $${eco.compact(payout)} (1.5x profit)!`; }
	else if (dealerNatural) result = `💀 Dealer blackjack! Lost $${eco.compact(game.stake)}.`;
	else if (dealer > 21) { payout = game.stake * 2; result = `🎉 Dealer bust! You won $${eco.compact(payout)}!`; }
	else if (player > dealer) { payout = game.stake * 2; result = `🎉 You win ${player} vs ${dealer}! $${eco.compact(payout)}!`; }
	else if (player === dealer) { payout = game.stake; result = `🤝 Push (${player}) — bet returned.`; }
	else result = `💀 Dealer wins ${dealer} vs ${player}. Lost $${eco.compact(game.stake)}.`;

	if (payout > 0) await eco.pay(usersData, event.senderID, eco.capped(payout));
	await gameStats.record(usersData, event.senderID, "blackjack", { bet: game.stake, payout: eco.capped(payout) });
	const net = eco.capped(payout) - game.stake;
	return message.reply(`${table(game, false)}\n${result}\n💰 Net: ${net >= 0 ? "+" : ""}$${eco.compact(net)}\n\n${OWNER_LINE}`);
}

module.exports = {
	config: {
		name: "blackjack",
		aliases: ["bj", "21"],
		version: "1.1.0",
		author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
		countDown: 10,
		role: 0,
		category: "game",
		shortDescription: { en: "Real blackjack vs dealer: hit, stand, double, natural 21" },
		guide: { en: "{pn} <bet> | {pn} stats | {pn} top\nReply hit / stand / double. Natural blackjack pays 1.5x." }
	},

	onStart: async function ({ api, event, args, usersData, message }) {
		if (await gameCard.handleInfoCommand({ api, event, usersData, message, args, game: "blackjack", title: "BLACKJACK", owner: OWNER_LINE })) return;
		const bet = Math.floor(eco.parseBet(args[0]));
		if (!Number.isFinite(bet) || bet < 100 || bet > 1000000)
			return message.reply("❌ Bet must be 100 to 1,000,000 coins.");
		const taken = await eco.takeBet(usersData, event.senderID, bet);
		if (!taken.ok)
			return message.reply(`❌ You need $${eco.compact(bet)} coins (balance $${eco.compact(taken.balance)}).`);

		const game = {
			author: String(event.senderID),
			bet,
			stake: bet,
			deck: deckFactory(),
			player: [],
			dealer: [],
			decided: false,
			createdAt: Date.now(),
			processing: false
		};
		game.player.push(...draw(game, 2));
		game.dealer.push(...draw(game, 2));

		if (isNatural(game.player) || isNatural(game.dealer)) {
			game.decided = true;
			return settle(game, usersData, event, message, "natural");
		}

		const info = await message.reply(`${prompt(game)}\n\n${OWNER_LINE}`);
		if (info && info.messageID)
			global.KnightBot.onReply.set(info.messageID, { commandName: "blackjack", messageID: info.messageID, author: game.author, game });
		return info;
	},

	onReply: async function ({ api, event, Reply, message, usersData }) {
		const game = Reply && Reply.game;
		if (!game || game.processing || game.decided) return;
		if (String(event.senderID) !== String(game.author)) return;
		game.processing = true;
		try {
			if (Date.now() - game.createdAt > EXPIRE_MS) {
				endSession(Reply.messageID);
				await eco.pay(usersData, event.senderID, game.stake);
				return message.reply("⏰ Table closed — bet refunded.");
			}
			const action = String(event.body || "").trim().toLowerCase();
			const hit = ["hit", "h", "1"].includes(action);
			const stand = ["stand", "s", "stay", "2"].includes(action);
			const double = ["double", "d", "dd", "3"].includes(action);
			if (!hit && !stand && !double)
				return message.reply("Reply hit, stand or double.");

			endSession(Reply.messageID);
			try { await api.unsendMessage(Reply.messageID); } catch (_) {}

			if (double) {
				if (game.player.length !== 2)
					return message.reply("Double is only allowed on your first decision.");
				const extra = await eco.takeBet(usersData, event.senderID, game.bet);
				if (!extra.ok)
					return message.reply(`❌ Double needs $${eco.compact(game.bet)} more (balance $${eco.compact(extra.balance)}).`);
				game.stake = game.bet * 2;
				game.player.push(...draw(game, 1));
				if (handValue(game.player) <= 21) {
					while (handValue(game.dealer) < 17) game.dealer.push(...draw(game, 1));
				}
				game.decided = true;
				return settle(game, usersData, event, message, "double");
			}

			if (hit) {
				game.player.push(...draw(game, 1));
				if (handValue(game.player) > 21) {
					game.decided = true;
					return settle(game, usersData, event, message, "bust");
				}
			}

			if (stand || handValue(game.player) === 21) {
				while (handValue(game.dealer) < 17) game.dealer.push(...draw(game, 1));
				game.decided = true;
				return settle(game, usersData, event, message, "stand");
			}

			const info = await message.reply(`${hit ? "🃏 Hit!" : ""}\n\n${prompt(game)}`);
			if (info && info.messageID)
				global.KnightBot.onReply.set(info.messageID, { commandName: "blackjack", messageID: info.messageID, author: game.author, game });
			return info;
		} finally {
			game.processing = false;
		}
	},

	_setDeckFactoryForTest(fn) { deckFactory = typeof fn === "function" ? fn : freshDeck; }
};
