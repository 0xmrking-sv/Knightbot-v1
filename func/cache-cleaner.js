"use strict";
// Periodic cache cleaner.
//
// Many commands download media to a temp file before sending it and only
// unlink it in a send callback. If the send fails, the process restarts or
// the user closes the app mid-download, those files stay forever:
// scripts/cmds/tmp had fixed names like <uid>_wanted.png and grew without
// bound. This sweeper deletes stale files from the known cache/tmp dirs on
// bot start and every 10 minutes.
//
// Safety:
//   - only files older than MAX_AGE (30 min by default) are touched, so an
//     in-flight download is never deleted under a running command;
//   - persistent state files (power/silent/sigmaboy bans, canvas assets that
//     are re-downloaded on boot) are protected by name;
//   - a missing dir or a locked file is ignored, never thrown.
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const MAX_AGE_MS = Math.max(10, Number(process.env.KNIGHTBOT_CACHE_MAX_AGE_MIN || 30)) * 60 * 1000;
const INTERVAL_MS = 10 * 60 * 1000;
const MAX_DEPTH = 2;

// Files that are state/assets, not disposable cache.
const PROTECTED = new Set([
	".gitkeep",
	"power.json",
	"power_stats.json",
	"silent.json",
	"data.json",
	"sigmaboy_data.json",
	"marriedv4.png" // married3 re-downloads it on boot, but protecting it costs nothing
]);

const DIRS = [
	"scripts/cmds/cache",
	"scripts/cmds/temp",
	"scripts/cmds/tmp",
	"scripts/events/tmp",
	"cache",
	"tmp"
];

function cleanDir(dir, now, depth) {
	const result = { removed: 0, bytes: 0, kept: 0 };
	let entries;
	try { entries = fs.readdirSync(dir, { withFileTypes: true }); }
	catch (_) { return result; }

	for (const entry of entries) {
		const full = path.join(dir, entry.name);
		if (PROTECTED.has(entry.name)) { result.kept++; continue; }
		if (entry.isDirectory()) {
			if (depth >= MAX_DEPTH) continue;
			const sub = cleanDir(full, now, depth + 1);
			result.removed += sub.removed;
			result.bytes += sub.bytes;
			result.kept += sub.kept;
			continue;
		}
		if (!entry.isFile()) continue;
		try {
			const st = fs.statSync(full);
			if (now - st.mtimeMs < MAX_AGE_MS) { result.kept++; continue; }
			fs.unlinkSync(full);
			result.removed++;
			result.bytes += st.size;
		} catch (_) { /* locked or already gone */ }
	}
	return result;
}

function cleanAll(log = true) {
	const now = Date.now();
	const total = { removed: 0, bytes: 0 };
	for (const rel of DIRS) {
		const r = cleanDir(path.join(ROOT, rel), now, 0);
		total.removed += r.removed;
		total.bytes += r.bytes;
	}
	if (log && total.removed)
		console.log(`[CACHE] Cleaned ${total.removed} stale file(s), freed ${(total.bytes / 1048576).toFixed(1)} MB.`);
	return total;
}

let timer = null;
function start() {
	if (timer) return;
	cleanAll();
	timer = setInterval(() => cleanAll(), INTERVAL_MS);
	if (typeof timer.unref === "function") timer.unref();
}

module.exports = { cleanAll, start, MAX_AGE_MS };
