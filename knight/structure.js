"use strict";
// KnightBot structure manifest

const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");

function countLoadable(rel) {
	try {
		return fs.readdirSync(path.join(ROOT, rel)).filter((f) => f.endsWith(".js") && !f.endsWith(".eg.js") && !f.endsWith(".dev.js")).length;
	} catch (_) { return 0; }
}

function countFiles(rel, ext) {
	try {
		return fs.readdirSync(path.join(ROOT, rel)).filter((f) => !ext || f.endsWith(ext)).length;
	} catch (_) { return 0; }
}

function buildStructure() {
	return [
		{ layer: "supervisor", file: "index.js" },
		{ layer: "engine", file: "KnightBot.js" },
		{ layer: "core", dir: "knight/", files: countFiles("knight", ".js") },
		{ layer: "login", dir: "bot/login/", files: countFiles("bot/login", ".js") },
		{ layer: "handlers", dir: "bot/handler/", files: countFiles("bot/handler", ".js") },
		{ layer: "commands", dir: "scripts/cmds/", files: countLoadable("scripts/cmds") },
		{ layer: "games", dir: "games/cmds/", files: countLoadable("games/cmds") },
		{ layer: "events", dir: "scripts/events/", files: countLoadable("scripts/events") },
		{ layer: "pair", dir: "pair/" },
		{ layer: "dashboard", dir: "dashboard/", serverFiles: countFiles("dashboard/server", ".js") },
		{ layer: "database", dir: "database/", controllers: countFiles("database/controller", ".js") },
		{ layer: "messenger-api", dir: "fb-chat-api/" },
		{ layer: "languages", dir: "languages/", files: countFiles("languages", ".lang") },
		{ layer: "version", file: "version.json + versions.json" }
	];
}

module.exports = { buildStructure, ROOT };
