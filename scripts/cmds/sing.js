"use strict";

// Sing (API version): search YouTube Music through the Knight API server,
// show a numbered list, then download the picked song on number-reply.
// Same flow as the old yt-dlp/canvas sing.js, but search + audio stream
// resolution happen on the API server — no local yt-dlp/ffmpeg needed.
//
//   sing <song name>        -> search, reply with number to download
//   sing <youtube url>      -> download audio directly
//
// API (see GET /api/ytmusic):
//   ?query=<text>&limit=8            -> { data: { results: [...] } }
//   ?url=<youtube link>              -> { data: { title, channel, format, size, stream_url } }
//   ?url=<youtube link>&download=1   -> audio stream (proxied on VPS, 302 on Vercel)
//
// Download through download=1, NOT the info stream_url: stream_url values
// are signed and bound to the IP that resolved them, so they return 403
// when the bot runs on a different IP than the API server.

const axios = require("axios");
const fs = require("fs-extra");
const path = require("path");
const { pipeline } = require("stream/promises");

let DEFAULT_API_BASE = "https://knightbot-api-server.serveousercontent.com";
// Central config wins when present (e.g. Knightbot-v1/api.js): changing the
// API URL in that one file then updates this cmd too.
try { DEFAULT_API_BASE = require("../../api.js").BASE_URL || DEFAULT_API_BASE; } catch (_) {}

function apiBase() {
	return String(process.env.KNIGHT_API_URL || process.env.API_BASE_URL || DEFAULT_API_BASE).replace(/\/+$/, "");
}

const MAX_RESULTS = 8;
const MAX_BYTES = 25 * 1024 * 1024; // Messenger attachment comfort limit
const API_TIMEOUT = 30000;
const MEDIA_TIMEOUT = 300000;
const CACHE_DIR = path.join(__dirname, "cache");
const UA = "Mozilla/5.0 (Linux; Android 12) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36";

function react(api, emoji, messageID) {
	try {
		const r = api && typeof api.setMessageReaction === "function" ? api.setMessageReaction(emoji, messageID, () => {}, true) : null;
		if (r && typeof r.catch === "function") r.catch(() => {});
	} catch (_) {}
}

function formatDuration(seconds) {
	const n = Math.max(0, Math.floor(Number(seconds) || 0));
	if (!n) return "--:--";
	const h = Math.floor(n / 3600), m = Math.floor((n % 3600) / 60), s = n % 60;
	return h ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
}

function extractYouTubeUrl(text) {
	const raw = String(text || "").trim();
	let candidate = (raw.match(/https?:\/\/[^\s]+/i) || [])[0] || null;
	if (!candidate) {
		const bare = raw.match(/(?:www\.|m\.|music\.)?(?:youtube\.com|youtu\.be)\/[^\s]+/i);
		if (bare) candidate = "https://" + bare[0];
	}
	if (!candidate) return null;
	candidate = candidate.replace(/[),.;]+$/, "");
	try {
		const host = new URL(candidate).hostname.toLowerCase();
		if (!/(^|\.)youtube\.com$/.test(host) && !/(^|\.)youtu\.be$/.test(host)) return null;
	} catch (_) {
		return null;
	}
	return candidate;
}

async function apiGet(params) {
	const res = await axios.get(`${apiBase()}/api/ytmusic`, {
		params,
		timeout: API_TIMEOUT,
		headers: { "User-Agent": "KnightBot-Sing" }
	});
	const payload = res.data || {};
	if (payload.success === false) throw new Error(String(payload.error || "API error"));
	return payload.data ?? payload;
}

function rootOf(payloadData) {
	return payloadData && typeof payloadData === "object" ? payloadData : {};
}

function normalizeResults(payloadData) {
	const root = rootOf(payloadData);
	const list = root.results || root.videos || root.data || (Array.isArray(root) ? root : []);
	if (!Array.isArray(list)) return [];
	return list.slice(0, MAX_RESULTS).map(item => {
		const id = String(item.id || item.videoId || "");
		return {
			id,
			title: String(item.title || item.name || "Untitled").trim(),
			channel: String(item.channel || item.author || item.uploader || "Unknown").trim(),
			duration: Number(item.duration) || 0,
			durationText: String(item.durationText || item.timestamp || formatDuration(item.duration)),
			url: String(item.url || item.link || (id ? `https://www.youtube.com/watch?v=${id}` : "")).trim()
		};
	}).filter(v => v.url);
}

async function searchSongs(query) {
	const data = await apiGet({ query, limit: MAX_RESULTS });
	return normalizeResults(data);
}

async function fetchInfo(url) {
	try {
		const data = rootOf(await apiGet({ url }));
		return {
			title: String(data.title || "").trim(),
			channel: String(data.channel || data.author || "").trim(),
			duration: Number(data.duration) || 0,
			durationText: formatDuration(data.duration),
			format: String(data.format || "").toLowerCase(),
			size: Number(data.size) || 0,
			stream_url: String(data.stream_url || ""),
			download_api_url: String(data.download_api_url || "")
		};
	} catch (_) {
		return null; // metadata is best-effort; download=1 can still work
	}
}

