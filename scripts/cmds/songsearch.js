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

module.exports = {
	config: {
		name: "songsearch",
		version: "1.0.0",
		author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
		countDown: 5,
		role: 0,
		description: { en: "Song Search (iTunes) (Knight API)" },
		category: "web",
		guide: { en: "{pn} <input>" }
	},

	onStart: async function ({ args, message, event }) {
		const replyText = event && event.messageReply && event.messageReply.body ? String(event.messageReply.body).trim() : "";
		const input = args.join(" ").trim() || replyText;
		if (!input) return message.reply("⚠️ Input dao.\nExample: songsearch <input>");
		try {
			const params = (function (input) { return input ? { q: input } : {}; })(input);
			const data = await apiGet("songsearch", params);
			let body = formatData(data);
			if (body.length > 1800) body = body.slice(0, 1800) + "\n…(truncated)";
			return message.reply(body || "No data.");
		} catch (error) {
			console.error("[songsearch]", error && error.message ? error.message : error);
			return message.reply("⚠️ Ekhon kaj hocche na, abar try koro.");
		}
	}
};
