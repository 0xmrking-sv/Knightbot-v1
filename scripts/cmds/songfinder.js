const fs = require("fs");
const { apiGet, downloadToCache, downloadApi, pickMediaUrl, cleanupLater, toAbsoluteUrl } = require("../../api.js");

function formatData(data) {
	if (data == null) return "No data.";
	if (typeof data === "string") return data;
	if (Array.isArray(data)) {
		if (!data.length) return "No data.";
		return data.slice(0, 10).map((item, i) => {
			if (item == null) return `${i + 1}. -`;
			if (typeof item !== "object") return `${i + 1}. ${item}`;
			const label = item.title || item.name || item.text || item.word || item.value || item.label || "";
			return label ? `${i + 1}. ${label}` : `${i + 1}. ${JSON.stringify(item)}`;
		}).join("\n");
	}
	if (typeof data === "object") {
		if (data.found === false && data.message) return String(data.message);
		const songTitle = data.title || data.song || data.name;
		if (songTitle) {
			const lines = [`🎧 ${songTitle}`];
			if (data.artist && data.artist !== "Unknown") lines.push(`👤 Artist: ${data.artist}`);
			if (data.album && data.album !== "Unknown") lines.push(`💿 Album: ${data.album}`);
			if (data.release_date && data.release_date !== "Unknown") lines.push(`📅 Release: ${data.release_date}`);
			if (data.genre && data.genre !== "Unknown") lines.push(`🎼 Genre: ${data.genre}`);
			return lines.join("\n");
		}
		for (const key of ["text", "quote", "joke", "fact", "advice", "result", "value", "meaning"]) {
			if (typeof data[key] === "string" && data[key].trim()) return data[key];
		}
		if (typeof data.current === "object" && data.current) {
			const c = data.current;
			const lines = [];
			if (data.place) lines.push(`📍 ${data.place}`);
			if (c.condition) lines.push(`🌤 ${c.condition}`);
			if (c.temperature_c != null) lines.push(`🌡 Temp: ${c.temperature_c}°C (feels ${c.feels_like_c ?? "-"}°C)`);
			if (c.humidity_pct != null) lines.push(`💧 Humidity: ${c.humidity_pct}%`);
			if (c.wind_speed_kmh != null) lines.push(`💨 Wind: ${c.wind_speed_kmh} km/h`);
			if (lines.length >= 3) return lines.join("\n");
		}
		try { return JSON.stringify(data, null, 2); } catch (_) { return String(data); }
	}
	return String(data);
}

// A replied video/audio message often also has a caption in `body`
// (e.g. "here is a video ..."). SongFinder needs the attachment's media
// URL, not that caption, so attachments always win over body text.
function firstHttpUrl(text) {
	const match = String(text || "").match(/https?:\/\/[^\s<>"']+/i);
	if (!match) return "";
	return match[0].replace(/[)]+$/, "").replace(/[.,!?;]+$/, "");
}

function attachmentMediaUrl(att) {
	if (!att || typeof att !== "object") return "";
	const payload = att.payload && typeof att.payload === "object" ? att.payload : {};
	const candidates = att.type === "share"
		? [att.playableUrl, att.video_url, att.url, att.facebookUrl]
		: [att.url, att.playableUrl, att.video_url, att.uri, att.src, att.href, payload.url, payload.uri, att.facebookUrl];
	for (const value of candidates) {
		const url = String(value || "").trim();
		if (/^https?:\/\//i.test(url)) return url;
	}
	return "";
}

function isSongMediaAttachment(att) {
	if (!att || typeof att !== "object") return false;
	const type = String(att.type || "").toLowerCase();
	const mime = String(att.mimeType || att.contentType || "").toLowerCase();
	if (type === "audio" || type === "video") return true;
	if (type === "file") {
		return /audio|video/.test(mime) || /\.(mp3|m4a|wav|ogg|oga|opus|flac|aac|mp4|webm|mov|mkv|avi|3gp)(?:[?#]|$)/i.test(attachmentMediaUrl(att));
	}
	if (type === "share") {
		const url = attachmentMediaUrl(att);
		return Boolean(att.playableUrl || /facebook\.com\/(reel|watch|video)/i.test(url));
	}
	return false;
}

function mediaUrlFromMessage(msg) {
	const attachments = msg && Array.isArray(msg.attachments) ? msg.attachments : [];
	for (const att of attachments) {
		if (!isSongMediaAttachment(att)) continue;
		const url = attachmentMediaUrl(att);
		if (url) return url;
	}
	return "";
}

// Input from a replied message: media attachment first, then a URL in the
// replied text. A plain caption is never sent as the `url` parameter.
function replyInput(event) {
	const reply = event && event.messageReply;
	if (!reply) return "";
	return mediaUrlFromMessage(reply) || firstHttpUrl(reply.body || "");
}

module.exports = {
	config: {
		name: "songfinder",
		version: "1.1.0",
		author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
		countDown: 5,
		role: 0,
		description: { en: "SongFinder API (Knight API)" },
		category: "media",
		guide: { en: "{pn} <input>" }
	},

	onStart: async function ({ args, message, event }) {
		const input = firstHttpUrl(args.join(" ")) || replyInput(event) || mediaUrlFromMessage(event);
		if (!input) return message.reply("⚠️ Input dao.\nExample: songfinder <input>");
		try {
			const params = (function (input) { return input ? { url: input } : {}; })(input);
			const data = await apiGet("songfinder", params, { timeout: 120000, attempts: 2 });
			let body = formatData(data);
			if (body.length > 1800) body = body.slice(0, 1800) + "\n…(truncated)";
			return message.reply(body || "No data.");
		} catch (error) {
			console.error("[songfinder]", error && error.message ? error.message : error);
			return message.reply("⚠️ Ekhon kaj hocche na, abar try koro.");
		}
	}
};