function extFromContentType(contentType, fallback) {
	const ct = String(contentType || "").toLowerCase();
	if (ct.includes("webm")) return "webm";
	if (ct.includes("mpeg")) return "mp3";
	if (ct.includes("ogg") || ct.includes("opus")) return "ogg";
	if (ct.includes("mp4") || ct.includes("audio")) return "m4a";
	const clean = String(fallback || "").toLowerCase().replace(/[^a-z0-9]/g, "");
	return ["m4a", "mp3", "webm", "ogg"].includes(clean) ? clean : "m4a";
}

async function downloadFromSource(sourceUrl, fallbackExt) {
	const res = await axios.get(sourceUrl, {
		responseType: "stream",
		timeout: MEDIA_TIMEOUT,
		maxRedirects: 5,
		maxContentLength: MAX_BYTES,
		maxBodyLength: MAX_BYTES,
		headers: { "User-Agent": UA }
	});
	const contentType = String(res.headers["content-type"] || "").toLowerCase();
	if (/html|json/.test(contentType)) {
		try { res.data.destroy(); } catch (_) {}
		throw new Error(`Invalid audio stream response (${res.status} ${contentType || "unknown"})`);
	}
	const ext = extFromContentType(contentType, fallbackExt);
	await fs.ensureDir(CACHE_DIR);
	const filePath = path.join(CACHE_DIR, `sing_${Date.now()}.${ext}`);
	try {
		await pipeline(res.data, fs.createWriteStream(filePath));
	} catch (err) {
		try { if (fs.existsSync(filePath)) fs.unlinkSync(filePath); } catch (_) {}
		throw err;
	}
	const stat = await fs.stat(filePath);
	if (!stat.size) {
		try { fs.unlinkSync(filePath); } catch (_) {}
		throw new Error("Downloaded audio file is empty");
	}
	if (stat.size > MAX_BYTES) {
		try { fs.unlinkSync(filePath); } catch (_) {}
		throw new Error(`Audio ta ${Math.round(stat.size / 1048576)}MB — Messenger limit (25MB) er beshi.`);
	}
	return { filePath, ext, size: stat.size };
}

async function downloadAudio(selected) {
	const url = String(selected.url || "").trim();
	if (!url) throw new Error("YouTube link paowa jayni");

	const info = await fetchInfo(url);
	const title = (info && info.title) || selected.title || "Song";
	const channel = (info && info.channel) || selected.channel || "Unknown";
	const durationText = (info && info.duration ? info.durationText : "") || selected.durationText || "";
	const fallbackExt = (info && info.format) || "m4a";

	if (info && info.size > MAX_BYTES)
		throw new Error(`Audio ta ${Math.round(info.size / 1048576)}MB — Messenger limit (25MB) er beshi. Chhoto video try koro.`);

	const downloadEndpoint = `${apiBase()}/api/ytmusic?url=${encodeURIComponent(url)}&download=1`;
	const sources = [downloadEndpoint];
	if (info && info.stream_url && info.stream_url !== downloadEndpoint) sources.push(info.stream_url);
	if (info && info.download_api_url) {
		const absolute = info.download_api_url.startsWith("http") ? info.download_api_url : `${apiBase()}${info.download_api_url}`;
		if (!sources.includes(absolute)) sources.push(absolute);
	}

	let lastErr = null;
	for (const source of sources) {
		try {
			const downloaded = await downloadFromSource(source, fallbackExt);
			return { ...downloaded, title, channel, durationText };
		} catch (err) {
			lastErr = err;
		}
	}
	throw lastErr || new Error("Audio download korte somossa hoyeche");
}

function cleanupLater(filePath) {
	if (!filePath) return;
	setTimeout(() => {
		try { if (fs.existsSync(filePath)) fs.unlinkSync(filePath); } catch (_) {}
	}, 15000).unref?.();
}

async function deliverAudio(api, event, selected) {
	let filePath = null;
	try {
		react(api, "⌛️", event.messageID);
		const downloaded = await downloadAudio(selected);
		filePath = downloaded.filePath;
		const meta = [
			`🎵 ${downloaded.title || selected.title || "Song"}`,
			`👤 ${downloaded.channel || selected.channel || "Unknown"}`,
			downloaded.durationText ? `⏱ ${downloaded.durationText}` : "",
			`📁 Audio (.${downloaded.ext}) • ${Math.round(downloaded.size / 1048576 * 10) / 10} MB`,
			"Made with 🤍 by ᴋɴꫝɢʜᴛʙᴏᴛ"
		].filter(Boolean).join("\n");
		const audioStream = fs.createReadStream(filePath);
		audioStream.on("error", () => {});
		await api.sendMessage({ body: meta, attachment: audioStream }, event.threadID, event.messageID);
		react(api, "🦞", event.messageID);
		return true;
	} catch (err) {
		console.error("[sing] download failed:", err && err.message ? err.message : err);
		react(api, "❌", event.messageID);
		try {
			await api.sendMessage({ body: `❌ Gan download korte somossa hoyeche: ${String(err && err.message || err).slice(0, 300)}` }, event.threadID, event.messageID);
		} catch (_) {}
		return false;
	} finally {
		cleanupLater(filePath);
	}
}

