"use strict";

// KnightBot V1 dashboard config

const { envBool } = require("../../knight/env");

function detectPlatform() {
	if (process.env.RENDER || process.env.RENDER_EXTERNAL_URL) return "render";
	if (process.env.RAILWAY_ENVIRONMENT || process.env.RAILWAY_SERVICE_ID || process.env.RAILWAY_PUBLIC_DOMAIN) return "railway";
	if (process.env.REPL_SLUG && process.env.REPL_OWNER) return "replit";
	if (process.env.VERCEL) return "vercel";
	if (process.env.API_SERVER_EXTERNAL === "https://api.glitch.com") return "glitch";
	if (process.env.TERMUX_VERSION || (process.env.PREFIX && String(process.env.PREFIX).includes("com.termux"))) return "termux";
	return "local";
}

function resolveDashboardConfig(botConfig) {
	const dash = (botConfig && botConfig.dashBoard) || {};
	const platform = detectPlatform();
	const hosted = ["render", "railway", "replit", "glitch"].includes(platform);
	const port = Number(process.env.PORT) || Number(dash.port) || 3001;
	return {
		platform,
		port,
		host: process.env.HOST || process.env.KNIGHTBOT_DASHBOARD_HOST || "0.0.0.0",
		// Proxy trust on hosted PaaS only.
		trustProxy: envBool("KNIGHTBOT_TRUST_PROXY", hosted),
		secureCookie: envBool("KNIGHTBOT_COOKIE_SECURE", false),
		expireVerifyCode: Number(dash.expireVerifyCode) || 300000
	};
}

function trimSlash(url) {
	return String(url || "").replace(/\/+$/, "");
}

function detectPublicUrl(cfg) {
	const explicit = trimSlash(process.env.KNIGHTBOT_PUBLIC_URL || process.env.PUBLIC_URL || "");
	if (explicit) return explicit;
	if (process.env.RENDER_EXTERNAL_URL) return trimSlash(process.env.RENDER_EXTERNAL_URL);
	if (process.env.RAILWAY_PUBLIC_DOMAIN) return `https://${process.env.RAILWAY_PUBLIC_DOMAIN}`;
	if (process.env.REPL_SLUG && process.env.REPL_OWNER) return `https://${process.env.REPL_SLUG}.${process.env.REPL_OWNER}.repl.co`;
	if (process.env.API_SERVER_EXTERNAL === "https://api.glitch.com" && process.env.PROJECT_DOMAIN) return `https://${process.env.PROJECT_DOMAIN}.glitch.me`;
	return `http://localhost:${(cfg && cfg.port) || 3001}`;
}

module.exports = { detectPlatform, resolveDashboardConfig, detectPublicUrl };
