"use strict";
// Giftbox: open up to 3 of 6 boxes (1x 2x 3x 0 0 10x), take or risk another.

const { Readable } = require("stream");
const eco = require("../../knight/economy");
const gameStats = require("../../knight/gameStats");
const gameCard = require("../../knight/gameCard");

const OWNER_LINE = "ᴋɴꫝɢʜᴛʙᴏᴛᴍᴀᴅᴇ ʙʏ 0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ";
const PRIZES = [1, 2, 3, 0, 0, 10];
const MAX_OPENS = 3;
const MIN_BET = 100;
const MAX_BET = 10000000;
const MAX_PAYOUT = 100000000;
const EXPIRE_MS = 180000;
const W = 620;
const H = 420;

let canvasLib;
let fontsReady = false;
function getCanvas() {
	if (canvasLib !== undefined) return canvasLib;
	try { canvasLib = require("canvas"); } catch (_) { canvasLib = null; }
	return canvasLib;
}

function registerFonts(Canvas) {
	if (fontsReady) return;
	fontsReady = true;
	const path = require("path");
	const fs = require("fs");
	const dir = path.join(__dirname, "..", "..", "scripts", "cmds", "assets", "font");
	for (const file of ["BeVietnamPro-Bold.ttf", "BeVietnamPro-SemiBold.ttf", "HindSiliguri-Regular.ttf"]) {
		try {
			const full = path.join(dir, file);
			if (!fs.existsSync(full)) continue;
			const family = file.replace(".ttf", "");
			if (typeof Canvas.registerFont === "function") Canvas.registerFont(full, { family });
			else if (Canvas.GlobalFonts && Canvas.GlobalFonts.registerFromPath) Canvas.GlobalFonts.registerFromPath(full, family);
		} catch (_) {}
	}
}

function roundRect(ctx, x, y, w, h, r) {
	const rr = Math.min(r, w / 2, h / 2);
	ctx.beginPath();
	ctx.moveTo(x + rr, y);
	ctx.arcTo(x + w, y, x + w, y + h, rr);
	ctx.arcTo(x + w, y + h, x, y + h, rr);
	ctx.arcTo(x, y + h, x, y, rr);
	ctx.arcTo(x, y, x + w, y, rr);
	ctx.closePath();
}

