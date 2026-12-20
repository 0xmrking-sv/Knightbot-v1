"use strict";
// KnightBot canvas game-stats card

const path = require("path");
const { Readable } = require("stream");
const gameStats = require("./gameStats");

const W = 1080;
const H = 560;
const FONT_DIR = path.join(__dirname, "..", "scripts", "cmds", "assets", "font");
const FONTS = ["HindSiliguri-Regular.ttf", "BeVietnamPro-Bold.ttf", "BeVietnamPro-SemiBold.ttf", "BeVietnamPro-Regular.ttf"];

let canvasModule = null;
let fontsReady = false;

function getCanvas() {
	if (canvasModule !== null) return canvasModule;
	try {
		canvasModule = require("canvas");
	} catch (_) {
		canvasModule = false;
	}
	return canvasModule;
}

function registerFonts(Canvas) {
	if (fontsReady) return;
	fontsReady = true;
	const fs = require("fs");
	for (const file of FONTS) {
		const full = path.join(FONT_DIR, file);
		const family = file.replace(".ttf", "");
		try {
			if (!fs.existsSync(full)) continue;
			if (typeof Canvas.registerFont === "function") Canvas.registerFont(full, { family });
			else if (Canvas.GlobalFonts && typeof Canvas.GlobalFonts.registerFromPath === "function") Canvas.GlobalFonts.registerFromPath(full, family);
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

function fit(ctx, text, maxWidth) {
	let t = String(text || "");
	if (ctx.measureText(t).width <= maxWidth) return t;
	while (t.length > 1 && ctx.measureText(t + "…").width > maxWidth) t = t.slice(0, -1);
	return t + "…";
}

function buildCard(Canvas, { title, name, stats, top, owner }) {
	const { createCanvas } = Canvas;
	const canvas = createCanvas(W, H);
	const ctx = canvas.getContext("2d");
	const font = (size, weight = "600", family = "BeVietnamPro-SemiBold") => `${weight} ${size}px "${family}", "HindSiliguri", Arial, sans-serif`;

	const bg = ctx.createLinearGradient(0, 0, W, H);
	bg.addColorStop(0, "#0c0312");
	bg.addColorStop(0.55, "#160826");
	bg.addColorStop(1, "#1d0a33");
	ctx.fillStyle = bg;
	ctx.fillRect(0, 0, W, H);
	const glow = ctx.createRadialGradient(W * 0.18, H * 0.1, 20, W * 0.18, H * 0.1, W * 0.75);
	glow.addColorStop(0, "rgba(168,85,247,0.35)");
	glow.addColorStop(1, "rgba(168,85,247,0)");
	ctx.fillStyle = glow;
	ctx.fillRect(0, 0, W, H);

	roundRect(ctx, 16, 16, W - 32, H - 32, 26);
	ctx.strokeStyle = "rgba(168,85,247,0.55)";
	ctx.lineWidth = 3;
	ctx.stroke();
	roundRect(ctx, 26, 26, W - 52, H - 52, 20);
	ctx.strokeStyle = "rgba(76,201,240,0.18)";
	ctx.lineWidth = 1;
	ctx.stroke();

	ctx.textAlign = "left";
	ctx.font = font(19, "700", "BeVietnamPro-Bold");
	ctx.fillStyle = "#a855f7";
	ctx.fillText("KNIGHTBOT V1  •  GAME STATS", 56, 76);

	ctx.font = font(50, "700", "BeVietnamPro-Bold");
	ctx.fillStyle = "#f3e8ff";
	ctx.fillText(fit(ctx, title, 640), 56, 136);

	ctx.font = font(24, "600");
	ctx.fillStyle = "#c4b5fd";
	ctx.fillText(fit(ctx, name, 640), 56, 178);

	const boxes = [
		["PLAYS", String(stats.plays), "#67e8f9"],
		["WINS", String(stats.wins), "#34d399"],
		["LOSSES", String(stats.losses), "#f472b6"],
		["WIN RATE", gameStats.winRate(stats) + "%", "#fbbf24"],
		["BEST WIN", "$" + gameStats.formatNumber(stats.bestWin), "#a78bfa"],
		["NET PROFIT", (stats.net >= 0 ? "+$" : "-$") + gameStats.formatNumber(Math.abs(stats.net)), stats.net >= 0 ? "#34d399" : "#f87171"]
	];
	const bw = 196, bh = 96, gap = 12, bx = 56, by = 210;
	boxes.forEach(([label, value, color], i) => {
		const x = bx + (i % 3) * (bw + gap);
		const y = by + Math.floor(i / 3) * (bh + gap);
		roundRect(ctx, x, y, bw, bh, 14);
		ctx.fillStyle = "rgba(255,255,255,0.045)";
		ctx.fill();
		ctx.strokeStyle = "rgba(168,85,247,0.28)";
		ctx.lineWidth = 1;
		ctx.stroke();
		ctx.font = font(13, "600");
		ctx.fillStyle = "rgba(196,181,253,0.75)";
		ctx.fillText(label, x + 16, y + 30);
		ctx.font = font(30, "700", "BeVietnamPro-Bold");
		ctx.fillStyle = color;
		ctx.fillText(fit(ctx, value, bw - 32), x + 16, y + 68);
	});

	// right column: top players
	const px = 700, py = 210, pw = 324;
	roundRect(ctx, px, py, pw, 261, 16);
	ctx.fillStyle = "rgba(255,255,255,0.04)";
	ctx.fill();
	ctx.strokeStyle = "rgba(168,85,247,0.3)";
	ctx.stroke();
	ctx.font = font(18, "700", "BeVietnamPro-Bold");
	ctx.fillStyle = "#fbbf24";
	ctx.fillText("🏆 TOP PLAYERS", px + 18, py + 34);
	ctx.font = font(15, "500", "HindSiliguri");
	if (!top || !top.length) {
		ctx.fillStyle = "rgba(196,181,253,0.6)";
		ctx.fillText("No plays recorded yet.", px + 18, py + 66);
	} else {
		top.slice(0, 6).forEach((row, i) => {
			const y = py + 66 + i * 31;
			ctx.fillStyle = i === 0 ? "#fbbf24" : "rgba(196,181,253,0.85)";
			ctx.fillText(`${i + 1}.`, px + 18, y);
			ctx.fillStyle = "#e9d5ff";
			ctx.fillText(fit(ctx, row.name, 190), px + 44, y);
			ctx.fillStyle = row.net >= 0 ? "#34d399" : "#f87171";
			ctx.textAlign = "right";
			ctx.fillText((row.net >= 0 ? "+" : "-") + "$" + gameStats.formatNumber(Math.abs(row.net)), px + pw - 18, y);
			ctx.textAlign = "left";
		});
	}

	ctx.font = font(14, "500", "HindSiliguri");
	ctx.fillStyle = "rgba(196,181,253,0.5)";
	ctx.fillText(owner, 56, H - 44);

	return canvas.toBuffer("image/png");
}

async function renderStatsCard(opts) {
	const Canvas = getCanvas();
	if (!Canvas || typeof Canvas.createCanvas !== "function") return null;
	registerFonts(Canvas);
	try {
		return buildCard(Canvas, opts);
	} catch (e) {
		console.error("[KNIGHTBOT GAMECARD]", e && e.message ? e.message : e);
		return null;
	}
}

async function sendStats({ api, event, usersData, message, game, title, owner }) {
	const senderID = String(event.senderID || "");
	const fresh = await usersData.get(senderID).catch(() => null);
	const stats = gameStats.statsOf(fresh, game);
	const top = await gameStats.leaderboard(usersData, game, 6);
	const name = (fresh && fresh.name) || senderID;
	const png = await renderStatsCard({ title, name, stats, top, owner });
	const text = gameStats.textSummary(title, name, stats, top);
	if (png && api && typeof api.sendMessage === "function") {
		try {
			const stream = Readable.from([png]);
			stream.path = "knightstats.png";
			await api.sendMessage({ body: text, attachment: stream }, event.threadID, event.messageID);
			return true;
		} catch (_) {}
	}
	return message.reply(text);
}

// Handles "<cmd> stats|info|top" if the first arg asks for it.
async function handleInfoCommand({ api, event, usersData, message, args, game, title, owner }) {
	const sub = String((args && args[0]) || "").toLowerCase();
	if (!["stats", "info", "record", "top", "leaderboard", "board"].includes(sub)) return false;
	await sendStats({ api, event, usersData, message, game, title, owner });
	return true;
}

module.exports = { renderStatsCard, sendStats, handleInfoCommand };
