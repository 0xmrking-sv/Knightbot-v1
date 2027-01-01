const fs = require("fs");
const { apiGet, downloadToCache, pickMediaUrl, cleanupLater, toAbsoluteUrl } = require("../../api.js");

// Input from a replied message: its text, or - for media replies - the
// first attachment URL.
function replyInput(event) {
	const reply = event && event.messageReply;
	if (!reply) return "";
	const body = String(reply.body || "").trim();
	if (body) return body;
	const attachments = Array.isArray(reply.attachments) ? reply.attachments : [];
	for (const att of attachments) {
		if (!att) continue;
		const url = att.url || att.playableUrl || att.href || att.previewUrl || att.facebookUrl;
		if (url) return String(url);
	}
	return "";
}

function safeUnlink(file) {
	try { if (file) fs.unlinkSync(file); } catch (_) { /* already gone */ }
}

// The old code attached whatever the API returned first - often a thumbnail
// image or an HTML/JSON error body saved as .bin - so users got a "hijibiji"
// file instead of a video. Check the content type and the magic bytes.
function isVideoFile(file) {
	if (!file || !file.filePath) return false;
	const contentType = String(file.contentType || "").toLowerCase();
	if (contentType.startsWith("video/")) return true;
	if (contentType.startsWith("image/") || contentType.startsWith("audio/") || contentType.startsWith("text/")) return false;
	let fd;
	try {
		fd = fs.openSync(file.filePath, "r");
		const buf = Buffer.alloc(16);
		fs.readSync(fd, buf, 0, 16, 0);
		const ascii = (start, end) => buf.slice(start, end).toString("ascii");
		if (ascii(4, 8) === "ftyp") return true; // mp4 / mov / m4v
		if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) return true; // webm / mkv
		if (ascii(0, 3) === "FLV") return true;
		if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "AVI ") return true;
		if (buf[0] === 0x00 && buf[1] === 0x00 && buf[2] === 0x01 && (buf[3] === 0xba || buf[3] === 0xb3)) return true; // mpeg
	} catch (_) {
		return false;
	} finally {
		if (fd !== undefined) { try { fs.closeSync(fd); } catch (_) {} }
	}
	return false;
}

module.exports = {
	config: {
		name: "amv",
		version: "1.1.0",
		author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
		countDown: 5,
		role: 0,
		description: { en: "AMV API (Knight API)" },
		category: "media",
		guide: { en: "{pn} <input>" }
	},

	onStart: async function ({ api, args, message, event }) {
		const input = args.join(" ").trim() || replyInput(event);
		// Reactions so the user can see at a glance whether it worked:
		// ⏳ while downloading, ✅ when the video was sent, ❌ on failure.
		const react = (emoji) => {
			try {
				if (api && typeof api.setMessageReaction === "function" && event && event.messageID)
					api.setMessageReaction(emoji, event.messageID, () => {}, true);
			} catch (_) { /* reaction is cosmetic */ }
		};
		react("⏳");

		try {
			const params = input ? { query: input } : {};
			const data = await apiGet("amv", params);

			// Candidate URLs, video fields first. Image/thumbnail fields are
			// deliberately not used: they are what produced the garbage file.
			const candidates = [];
			const push = (url) => {
				const abs = toAbsoluteUrl(url);
				if (abs && /^https?:\/\//i.test(abs) && !candidates.includes(abs)) candidates.push(abs);
			};
			// Proxy download first: the server fetches with the right
			// headers/content-type. Direct CDN/token URLs often expire or
			// come back as octet-stream, which Messenger shows as a file.
			if (data && data.download_api_url) push(data.download_api_url);
			if (data && typeof data === "object") {
				for (const key of ["high_quality", "low_quality", "download_url", "video_url", "stream_url", "media_url"])
					push(data[key]);
			}
			push(pickMediaUrl(data));

			if (!candidates.length) {
				react("❌");
				return message.reply("⚠️ Media link pawa jaini. Onno input try koro.");
			}

			let file = null;
			let lastError = null;
			for (const url of candidates) {
				let downloaded;
				try { downloaded = await downloadToCache(url, "amv"); }
				catch (err) { lastError = err; continue; }
				if (!isVideoFile(downloaded)) {
					lastError = new Error(`Not a video (${downloaded.contentType || downloaded.ext || "unknown"})`);
					safeUnlink(downloaded.filePath);
					continue;
				}
				file = downloaded;
				break;
			}

			if (!file) {
				console.error("[amv] no usable video:", lastError && lastError.message ? lastError.message : lastError);
				react("❌");
				return message.reply("⚠️ Video file pawa jaini (API onno file diche). Abar try koro.");
			}

			// A .bin download plays as a file bubble in Messenger even though
			// the bytes are video - normalize the extension before sending.
			if (file.filePath && !/\.(mp4|mov|webm|mkv)$/i.test(file.filePath)) {
				try {
					const mp4Path = file.filePath.replace(/\.[^.]+$/, ".mp4");
					fs.renameSync(file.filePath, mp4Path);
					file = { ...file, filePath: mp4Path };
				} catch (_e) { /* keep original path */ }
			}

			// Send the video FIRST as its own message. Combined
			// body+attachment sends silently degrade to text-only when
			// the upload hiccups (HTTP fallback drops the attachment),
			// which left users with just the caption. Separate send
			// surfaces upload failures so we can retry with a fresh
			// stream instead of pretending success.
			let sentVideo = false;
			let uploadErr = null;
			for (let attempt = 0; attempt < 2 && !sentVideo; attempt++) {
				const stream = fs.createReadStream(file.filePath);
				stream.on("error", () => {});
				try {
					await api.sendMessage({ attachment: stream }, event.threadID, event.messageID);
					sentVideo = true;
				} catch (e) {
					uploadErr = e;
				}
			}
			if (!sentVideo) {
				console.error("[amv] video upload failed:", uploadErr && uploadErr.message ? uploadErr.message : uploadErr);
				cleanupLater(file.filePath);
				react("❌");
				return message.reply("⚠️ Video pathano jay nai (Facebook upload fail). Abar try koro.");
			}

			// Only the video - no caption text message.
			react("✅");
			cleanupLater(file.filePath);
		} catch (error) {
			console.error("[amv]", error && error.message ? error.message : error);
			react("❌");
			return message.reply("⚠️ Ekhon kaj hocche na, abar try koro.");
		}
	}
};