function renderBoard(game) {
	const Canvas = getCanvas();
	if (!Canvas || typeof Canvas.createCanvas !== "function") return null;
	registerFonts(Canvas);
	const canvas = Canvas.createCanvas(W, H);
	const ctx = canvas.getContext("2d");
	const font = (size, weight = "600", family = "BeVietnamPro-SemiBold") => `${weight} ${size}px "${family}", "HindSiliguri", Arial, sans-serif`;

	const bg = ctx.createLinearGradient(0, 0, W, H);
	bg.addColorStop(0, "#0c0312");
	bg.addColorStop(0.55, "#160826");
	bg.addColorStop(1, "#1d0a33");
	ctx.fillStyle = bg;
	ctx.fillRect(0, 0, W, H);
	const glow = ctx.createRadialGradient(W * 0.2, H * 0.1, 20, W * 0.2, H * 0.1, W * 0.8);
	glow.addColorStop(0, "rgba(168,85,247,0.35)");
	glow.addColorStop(1, "rgba(168,85,247,0)");
	ctx.fillStyle = glow;
	ctx.fillRect(0, 0, W, H);

	roundRect(ctx, 12, 12, W - 24, H - 24, 22);
	ctx.strokeStyle = "rgba(168,85,247,0.55)";
	ctx.lineWidth = 2.5;
	ctx.stroke();

	ctx.textAlign = "center";
	ctx.font = font(30, "700", "BeVietnamPro-Bold");
	ctx.fillStyle = "#f3e8ff";
	ctx.fillText("GIFT BOX", W / 2, 54);
	ctx.font = font(15, "600");
	ctx.fillStyle = "#c4b5fd";
	ctx.fillText(`BET $${eco.compact(game.bet)}  •  OPENS ${game.opened.length}/${MAX_OPENS}  •  LAST x${game.lastMult}`, W / 2, 80);

	const bw = 164, bh = 118, gap = 18;
	const startX = (W - (3 * bw + 2 * gap)) / 2;
	const startY = 108;
	for (let i = 0; i < 6; i++) {
		const n = i + 1;
		const col = i % 3;
		const row = Math.floor(i / 3);
		const x = startX + col * (bw + gap);
		const y = startY + row * (bh + gap);
		const isOpen = game.opened.includes(n);
		const value = game.values[n];

		roundRect(ctx, x, y, bw, bh, 14);
		if (isOpen) {
			ctx.fillStyle = value === 0 ? "rgba(248,113,113,0.14)" : value === 10 ? "rgba(251,191,36,0.18)" : "rgba(52,211,153,0.12)";
			ctx.fill();
			ctx.strokeStyle = value === 0 ? "rgba(248,113,113,0.65)" : value === 10 ? "rgba(251,191,36,0.8)" : "rgba(168,85,247,0.55)";
		} else {
			ctx.fillStyle = "rgba(255,255,255,0.05)";
			ctx.fill();
			ctx.strokeStyle = "rgba(168,85,247,0.35)";
		}
		ctx.lineWidth = 2;
		ctx.stroke();

		if (isOpen) {
			ctx.font = font(40, "700", "BeVietnamPro-Bold");
			ctx.fillStyle = value === 0 ? "#f87171" : value === 10 ? "#fbbf24" : "#34d399";
			ctx.fillText(value === 0 ? "0x" : value + "x", x + bw / 2, y + bh / 2 + 8);
			ctx.font = font(12, "600");
			ctx.fillStyle = "rgba(196,181,253,0.6)";
			ctx.fillText("BOX " + n, x + bw / 2, y + bh / 2 + 30);
		} else {
			ctx.font = font(44, "700", "BeVietnamPro-Bold");
			ctx.fillStyle = "#e9d5ff";
			ctx.fillText(String(n), x + bw / 2, y + bh / 2 + 12);
			ctx.font = font(12, "600");
			ctx.fillStyle = "rgba(196,181,253,0.55)";
			ctx.fillText("REPLY " + n, x + bw / 2, y + bh / 2 + 34);
		}
	}

	ctx.font = font(13, "500", "HindSiliguri");
	ctx.fillStyle = "rgba(196,181,253,0.5)";
	ctx.fillText(OWNER_LINE, W / 2, H - 26);

	return canvas.toBuffer("image/png");
}

function statusText(game) {
	const last = game.opened.length ? `You opened ${game.lastMult}x!` : "Pick a box.";
	const options = game.opened.length && game.lastMult > 0
		? `\nReply "take" to collect $${eco.compact(Math.min(MAX_PAYOUT, game.bet * game.lastMult))}, or another number (${MAX_OPENS - game.opened.length} open left).`
		: `\nReply a box number 1-6${game.opened.length ? ` (${MAX_OPENS - game.opened.length} open left)` : ""}.`;
	return `🎁 GIFT BOX • bet $${eco.compact(game.bet)}\n${last}${options}`;
}

// Text-only board: no canvas image upload per move. Image uploads to
// Facebook are a heavy automated-behavior signal - a giftbox game
// should cost exactly one text message per move, nothing more.
function boardText(game) {
	const cells = [1, 2, 3, 4, 5, 6].map((n) => {
		const open = game.opened.includes(n);
		return open ? (game.values[n] === 0 ? "[ 0x ]" : `[ ${game.values[n]}x ]`) : `[ ${n} ]`;
	});
	return `🎁 GIFT BOX • bet $${eco.compact(game.bet)}\n` +
		`${cells.slice(0, 3).join(" ")}\n${cells.slice(3).join(" ")}\n` +
		statusText(game).split("\n").slice(1).join("\n");
}

async function sendBoard(api, message, event, game, replyTo) {
	const sent = await api.sendMessage(boardText(game), event.threadID, replyTo);
	return sent && sent.messageID ? sent.messageID : null;
}

function endSession(messageID) {
	try { if (global.KnightBot && global.KnightBot.onReply) global.KnightBot.onReply.delete(messageID); } catch (_) {}
}

