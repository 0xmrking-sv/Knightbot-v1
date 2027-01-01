"use strict";
// In-memory command stats: session-only, never stores args or bodies.

const MAX_COMMANDS = 1000;
const MAX_MESSAGE = 300;
const commands = new Map();

function cleanName(name) {
	try { return String(name == null ? "" : name).trim().toLowerCase().slice(0, 100); } catch (e) { return ""; }
}

function cleanMessage(error) {
	try {
		if (error == null || error === true) return "error";
		let msg = error instanceof Error ? error.message : (typeof error === "string" ? error : (error.message || String(error)));
		msg = String(msg == null ? "" : msg);
		msg = msg.replace(/((?:cookie|token|password|passwd|secret|api[_-]?key|authorization)\b\s*[:=]\s*)[^\s,;'"\]]+/gi, "$1[REDACTED]");
		return msg.length > MAX_MESSAGE ? msg.slice(0, MAX_MESSAGE) : msg;
	} catch (e) { return ""; }
}

function copy(entry) {
	if (!entry) return null;
	return {
		name: entry.name,
		count: entry.count,
		errors: entry.errors,
		totalMs: entry.totalMs,
		maxMs: entry.maxMs,
		avgMs: entry.count ? Math.round(entry.totalMs / entry.count) : 0,
		lastAt: entry.lastAt,
		lastError: entry.lastError ? { at: entry.lastError.at, message: entry.lastError.message } : null
	};
}

function getOrCreate(name) {
	let entry = commands.get(name);
	if (entry) return entry;
	while (commands.size >= MAX_COMMANDS) {
		const first = commands.keys().next().value;
		if (first === undefined) break;
		commands.delete(first);
	}
	entry = { name, count: 0, errors: 0, totalMs: 0, maxMs: 0, lastAt: 0, lastError: null };
	commands.set(name, entry);
	return entry;
}

function begin(name) {
	try {
		const clean = cleanName(name);
		if (!clean) return null;
		return { name: clean, start: Date.now() };
	} catch (e) { return null; }
}

function end(token, error) {
	try {
		if (!token || typeof token !== "object" || token._ended) return null;
		const name = cleanName(token.name);
		if (!name) return null;
		token._ended = true;
		const start = Number(token.start);
		const duration = Number.isFinite(start) ? Math.max(0, Date.now() - start) : 0;
		const entry = getOrCreate(name);
		entry.count += 1;
		entry.totalMs += duration;
		if (duration > entry.maxMs) entry.maxMs = duration;
		entry.lastAt = Date.now();
		if (error) {
			entry.errors += 1;
			entry.lastError = { at: Date.now(), message: cleanMessage(error) || "error" };
		}
		return copy(entry);
	} catch (e) { return null; }
}

function getCommand(name) {
	try { return copy(commands.get(cleanName(name))); } catch (e) { return null; }
}

function top(n, score) {
	try {
		let limit = parseInt(n, 10);
		if (Number.isNaN(limit) || limit <= 0) limit = 10;
		limit = Math.min(limit, MAX_COMMANDS);
		return Array.from(commands.values())
			.sort((a, b) => (score(b) - score(a)) || (b.count - a.count) || String(a.name).localeCompare(String(b.name)))
			.slice(0, limit)
			.map(copy);
	} catch (e) { return []; }
}

function topByCount(n) { return top(n, entry => entry.count); }
function topByAvgMs(n) { return top(n, entry => entry.count ? entry.totalMs / entry.count : 0); }
function topByErrors(n) { return top(n, entry => entry.errors); }

function clear() {
	try { commands.clear(); } catch (e) { /* never throw */ }
}

module.exports = { begin, end, getCommand, topByCount, topByAvgMs, topByErrors, clear };