module.exports = {
	config: {
		name: "sing",
		aliases: ["playaudio", "song-base", "audio-base"],
		version: "1.0.0",
		author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜲʟᴀᴍ",
		countDown: 8,
		role: 0,
		shortDescription: { en: "Search songs on YouTube Music, pick a number, get the audio" },
		longDescription: { en: "Searches YouTube Music via the Knight API server (/api/ytmusic), shows a numbered list, and downloads the picked song as audio when you reply with its number. A YouTube link downloads directly. Uses KNIGHT_API_URL/API_BASE_URL env if set, otherwise the default API base in this file." },
		category: "media",
		guide: { en: "{pn} <song name> — reply with number to download\n{pn} <youtube url> — download directly" }
	},

	onStart: async function ({ api, event, args }) {
		const query = args.join(" ").trim();
		if (!query) {
			try { await api.sendMessage({ body: "⚠️ Ganer nam dao!\nJemon: sing kalyani\nBa YouTube link dao: sing <youtube-url>" }, event.threadID, event.messageID); } catch (_) {}
			return;
		}

		const directUrl = extractYouTubeUrl(query);
		if (directUrl) {
			return deliverAudio(api, event, { title: "YouTube Music", channel: "YouTube Music", url: directUrl, durationText: "" });
		}

		react(api, "⌛️", event.messageID);
		let results;
		try {
			results = await searchSongs(query);
		} catch (err) {
			console.error("[sing] search failed:", err && err.message ? err.message : err);
			react(api, "❌", event.messageID);
			try { await api.sendMessage({ body: "❌ Search korte somossa hoyeche. API server on ache kina dekho, abar try koro!" }, event.threadID, event.messageID); } catch (_) {}
			return;
		}
		if (!results.length) {
			react(api, "❌", event.messageID);
			try { await api.sendMessage({ body: `❌ "${query}" er kono result pai nai. Onno keyword try koro!` }, event.threadID, event.messageID); } catch (_) {}
			return;
		}

		const listText = results.map((v, i) => `${i + 1}. ${v.title}\n   👤 ${v.channel} • ⏱ ${v.durationText || formatDuration(v.duration)}`).join("\n");
		const body = `🎵 SING SEARCH — "${query}"\nNumber reply dao (1-${results.length}) gan download hobe 👇\n\n${listText}\n\nMade with 🤍 by ᴋɴꫝɢʜᴛʙᴏᴛ`;

		let registered = false;
		const register = (info) => {
			if (registered) return;
			registered = true;
			const mid = info && info.messageID;
			if (mid && global.KnightBot && global.KnightBot.onReply) {
				global.KnightBot.onReply.set(mid, {
					commandName: "sing",
					messageID: mid,
					author: event.senderID,
					results: results.map(v => ({ title: v.title, channel: v.channel, duration: v.duration, durationText: v.durationText, url: v.url }))
				});
			}
		};

		try {
			const ret = api.sendMessage(
				{ body },
				event.threadID,
				(err, info) => { if (!err) register(info); },
				event.messageID
			);
			if (ret && typeof ret.then === "function") {
				const info = await ret.catch(() => null);
				register(info);
			}
		} catch (err) {
			console.error("[sing] send results failed:", err && err.message ? err.message : err);
			try { await api.sendMessage({ body }, event.threadID, event.messageID); } catch (_) {}
		}
		react(api, "✅", event.messageID);
	},

	onReply: async function ({ api, event, Reply }) {
		if (!Reply || String(event.senderID) !== String(Reply.author)) return;
		const results = Array.isArray(Reply.results) ? Reply.results : [];
		const match = String(event.body || "").match(/\d+/);
		const num = match ? parseInt(match[0], 10) : NaN;
		if (!Number.isFinite(num) || num < 1 || num > results.length) {
			try { await api.sendMessage({ body: `⚠️ Sothik number dao (1-${results.length}).` }, event.threadID, event.messageID); } catch (_) {}
			return; // keep the session alive for a retry
		}
		const selected = results[num - 1];
		// Unsend only the bot's own results message. The user's number
		// reply can NOT be unsent by the bot, so never attempt that.
		try { if (typeof api.unsendMessage === "function" && Reply.messageID) api.unsendMessage(Reply.messageID, () => {}); } catch (_) {}
		const ok = await deliverAudio(api, event, selected);
		if (ok && global.KnightBot && global.KnightBot.onReply && Reply.messageID)
			global.KnightBot.onReply.delete(Reply.messageID);
	}
};
