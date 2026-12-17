"use strict";

// KnightBot V1 DB config

function resolveDatabaseConfig(botConfig) {
	const cfg = (botConfig && botConfig.database) || {};
	const wanted = String(cfg.type || "sqlite").toLowerCase();
	const type = ["mongodb", "sqlite", "json"].includes(wanted) ? wanted : "sqlite";
	return {
		type,
		mongoUri: process.env.MONGODB_URI || process.env.MONGODB_URL || cfg.uriMongodb || "",
		fallbackToJson: cfg.fallbackToJson !== false,
		autoSyncWhenStart: cfg.autoSyncWhenStart === true,
		autoSyncMinIntervalMs: Number(cfg.autoSyncMinIntervalMs) || 21600000
	};
}

function redactMongoUri(uri) {
	const raw = String(uri || "").trim();
	if (!raw) return "[not set]";
	if (/placeholder|enter your/i.test(raw)) return "[placeholder in config.json]";
	try {
		const url = new URL(raw);
		return `${url.protocol}//${url.hostname}${url.port ? ":" + url.port : ""}${url.pathname}`;
	} catch (_) {
		return "[set, unparseable]";
	}
}

module.exports = { resolveDatabaseConfig, redactMongoUri };
