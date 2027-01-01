"use strict";

// changeAvatarV2 — updated profile-picture flow (ported from fca-nx
// ~/fca/src/api/action/changeAvatarV2.js, adapted to this fb-chat-api's
// utils/api wrappers; the original api.changeAvatar is untouched):
//   1. upload the image via /profile/picture/upload/ (URL, stream, or
//      local file path — e.g. func/dcim.jpeg)
//   2. set it with ProfileCometProfilePictureSetMutation
// Usage: api.changeAvatarV2(imageURL | readableStream | localPath, caption, [callback])
// Unlike changeAvatar, every failure path settles the callback/promise
// (no silently hanging promise, no unhandled rejection).

var fs = require("fs");
var utils = require("../utils");

function isStream(value) {
	return !!value && typeof value === "object" && typeof value.pipe === "function";
}

function toStream(source) {
	if (isStream(source)) return Promise.resolve(source);
	if (typeof source === "string" && /^https?:\/\//i.test(source)) {
		return require("axios")
			.get(source, { responseType: "stream", timeout: 30000 })
			.then(function (res) { return res.data; });
	}
	if (typeof source === "string" && fs.existsSync(source)) {
		return Promise.resolve(fs.createReadStream(source));
	}
	return Promise.reject(new Error("changeAvatarV2: image must be an http(s) URL, a readable stream, or an existing local file path"));
}

async function postImage(api, botID, form) {
	var data = await api.httpPostFormData(
		`https://www.facebook.com/profile/picture/upload/?profile_id=${botID}&photo_source=57&av=${botID}`,
		form
	);
	return JSON.parse(String(data).split("for (;;);")[1]);
}

module.exports = function (defaultFuncs, api, ctx) {
	return function changeAvatarV2(link, caption, callback) {
		var resolveFunc = function () {};
		var rejectFunc = function () {};
		var returnPromise = new Promise(function (resolve, reject) {
			resolveFunc = resolve;
			rejectFunc = reject;
		});
		if (typeof caption === "function") {
			callback = caption;
			caption = "";
		}
		callback = utils.dualCallback(callback, resolveFunc, rejectFunc);
		var userID = ctx.i_userID || ctx.userID;

		toStream(link)
			.then(function (stream) {
				return postImage(api, userID, { file: stream });
			})
			.then(function (data) {
				if (!data || data.error || !data.payload || !data.payload.fbid) {
					throw (data && data.error) || new Error("changeAvatarV2: upload did not return a photo id");
				}
				var form = {
					av: userID,
					fb_api_req_friendly_name: "ProfileCometProfilePictureSetMutation",
					fb_api_caller_class: "RelayModern",
					doc_id: "5066134240065849",
					variables: JSON.stringify({
						input: {
							caption: caption || "",
							existing_photo_id: data.payload.fbid,
							expiration_time: null,
							profile_id: userID,
							profile_pic_method: "EXISTING",
							profile_pic_source: "TIMELINE",
							scaled_crop_rect: {
								height: 1,
								width: 1,
								x: 0,
								y: 0
							},
							skip_cropping: true,
							actor_id: userID,
							client_mutation_id: Math.round(Math.random() * 19).toString()
						},
						isPage: false,
						isProfile: true,
						scale: 3
					})
				};
				return defaultFuncs.post("https://www.facebook.com/api/graphql/", ctx.jar, form);
			})
			.then(utils.parseAndCheckLogin(ctx, defaultFuncs))
			.then(function (resData) {
				if (!resData || resData.error || resData.errors) throw resData || new Error("changeAvatarV2: empty response");
				return callback(null, true);
			})
			.catch(function (err) {
				return callback(err);
			});

		return returnPromise;
	};
};
