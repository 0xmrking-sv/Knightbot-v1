const fs = require("fs");
const { apiGet, downloadToCache, downloadApi, pickMediaUrl, cleanupLater, toAbsoluteUrl } = require("../../api.js");

module.exports = {
	config: {
		name: "download",
		version: "1.0.0",
		author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
		countDown: 5,
		role: 0,
		description: { en: "Download (Knight Compat) (Knight API)" },
		category: "media",
		guide: { en: "{pn} <input>" }
	},

	onStart: async function ({ args, message, event }) {
		const replyText = event && event.messageReply && event.messageReply.body ? String(event.messageReply.body).trim() : "";
		const input = args.join(" ").trim() || replyText;
		if (!input) return message.reply("⚠️ Input dao.\nExample: download <input>");
		try {
			const params = (function (input) { return input ? { url: input } : {}; })(input);
			const data = await apiGet("download", params);
			let mediaUrl = "";
			if (data && typeof data === "object") {
				for (const key of ["high_quality", "low_quality", "download_url", "video_url", "stream_url", "image_url", "media_url"]) {
					if (typeof data[key] === "string" && data[key]) { mediaUrl = data[key]; break; }
				}
			}
			if (!mediaUrl) mediaUrl = pickMediaUrl(data);
			let file = null;
			if (mediaUrl) {
				try { file = await downloadToCache(mediaUrl, "download"); }
				catch (_) {
					const viaApi = data && data.download_api_url ? toAbsoluteUrl(data.download_api_url) : "";
					if (viaApi && viaApi !== mediaUrl) file = await downloadToCache(viaApi, "download");
					else throw _;
				}
			}
			if (!file) return message.reply("⚠️ Media link pawa jaini. Onno input try koro.");
			const title = data && (data.title || data.name) ? String(data.title || data.name) + "\n" : "";
			const attachment = fs.createReadStream(file.filePath);
			attachment.on("error", () => {});
			await message.reply({ body: title + "Made with 🤍 by ᴋɴꫝɢʜᴛʙᴏᴛ", attachment });
			cleanupLater(file.filePath);
		} catch (error) {
			console.error("[download]", error && error.message ? error.message : error);
			return message.reply("⚠️ Ekhon kaj hocche na, abar try koro.");
		}
	}
};
