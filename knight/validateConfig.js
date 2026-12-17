"use strict";

// KnightBot config validation

function validateConfig(config, configCommands) {
	const problems = [];
	const warnings = [];

	if (!config || typeof config !== "object") {
		problems.push("config.json is empty or is not a JSON object");
	} else {
		if (!config.prefix) problems.push("prefix is missing in config.json");
		if (!config.facebookAccount)
			warnings.push("facebookAccount block is missing (account.txt login still works)");
		if (!Array.isArray(config.adminBot))
			warnings.push("adminBot is not an array in config.json");
		if (!Array.isArray(config.developer))
			warnings.push("developer is not an array in config.json");
		const port = config.dashBoard && config.dashBoard.port;
		if (port !== undefined && (!Number.isInteger(Number(port)) || Number(port) <= 0 || Number(port) > 65535))
			problems.push(`dashBoard.port "${port}" is not a valid TCP port`);
		const dbType = config.database && config.database.type;
		if (dbType && !["sqlite", "mongodb", "json"].includes(String(dbType).toLowerCase()))
			warnings.push(`database.type "${dbType}" is not one of sqlite/mongodb/json`);
	}

	if (!configCommands || typeof configCommands !== "object") {
		warnings.push("configCommands.json is empty or is not a JSON object");
	} else if (!configCommands.envCommands) {
		warnings.push("configCommands.envCommands is missing (per-command settings use defaults)");
	}

	return { ok: problems.length === 0, problems, warnings };
}

function logValidation(result, logFn) {
	const log = typeof logFn === "function" ? logFn : console.warn;
	for (const problem of result.problems) log(`[KNIGHTBOT CONFIG] ${problem}`);
	for (const warning of result.warnings) log(`[KNIGHTBOT CONFIG] ${warning}`);
	if (result.ok && !result.warnings.length) log("[KNIGHTBOT CONFIG] config OK");
}

module.exports = { validateConfig, logValidation };
