"use strict";

// KnightBot logger

const brand = require("./brand");

function jsonMode() {
	const raw = process.env.KNIGHTBOT_LOG_JSON;
	return raw === "1" || String(raw).toLowerCase() === "true";
}

function format(level, tag, msg) {
	if (jsonMode()) {
		return JSON.stringify({
			ts: new Date().toISOString(),
			level: String(level || "info"),
			tag: String(tag || ""),
			msg: String(msg == null ? "" : msg),
			bot: brand.BRAND_NAME_ASCII,
			version: brand.BRAND_VERSION_LABEL
		});
	}
	let tz = "Asia/Dhaka";
	try { const z = global.KnightBot && global.KnightBot.config && global.KnightBot.config.timeZone; if (z) tz = String(z); } catch (_e) {}
	const time = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }).format(new Date());
	return `[${time}] [${tag}] ${msg}`;
}

module.exports = { format, jsonMode };
