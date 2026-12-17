"use strict";
// In-memory ring log: session-only, redacted, capped.

const MAX_ENTRIES = 200;
const MAX_MESSAGE = 300;
const entries = [];

function redact(text) {
	let out = String(text == null ? "" : text);
	out = out.replace(/("(?:cookie|token|password|passwd|secret|api[_-]?key|authorization)"\s*:\s*")[^"]*(")/gi, "$1[REDACTED]$2");
	out = out.replace(/((?:cookie|token|password|passwd|secret|api[_-]?key|authorization)\b\s*[:=]\s*)[^\s,;'"\]]+/gi, "$1[REDACTED]");
	out = out.replace(/\bBearer\s+[A-Za-z0-9._-]+/gi, "Bearer [REDACTED]");
	return out;
}

function record(level, source, message) {
	try {
		const now = Date.now();
		let msg;
		if (message instanceof Error) msg = message.message;
		else if (typeof message === "string") msg = message;
		else if (message == null) msg = "";
		else {
			try { msg = JSON.stringify(message); } catch (e) { msg = String(message); }
			if (msg === undefined) msg = String(message);
		}
		msg = redact(msg == null ? "" : msg);
		if (msg.length > MAX_MESSAGE) msg = msg.slice(0, MAX_MESSAGE);
		const entry = {
			level: String(level || "info").toLowerCase(),
			source: String(source || "unknown").slice(0, 100),
			message: msg,
			ts: now,
			time: new Date(now).toISOString()
		};
		entries.push(entry);
		if (entries.length > MAX_ENTRIES) entries.splice(0, entries.length - MAX_ENTRIES);
		return { ...entry };
	} catch (e) {
		return null;
	}
}

function getEntries(limit, errorOnly) {
	try {
		let list = entries;
		if (errorOnly) list = list.filter(entry => entry.level === "error");
		let n = limit == null ? list.length : parseInt(limit, 10);
		if (Number.isNaN(n)) n = list.length;
		if (n <= 0) return [];
		if (list.length > n) list = list.slice(list.length - n);
		return list.map(entry => ({ ...entry }));
	} catch (e) {
		return [];
	}
}

function clear() {
	try { entries.length = 0; } catch (e) { /* never throw */ }
}

function size() {
	try { return entries.length; } catch (e) { return 0; }
}

module.exports = { record, getEntries, clear, size };
