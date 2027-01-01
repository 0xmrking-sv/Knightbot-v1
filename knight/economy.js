"use strict";
// KnightBot shared economy helpers for games

const WIN_CAP = 5000000;

function compact(v) {
	if (global.utils && typeof global.utils.formatCompact === "function") return global.utils.formatCompact(v);
	return String(Math.round(Number(v) || 0));
}

function parseBet(value) {
	if (global.utils && typeof global.utils.parseMoney === "function") return global.utils.parseMoney(value);
	const n = parseInt(String(value || "").replace(/,/g, ""), 10);
	return Number.isFinite(n) ? n : NaN;
}

async function moneyOf(usersData, id) {
	try {
		const user = await usersData.get(id);
		return Math.max(0, Math.floor(Number(user && user.money) || 0));
	} catch (_) { return 0; }
}

async function pay(usersData, id, delta) {
	try {
		if (typeof usersData.addMoney === "function") return await usersData.addMoney(id, delta);
	} catch (_) {}
	const balance = await moneyOf(usersData, id);
	await usersData.set(id, { money: Math.max(0, balance + delta) });
}

async function takeBet(usersData, id, bet) {
	const balance = await moneyOf(usersData, id);
	if (balance < bet) return { ok: false, balance };
	await pay(usersData, id, -bet);
	return { ok: true, balance };
}

function capped(amount) {
	return Math.min(WIN_CAP, Math.max(0, Math.floor(Number(amount) || 0)));
}

module.exports = { WIN_CAP, compact, parseBet, moneyOf, pay, takeBet, capped };
