"use strict";
/**
 * pin - Pinterest search with selection.
 * Shows up to 8 results (image previews, or video covers with -v),
 * then the user replies with a number to get that exact pic/video
 * full-size. Mirrors the old rich pin flow on the central Knight API.
 */

const fs = require("fs");
const { apiGet, downloadToCache, toAbsoluteUrl, cleanupLater } = require("../../api.js");

function normResults(data) {
	if (!data) return [];
	if (Array.isArray(data)) return data;
	if (Array.isArray(data.results)) return data.results;
	if (Array.isArray(data.pins)) return data.pins;
	if (Array.isArray(data.images)) return data.images;
	if (Array.isArray(data.videos)) return data.videos;
	if (Array.isArray(data.downloads)) return data.downloads;
	return [data];
}

function candOf(item) {
	if (!item || typeof item !== "object") return null;
	const thumb = item.thumbnail || item.thumb || item.image_url || item.image || item.url || item.media_url || "";
	const full = item.download_api_url || item.video_url || item.download_url || item.media_url || item.url || item.image_url || "";
	const kind = (item.video_url || item.type === "video" || item.kind === "video") ? "video" : "image";
	const title = String(item.title || item.name || "").trim();
	if (!thumb && !full) return null;
	return { thumb: thumb || full, full: full || thumb, kind, title };
}

function streamOf(filePath) {
	const stream = fs.createReadStream(filePath);
	stream.on("error", () => {});
	return stream;
}

module.exports = {
	config: {
		name: "pin",
		aliases: ["pinterest-base", "pinsearch"],
		version: "2.0.0",
		author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
		countDown: 5,
		role: 0,
		category: "media",
		shortDescription: { en: "Search Pinterest: pick from 8 pics, or -v for videos" },
		longDescription: "Shows up to 8 Pinterest results. Reply with a number to receive that pic (or video with -v) full-size.",
		guide: { en: "{pn} <query> | {pn} <query> -v (videos) | reply <number> to select" }
	},

	onStart: async function ({ api, message, event, args }) {
		const react = (emoji) => { try { api.setMessageReaction(emoji, event.messageID, () => {}, true); } catch (_e) {} };
		let isVideo = false;
		const queryArgs = [];
		for (const arg of args || []) {
			const a = String(arg).toLowerCase();
			if (a === "-v" || a === "--video" || a === "type=video") isVideo = true;
			else queryArgs.push(arg);
		}
		const replyText = event && event.messageReply && event.messageReply.body ? String(event.messageReply.body).trim() : "";
		const query = queryArgs.join(" ").trim() || replyText;
		if (!query) return message.reply("⚠️ Query dao.\nExample: pin anime wallpaper\nExample: pin nature -v");

		react("⏳");
		try {
			const data = await apiGet("pin", { query, limit: 8, ...(isVideo ? { type: "video" } : {}) });
			const candidates = normResults(data).map(candOf).filter(Boolean).slice(0, 8);
			if (!candidates.length) {
				react("❌");
				return message.reply("⚠️ Kono result pawa jaini. Onno query try koro.");
			}

			// Download previews (covers for videos) - keep numbering
			// aligned with candidates even if a preview fails.
			const streams = [];
			const thumbFiles = [];
			for (const cand of candidates) {
				try {
					const thumb = await downloadToCache(cand.thumb, "pinthumb");
					streams.push(streamOf(thumb.filePath));
					thumbFiles.push(thumb.filePath);
				} catch (_e) { /* preview optional */ }
			}

			const lines = [
				`📌 Pinterest: ${query}${isVideo ? " (video)" : ""}`,
				"----------------",
				...candidates.map((c, i) => `${i + 1}. ${c.kind === "video" ? "🎬" : "🖼️"} ${String(c.title || (c.kind === "video" ? "video" : "pic")).slice(0, 60)}`),
				"----------------",
				`↩️ Number reply kore select koro (1-${candidates.length})`
			];

			const sent = await message.reply({ body: lines.join("\n"), attachment: streams.length ? streams : undefined });
			for (const f of thumbFiles) cleanupLater(f);

			const sentId = sent && sent.messageID ? String(sent.messageID) : null;
			if (sentId && global.KnightBot && global.KnightBot.onReply) {
				global.KnightBot.onReply.set(sentId, {
					commandName: "pin",
					author: String(event.senderID),
					candidates: candidates.map((c) => ({ full: c.full, kind: c.kind, title: c.title }))
				});
			}
			react("✅");
		} catch (error) {
			console.error("[pin]", error && error.message ? error.message : error);
			react("❌");
			return message.reply("⚠️ Ekhon kaj hocche na, abar try koro.");
		}
	},

	onReply: async function ({ api, message, event, args, Reply }) {
		if (!Reply || !Array.isArray(Reply.candidates) || !Reply.candidates.length) return;
		if (String(event.senderID) !== String(Reply.author)) return;

		const raw = (args && args.length ? args.join(" ") : String(event.body || "")).trim();
		const match = raw.match(/\b([1-9])\b/) || raw.match(/^(\d{1,2})$/);
		const num = match ? parseInt(match[1], 10) : NaN;
		if (!Number.isInteger(num) || num < 1 || num > Reply.candidates.length) {
			return message.reply(`⚠️ Thik number dao (1-${Reply.candidates.length}).`);
		}

		const cand = Reply.candidates[num - 1];
		try {
			let file = await downloadToCache(toAbsoluteUrl(cand.full), "pin");
			// Videos must keep a video extension or Messenger shows a file.
			if (cand.kind === "video" && file.filePath && !/\.(mp4|mov|webm|mkv)$/i.test(file.filePath)) {
				try {
					const mp4Path = file.filePath.replace(/\.[^.]+$/, ".mp4");
					fs.renameSync(file.filePath, mp4Path);
					file = { ...file, filePath: mp4Path };
				} catch (_e) { /* keep original path */ }
			}
			const stream = streamOf(file.filePath);
			await api.sendMessage({ attachment: stream }, event.threadID, event.messageID);
			cleanupLater(file.filePath);
		} catch (error) {
			console.error("[pin] select failed:", error && error.message ? error.message : error);
			return message.reply("⚠️ Oi ta pathano jay nai. Abar try koro.");
		}
	}
};
