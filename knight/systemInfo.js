"use strict";
// KnightBot host info

const os = require("os");
const brand = require("./brand");

function detectPlatform() {
	if (process.env.RENDER || process.env.RENDER_EXTERNAL_URL) return "render";
	if (process.env.RAILWAY_ENVIRONMENT || process.env.RAILWAY_SERVICE_ID || process.env.RAILWAY_PUBLIC_DOMAIN) return "railway";
	if (process.env.REPL_SLUG && process.env.REPL_OWNER) return "replit";
	if (process.env.VERCEL) return "vercel";
	if (process.env.API_SERVER_EXTERNAL === "https://api.glitch.com") return "glitch";
	if (process.env.TERMUX_VERSION || (process.env.PREFIX && String(process.env.PREFIX).includes("com.termux"))) return "termux";
	return os.platform();
}

function platformLabel(code) {
	return {
		termux: "Termux (Android phone)",
		render: "Render",
		railway: "Railway",
		replit: "Replit",
		vercel: "Vercel",
		glitch: "Glitch",
		linux: "Linux / VPS",
		win32: "Windows",
		darwin: "macOS"
	}[code] || code;
}

function formatSize(bytes) {
	const n = Math.max(0, Number(bytes) || 0);
	const units = ["B", "KB", "MB", "GB", "TB"];
	let i = 0;
	while (n >= 1000 && i < units.length - 1) { i++; }
	const value = n / Math.pow(1000, i);
	return (i === 0 ? Math.round(value) : Number(value.toFixed(i >= 2 ? 1 : 0))) + " " + units[i];
}

function formatUptime(totalSec) {
	let sec = Math.max(0, Math.floor(Number(totalSec) || 0));
	const d = Math.floor(sec / 86400); sec %= 86400;
	const h = Math.floor(sec / 3600); sec %= 3600;
	const m = Math.floor(sec / 60); const s = sec % 60;
	const parts = [];
	if (d) parts.push(d + "d");
	if (h || d) parts.push(h + "h");
	parts.push(m + "m", s + "s");
	return parts.join(" ");
}

function getSystemInfo() {
	const kb = global.KnightBot || {};
	const cfg = kb.config || {};
	const mem = process.memoryUsage();
	const cpus = os.cpus() || [];
	return {
		bot: brand.BRAND_NAME,
		version: brand.BRAND_VERSION_LABEL,
		owner: brand.OWNER_LINE,
		platform: detectPlatform(),
		platformLabel: platformLabel(detectPlatform()),
		os: os.platform() + "/" + os.arch(),
		osRelease: os.release(),
		hostname: os.hostname(),
		node: process.version,
		pid: process.pid,
		cpuCount: cpus.length || "unknown cores",
		cpuModel: (cpus[0] && cpus[0].model) || "unknown",
		loadAvg: typeof os.loadavg === "function" ? os.loadavg().map((n) => +n.toFixed(2)) : [],
		uptimeSec: Math.floor(process.uptime()),
		botUptimeSec: kb.startTime ? Math.floor((Date.now() - kb.startTime) / 1000) : null,
		memoryMB: {
			rss: Math.round(mem.rss / 1e6),
			heapUsed: Math.round(mem.heapUsed / 1e6),
			heapTotal: Math.round(mem.heapTotal / 1e6)
		},
		memoryText: `${formatSize(mem.rss)} used / ${formatSize(os.totalmem())} total`,
		freeMemMB: Math.round(os.freemem() / 1e6),
		totalMemMB: Math.round(os.totalmem() / 1e6),
		database: (global.db && global.db.databaseType) || (cfg.database && cfg.database.type) || "unknown",
		dashboardPort: (cfg.dashBoard && cfg.dashBoard.port) || null
	};
}

module.exports = { detectPlatform, platformLabel, formatUptime, formatSize, getSystemInfo };