async function finish(api, message, event, usersData, game, reason) {
	const mult = game.lastMult;
	const payout = mult > 0 ? Math.min(MAX_PAYOUT, Math.floor(game.bet * mult)) : 0;
	if (payout > 0) await eco.pay(usersData, event.senderID, payout);
	await gameStats.record(usersData, event.senderID, "giftbox", { bet: game.bet, payout });
	const net = payout - game.bet;
	return message.reply(
		`🎁 GAME OVER (${reason})\n` +
		`Boxes opened: ${game.opened.map((n) => `${n}→${game.values[n]}x`).join(", ")}\n` +
		(payout > 0 ? `💰 You collected $${eco.compact(payout)} (${mult}x)!` : `💀 No payout, you lost $${eco.compact(game.bet)}.`) +
		`\n📊 Net: ${net >= 0 ? "+" : ""}$${eco.compact(net)}\n\n${OWNER_LINE}`
	);
}

module.exports = {
	config: {
		name: "giftbox",
		aliases: ["box"],
		version: "1.0.0",
		author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
		countDown: 15,
		role: 0,
		category: "game",
		shortDescription: { en: "Gift box: 6 boxes (1x 2x 3x 0 0 10x), open up to 3, take or risk more" },
		guide: { en: "{pn} <bet 100-10M> | {pn} stats | {pn} top\nReply a box number, then take or open another (max 3)." }
	},

	onStart: async function ({ api, event, args, usersData, message }) {
		if (await gameCard.handleInfoCommand({ api, event, usersData, message, args, game: "giftbox", title: "GIFT BOX", owner: OWNER_LINE })) return;
		// Daily limit: max 3 game starts per user per rolling 24h.
		const quotaUser = await usersData.get(event.senderID).catch(() => null);
		const quota = global.utils.playQuotaStatus(quotaUser?.data?.giftbox?.limit, 3, 24 * 60 * 60 * 1000);
		if (!quota.allowed) {
			const wait = global.utils.formatDuration(Math.ceil((quota.resetAt - Date.now()) / 1000));
			return message.reply("Daily limit hoye geche (3/3)\n" + wait + " por abar try koro.");
		}
		const bet = Math.floor(eco.parseBet(args[0]));
		if (!Number.isFinite(bet) || bet < MIN_BET || bet > MAX_BET)
			return message.reply(`❌ Bet must be ${eco.compact(MIN_BET)} to ${eco.compact(MAX_BET)} coins.`);
		const taken = await eco.takeBet(usersData, event.senderID, bet);
		if (!taken.ok)
			return message.reply(`❌ You need $${eco.compact(bet)} coins (balance $${eco.compact(taken.balance)}).`);

		try { await usersData.set(event.senderID, { ...(((quotaUser && quotaUser.data) || {})), giftbox: { limit: quota.nextQuota } }, "data.giftbox"); } catch (_e) {}
		const values = {};
		const pool = [...PRIZES];
		for (let i = 1; i <= 6; i++) values[i] = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
		const game = {
			author: String(event.senderID),
			bet,
			values,
			opened: [],
			lastMult: 0,
			createdAt: Date.now(),
			processing: false
		};
		const messageID = await sendBoard(api, message, event, game, event.messageID);
		if (messageID)
			global.KnightBot.onReply.set(messageID, { commandName: "giftbox", messageID, author: game.author, game });
		return;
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
				return message.reply("⏰ Game expired — bet refunded.");
			}
			const input = String(event.body || "").trim().toLowerCase();

			if (["take", "cash", "collect", "out"].includes(input)) {
				if (!game.opened.length) return message.reply("Open a box first!");
				endSession(Reply.messageID);
				return finish(api, message, event, usersData, game, "collected");
			}

			const pick = parseInt(input, 10);
			if (!Number.isInteger(pick) || pick < 1 || pick > 6 || String(pick) !== input)
				return message.reply("Reply a box number 1-6, or \"take\".");
			if (game.opened.includes(pick))
				return message.reply(`🔒 Box ${pick} is already opened — pick another number. No double payout.`);

			game.opened.push(pick);
			game.lastMult = game.values[pick];
			endSession(Reply.messageID);

			if (game.opened.length >= MAX_OPENS)
				return finish(api, message, event, usersData, game, "3 opens used");

			const messageID = await sendBoard(api, message, event, game, null);
			if (messageID)
				global.KnightBot.onReply.set(messageID, { commandName: "giftbox", messageID, author: game.author, game });
			return;
		} finally {
			game.processing = false;
		}
	}
};
