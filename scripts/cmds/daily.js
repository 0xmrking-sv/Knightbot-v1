"use strict";

const axios = require("axios");
const fs = require("fs-extra");
const path = require("path");
const moment = require("moment-timezone");

const DAILY_REWARD = { coin: 5000, exp: 300 };
const DAY_KEY_FORMAT = "DD/MM/YYYY";

const BOLD_MAP = (() => {
	const map = {};
	const plain = Array.from("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789");
	const glyphs = Array.from("𝐀𝐁𝐂𝐃𝐄𝐅𝐆𝐇𝐈𝐉𝐊𝐋𝐌𝐍𝐎𝐏𝐐𝐑𝐒𝐓𝐔𝐕𝐖𝐗𝐘𝐙𝐚𝐛𝐜𝐝𝐞𝐟𝐠𝐡𝐢𝐣𝐤𝐥𝐦𝐧𝐨𝐩𝐪𝐫𝐬𝐭𝐮𝐯𝐰𝐱𝐲𝐳𝟎𝟏𝟐𝟑𝟒𝟓𝟔𝟕𝟖𝟗");
	for (let i = 0; i < plain.length; i++) map[plain[i]] = glyphs[i];
	return map;
})();

function bold(text) {
	return Array.from(String(text == null ? "" : text)).map(c => BOLD_MAP[c] || c).join("");
}

// ---- Premium card typography (same font stack as rank.js) ----
let FONTS_READY = false;
function ensureFonts(Canvas) {
	if (FONTS_READY) return;
	FONTS_READY = true;
	const fontDir = path.join(__dirname, "assets", "font");
	const list = [
		["HindSiliguri-Regular.ttf", "HindSiliguri"],
		["BeVietnamPro-Bold.ttf", "BeVietnamPro-Bold"],
		["BeVietnamPro-SemiBold.ttf", "BeVietnamPro-SemiBold"],
		["BeVietnamPro-Regular.ttf", "BeVietnamPro-Regular"]
	];
	for (const [file, family] of list) {
		try {
			const filePath = path.join(fontDir, file);
			if (typeof Canvas.registerFont === "function")
				Canvas.registerFont(filePath, { family });
			else if (Canvas.GlobalFonts && typeof Canvas.GlobalFonts.registerFromPath === "function")
				Canvas.GlobalFonts.registerFromPath(filePath, family);
		}
		catch (e) { /* fall back to Arial */ }
	}
}

function font(size, weight = "700", family = "BeVietnamPro-Bold") {
	return `${weight} ${size}px "${family}", "HindSiliguri", "BeVietnamPro-Regular", Arial, sans-serif`;
}

function toGraphemes(text) {
	try {
		if (typeof Intl !== "undefined" && typeof Intl.Segmenter === "function")
			return Array.from(new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text), item => item.segment);
	}
	catch (e) { /* fall through */ }
	return Array.from(text);
}

// Truncate without splitting emoji, surrogate pairs, or Bengali clusters.
function fitText(ctx, value, maxWidth) {
	const text = String(value == null ? "" : value).trim();
	if (!text) return "";
	if (ctx.measureText(text).width <= maxWidth) return text;
	const chars = toGraphemes(text);
	const suffix = "…";
	let low = 0;
	let high = chars.length;
	let best = "";
	while (low <= high) {
		const mid = (low + high) >> 1;
		const candidate = chars.slice(0, mid).join("");
		if (ctx.measureText(candidate + suffix).width <= maxWidth) {
			best = candidate;
			low = mid + 1;
		}
		else {
			high = mid - 1;
		}
	}
	return (best.trim() || chars[0] || "") + suffix;
}

const TASKS = [
	{ key: "slot", title: "Play Slot", detail: "Play slot 40 times", target: 40, reward: 2500000, match: n => n === "slot" },
	{ key: "dice", title: "Play Dice", detail: "Play dice 30 times", target: 30, reward: 2000000, match: n => n === "dice" || n === "roll" },
	{ key: "msg1", title: "Give 1 Msg", detail: "Give 1 msg", target: 1, reward: 100000, message: true },
	{ key: "msg200", title: "Msg 200 Times", detail: "Msg 200 times", target: 200, reward: 4000000, message: true },
	{ key: "wifuvid", title: "Use Wifuvid", detail: "Use wifuvid 10 times", target: 10, reward: 1000000, match: n => n === "wifuvid" },
	{ key: "pair", title: "Use Pair Cmds", detail: "Use any pair command", target: 1, reward: 1000000, match: n => /^pair/.test(n) },
	{ key: "word", title: "Word Puzzle", detail: "Play word 20 times", target: 20, reward: 1000000, match: n => ["word", "wordle", "unscramble"].includes(n) },
	{ key: "math", title: "Math Duel", detail: "Play math 10 times", target: 10, reward: 800000, match: n => n === "math" },
	{ key: "wbquiz", title: "Weeb Quiz", detail: "Play wbquiz 10 times", target: 10, reward: 800000, match: n => n === "wbquiz" },
	{ key: "flagquiz", title: "Flag Quiz", detail: "Play flagquiz 10 times", target: 10, reward: 800000, match: n => n === "flagquiz" },
	{ key: "narutoquiz", title: "Naruto Quiz", detail: "Play narutoquiz 5 times", target: 5, reward: 600000, match: n => n === "narutoquiz" },
	{ key: "guessnumber", title: "Guess Number", detail: "Play guessnumber 10 times", target: 10, reward: 500000, match: n => n === "guessnumber" },
	{ key: "tictactoe", title: "Tic-Tac-Toe", detail: "Play tictactoe 10 times", target: 10, reward: 1000000, match: n => n === "tictactoe" },
	{ key: "animequiz", title: "Anime Quiz", detail: "Play animequiz 5 times", target: 5, reward: 500000, match: n => n === "animequiz" },
	{ key: "quiz", title: "Quiz", detail: "Play quiz 5 times", target: 5, reward: 400000, match: n => n === "quiz" },
	{ key: "funksong", title: "Funk Song", detail: "Use funksong 5 times", target: 5, reward: 500000, match: n => n === "funksong" },
	{ key: "meme", title: "Meme", detail: "Use meme 5 times", target: 5, reward: 300000, match: n => n === "meme" },
	{ key: "rps", title: "Rock Paper Scissors", detail: "Play rps 10 times", target: 10, reward: 700000, match: n => n === "rps" },
	{ key: "hangman", title: "Hangman", detail: "Play hangman 5 times", target: 5, reward: 800000, match: n => n === "hangman" },
	{ key: "highlow", title: "Higher or Lower", detail: "Play highlow 10 times", target: 10, reward: 700000, match: n => n === "highlow" }
];

