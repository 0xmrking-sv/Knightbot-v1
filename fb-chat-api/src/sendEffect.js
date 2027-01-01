// ============================================================
//  Made by 0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ
//  GitHub: https://github.com/0xmrking-sv
// ============================================================

"use strict";

// pro-vao by JABED: api.sendEffect(body, threadID, effect, callback)
// effect: "love" | "gift_wrap" | "celebration" | "fire" | "halloween" etc.
// Convenience wrapper over api.sendMessage({ body, effect }, threadID).
module.exports = function (defaultFuncs, api, ctx) {
	return function sendEffect(body, threadID, effect, callback) {
		if (typeof effect === "function") { callback = effect; effect = "love"; }
		const msg = (body && typeof body === "object") ? Object.assign({}, body, { effect: effect }) : { body: String(body || ""), effect: effect };
		return api.sendMessage(msg, threadID, callback);
	};
};
