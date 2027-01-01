"use strict";

// KnightCore activity tracker (exclusive to KnightBot).
// Records the last real message activity per group in a bounded
// in-memory map so gcscan can tell active groups from dead ones
// without burning Facebook GraphQL quota on info calls. Entries are
// never persisted: after a restart groups simply start as "no data"
// until they produce traffic again.

const MAX_TRACKED = 2000;
const map = new Map();

function touch(threadID, senderID, ts) {
	if (!threadID) return;
	const key = String(threadID);
	const now = Number(ts) || Date.now();
	const prev = map.get(key);
	map.set(key, {
		threadID: key,
		lastSender: String(senderID || ""),
		lastAt: now,
		firstAt: prev ? prev.firstAt : now,
		count: (prev ? prev.count : 0) + 1
	});
	if (map.size > MAX_TRACKED) {
		let oldestKey = null;
		let oldestAt = Infinity;
		for (const [k, v] of map) {
			if (v.lastAt < oldestAt) { oldestAt = v.lastAt; oldestKey = k; }
		}
		if (oldestKey) map.delete(oldestKey);
	}
}

function lastAt(threadID) {
	const entry = map.get(String(threadID));
	return entry ? entry.lastAt : 0;
}

function snapshot(threadID) {
	const entry = map.get(String(threadID));
	return entry ? { ...entry } : null;
}

function stats() {
	return { tracked: map.size, max: MAX_TRACKED };
}

function _clear() { map.clear(); }

module.exports = { touch, lastAt, snapshot, stats, _clear, MAX_TRACKED };
