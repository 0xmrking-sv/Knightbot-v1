"use strict";
// Wheel of fortune: one spin, weighted segments. Economy bet game.

const OWNER_LINE = "ᴋɴꫝɢʜᴛʙᴏᴛᴍᴀᴅᴇ ʙʏ 0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ";
const SEGMENTS = [
	{ mult: 0, weight: 0.42, label: "0x" },
	{ mult: 0.5, weight: 0.25, label: "0.5x" },
	{ mult: 1.2, weight: 0.17, label: "1.2x" },
	{ mult: 2, weight: 0.10, label: "2x" },
	{ mult: 4, weight: 0.045, label: "4x" },
	{ mult: 12, weight: 0.015, label: "12x" }
];

const running = new Set();

function compact(v) {
	if (global.utils && typeof global.utils.formatCompact === "function") return global.utils.formatCompact(v);
	return String(Math.round(Number(v) || 0));
}

function parseBet(v) {
	if (global.utils && typeof global.utils.parseMoney === "function") return global.utils.parseMoney(v);
	return parseInt(String(v), 10);
}

async function moneyOf(usersData, id) {
	try {
		const u = await usersData.get(id);
		return Math.max(0, Math.floor(Number(u && u.money) || 0));
	} catch (_) { return 0; }
}

async function pay(usersData, id, delta) {
	try {
		if (typeof usersData.addMoney === "function") return await usersData.addMoney(id, delta);
	} catch (_) {}
	const bal = await moneyOf(usersData, id);
	await usersData.set(id, { money: Math.max(0, bal + delta) });
}

function pickSegment() {
	let r = Math.random();
	for (let i = 0; i < SEGMENTS.length; i++) {
		if (r < SEGMENTS[i].weight) return i;
		r -= SEGMENTS[i].weight;
	}
	return SEGMENTS.length - 1;
}

function stripText(pointerIndex) {
	const cells = SEGMENTS.map((s, i) => (i === pointerIndex ? `▶${s.label}◀` : `${s.label}`));
	return `🎡 WHEEL\n[ ${cells.join(" | ")} ]`;
}

const sleep = (ms) => new Promise((res) => setTimeout(res, ms));

module.exports = {
	config: {
		name: "wheel",
		aliases: ["spin", "wheeloffortune"],
		version: "1.0.0",
		author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
		countDown: 4,
		role: 0,
		category: "game",
		shortDescription: { en: "Wheel of fortune: spin for up to 12x your bet" },
		guide: { en: "{pn} <bet> — spin the wheel. Segments: 0x / 0.5x / 1.2x / 2x / 4x / 12x." }
	},

	onStart: async function ({ message, event, args, usersData, api }) {
		if (await require("../../knight/gameCard").handleInfoCommand({ api, event, usersData, message, args, game: "wheel", title: "WHEEL OF FORTUNE", owner: OWNER_LINE })) return;
		const bet = Math.floor(parseBet(args[0]));
		if (!Number.isFinite(bet) || bet < 100 || bet > 1000000)
			return message.reply("❌ Bet must be 100 to 1,000,000 coins.");
		const senderID = String(event.senderID);
		if (running.has(senderID))
			return message.reply("⏳ Your wheel is already spinning.");
		const balance = await moneyOf(usersData, senderID);
		if (balance < bet)
			return message.reply(`❌ You need $${compact(bet)} coins (balance $${compact(balance)}).`);

		running.add(senderID);
		try {
			await pay(usersData, senderID, -bet);
			const landed = pickSegment();
			const seg = SEGMENTS[landed];

			let spinInfo = null;
			try {
				spinInfo = await message.reply(`🎡 Spinning your $${compact(bet)} wheel...`);
				if (spinInfo && spinInfo.messageID && api && typeof api.editMessage === "function") {
					for (let step = 0; step < 6; step++) {
						try { await api.editMessage(spinInfo.messageID, stripText(step % SEGMENTS.length)); } catch (_) { break; }
						await sleep(250);
					}
				}
			} catch (_) {}

			const payout = Math.min(5000000, Math.floor(bet * seg.mult));
			if (payout > 0) await pay(usersData, senderID, payout);
			await require("../../knight/gameStats").record(usersData, senderID, "wheel", { bet, payout });
			const newBalance = await moneyOf(usersData, senderID);

			return message.reply(
				`${stripText(landed)}\n\n` +
				(payout > 0
					? `🎉 Landed ${seg.label} — won $${compact(payout)} coins!`
					: `💀 Landed 0x — lost $${compact(bet)} coins.`) +
				`\n💰 Balance: $${compact(newBalance)}\n\n${OWNER_LINE}`
			);
		} finally {
			running.delete(senderID);
		}
	}
};
