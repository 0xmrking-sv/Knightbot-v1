"use strict";
// KnightBot version source

const fs = require("fs");
const path = require("path");
const brand = require("./brand");
const { buildStructure } = require("./structure");

const ROOT = path.join(__dirname, "..");

function readJson(name) {
	try { return JSON.parse(fs.readFileSync(path.join(ROOT, name), "utf8")); }
	catch (_) { return null; }
}

function commandFiles() {
	try {
		return fs.readdirSync(path.join(ROOT, "scripts", "cmds")).filter((f) => f.endsWith(".js")).sort();
	} catch (_) { return []; }
}

function getVersionInfo() {
	const pkg = readJson("package.json") || {};
	return {
		version: pkg.version || "1.0.0",
		versionLabel: brand.BRAND_VERSION_LABEL,
		bot: brand.BRAND_NAME,
		owner: brand.OWNER_LINE
	};
}

function buildEntry(existing) {
	const info = getVersionInfo();
	const files = commandFiles();
	const prev = existing || {};
	return {
		version: info.version,
		date: prev.version === info.version && prev.date ? prev.date : new Date().toISOString(),
		bot: info.bot,
		versionLabel: info.versionLabel,
		owner: info.owner,
		base: prev.base || "ᴋɴꫝɢʜᴛʙᴏᴛ V1 own structure (index.js supervisor + KnightBot.js engine + knight/ core), one account.txt login.",
		changes: Array.isArray(prev.changes) && prev.changes.length ? prev.changes : ["ᴋɴꫝɢʜᴛʙᴏᴛ V1"],
		structure: buildStructure(),
		commands: { count: files.length, files }
	};
}

function syncManifests() {
	const current = readJson("version.json") || readJson("versions.json");
	const prev = current && current[0] ? current[0] : null;
	const text = JSON.stringify([buildEntry(prev)], null, 2) + "\n";
	fs.writeFileSync(path.join(ROOT, "version.json"), text);
	fs.writeFileSync(path.join(ROOT, "versions.json"), text);
	return JSON.parse(text)[0];
}

module.exports = { getVersionInfo, buildEntry, syncManifests, commandFiles };
