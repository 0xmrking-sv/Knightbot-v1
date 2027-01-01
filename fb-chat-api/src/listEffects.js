// ============================================================
//  Made by 0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ
//  GitHub: https://github.com/0xmrking-sv
// ============================================================

"use strict";

// pro-vao: api.listEffects() -> [{ name, id, verified }]
// Use a name in api.sendMessage({ body: "Happy birthday!", effect: "celebration" }, threadID).
// love, gift_wrap, celebration and fire are verified; all names are standard Messenger text effects.
const { listEffects } = require("../lib/mqttSend");

module.exports = function () {
	return function () { return listEffects(); };
};
