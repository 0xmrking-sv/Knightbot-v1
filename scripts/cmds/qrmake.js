const fs = require("fs");
const { apiGet, downloadToCache, downloadApi, pickMediaUrl, cleanupLater, toAbsoluteUrl } = require("../../api.js");

module.exports = {
	config: {
		name: "qrmake",
		version: "1.0.0",
		author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
		countDown: 5,
		role: 0,
		description: { en: "QR Image (Knight Compat) (Knight API)" },
		category: "web",
		guide: { en: "{pn} <text>" }
	},

	onStart: async function ({ args, message, event }) {
		const input = args.join(" ").trim();
		if (!input) return message.reply("⚠️ Ashe text dao.\nExample: qrmake hello");
		let filePath = null;
		try {
			const file = await downloadApi("qrmake", { text: input, download: 1 }, "qrmake");
			filePath = file.filePath;
			const attachment = fs.createReadStream(file.filePath);
			attachment.on("error", () => {});
			await message.reply({ body: "QR Code", attachment });
		} catch (_) {
			try {
				const data = await apiGet("qrmake", { text: input });
				const mediaUrl = pickMediaUrl(data);
				if (!mediaUrl) return message.reply("⚠️ QR banano jayni, abar try koro.");
				const file = await downloadToCache(mediaUrl, "qrmake");
				filePath = file.filePath;
				const attachment = fs.createReadStream(file.filePath);
			attachment.on("error", () => {});
			await message.reply({ body: "QR Code", attachment });
			} catch (error) {
				console.error("[qrmake]", error && error.message ? error.message : error);
				return message.reply("⚠️ QR banano jayni, abar try koro.");
			}
		} finally {
			cleanupLater(filePath);
		}
	}
};
