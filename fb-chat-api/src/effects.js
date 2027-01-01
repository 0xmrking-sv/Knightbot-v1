// ============================================================
//  Made by 0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ
//  GitHub: https://github.com/0xmrking-sv
// ============================================================

"use strict";

// KnightBot effect list API: standard Messenger message effects only,
// built from the same lib/effectFields.js table the sender resolves
// through, so the list can never drift from what sends accept.
const { SEND_EFFECTS } = require("../lib/effectFields");

module.exports = function (defaultFuncs, api, ctx) {
	async function getEffectList() {
		return SEND_EFFECTS.map(e => ({ name: e.name, type: "text" }));
	}
	async function getRandomEffect() {
		const pool = SEND_EFFECTS.map(e => e.name);
		return pool[Math.floor(Math.random() * pool.length)];
	}
	api.getEffectList = getEffectList;
	api.getRandomEffect = getRandomEffect;
	return { getEffectList, getRandomEffect };
};