const FULL_CLEAR_REWARD = TASKS.reduce((sum, task) => sum + task.reward, 0);
const TASK_CAPTION = bold("Here is your daily task bby");

function dayKey() {
	return moment.tz("Asia/Dhaka").format(DAY_KEY_FORMAT);
}

function safePrefix(prefix) {
	return String(prefix || (global.KnightBot && global.KnightBot.config && global.KnightBot.config.prefix) || "(");
}

function moneyText(n) {
	if (global.utils && typeof global.utils.formatCompact === "function")
		return global.utils.formatCompact(n);
	const v = Number(n) || 0;
	if (v >= 1e12) return (v / 1e12).toFixed(2) + "T";
	if (v >= 1e9) return (v / 1e9).toFixed(2) + "B";
	if (v >= 1e6) return (v / 1e6).toFixed(2) + "M";
	if (v >= 1e3) return (v / 1e3).toFixed(2) + "K";
	return String(Math.round(v));
}

function ensureState(user) {
	if (!user.data || typeof user.data !== "object") user.data = {};
	const key = dayKey();
	let s = user.data.daily;
	if (!s || s.day !== key) s = { day: key, progress: {}, claimed: {} };
	if (!s.progress || typeof s.progress !== "object") s.progress = {};
	if (!s.claimed || typeof s.claimed !== "object") s.claimed = {};
	user.data.daily = s;
	return s;
}

const writeLocks = new Map();
function withLock(id, worker) {
	const prev = writeLocks.get(id) || Promise.resolve();
	const next = prev.catch(() => {}).then(worker);
	writeLocks.set(id, next);
	next.then(() => { if (writeLocks.get(id) === next) writeLocks.delete(id); }).catch(() => {});
	return next;
}

let usersDataRef = null;
function store(provided) {
	if (provided && typeof provided.get === "function") return provided;
	if (global.dailyUsersData && typeof global.dailyUsersData.get === "function") return global.dailyUsersData;
	if (global.db && global.db.usersData && typeof global.db.usersData.get === "function") return global.db.usersData;
	return usersDataRef;
}

function bump(userID, keys, providedUsersData) {
	const usersData = store(providedUsersData);
	if (providedUsersData && typeof providedUsersData.get === "function") global.dailyUsersData = providedUsersData;
	if (!usersData || typeof usersData.get !== "function" || !keys.length) return;
	withLock(String(userID), async () => {
		const user = await usersData.get(userID);
		if (!user) return;
		const state = ensureState(user);
		let changed = false;
		for (const t of TASKS) {
			if (!keys.includes(t.key)) continue;
			const current = Number(state.progress[t.key] || 0);
			if (current >= t.target) continue;
			state.progress[t.key] = current + 1;
			changed = true;
		}
		if (changed) await usersData.set(userID, user.data.daily, "data.daily");
	}).catch(err => console.error("[DAILY_TRACKER] save failed:", err && err.message ? err.message : err));
}

if (!global.__knightbotDailyTaskTracker) {
	global.__knightbotDailyTaskTracker = true;
	global.dailyTaskTracker = function (userID, commandName, usersData) {
		try {
			const name = String(commandName || "").toLowerCase();
			if (!name) return;
			const keys = TASKS.filter(t => typeof t.match === "function" && t.match(name)).map(t => t.key);
			if (keys.length) bump(userID, keys, usersData);
		} catch (e) { console.error("[DAILY_TRACKER] task match failed:", e && e.message ? e.message : e); }
	};
	global.dailyMessageTracker = function (userID, usersData) {
		try { bump(userID, TASKS.filter(t => t.message).map(t => t.key), usersData); }
		catch (e) { console.error("[DAILY_TRACKER] message match failed:", e && e.message ? e.message : e); }
	};
}

async function fetchBuffer(url, timeout) {
	const r = await axios.get(url, { responseType: "arraybuffer", timeout: timeout || 12000 });
	const buf = Buffer.from(r.data);
	const contentType = String(r.headers?.["content-type"] || "").toLowerCase();
	const isImageType = contentType.startsWith("image/");
	const isJPEG = buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
	const isPNG = buf.length > 8 && buf.subarray(1, 4).toString() === "PNG";
	if (!isImageType && !isJPEG && !isPNG) throw new Error("Not an image response: " + contentType);
	return buf;
}

