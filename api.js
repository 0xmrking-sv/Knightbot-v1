"use strict";

// =============================================================================
// Central Knight API config — THE only place the API base URL lives.
// =============================================================================
// Har Cloudflare URL change hole / server dead hole sudhu ekhane BASE_URL
// change korlei hobe. Konno cmd file-e URL hardcode kora nai — shob cmd
// ei file theke apiGet()/downloadApi() use kore.
//
// Override without editing: set KNIGHT_API_URL (or API_BASE_URL) in the
// environment / .env and it wins over the default below.
//
// Usage:
//   const { apiGet, downloadApi, apiUrl } = require("../../api.js");
//   const data = await apiGet("weather", { city: "Dhaka" });
//   const file = await downloadApi("ytmusic", { url, download: 1 }, "sing");
//   const link = apiUrl("tiktokdl", { url });
// =============================================================================

const axios = require("axios");
const fs = require("fs-extra");
const path = require("path");
const { pipeline } = require("stream/promises");

// <<< CHANGE CLOUDFLARE URL HERE ONLY >>>
// Co-located deployment (bot + API server on the same VPS): talk to the
// API over loopback. The public Serveo gateway times out (~6s) long
// requests such as SongFinder recognition, loopback does not.
const LOCAL_API_URL = require("fs").existsSync("/opt/api-server-v2/package.json") ? "http://127.0.0.1:3000" : "";
const BASE_URL = String(
	process.env.KNIGHT_API_URL || process.env.API_BASE_URL || LOCAL_API_URL || "https://knightbot-api-server.serveousercontent.com"
).replace(/\/+$/, "");

const ENDPOINTS = {
	health: "/api/health",
	info: "/api/info",
	meta: "/api/meta",
	cache: "/api/cache",
	amv: "/api/amv",
	instagram: "/api/instagram",
	tiktokdl: "/api/tiktokdl",
	songfinder: "/api/songfinder",
	pin: "/api/pin",
	alldl: "/api/alldl",
	gaana: "/api/gaana",
	auto: "/api/auto",
	download: "/api/download",
	tiktok: "/api/tiktok",
	cat: "/api/cat",
	qrmake: "/api/qrmake",
	ytmusic: "/api/ytmusic",
	catfact: "/api/catfact",
	dog: "/api/dog",
	duck: "/api/duck",
	fox: "/api/fox",
	coffee: "/api/coffee",
	animequote: "/api/animequote",
	ghibli: "/api/ghibli",
	neko: "/api/neko",
	joke: "/api/joke",
	fact: "/api/fact",
	bored: "/api/bored",
	meme: "/api/meme",
	advice: "/api/advice",
	dadjoke: "/api/dadjoke",
	quote: "/api/quote",
	pokemon: "/api/pokemon",
	rickmorty: "/api/rickmorty",
	trivia: "/api/trivia",
	dictionary: "/api/dictionary",
	xkcd: "/api/xkcd",
	holidays: "/api/holidays",
	geocode: "/api/geocode",
	ip: "/api/ip",
	sunrise: "/api/sunrise",
	calc: "/api/calc",
	iss: "/api/iss",
	weather: "/api/weather",
	crypto: "/api/crypto",
	currency: "/api/currency",
	qr: "/api/qr",
	lyrics: "/api/lyrics",
	songsearch: "/api/songsearch",
	book: "/api/book",
	radio: "/api/radio",
	chuck: "/api/chuck",
	kanye: "/api/kanye",
	cataas: "/api/cataas",
	randdog: "/api/randdog",
	swapi: "/api/swapi",
	harrypotter: "/api/harrypotter",
	thrones: "/api/thrones",
	randomuser: "/api/randomuser",
	worldbank: "/api/worldbank",
	zipcode: "/api/zipcode",
	github: "/api/github",
	npm: "/api/npm",
	placeholder: "/api/placeholder",
	products: "/api/products",
	covid: "/api/covid",
	teams: "/api/teams",
	airquality: "/api/airquality",
	linkinfo: "/api/linkinfo",
	picsum: "/api/picsum",
	prayer: "/api/prayer",
	hijri: "/api/hijri"
};

const API_TIMEOUT = 30000;
const MEDIA_TIMEOUT = 300000;
const MAX_BYTES = 25 * 1024 * 1024;
const CACHE_DIR = path.join(__dirname, "scripts", "cmds", "cache");

