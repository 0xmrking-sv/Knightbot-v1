// ============================================================
//  Made by 0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ
//  GitHub: https://github.com/0xmrking-sv
// ============================================================

"use strict";

// pro-vao: api.registerEffect(name, numericId, verified?)
// Adds (or replaces) a message effect at run time, e.g. an id learned with the captureRaw option:
//   api.registerEffect("fire", 1234, true);
//   api.sendMessage({ body: "hi", effect: "fire" }, threadID);
const { registerEffect } = require("../lib/mqttSend");

module.exports = function () {
	return function (name, id, verified) { return registerEffect(name, id, verified); };
};
