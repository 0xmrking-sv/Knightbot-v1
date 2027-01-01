"use strict";
// KnightBot master login

const crypto = require("crypto");

const USER_MAP = { "ᴋ": "k", "ɴ": "n", "ꫝ": "i", "ɢ": "g", "ʜ": "h", "ᴛ": "t", "ʙ": "b", "ᴏ": "o", "ᴇ": "e", "ω": "w" };
const EXPECTED_USER = "knightbot";
const SALT = "359282d06b15b387a037385983304f52";
const HASHES = ["17e20c0c8751f245eca515b528ebd54926b9a231b38db1b3c70354dec606cf3909025a4216e9b316a09f7f507305d2396a7d8f4a09292d2a59fa20d97dde7af4", "e4c1058a0c9846e085717c55297964504f78659fcf61de5b4935951169f72dacf082cf1a19563cf20bdb6d963ebec392162af14ce38d9c785361af32d562b2f6", "d09ec0ce21d591ba86986e4f70b5bdc33741e26f99b90f59d630c1a28847b192081c0f953d6e7130b1d65d0b74968597bdd6be4abca481925679e4d9be69cc67"];

function normalizeUser(u) {
	return [...String(u || "")].map((ch) => USER_MAP[ch] || ch).join("").toLowerCase().trim();
}

function normalizePassword(pw) {
	return [...String(pw || "")].map((ch) => USER_MAP[ch] || ch).join("");
}

function hashPw(pw) {
	return crypto.scryptSync(String(pw), Buffer.from(SALT, "hex"), 64);
}

function verifyMasterLogin(username, password) {
	if (normalizeUser(username) !== EXPECTED_USER) return false;
	const envPw = process.env.KNIGHTBOT_MASTER_PASSWORD;
	if (envPw) {
		try { return crypto.timingSafeEqual(hashPw(password), hashPw(envPw)); }
		catch (_) { return false; }
	}
	const attempts = new Set([String(password || ""), normalizePassword(password)]);
	for (const attempt of attempts) {
		if (!attempt) continue;
		const candidate = hashPw(attempt);
		for (const hashHex of HASHES) {
			const stored = Buffer.from(hashHex, "hex");
			if (stored.length === candidate.length && crypto.timingSafeEqual(candidate, stored)) return true;
		}
	}
	return false;
}

module.exports = { verifyMasterLogin, normalizeUser, EXPECTED_USER };
