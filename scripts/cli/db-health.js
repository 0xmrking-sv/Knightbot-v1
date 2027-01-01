"use strict";

// KnightBot V1 DB health CLI

require("../../knight/env").applyLegacyEnvAliases();

const { checkDatabase } = require("../../database/health");

(async () => {
	const report = await checkDatabase().catch(err => ({ ok: false, detail: String((err && err.message) || err) }));
	console.log(JSON.stringify({ bot: "KNIGHTBOT", version: "V1", ...report }, null, 2));
	process.exit(report.ok ? 0 : 1);
})();
