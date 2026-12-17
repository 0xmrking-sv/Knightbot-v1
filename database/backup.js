"use strict";

// KnightBot V1 DB backup

const fs = require("fs-extra");
const path = require("path");

const DATA_DIR = path.join(__dirname, "data");
const BACKUP_DIR = path.join(__dirname, "backups");
const FILES = ["threadsData.json", "usersData.json", "globalData.json", "dashBoardData.json", "data.sqlite"];

async function pruneOldBackups(keep) {
	let entries = [];
	try {
		entries = await fs.readdir(BACKUP_DIR);
	} catch (_) {
		return;
	}
	const dirs = [];
	for (const name of entries) {
		const full = path.join(BACKUP_DIR, name);
		try {
			const stat = await fs.stat(full);
			if (stat.isDirectory()) dirs.push({ name, full, mtime: stat.mtimeMs });
		} catch (_) {}
	}
	dirs.sort((a, b) => b.mtime - a.mtime);
	for (const old of dirs.slice(Math.max(0, keep))) {
		await fs.remove(old.full).catch(() => {});
	}
}

async function backupDatabase({ keep = 10 } = {}) {
	await fs.ensureDir(BACKUP_DIR);
	const stamp = new Date().toISOString().replace(/[:.]/g, "-");
	const dir = path.join(BACKUP_DIR, stamp);
	await fs.ensureDir(dir);

	const copied = [];
	for (const name of FILES) {
		const src = path.join(DATA_DIR, name);
		if (await fs.pathExists(src)) {
			await fs.copy(src, path.join(dir, name));
			copied.push(name);
		}
	}
	if (!copied.length) throw new Error("Nothing to back up: no database files found in database/data/");

	await pruneOldBackups(Number(keep) || 10);
	return { backup: path.basename(dir), files: copied, at: new Date().toISOString() };
}

module.exports = { backupDatabase, BACKUP_DIR, DATA_DIR };