function toAbsoluteUrl(url) {
	const u = String(url || "").trim();
	if (!u) return "";
	if (/^https?:\/\//i.test(u)) return u;
	if (u.startsWith("//")) return "https:" + u;
	if (u.startsWith("/")) return BASE_URL + u;
	return u;
}

function apiUrl(name, params = {}) {
	const route = ENDPOINTS[name] || (String(name).startsWith("/") ? String(name) : `/api/${name}`);
	const qs = new URLSearchParams();
	for (const [key, value] of Object.entries(params || {})) {
		if (value === undefined || value === null || value === "") continue;
		qs.append(key, String(value));
	}
	const query = qs.toString();
	return BASE_URL + route + (query ? `?${query}` : "");
}

function isRetryable(error) {
	if (!error) return false;
	if (!error.response) return true; // network/timeout
	const status = error.response.status;
	return status >= 500 || status === 429;
}

async function apiGet(name, params = {}, options = {}) {
	const attempts = Math.max(1, Number(options.attempts) || 3);
	const timeout = Number(options.timeout) || API_TIMEOUT;
	let lastError = null;
	for (let attempt = 1; attempt <= attempts; attempt++) {
		try {
			const res = await axios.get(apiUrl(name, params), {
				timeout,
				headers: { "User-Agent": "KnightBot-API" },
				validateStatus: () => true
			});
			const payload = res.data || {};
			if (res.status >= 400 || payload.success === false) {
				const message = String(payload.error || payload.message || `API ${name} HTTP ${res.status}`);
				const error = new Error(message);
				error.status = res.status;
				error.payload = payload;
				if (res.status >= 500 && attempt < attempts) {
					lastError = error;
					await new Promise(r => setTimeout(r, 500 * attempt));
					continue;
				}
				throw error;
			}
			return payload.data ?? payload;
		} catch (error) {
			lastError = error;
			if (attempt < attempts && isRetryable(error)) {
				await new Promise(r => setTimeout(r, 500 * attempt));
				continue;
			}
			throw error;
		}
	}
	throw lastError || new Error(`API ${name} failed`);
}

// Never-throw variant for cmds: always a graceful result, never an
// unhandled crash in the bot because an upstream API hiccuped.
async function apiGetSafe(name, params = {}, options = {}) {
	try {
		return { ok: true, data: await apiGet(name, params, options) };
	} catch (error) {
		return { ok: false, error, data: null };
	}
}

function extFromUrlOrType(url, contentType) {
	const ct = String(contentType || "").toLowerCase();
	if (ct.includes("png")) return "png";
	if (ct.includes("jpeg") || ct.includes("jpg")) return "jpg";
	if (ct.includes("webp")) return "webp";
	if (ct.includes("gif")) return "gif";
	if (ct.includes("mp4")) return "mp4";
	if (ct.includes("webm")) return "webm";
	if (ct.includes("mpeg")) return "mp3";
	if (ct.includes("audio")) return "m4a";
	if (ct.includes("pdf")) return "pdf";
	const match = String(url || "").split(/[?#]/)[0].match(/\.([a-z0-9]{2,5})$/i);
	if (match) return match[1].toLowerCase();
	return "bin";
}

// Sniff the real media type from magic bytes (CDNs often serve video
// as application/octet-stream with no extension; a .bin file makes
// Messenger show a file bubble instead of playing the video).
function sniffMediaExt(filePath) {
	try {
		const fd = fs.openSync(filePath, "r");
		const buf = Buffer.alloc(16);
		fs.readSync(fd, buf, 0, 16, 0);
		fs.closeSync(fd);
		const ascii = (a, b) => buf.slice(a, b).toString("ascii");
		if (ascii(4, 8) === "ftyp") return "mp4";
		if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "webp";
		if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WAVE") return "wav";
		if (buf[0] === 0xff && buf[1] === 0xd8) return "jpg";
		if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return "png";
		if (ascii(0, 4) === "GIF8") return "gif";
		if (ascii(0, 3) === "ID3" || (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0)) return "mp3";
		if (ascii(0, 4) === "OggS") return "ogg";
		if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) return "mp4";
	} catch (_e) {}
	return null;
}

// Download any URL (absolute or /api/... relative) to the cmds cache.
// Returns { filePath, ext, contentType, size }. Cleans up partial files.
async function downloadToCache(rawUrl, prefix = "api", options = {}) {
	const url = toAbsoluteUrl(rawUrl);
	if (!/^https?:\/\//i.test(url)) throw new Error("Invalid download URL");
	const timeout = Number(options.timeout) || MEDIA_TIMEOUT;
	const maxBytes = Number(options.maxBytes) || MAX_BYTES;
	const res = await axios.get(url, {
		responseType: "stream",
		timeout,
		maxRedirects: 5,
		maxContentLength: maxBytes,
		maxBodyLength: maxBytes,
		headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36" }
	});
	const contentType = String(res.headers["content-type"] || "");
	if (/json|text\/html/i.test(contentType)) {
		try { res.data.destroy(); } catch (_) {}
		throw new Error(`Expected media, got ${contentType || "unknown"} (HTTP ${res.status})`);
	}
	const ext = extFromUrlOrType(url, contentType);
	await fs.ensureDir(CACHE_DIR);
	const safePrefix = String(prefix || "api").replace(/[^a-z0-9_-]+/gi, "_") || "api";
	const filePath = path.join(CACHE_DIR, `${safePrefix}_${Date.now()}.${ext}`);
	try {
		await pipeline(res.data, fs.createWriteStream(filePath));
	} catch (error) {
		try { if (fs.existsSync(filePath)) fs.unlinkSync(filePath); } catch (_) {}
		throw error;
	}
	const stat = await fs.stat(filePath);
	if (!stat.size) {
		try { fs.unlinkSync(filePath); } catch (_) {}
		throw new Error("Downloaded file is empty");
	}
	if (ext === "bin") {
		const sniffed = sniffMediaExt(filePath);
		if (sniffed && sniffed !== ext) {
			const renamed = filePath.replace(/\.[^.]+$/, "." + sniffed);
			try {
				fs.renameSync(filePath, renamed);
				return { filePath: renamed, ext: sniffed, contentType, size: stat.size, url };
			} catch (_e) { /* keep original path */ }
		}
	}
	return { filePath, ext, contentType, size: stat.size, url };
}

// Download through an API endpoint (usually with download: 1 params).
async function downloadApi(name, params = {}, prefix = "api", options = {}) {
	return downloadToCache(apiUrl(name, params), prefix, options);
}

function cleanupLater(filePath, delayMs = 15000) {
	if (!filePath) return;
	setTimeout(() => {
		try { if (fs.existsSync(filePath)) fs.unlinkSync(filePath); } catch (_) {}
	}, delayMs).unref?.();
}

// Recursively find the first plausible media/download URL in an API payload.
function pickMediaUrl(data) {
	const seen = new Set();
	function walk(value, depth) {
		if (!value || depth > 5) return "";
		if (typeof value === "string") {
			const u = value.trim();
			if (!/^https?:\/\//i.test(u) && !u.startsWith("/api/")) return "";
			if (/\.(mp4|mov|webm|mkv|mp3|m4a|ogg|wav|jpg|jpeg|png|webp|gif)(\?|$)/i.test(u)) return toAbsoluteUrl(u);
			if (/googlevideo|cdninstagram|fbcdn|tiktokcdn|rapidcdn|videoplayback/i.test(u)) return toAbsoluteUrl(u);
			return "";
		}
		if (typeof value !== "object" || seen.has(value)) return "";
		seen.add(value);
		if (Array.isArray(value)) {
			for (const item of value) {
				const found = walk(item, depth + 1);
				if (found) return found;
			}
			return "";
		}
		const preferredKeys = ["download_api_url", "download_url", "downloadUrl", "stream_url", "video_url", "videoUrl", "high_quality", "low_quality", "media_url", "image_url", "image", "thumb", "thumbnail", "url", "link", "src", "href"];
		for (const key of preferredKeys) {
			if (value[key] != null) {
				const found = walk(value[key], depth + 1);
				if (found) return found;
			}
		}
		for (const key of Object.keys(value)) {
			if (preferredKeys.includes(key)) continue;
			const found = walk(value[key], depth + 1);
			if (found) return found;
		}
		return "";
	}
	return walk(data, 0);
}

function formatDuration(seconds) {
	const n = Math.max(0, Math.floor(Number(seconds) || 0));
	if (!n) return "--:--";
	const h = Math.floor(n / 3600), m = Math.floor((n % 3600) / 60), s = n % 60;
	return h ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
}

function formatBytes(bytes) {
	const n = Number(bytes) || 0;
	if (!n) return "0 B";
	if (n < 1024) return `${n} B`;
	if (n < 1024 * 1024) return `${Math.round(n / 10.24) / 100} KB`;
	return `${Math.round(n / 10485.76) / 100} MB`;
}

module.exports = {
	BASE_URL,
	ENDPOINTS,
	apiUrl,
	apiGet,
	apiGetSafe,
	downloadToCache,
	downloadApi,
	cleanupLater,
	pickMediaUrl,
	toAbsoluteUrl,
	formatDuration,
	formatBytes,
	CACHE_DIR
};
