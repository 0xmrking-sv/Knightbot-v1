"use strict";

// KnightBot V1 health + DB backup

const brand = require("../../knight/brand");
const metrics = require("../../knight/metrics");
const { checkDatabase } = require("../../database/health");
const { backupDatabase } = require("../../database/backup");

function createHealthHandler(deps = {}) {
	return async (req, res) => {
		let db = null;
		try {
			db = await checkDatabase({ light: req.query.light === "1" });
		} catch (err) {
			db = { ok: false, detail: String((err && err.message) || err) };
		}
		res.json({
			status: db && db.ok ? "ok" : "degraded",
			bot: brand.BRAND_NAME,
			version: brand.BRAND_VERSION_LABEL,
			platform: deps.platform || "local",
			uptimeSec: Math.floor(process.uptime()),
			memoryMB: Math.round(process.memoryUsage().rss / 1048576),
			db,
			knight: metrics.snapshot()
		});
	};
}

function createDbBackupHandler() {
	return async (req, res) => {
		try {
			const result = await backupDatabase();
			res.json({ status: "success", ...result });
		} catch (err) {
			res.status(500).json({ status: "error", message: String((err && err.message) || err) });
		}
	};
}

module.exports = { createHealthHandler, createDbBackupHandler };
