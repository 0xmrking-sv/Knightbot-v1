"use strict";

// KnightBot env (legacy ALIYA_* accepted)

function applyLegacyEnvAliases(env = process.env) {
	let copied = 0;
	for (const key of Object.keys(env)) {
		if (!key.startsWith("ALIYA_")) continue;
		const next = "KNIGHTBOT_" + key.slice("ALIYA_".length);
		if (env[next] === undefined) {
			env[next] = env[key];
			copied++;
		}
	}
	return copied;
}

function env(name, fallback) {
	const value = process.env[name];
	return value === undefined || value === "" ? fallback : value;
}

function envInt(name, fallback) {
	const raw = process.env[name];
	if (raw === undefined || raw === "") return fallback;
	const n = Number(raw);
	return Number.isFinite(n) ? Math.trunc(n) : fallback;
}

function envBool(name, fallback = false) {
	const raw = process.env[name];
	if (raw === undefined || raw === "") return fallback;
	return ["1", "true", "yes", "on"].includes(String(raw).toLowerCase());
}

module.exports = { applyLegacyEnvAliases, env, envInt, envBool };
