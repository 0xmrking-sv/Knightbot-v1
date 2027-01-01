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
	const time = new Date().toTimeString().split(" ")[0];
	return `[${time}] [${tag}] ${msg}`;
}

module.exports = { format, jsonMode };
