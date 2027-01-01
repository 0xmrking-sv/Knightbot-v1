// KnightBot in-memory reminder scheduler (lost on restart).
"use strict";

let momentTz = null;
try {
	momentTz = require("moment-timezone");
} catch (_e) {
	momentTz = null;
}

const MAX_PENDING = 200;
const TICK_MS = 15000;
const UNIT_MS = { s: 1000, m: 60 * 1000, h: 60 * 60 * 1000, d: 24 * 60 * 60 * 1000 };
const MAX_DATE_MS = 8640000000000000;

const _items = [];
let _nextId = 1;
let _timer = null;
let _api = null;

function parseDuration(token, nowMs) {
	if (typeof token !== "string") return null;
	const text = token.trim().toLowerCase();
	if (!text || !/^(?:\d+[smhd])+$/.test(text)) return null;
	const now = nowMs === undefined ? Date.now() : Number(nowMs);
	if (!Number.isFinite(now)) return null;
	let total = 0;
	const pattern = /(\d+)([smhd])/g;
	let match;
	while ((match = pattern.exec(text)) !== null) {
		total += Number(match[1]) * UNIT_MS[match[2]];
		if (!Number.isFinite(total)) return null;
	}
	if (!(total > 0)) return null;
	const dueAt = now + total;
	if (!Number.isFinite(dueAt) || Math.abs(dueAt) > MAX_DATE_MS) return null;
	return dueAt;
}

function parseAtTime(token, nowMs) {
	if (typeof token !== "string") return null;
	const match = token.trim().match(/^(\d{1,2}):(\d{2})$/);
	if (!match) return null;
	const hour = Number(match[1]);
	const minute = Number(match[2]);
	if (!(hour >= 0 && hour <= 23) || !(minute >= 0 && minute <= 59)) return null;
	const now = nowMs === undefined ? Date.now() : Number(nowMs);
	if (!Number.isFinite(now)) return null;
	const tz = global.KnightBot && global.KnightBot.config && global.KnightBot.config.timeZone
		? String(global.KnightBot.config.timeZone)
		: null;
	if (momentTz && tz && typeof momentTz.tz === "function" && momentTz.tz.zone && momentTz.tz.zone(tz)) {
		try {
			const local = momentTz.tz(now, tz);
			if (local && local.isValid()) {
				local.hour(hour).minute(minute).second(0).millisecond(0);
				const value = local.valueOf();
				if (Number.isFinite(value)) return value;
			}
		} catch (_e) {}
	}
	const date = new Date(now);
	date.setHours(hour, minute, 0, 0);
	const value = date.getTime();
	return Number.isFinite(value) ? value : null;
}

function add(input) {
	if (!input || typeof input !== "object") return null;
	if (_items.length >= MAX_PENDING) return null;
	const threadID = input.threadID;
	if (threadID === null || threadID === undefined || String(threadID) === "") return null;
	const text = input.text === null || input.text === undefined ? "" : String(input.text).trim();
	if (!text) return null;
	const dueAt = Number(input.dueAt);
	if (!Number.isFinite(dueAt)) return null;
	const item = { id: _nextId++, threadID: String(threadID), text, dueAt, createdAt: Date.now() };
	_items.push(item);
	return item;
}

function list(threadID) {
	const items = threadID === undefined || threadID === null || threadID === ""
		? _items.slice()
		: _items.filter(item => String(item.threadID) === String(threadID));
	items.sort((a, b) => (a.dueAt - b.dueAt) || (a.id - b.id));
	return items;
}

function cancel(id) {
	const num = Number(id);
	if (!Number.isFinite(num)) return false;
	const index = _items.findIndex(item => item.id === num);
	if (index === -1) return false;
	_items.splice(index, 1);
	return true;
}

async function tick(api) {
	if (api && (typeof api === "object" || typeof api === "function")) _api = api;
	try {
		const now = Date.now();
		const due = [];
		for (let i = _items.length - 1; i >= 0; i--) {
			if (_items[i].dueAt <= now) {
				due.unshift(_items[i]);
				_items.splice(i, 1);
			}
		}
		for (const item of due) {
			try {
				if (!_api || typeof _api.sendMessage !== "function")
					throw new Error("no api available to deliver reminder");
				await _api.sendMessage(`⏰ Reminder: ${item.text}`, item.threadID);
			} catch (err) {
				try {
					console.error(`[scheduler] failed to deliver reminder #${item.id} to ${item.threadID}: ${err && err.message ? err.message : err}`);
				} catch (_e) {}
			}
		}
		return due.length;
	} catch (err) {
		try {
			console.error(`[scheduler] tick failed: ${err && err.message ? err.message : err}`);
		} catch (_e) {}
		return 0;
	}
}

function start(api) {
	if (api) _api = api;
	if (_timer) return _timer;
	_timer = setInterval(() => { void tick(); }, TICK_MS);
	if (_timer && typeof _timer.unref === "function") _timer.unref();
	return _timer;
}

function stop() {
	if (_timer) {
		clearInterval(_timer);
		_timer = null;
	}
}

module.exports = {
	MAX_PENDING,
	TICK_MS,
	_items,
	add,
	list,
	cancel,
	start,
	stop,
	tick,
	parseDuration,
	parseAtTime
};
