// ============================================================
//  Made by 0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ
//  GitHub: https://github.com/0xmrking-sv
// ============================================================

"use strict";

// by ᴋɴꫝɢʜᴛʙᴏᴛ: api.sendMessageEffect(text, threadID, effect, callback)
// Sends a chat effect (love, fire, celebration, ...) the AssistantX way:
// resolves the name through lib/effectFields.js and sends
// api.sendMessage({ body: text, effect: name }), which rides the MQTT
// task with text_effect_id + power_up_style (see lib/mqttSend.js).
// Custom effects (locally generated WebP) are NOT supported here — there
// is no renderer in this FCA — so they fail loudly instead of sending
// a plain message.
const { resolveSendEffect } = require("../lib/effectFields");

module.exports = function (defaultFuncs, api, ctx) {
	return function sendMessageEffect(text, threadID, effect, callback) {
		if (typeof effect === "function") { callback = effect; effect = undefined; }
		const promise = new Promise((resolve, reject) => {
			try {
				if (!threadID) throw new Error("sendMessageEffect: threadID is required");
				if (text == null || String(text).trim() === "") throw new Error("sendMessageEffect: text is required");
				const def = resolveSendEffect(effect);
				if (def.custom) throw new Error("sendMessageEffect: custom effect \"" + def.name + "\" needs a locally rendered WebP — not supported in this FCA");
				api.sendMessage({ body: String(text), effect: def.name }, String(threadID), (err, info) => {
					if (err) return reject(err);
					resolve(Object.assign({}, info, {
						effect: def.name,
						effectId: def.id,
						powerUpStyle: def.id
					}));
				});
			} catch (err) {
				reject(err);
			}
		});
		if (typeof callback === "function") {
			promise.then(info => callback(null, info), err => callback(err));
		}
		return promise;
	};
};
