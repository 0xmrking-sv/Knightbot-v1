"use strict";
// KnightBot command control overrides

const fs = require("fs");
const path = require("path");

const FILE = path.join(__dirname, "..", "database", "data", "cmdControl.json");
let state = { locked: {}, roles: {} };
let loaded = false;

function load() {
	if (loaded) return state;
	try {
		const raw = JSON.parse(fs.readFileSync(FILE, "utf8"));
		if (raw && typeof raw === "object") state = { locked: raw.locked || {}, roles: raw.roles || {} };
	} catch (_) {}
	loaded = true;
	return state;
}

function save() {
	try { fs.writeFileSync(FILE, JSON.stringify(state, null, 2) + "\n"); } catch (_) {}
}

function keyOf(name) { return String(name || "").toLowerCase(); }

function isLocked(name) { return !!load().locked[keyOf(name)]; }

function lock(name, on) {
	load();
	if (on) state.locked[keyOf(name)] = true;
	else delete state.locked[keyOf(name)];
	save();
}

function getRoleOverride(name) {
	const v = load().roles[keyOf(name)];
	return Number.isInteger(v) ? v : null;
}

function setRole(name, role) {
	load();
	state.roles[keyOf(name)] = role;
	save();
}

function getState() {
	load();
	return JSON.parse(JSON.stringify(state));
}

module.exports = { isLocked, lock, getRoleOverride, setRole, getState, FILE };