async function getAvatarBuffer(usersData, uid) {
	const urls = [];
	try {
		if (usersData && typeof usersData.getAvatarUrl === "function") {
			const u = await usersData.getAvatarUrl(uid);
			if (u) urls.push(u);
		}
	} catch (e) { }
	urls.push(`https://graph.facebook.com/${uid}/picture?width=512&height=512&access_token=6628568379%7Cc1e620fa708a1d5696fb991c1bde5662`);
	for (const u of urls) {
		try { return await fetchBuffer(u, 10000); }
		catch (e) { }
	}
	return null;
}

function drawGlow(ctx, x, y, radius, color) {
	const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
	g.addColorStop(0, color);
	g.addColorStop(1, "rgba(0,0,0,0)");
	ctx.fillStyle = g;
	ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

function rr(ctx, x, y, w, h, r) {
	r = Math.min(r, w / 2, h / 2);
	ctx.beginPath();
	ctx.moveTo(x + r, y);
	ctx.arcTo(x + w, y, x + w, y + h, r);
	ctx.arcTo(x + w, y + h, x, y + h, r);
	ctx.arcTo(x, y + h, x, y, r);
	ctx.arcTo(x, y, x + w, y, r);
	ctx.closePath();
}

function pad2(n) {
	return String(n).padStart(2, "0");
}

function drawPill(ctx, x, y, width, height, fill, stroke, text, color) {
	rr(ctx, x, y, width, height, height / 2);
	ctx.fillStyle = fill;
	ctx.fill();
	if (stroke) {
		rr(ctx, x, y, width, height, height / 2);
		ctx.strokeStyle = stroke;
		ctx.lineWidth = 1.4;
		ctx.stroke();
	}
	ctx.textAlign = "center";
	ctx.font = font(14, "700", "BeVietnamPro-Bold");
	ctx.fillStyle = color;
	ctx.fillText(text, x + width / 2, y + height / 2 + 5);
}

// Draw clean vector-like quest icon inside badge
function drawTaskIcon(ctx, key, cx, cy, color) {
	ctx.save();
	ctx.strokeStyle = color;
	ctx.fillStyle = color;
	ctx.lineWidth = 2.4;
	ctx.lineCap = "round";
	ctx.lineJoin = "round";

	if (key === "slot") {
		rr(ctx, cx - 15, cy - 11, 30, 22, 5);
		ctx.stroke();
		ctx.font = font(11, "700", "BeVietnamPro-Bold");
		ctx.textAlign = "center";
		ctx.fillText("777", cx, cy + 4);
	} else if (key === "dice") {
		rr(ctx, cx - 13, cy - 13, 26, 26, 6);
		ctx.stroke();
		[[-6, -6], [6, -6], [0, 0], [-6, 6], [6, 6]].forEach(([dx, dy]) => {
			ctx.beginPath();
			ctx.arc(cx + dx, cy + dy, 2.1, 0, Math.PI * 2);
			ctx.fill();
		});
	} else if (key === "msg1" || key === "msg200") {
		rr(ctx, cx - 14, cy - 11, 28, 20, 6);
		ctx.stroke();
		ctx.beginPath();
		ctx.moveTo(cx - 6, cy + 9);
		ctx.lineTo(cx - 10, cy + 15);
		ctx.lineTo(cx + 1, cy + 9);
		ctx.stroke();
		[-6, 0, 6].forEach(dx => {
			ctx.beginPath();
			ctx.arc(cx + dx, cy - 1, 1.8, 0, Math.PI * 2);
			ctx.fill();
		});
	} else if (key === "wifuvid") {
		rr(ctx, cx - 14, cy - 11, 28, 22, 5);
		ctx.stroke();
		ctx.beginPath();
		ctx.moveTo(cx - 4, cy - 5);
		ctx.lineTo(cx + 7, cy);
		ctx.lineTo(cx - 4, cy + 5);
		ctx.closePath();
		ctx.fill();
	} else if (key === "pair") {
		ctx.beginPath();
		ctx.arc(cx - 4, cy + 3, 7, Math.PI * 0.25, Math.PI * 1.45);
		ctx.stroke();
		ctx.beginPath();
		ctx.arc(cx + 4, cy - 3, 7, Math.PI * 1.25, Math.PI * 0.45);
		ctx.stroke();
	} else if (key === "word") {
		ctx.font = font(12, "700", "BeVietnamPro-Bold");
		ctx.textAlign = "center";
		ctx.fillText("A B", cx, cy - 2);
		ctx.fillText("C D", cx, cy + 11);
	} else if (key === "math") {
		ctx.font = font(16, "700", "BeVietnamPro-Bold");
		ctx.textAlign = "center";
		ctx.fillText("+ / =", cx, cy + 6);
	} else if (key === "flagquiz") {
		ctx.beginPath();
		ctx.moveTo(cx - 8, cy - 13);
		ctx.lineTo(cx - 8, cy + 14);
		ctx.stroke();
		ctx.beginPath();
		ctx.moveTo(cx - 8, cy - 12);
		ctx.lineTo(cx + 11, cy - 7);
		ctx.lineTo(cx - 8, cy - 1);
		ctx.closePath();
		ctx.fill();
	} else if (key === "narutoquiz") {
		ctx.beginPath();
		for (let a = 0; a < Math.PI * 3.4; a += 0.25) {
			const r = 1.4 * a;
			const px = cx + Math.cos(a) * r;
			const py = cy + Math.sin(a) * r;
			if (a === 0) ctx.moveTo(px, py);
			else ctx.lineTo(px, py);
		}
		ctx.stroke();
	} else {
		ctx.font = font(22, "700", "BeVietnamPro-Bold");
		ctx.textAlign = "center";
		ctx.fillText("?", cx, cy + 8);
	}
	ctx.restore();
}

const RED = "#ef4444";
const AMBER = "#f59e0b";
const GREEN = "#10b981";

function statusOf(task, state) {
	const done = Number(state.progress[task.key] || 0);
	if (state.claimed[task.key]) {
		return {
			label: "✓ CLAIMED",
			color: "#34d399",
			border: "rgba(52, 211, 153, 0.75)",
			bg: "rgba(16, 185, 129, 0.16)",
			cardBg1: "rgba(12, 34, 32, 0.90)",
			cardBg2: "rgba(8, 22, 22, 0.92)",
			barStart: "#10b981",
			barEnd: "#6ee7b7",
			complete: true
		};
	}
	if (done >= task.target) {
		return {
			label: "READY",
			color: "#fbbf24",
			border: "rgba(251, 191, 36, 0.85)",
			bg: "rgba(245, 158, 11, 0.18)",
			cardBg1: "rgba(38, 28, 14, 0.90)",
			cardBg2: "rgba(24, 17, 9, 0.92)",
			barStart: "#f59e0b",
			barEnd: "#fde68a",
			complete: true
		};
	}
	return {
		label: "IN PROGRESS",
		color: "#f87171",
		border: "rgba(239, 68, 68, 0.65)",
		bg: "rgba(239, 68, 68, 0.15)",
		cardBg1: "rgba(36, 14, 18, 0.90)",
		cardBg2: "rgba(22, 9, 13, 0.92)",
		barStart: "#dc2626",
		barEnd: "#f87171",
		complete: false
	};
}

async function imageCard(name, uid, tasks, state, prefix, avatarBuf) {
	let canvasLib;
	try { canvasLib = require("canvas"); }
	catch (e) { return null; }
	const { createCanvas, loadImage } = canvasLib;
	ensureFonts(canvasLib);

	const W = 1200;
	const M = 44;
	const innerW = W - M * 2;
	const titleY = 92;
	const heroY = 166;
	const heroH = 228;
	const pillsY = heroY + heroH + 22;
	const headY = pillsY + 86;
	const gridY = headY + 26;
	const colGap = 24;
	const rowGap = 18;
	const rowsPerCol = Math.ceil(tasks.length / 2);
	const cardW = (innerW - colGap) / 2;
	const cardH = 148;
	const gridH = rowsPerCol * cardH + (rowsPerCol - 1) * rowGap;
	const footerY = gridY + gridH + 26;
	const H = footerY + 104;

	const canvas = createCanvas(W, H);
	const ctx = canvas.getContext("2d");

	// ---------------- Crimson / Dark Itachi Background ----------------
	const bg = ctx.createLinearGradient(0, 0, W, H);
	bg.addColorStop(0, "#120407");
	bg.addColorStop(0.35, "#1f060b");
	bg.addColorStop(0.7, "#140408");
	bg.addColorStop(1, "#090204");
	ctx.fillStyle = bg;
	ctx.fillRect(0, 0, W, H);

	// Optional Itachi background watermark (if available)
	try {
		const bgUrl = "https://lh3.googleusercontent.com/d/1xJse_WHLrgUDfKUVUZfAvE3EctB40QZx";
		const bgBuf = await fetchBuffer(bgUrl, 6000);
		const bgImg = await loadImage(bgBuf);
		ctx.save();
		ctx.globalAlpha = 0.16;
		const scale = Math.max(W / bgImg.width, H / bgImg.height);
		const dw = bgImg.width * scale;
		const dh = bgImg.height * scale;
		ctx.drawImage(bgImg, (W - dw) / 2, (H - dh) / 2, dw, dh);
		ctx.restore();
	} catch (e) { /* keep crimson atmospheric background */ }

	// Crimson ambient glows & red mist
	drawGlow(ctx, W * 0.5, 240, 560, "rgba(220, 38, 38, 0.28)");
	drawGlow(ctx, 160, H * 0.45, 480, "rgba(185, 28, 28, 0.18)");
	drawGlow(ctx, W - 150, H * 0.65, 520, "rgba(239, 68, 68, 0.18)");
	drawGlow(ctx, W * 0.5, H - 100, 500, "rgba(153, 27, 27, 0.22)");

	// Subtle Uchiha Sharingan / Crest Watermark in center
	ctx.save();
	ctx.translate(W / 2, 280);
	ctx.strokeStyle = "rgba(239, 68, 68, 0.08)";
	ctx.lineWidth = 4;
	ctx.beginPath();
	ctx.arc(0, 0, 190, 0, Math.PI * 2);
	ctx.stroke();
	ctx.beginPath();
	ctx.arc(0, 0, 125, 0, Math.PI * 2);
	ctx.stroke();
	ctx.restore();

	// Flying crow silhouettes & crimson embers
	const drawCrow = (cx, cy, s, flip = 1) => {
		ctx.save();
		ctx.translate(cx, cy);
		ctx.scale(s * flip, s);
		ctx.fillStyle = "rgba(10, 2, 4, 0.72)";
		ctx.beginPath();
		ctx.moveTo(0, 0);
		ctx.quadraticCurveTo(-24, -22, -48, -8);
		ctx.quadraticCurveTo(-24, -4, -6, 6);
		ctx.quadraticCurveTo(18, -18, 46, -12);
		ctx.quadraticCurveTo(22, -2, 6, 8);
		ctx.closePath();
		ctx.fill();
		ctx.restore();
	};
	drawCrow(135, 190, 1.35, 1);
	drawCrow(1045, 225, 1.5, -1);
	drawCrow(990, 460, 1.15, -1);
	drawCrow(120, 540, 0.95, 1);

	let seed = 7771313;
	const rand = () => {
		seed = (seed * 1103515245 + 12345) & 0x7fffffff;
		return seed / 0x7fffffff;
	};
	for (let i = 0; i < 65; i++) {
		const px = rand() * W;
		const py = rand() * H;
		const r = 1 + rand() * 2.5;
		ctx.beginPath();
		ctx.arc(px, py, r, 0, Math.PI * 2);
		ctx.fillStyle = `rgba(248, 113, 113, ${0.12 + rand() * 0.35})`;
		ctx.fill();
	}

	// Dark vignette
	const vig = ctx.createRadialGradient(W / 2, H / 2, W * 0.25, W / 2, H / 2, H * 0.75);
	vig.addColorStop(0, "rgba(0,0,0,0)");
	vig.addColorStop(1, "rgba(0,0,0,0.62)");
	ctx.fillStyle = vig;
	ctx.fillRect(0, 0, W, H);

	// ---------------- Header Title ----------------
	ctx.textAlign = "center";
	ctx.save();
	ctx.fillStyle = "#ffffff";
	ctx.font = font(60, "700", "BeVietnamPro-Bold");
	ctx.shadowColor = "rgba(239, 68, 68, 0.75)";
	ctx.shadowBlur = 24;
	ctx.fillText("DAILY QUEST BOARD", W / 2, titleY);
	ctx.restore();

	ctx.fillStyle = "rgba(254, 202, 202, 0.85)";
	ctx.font = font(21, "600", "BeVietnamPro-SemiBold");
	ctx.fillText("KNIGHTBOT V1  •  TODAY'S CHALLENGES", W / 2, titleY + 38);

	// ---------------- Profile & Progress Ring ----------------
	const doneCount = tasks.filter(t => Number(state.progress[t.key] || 0) >= t.target || state.claimed[t.key]).length;
	const claimedCount = tasks.filter(t => state.claimed[t.key]).length;
	const readyCount = Math.max(0, doneCount - claimedCount);
	const pct = Math.round((doneCount / Math.max(1, tasks.length)) * 100);

	// Profile glass box (left)
	const profW = 680;
	rr(ctx, M, heroY, profW, heroH, 26);
	const profFill = ctx.createLinearGradient(M, heroY, M + profW, heroY + heroH);
	profFill.addColorStop(0, "rgba(38, 12, 16, 0.88)");
	profFill.addColorStop(1, "rgba(20, 7, 10, 0.90)");
	ctx.fillStyle = profFill;
	ctx.fill();
	rr(ctx, M, heroY, profW, heroH, 26);
	ctx.strokeStyle = "rgba(239, 68, 68, 0.55)";
	ctx.lineWidth = 1.8;
	ctx.stroke();

	// Avatar with crimson Akatsuki aura ring
	let avatar = null;
	if (avatarBuf) {
		try { avatar = await loadImage(avatarBuf); }
		catch (e) { avatar = null; }
	}
	const avCX = M + 108;
	const avCY = heroY + heroH / 2;
	const avR = 72;

	ctx.save();
	ctx.beginPath();
	ctx.arc(avCX, avCY, avR + 12, 0, Math.PI * 2);
	ctx.strokeStyle = "rgba(239, 68, 68, 0.28)";
	ctx.lineWidth = 2;
	ctx.stroke();

	ctx.beginPath();
	ctx.arc(avCX, avCY, avR + 5, 0, Math.PI * 2);
	ctx.strokeStyle = "#ef4444";
	ctx.lineWidth = 5;
	ctx.shadowColor = "#ef4444";
	ctx.shadowBlur = 22;
	ctx.stroke();
	ctx.restore();

	ctx.save();
	ctx.beginPath();
	ctx.arc(avCX, avCY, avR, 0, Math.PI * 2);
	ctx.clip();
	if (avatar) {
		const s = Math.min(avatar.width, avatar.height);
		ctx.drawImage(avatar, (avatar.width - s) / 2, (avatar.height - s) / 2, s, s, avCX - avR, avCY - avR, avR * 2, avR * 2);
	} else {
		const avBg = ctx.createLinearGradient(avCX - avR, avCY - avR, avCX + avR, avCY + avR);
		avBg.addColorStop(0, "#450a0a");
		avBg.addColorStop(1, "#180406");
		ctx.fillStyle = avBg;
		ctx.fillRect(avCX - avR, avCY - avR, avR * 2, avR * 2);
		ctx.fillStyle = "#fecaca";
		ctx.font = font(64, "700", "HindSiliguri");
		ctx.textAlign = "center";
		ctx.fillText(String(name || "?").trim().charAt(0).toUpperCase() || "?", avCX, avCY + 22);
	}
	ctx.restore();

	// User name, UID, Date
	const uTextX = avCX + avR + 34;
	const uMaxW = profW - (uTextX - M) - 24;
	ctx.textAlign = "left";
	ctx.save();
	ctx.fillStyle = "#ffffff";
	ctx.font = font(38, "700", "HindSiliguri");
	ctx.shadowColor = "rgba(239, 68, 68, 0.45)";
	ctx.shadowBlur = 14;
	ctx.fillText(fitText(ctx, name || "Facebook User", uMaxW), uTextX, heroY + 86);
	ctx.restore();

	ctx.fillStyle = "rgba(254, 202, 202, 0.80)";
	ctx.font = font(18, "600", "BeVietnamPro-SemiBold");
	ctx.fillText(fitText(ctx, `UID: ${uid}`, uMaxW), uTextX, heroY + 126);

	ctx.fillStyle = "rgba(252, 165, 165, 0.72)";
	ctx.font = font(17, "600", "BeVietnamPro-SemiBold");
	ctx.fillText(`📅  ${dayKey()}`, uTextX, heroY + 160);

	// Completion Ring (right)
	const ringCX = W - M - 140;
	const ringCY = heroY + heroH / 2;
	const ringR = 94;

	ctx.save();
	ctx.beginPath();
	ctx.arc(ringCX, ringCY, ringR + 18, 0, Math.PI * 2);
	ctx.fillStyle = "rgba(28, 8, 12, 0.78)";
	ctx.fill();
	ctx.strokeStyle = "rgba(239, 68, 68, 0.30)";
	ctx.lineWidth = 1.5;
	ctx.stroke();

	ctx.beginPath();
	ctx.arc(ringCX, ringCY, ringR, 0, Math.PI * 2);
	ctx.strokeStyle = "rgba(239, 68, 68, 0.20)";
	ctx.lineWidth = 15;
	ctx.stroke();

	const arcGrad = ctx.createLinearGradient(ringCX - ringR, ringCY - ringR, ringCX + ringR, ringCY + ringR);
	arcGrad.addColorStop(0, "#dc2626");
	arcGrad.addColorStop(0.5, "#ef4444");
	arcGrad.addColorStop(1, "#fca5a5");
	ctx.beginPath();
	ctx.arc(ringCX, ringCY, ringR, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (pct / 100));
	ctx.strokeStyle = arcGrad;
	ctx.lineWidth = 15;
	ctx.lineCap = "round";
	ctx.shadowColor = "#ef4444";
	ctx.shadowBlur = 20;
	ctx.stroke();
	ctx.restore();

	ctx.textAlign = "center";
	ctx.fillStyle = "#ffffff";
	ctx.font = font(42, "700", "BeVietnamPro-Bold");
	ctx.fillText(`${pct}%`, ringCX, ringCY + 2);

	ctx.fillStyle = "#fca5a5";
	ctx.font = font(12, "700", "BeVietnamPro-Bold");
	ctx.fillText("COMPLETED", ringCX, ringCY + 24);

	ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
	ctx.font = font(13, "600", "BeVietnamPro-SemiBold");
	ctx.fillText(`${doneCount} / ${tasks.length}`, ringCX, ringCY + 44);
	ctx.fillStyle = "rgba(254, 202, 202, 0.65)";
	ctx.font = font(10, "700", "BeVietnamPro-Bold");
	ctx.fillText("QUESTS DONE", ringCX, ringCY + 60);

	// ---------------- 4 Summary Pills Row ----------------
	const pillH = 46;
	const pGap = 14;
	const p1W = 248;
	const p2W = 192;
	const p3W = 212;
	const p4W = innerW - p1W - p2W - p3W - pGap * 3;
	let px = M;

	drawPill(ctx, px, pillsY, p1W, pillH, "rgba(239, 68, 68, 0.16)", "rgba(239, 68, 68, 0.65)", `QUESTS DONE: ${doneCount}/${tasks.length}`, "#fecaca");
	px += p1W + pGap;
	drawPill(ctx, px, pillsY, p2W, pillH, "rgba(245, 158, 11, 0.16)", "rgba(245, 158, 11, 0.65)", `READY: ${readyCount}`, "#fde68a");
	px += p2W + pGap;
	drawPill(ctx, px, pillsY, p3W, pillH, "rgba(16, 185, 129, 0.16)", "rgba(16, 185, 129, 0.65)", `CLAIMED: ${claimedCount}`, "#a7f3d0");
	px += p3W + pGap;
	drawPill(ctx, px, pillsY, p4W, pillH, "rgba(239, 68, 68, 0.16)", "rgba(239, 68, 68, 0.65)", `TOTAL REWARD: $${moneyText(FULL_CLEAR_REWARD)}`, "#ffffff");

	// ---------------- Section Heading ----------------
	ctx.textAlign = "left";
	ctx.fillStyle = "#ffffff";
	ctx.font = font(26, "700", "BeVietnamPro-Bold");
	ctx.fillText("TODAY'S QUESTS", M, headY);

	// ---------------- 2-Column Quest Cards (01-06 Left, 07-12 Right) ----------------
	tasks.forEach((t, i) => {
		const done = Math.min(Number(state.progress[t.key] || 0), t.target);
		const st = statusOf(t, state);
		const ratio = Math.max(0, Math.min(1, done / Math.max(1, t.target)));
		const cardPct = Math.round(ratio * 100);

		// Column-major order: 0..5 on left column, 6..11 on right column
		const col = Math.floor(i / rowsPerCol);
		const row = i % rowsPerCol;
		const x = M + col * (cardW + colGap);
		const y = gridY + row * (cardH + rowGap);

		// Card surface
		ctx.save();
		ctx.shadowColor = st.border;
		ctx.shadowBlur = st.complete ? 16 : 8;
		const cardGrad = ctx.createLinearGradient(x, y, x + cardW, y + cardH);
		cardGrad.addColorStop(0, st.cardBg1);
		cardGrad.addColorStop(1, st.cardBg2);
		rr(ctx, x, y, cardW, cardH, 20);
		ctx.fillStyle = cardGrad;
		ctx.fill();
		ctx.restore();

		// Outer glowing border
		rr(ctx, x, y, cardW, cardH, 20);
		ctx.strokeStyle = st.border;
		ctx.lineWidth = 1.8;
		ctx.stroke();

		// Top-left number tag (01 - 12)
		rr(ctx, x, y, 42, 26, 10);
		ctx.fillStyle = st.barStart;
		ctx.fill();
		ctx.textAlign = "center";
		ctx.fillStyle = "#ffffff";
		ctx.font = font(13, "700", "BeVietnamPro-Bold");
		ctx.fillText(pad2(i + 1), x + 21, y + 18);

		// Icon container
		const iconBoxX = x + 22;
		const iconBoxY = y + 38;
		const iconBoxS = 64;
		rr(ctx, iconBoxX, iconBoxY, iconBoxS, iconBoxS, 14);
		ctx.fillStyle = st.bg;
		ctx.fill();
		rr(ctx, iconBoxX, iconBoxY, iconBoxS, iconBoxS, 14);
		ctx.strokeStyle = st.border;
		ctx.lineWidth = 1.3;
		ctx.stroke();

		drawTaskIcon(ctx, t.key, iconBoxX + iconBoxS / 2, iconBoxY + iconBoxS / 2, st.color);

		// Status pill (top-right)
		const chipW = st.label === "IN PROGRESS" ? 116 : (st.label.includes("CLAIMED") ? 104 : 84);
		const chipH = 26;
		const chipX = x + cardW - 18 - chipW;
		const chipY = y + 18;
		rr(ctx, chipX, chipY, chipW, chipH, 13);
		ctx.fillStyle = st.bg;
		ctx.fill();
		rr(ctx, chipX, chipY, chipW, chipH, 13);
		ctx.strokeStyle = st.border;
		ctx.lineWidth = 1.2;
		ctx.stroke();

		ctx.textAlign = "center";
		ctx.fillStyle = st.color;
		ctx.font = font(11.5, "700", "BeVietnamPro-Bold");
		ctx.fillText(st.label, chipX + chipW / 2, chipY + 17);

		// Title & Subtitle + Reward
		const textStartX = iconBoxX + iconBoxS + 16;
		const titleMaxW = chipX - textStartX - 10;

		ctx.textAlign = "left";
		ctx.fillStyle = "#ffffff";
		ctx.font = font(21, "700", "HindSiliguri");
		ctx.fillText(fitText(ctx, t.title, titleMaxW), textStartX, y + 48);

		ctx.fillStyle = "rgba(226, 232, 240, 0.78)";
		ctx.font = font(14, "600", "BeVietnamPro-SemiBold");
		ctx.fillText(fitText(ctx, `${t.detail} • $${moneyText(t.reward)}`, cardW - (textStartX - x) - 20), textStartX, y + 73);

		// Progress bar + numeric count on right
		const countText = `${done}/${t.target} (${cardPct}%)`;
		ctx.font = font(13.5, "700", "BeVietnamPro-Bold");
		const countW = ctx.measureText(countText).width;

		ctx.textAlign = "right";
		ctx.fillStyle = "#ffffff";
		ctx.fillText(countText, x + cardW - 18, y + 112);

		const barX = textStartX;
		const barY = y + 102;
		const barW = Math.max(80, cardW - (barX - x) - countW - 32);
		const barH = 10;

		rr(ctx, barX, barY, barW, barH, barH / 2);
		ctx.fillStyle = "rgba(255, 255, 255, 0.12)";
		ctx.fill();

		if (ratio > 0) {
			const fillW = Math.max(barH, barW * ratio);
			const bGrad = ctx.createLinearGradient(barX, barY, barX + fillW, barY);
			bGrad.addColorStop(0, st.barStart);
			bGrad.addColorStop(1, st.barEnd);
			ctx.save();
			ctx.shadowColor = st.barStart;
			ctx.shadowBlur = 10;
			rr(ctx, barX, barY, fillW, barH, barH / 2);
			ctx.fillStyle = bGrad;
			ctx.fill();
			ctx.restore();
		}
	});

	// ---------------- Footer Banner ----------------
	const footH = 74;
	rr(ctx, M, footerY, innerW, footH, 20);
	const footGrad = ctx.createLinearGradient(M, footerY, M + innerW, footerY + footH);
	footGrad.addColorStop(0, "rgba(38, 12, 16, 0.90)");
	footGrad.addColorStop(1, "rgba(20, 7, 10, 0.92)");
	ctx.fillStyle = footGrad;
	ctx.fill();
	rr(ctx, M, footerY, innerW, footH, 20);
	ctx.strokeStyle = "rgba(239, 68, 68, 0.50)";
	ctx.lineWidth = 1.6;
	ctx.stroke();

	ctx.textAlign = "center";
	ctx.fillStyle = "#ffffff";
	ctx.font = font(18, "700", "BeVietnamPro-Bold");
	ctx.fillText(`CLAIM REWARDS:  ${prefix}daily claim all   •   ${prefix}daily claim 1-${tasks.length}`, W / 2, footerY + 32);

	ctx.fillStyle = "rgba(254, 202, 202, 0.72)";
	ctx.font = font(13, "600", "BeVietnamPro-SemiBold");
	ctx.fillText("KNIGHTBOT V1  •  DAILY RESET  •  Made with 🤍 by 0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ", W / 2, footerY + 56);

	return canvas.toBuffer("image/png");
}

module.exports = {
	config: {
		name: "daily",
		aliases: ["dailyreward", "dly"],
		version: "1.0.0",
		author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
		countDown: 5,
		role: 0,
		description: { en: "Daily reward and daily task card" },
		category: "game",
		guide: { en: `{pn} | {pn} task | {pn} claim all | {pn} claim <1-${TASKS.length}>` }
	},

	onStart: async function ({ api, event, args, message, usersData, prefix }) {
		const { senderID, messageID, threadID, messageReply, mentions } = event;
		const p = safePrefix(prefix);
		const sub = String(args[0] || "").toLowerCase();
		if (usersData && typeof usersData.get === "function") {
			usersDataRef = usersData;
			global.dailyUsersData = usersData;
		}

		const reply = body => (message && typeof message.reply === "function")
			? message.reply(body)
			: api.sendMessage(body, threadID, messageID);

		try {
			const date = dayKey();
			const user = await usersData.get(senderID) || {};
			const state = ensureState(user);
			await usersData.set(senderID, user.data.daily, "data.daily");

			if (!sub || sub === "info") {
				if (sub === "info")
					return reply(
						bold("DAILY INFO") + "\n" +
						bold("Reward") + `: ${moneyText(DAILY_REWARD.coin)} coin, ${DAILY_REWARD.exp} exp once per day\n` +
						bold("Tasks") + `: ${TASKS.length} fixed tasks (${Math.ceil(TASKS.length / 2)} left, ${Math.floor(TASKS.length / 2)} right) with quiz games, reset every day\n` +
						bold("Full clear") + `: $${moneyText(FULL_CLEAR_REWARD)} total task rewards\n` +
						bold("View") + `: ${p}daily task\n` +
						bold("Claim") + `: ${p}daily claim all | ${p}daily claim <1-${TASKS.length}>`
					);

				if (state.lastDaily === date)
					return reply(bold("ALREADY RECEIVED") + "\nYou already claimed today's " + moneyText(DAILY_REWARD.coin) + " coin and " + DAILY_REWARD.exp + " exp.\nCome back tomorrow.");

				state.lastDaily = date;
				await usersData.set(senderID, user.data.daily, "data.daily");
				await usersData.addMoney(senderID, DAILY_REWARD.coin);
				await usersData.set(senderID, Number(user.exp || 0) + DAILY_REWARD.exp, "exp");

				return reply(
					bold("DAILY REWARD CLAIMED") + "\n" +
					bold("User") + ": " + (user.name || "Facebook User") + "\n" +
					bold("Coin") + ": +" + moneyText(DAILY_REWARD.coin) + "\n" +
					bold("Exp") + ": +" + DAILY_REWARD.exp + "\n" +
					bold("Made with") + " 🤍 " + bold("by") + " 0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ"
				);
			}

			if (sub === "task" || sub === "tasks") {
				let targetID = senderID;
				if (mentions && Object.keys(mentions).length) targetID = Object.keys(mentions)[0];
				else if (args[1] && /^\d{5,}$/.test(args[1])) targetID = args[1];
				else if (messageReply && messageReply.senderID) {
					const idInReply = String(messageReply.body || "").trim().match(/^\d{5,}$/);
					targetID = idInReply ? idInReply[0] : String(messageReply.senderID);
				}

				let target = user;
				let targetState = state;
				let name = user.name || "Facebook User";
				if (String(targetID) !== String(senderID)) {
					target = await usersData.get(targetID) || {};
					targetState = ensureState(target);
					name = (mentions && mentions[targetID]) || target.name || "Facebook User";
				}

				let buffer = null;
				try {
					const avatarBuf = await getAvatarBuffer(usersData, targetID);
					buffer = await imageCard(name, targetID, TASKS, targetState, p, avatarBuf);
				}
				catch (e) { buffer = null; }

				if (buffer) {
					const cacheDir = path.join(__dirname, "cache");
					await fs.ensureDir(cacheDir);
					const file = path.join(cacheDir, `daily_task_${Date.now()}.png`);
					await fs.writeFile(file, buffer);
					const payload = { body: TASK_CAPTION, attachment: fs.createReadStream(file) };
					const cleanup = () => { if (fs.existsSync(file)) fs.unlinkSync(file); };
					return (message && typeof message.reply === "function")
						? message.reply(payload, cleanup)
						: api.sendMessage(payload, threadID, cleanup, messageID);
				}
				return reply(TASK_CAPTION);
			}

			if (sub === "claim") {
				const which = String(args[1] || "all").toLowerCase();
				let chosen;
				if (which === "all") chosen = TASKS;
				else {
					const n = Number(which);
					if (!Number.isInteger(n) || n < 1 || n > TASKS.length)
						return reply(bold("INVALID TASK") + `\nUse ${p}daily claim all or ${p}daily claim 1 to ${TASKS.length}.`);
					chosen = [TASKS[n - 1]];
				}

				const doneNames = [];
				let coin = 0;
				for (const t of chosen) {
					const progress = Number(state.progress[t.key] || 0);
					if (progress < t.target || state.claimed[t.key]) continue;
					state.claimed[t.key] = true;
					coin += t.reward;
					doneNames.push(t);
				}

				if (!doneNames.length)
					return reply(bold("NOTHING TO CLAIM") + "\nFinish the task first, or it was already claimed.");

				await usersData.set(senderID, user.data.daily, "data.daily");
				await usersData.addMoney(senderID, coin);

				let out = bold("TASK REWARD CLAIMED") + "\n";
				for (const t of doneNames) out += `  ${t.title} -> +${moneyText(t.reward)}\n`;
				out += bold("Total") + `: +${moneyText(coin)}\n`;
				out += bold("Made with") + " 🤍 " + bold("by") + " 0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ";
				return reply(out);
			}

			return reply(bold("DAILY COMMANDS") + "\n" +
				`${p}daily - claim ${moneyText(DAILY_REWARD.coin)} coin and ${DAILY_REWARD.exp} exp\n` +
				`${p}daily task - view your ${TASKS.length} daily tasks (full clear $${moneyText(FULL_CLEAR_REWARD)})\n` +
				`${p}daily claim all - claim all finished tasks\n` +
				`${p}daily claim 1 - claim task 1 to ${TASKS.length}`);
		} catch (err) {
			console.error("[daily]", err);
			try { api.setMessageReaction("❌", messageID, () => {}, true); }
			catch (e) { }
			return reply(bold("DAILY ERROR") + "\n" + (err.message || err));
		}
	}
};
