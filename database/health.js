"use strict";

// KnightBot V1 DB health

const fs = require("fs");
const path = require("path");
const { resolveDatabaseConfig, redactMongoUri } = require("./config");

const DATA_DIR = path.join(__dirname, "data");

function withTimeout(promise, ms) {
	return Promise.race([
		promise,
		new Promise((_, reject) => setTimeout(() => reject(new Error(`timed out after ${ms}ms`)), ms))
	]);
}

function countJsonArray(fileName) {
	const file = path.join(DATA_DIR, fileName);
	if (!fs.existsSync(file)) return null;
	const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
	return Array.isArray(parsed) ? parsed.length : null;
}

async function checkDatabase(opts = {}) {
	const started = Date.now();
	let botConfig = null;
	try {
		botConfig = (global.KnightBot && global.KnightBot.config) || require("../config.json");
	} catch (_) {}
	const resolved = resolveDatabaseConfig(botConfig || {});
	const activeType = (global.db && global.db.databaseType) || resolved.type;

	let counts = null;
	let detail = "";
	let ok = true;

	const threadsData = global.db && global.db.threadsData;
	const usersData = global.db && global.db.usersData;
	if (!opts.light && threadsData && usersData) {
		try {
			const [threads, users] = await Promise.all([
				withTimeout(Promise.resolve().then(() => threadsData.getAll()), 3000),
				withTimeout(Promise.resolve().then(() => usersData.getAll()), 3000)
			]);
			counts = { threads: Array.isArray(threads) ? threads.length : null, users: Array.isArray(users) ? users.length : null };
		} catch (err) {
			ok = false;
			detail = String((err && err.message) || err);
		}
	} else if (!opts.light) {
		try {
			counts = { threads: countJsonArray("threadsData.json"), users: countJsonArray("usersData.json") };
		} catch (err) {
			ok = false;
			detail = "JSON fallback files unreadable: " + String((err && err.message) || err);
		}
	}

	const result = {
		ok,
		type: resolved.type,
		activeType,
		latencyMs: Date.now() - started,
		counts,
		fallbackToJson: resolved.fallbackToJson
	};
	if (resolved.type === "mongodb") result.mongo = redactMongoUri(resolved.mongoUri);
	if (resolved.type === "sqlite") {
		const sqliteFile = path.join(DATA_DIR, "data.sqlite");
		result.sqliteFile = fs.existsSync(sqliteFile) ? { exists: true, bytes: fs.statSync(sqliteFile).size } : { exists: false };
		if (!opts.light && activeType === "sqlite" && !result.sqliteFile.exists && !counts) ok = result.ok = false;
	}
	if (detail) result.detail = detail;
	return result;
}

module.exports = { checkDatabase, DATA_DIR };
