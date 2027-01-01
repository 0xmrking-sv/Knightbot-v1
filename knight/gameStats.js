"use strict";
// KnightBot per-game stats + leaderboard

const EMPTY = { plays: 0, wins: 0, losses: 0, bestWin: 0, totalWon: 0, totalLost: 0, net: 0 };

function statsOf(userData, game) {
	const all = (userData && userData.data && userData.data.gameStats) || {};
	return { ...EMPTY, ...(all[game] || {}) };
}

async function record(usersData, uid, game, { bet = 0, payout = 0 } = {}) {
	try {
		if (!usersData || typeof usersData.get !== "function") return null;
		const fresh = await usersData.get(uid);
		if (!fresh) return null;
		const all = (fresh.data && fresh.data.gameStats) || {};
		const s = { ...EMPTY, ...(all[game] || {}) };
		const netDelta = Math.floor(Number(payout) || 0) - Math.floor(Number(bet) || 0);
		s.plays += 1;
		if (netDelta > 0) s.wins += 1;
		else s.losses += 1;
		s.totalWon += Math.max(0, Math.floor(Number(payout) || 0));
		s.totalLost += Math.max(0, Math.floor(Number(bet) || 0));
		s.net += netDelta;
		s.bestWin = Math.max(s.bestWin || 0, Math.floor(Number(payout) || 0));
		all[game] = s;
		await usersData.set(uid, all, "data.gameStats");
		return s;
	} catch (_) {
		return null;
	}
}

async function leaderboard(usersData, game, limit = 5) {
	try {
		const users = await usersData.getAll();
		const rows = [];
		for (const u of users || []) {
			if (!u || u.userID == null) continue;
			const s = statsOf(u, game);
			if (!s.plays) continue;
			rows.push({ userID: String(u.userID), name: u.name || String(u.userID), ...s });
		}
		return rows.sort((a, b) => b.net - a.net).slice(0, limit);
	} catch (_) {
		return [];
	}
}

function winRate(s) {
	const decided = (s.wins || 0) + (s.losses || 0);
	return decided ? Math.round(((s.wins || 0) / decided) * 100) : 0;
}

function formatNumber(n) {
	const v = Math.round(Number(n) || 0);
	if (Math.abs(v) >= 1e9) return (v / 1e9).toFixed(1) + "B";
	if (Math.abs(v) >= 1e6) return (v / 1e6).toFixed(1) + "M";
	if (Math.abs(v) >= 1e3) return (v / 1e3).toFixed(1) + "K";
	return String(v);
}

function textSummary(title, name, s, top) {
	const lines = [
		`🎮 ${title} STATS`,
		`👤 ${name}`,
		`Plays: ${s.plays} • Wins: ${s.wins} • Losses: ${s.losses}`,
		`Win rate: ${winRate(s)}% • Best win: $${formatNumber(s.bestWin)}`,
		`Won: $${formatNumber(s.totalWon)} • Lost: $${formatNumber(s.totalLost)} • Net: ${s.net >= 0 ? "+" : ""}$${formatNumber(s.net)}`
	];
	if (top && top.length) {
		lines.push("", "🏆 TOP PLAYERS");
		top.forEach((r, i) => lines.push(`${i + 1}. ${r.name} (${r.net >= 0 ? "+" : ""}$${formatNumber(r.net)})`));
	}
	return lines.join("\n");
}

module.exports = { statsOf, record, leaderboard, winRate, formatNumber, textSummary };
