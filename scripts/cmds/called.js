"use strict";

/**
 * called - send a message (and optionally media) to the Bot Repair Shop
 * group and get the admins' reply back in the group the user wrote from.
 *
 *  - the shop group receives ONE card with the source group, sender,
 *    time and message, with photo/video/audio files attached directly;
 *  - a bot admin / controller-group admin replies to that card, and the
 *    user receives just "@Name" + the admin's reply (and media, if any);
 *  - replying to that message continues the conversation.
 *
 * If the old callad command still sits in memory, unload it first
 * (`cmd unload callad.js`) - its aliases (callad/report/feedback) are
 * reused here, so loading called.js while callad exists would conflict.
 */

const fs = require("fs");
const path = require("path");
const axios = require("axios");
const { pipeline } = require("stream/promises");
const { Transform } = require("stream");
const { execFile } = require("child_process");
const { promisify } = require("util");
const execFileAsync = promisify(execFile);

let resolveFfmpeg = null;
try { resolveFfmpeg = require("../../pinVideo.js").resolveFfmpeg; } catch (_e) {}
function ffmpegBin() {
	try { if (resolveFfmpeg) return resolveFfmpeg(); } catch (_e) {}
	return process.env.FFMPEG_PATH || "ffmpeg";
}

const AUTHOR = "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ";
const DEFAULT_THREAD_ID = "1710105880758468"; // Bot Repair Shop / controller group
const DEFAULT_INVITE_LINK = "https://m.me/j/NyoZNYOrk5668gZB/?send_source=gc%3Acopy_invite_link_t";
const MEDIA_TYPES = new Set(["photo", "animated_image", "video", "audio", "file"]);
const CACHE_DIR = path.join(__dirname, "cache");
const MAX_BYTES = 25 * 1024 * 1024;
const USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";
const cooldown = new Map();

function calledSettings() {
	const cfg = (global.KnightBot && global.KnightBot.config) || {};
	const s = cfg.calledGroup || cfg.botRepairShop || cfg.controllerGroup || cfg.calledGc || {};
	return {
		threadID: String(s.threadID || s.tid || s.groupID || s.id || DEFAULT_THREAD_ID),
		inviteLink: String(s.inviteLink || s.link || s.invite || DEFAULT_INVITE_LINK)
	};
}

function cleanName(value, fallback) {
	const name = String(value || "").replace(/\s+/g, " ").trim();
	return name || fallback || "User";
}

function formatDhakaTime(date) {
	const shifted = new Date((date || new Date()).getTime() + 6 * 60 * 60 * 1000);
	const p = (n) => String(n).padStart(2, "0");
	const h24 = shifted.getUTCHours();
	const h12 = h24 % 12 || 12;
	const ampm = h24 >= 12 ? "PM" : "AM";
	return `${p(shifted.getUTCDate())}/${p(shifted.getUTCMonth() + 1)}/${shifted.getUTCFullYear()} • ${p(h12)}:${p(shifted.getUTCMinutes())}:${p(shifted.getUTCSeconds())} ${ampm}`;
}

function clip(text, max = 1200) {
	const t = String(text || "").trim();
	return t.length > max ? `${t.slice(0, max)}…` : t;
}

function textOf(args) {
	return (Array.isArray(args) ? args.join(" ") : String(args || "")).trim();
}

// Plain separator style: fancy box borders render ragged in Messenger's
// proportional font, short dashes stay aligned on every device.
function shopCard(kind, { gcName, userName, text, mediaCount, failed, pageLinks }) {
	const lines = [
		"🛠️ BOT REPAIR SHOP",
		"----------------",
		kind,
		`📍 GC : ${gcName}`,
		`👤 From : ${userName}`,
		`🕐 Time : ${formatDhakaTime()}`,
		`💬 Message : ${clip(text) || "(media only)"}`
	];
	if (mediaCount) lines.push(`📎 Media : ${mediaCount} file(s) attached`);
	if (failed) lines.push(`⚠️ Media : ${failed} file(s) could not be loaded`);
	for (const link of pageLinks || []) lines.push(`🔗 Link : ${link}`);
	lines.push("----------------");
	return lines.join("\n");
}

// Downloadable direct-file candidates from Messenger attachments.
// A shared post/reel carries playableUrl (direct mp4) - download that;
// only a bare page link cannot be attached, so it stays a short link line.
function mediaCandidates(attachments) {
	const candidates = [];
	const pageLinks = [];
	const seen = new Set();
	for (const att of Array.isArray(attachments) ? attachments : []) {
		if (!att || typeof att !== "object") continue;
		const type = String(att.type || "").toLowerCase();
		let url = "";
		let kind = type;
		if (type === "share") {
			url = String(att.playableUrl || att.video_url || "").trim();
			if (!url) {
				const page = String(att.facebookUrl || att.url || "").trim();
				if (/^https?:\/\//i.test(page) && !pageLinks.includes(page)) pageLinks.push(page);
				continue;
			}
			kind = "video";
		} else if (MEDIA_TYPES.has(type)) {
			url = String(att.url || "").trim();
		} else if (att.url && /\.(mp4|mov|webm|mkv|mp3|m4a|wav|ogg|opus|flac|aac|jpg|jpeg|png|gif|webp)(?:[?#]|$)/i.test(String(att.url))) {
			url = String(att.url).trim();
		}
		if (/^https?:\/\//i.test(url) && !seen.has(url)) {
			seen.add(url);
			candidates.push({ url, type: kind });
		}
	}
	return { candidates, pageLinks };
}

function extFor(url, type) {
	const match = String(url || "").match(/\.([a-z0-9]{2,5})(?:[?#]|$)/i);
	if (match) return match[1].toLowerCase();
	if (type === "video") return "mp4";
	if (type === "audio") return "mp3";
	if (type === "photo") return "jpg";
	if (type === "animated_image") return "gif";
	return "bin";
}

async function downloadMedia(candidates) {
	const files = [];
	let failed = 0;
	await fs.promises.mkdir(CACHE_DIR, { recursive: true }).catch(() => {});
	for (let i = 0; i < candidates.length; i++) {
		const { url, type } = candidates[i];
		const filePath = path.join(CACHE_DIR, `called_${Date.now()}_${i}.${extFor(url, type)}`);
		try {
			const res = await axios.get(url, {
				responseType: "stream",
				timeout: 60000,
				maxRedirects: 5,
				headers: { "User-Agent": USER_AGENT, Accept: "*/*" }
			});
			const contentType = String(res.headers["content-type"] || "").toLowerCase();
			if (/text\/html|application\/json/.test(contentType)) throw new Error(`bad content-type ${contentType}`);
			let bytes = 0;
			const counter = new Transform({
				transform(chunk, _enc, cb) {
					bytes += chunk.length;
					if (bytes > MAX_BYTES) cb(new Error("file too large"));
					else cb(null, chunk);
				}
			});
			await pipeline(res.data, counter, fs.createWriteStream(filePath));
			const stat = await fs.promises.stat(filePath).catch(() => null);
			if (!stat || !stat.size) throw new Error("empty download");

			// Voice messages arrive as audio inside an .mp4 container; the
			// Messenger upload rejects those (null metadata). Transcode
			// audio-in-video to a proper .m4a before attaching.
			let finalPath = filePath;
			const ext = extFor(url, type);
			if (type === "audio" && !["mp3", "m4a", "wav", "ogg", "oga", "opus", "flac", "aac"].includes(ext)) {
				const outPath = filePath.replace(/\.[^.]+$/, ".m4a");
				await execFileAsync(ffmpegBin(), [
					"-y", "-hide_banner", "-loglevel", "error",
					"-i", filePath, "-vn", "-c:a", "aac", "-b:a", "128k", outPath
				], { timeout: 60000, maxBuffer: 1024 * 1024 });
				await fs.promises.unlink(filePath).catch(() => {});
				finalPath = outPath;
			}
			files.push(finalPath);
		} catch (e) {
			failed++;
			console.error("[called] media download failed:", type, e && e.message ? e.message : e);
			await fs.promises.unlink(filePath).catch(() => {});
		}
	}
	return { files, failed, count: candidates.length };
}

// Temporary downloads are deleted right after sending, so the cache
// never fills up with forwarded media.
function cleanupFiles(files) {
	for (const file of files || []) {
		try { fs.unlinkSync(file); } catch (_e) {}
	}
}

// Attach streams are opened lazily by the uploader. Every stream gets an
// error handler and is destroyed before the temp files are unlinked -
// otherwise a still-pending stream emits ENOENT on unlink and the
// unhandled 'error' event crashes the whole bot (socket drops).
function streamOf(file) {
	const stream = fs.createReadStream(file);
	stream.on("error", () => {});
	return stream;
}

// Send with fresh file streams; retry once with re-opened streams when
// the Messenger upload hiccups (a consumed stream cannot be reused).
async function sendPayload(api, base, threadID, replyTo, files) {
	const made = [];
	const make = () => ({
		...base,
		attachment: files && files.length ? files.map((f) => { const s = streamOf(f); made.push(s); return s; }) : undefined
	});
	try {
		try {
			return await api.sendMessage(make(), threadID, undefined, replyTo);
		} catch (firstErr) {
			try {
				return await api.sendMessage(make(), threadID, undefined, replyTo);
			} catch (_secondErr) {
				throw firstErr;
			}
		}
	} finally {
		for (const stream of made) { try { stream.destroy(); } catch (_e) {} }
	}
}

async function collectMedia(attachments) {
	const { candidates, pageLinks } = mediaCandidates(attachments);
	const { files, failed } = await downloadMedia(candidates);
	return { files, failed, mediaCount: candidates.length, attached: files.length, pageLinks };
}

function cleanReplyBody(text, prefix) {
	let t = String(text || "").trim();
	if (prefix && t.startsWith(prefix)) {
		t = t.slice(prefix.length).trim().replace(/^(called|callad|report|feedback)\b\s*/i, "").trim();
	}
	return t;
}

function isPrivilegedReply(senderID, threadID, role, controllerThreadID) {
	const cfg = (global.KnightBot && global.KnightBot.config) || {};
	const ids = new Set([...(cfg.adminBot || []), ...(cfg.developer || [])].map(String));
	if (ids.has(String(senderID)) || Number(role) >= 3) return true;
	if (String(threadID) === String(controllerThreadID) && Number(role) >= 1) return true;
	return false;
}

function registerReply(messageID, data) {
	try {
		if (messageID && global.KnightBot && global.KnightBot.onReply)
			global.KnightBot.onReply.set(String(messageID), data);
	} catch (_e) {}
}

async function resolveName(usersData, senderName, uid) {
	try {
		if (usersData && typeof usersData.getName === "function")
			return cleanName(await usersData.getName(uid), senderName || uid);
	} catch (_e) {}
	return cleanName(senderName, uid);
}

module.exports = {
	config: {
		name: "called",
		aliases: ["callad", "report", "feedback"],
		version: "2.1.0",
		author: AUTHOR,
		countDown: 5,
		role: 0,
		category: "system",
		shortDescription: "Send a message or media to the Bot Repair Shop and get a reply back",
		longDescription:
			"Forwards your message (and any photo/video/audio you attach or reply to) to the Bot Repair Shop group. Admins reply there and their answer comes back to this group mentioning you.",
		guide: {
			en: "{pn} <message>\n{pn} <message> (reply to a photo/video/audio to forward it too)"
		}
	},

	onStart: async function ({ message, event, args, usersData, threadsData, api, senderName, prefix }) {
		const { threadID: controllerTID, inviteLink } = calledSettings();
		const uid = String(event.senderID || "");
		const pfx = prefix || "(";

		if (String(event.threadID) === controllerTID) {
			return message.reply("🛠️ You are already in the Bot Repair Shop group — just post your problem here.");
		}

		const last = cooldown.get(uid) || 0;
		if (uid && Date.now() - last < 30000)
			return message.reply("⏳ Please wait 30 seconds before sending another called message.");
		if (uid) cooldown.set(uid, Date.now());

		const body = textOf(args);
		const attachments = [
			...(event.attachments || []),
			...((event.messageReply && event.messageReply.attachments) || [])
		];
		const { files, failed, mediaCount, pageLinks } = await collectMedia(attachments);

		if (!body && !mediaCount && !pageLinks.length) {
			cleanupFiles(files);
			return message.reply(
				`🛠️ Usage: ${pfx}called <message>\n📎 Reply to a photo/video/mp3 with the command to forward the file too.`
			);
		}

		const displayName = await resolveName(usersData, senderName, uid);
		let thread = null;
		if (event.isGroup && threadsData && typeof threadsData.get === "function") {
			try { thread = await threadsData.get(event.threadID); } catch (_e) {}
		}
		const gcName = event.isGroup
			? cleanName((thread && thread.threadName) || event.threadName, `Group ${event.threadID}`)
			: "Direct message";

		const content =
			shopCard("📨 NEW CALLED", { gcName, userName: displayName, text: body, mediaCount, failed, pageLinks }) +
			"\n↩️ Reply to this message to respond.";

		let out;
		try {
			out = await sendPayload(api, { body: content }, controllerTID, undefined, files);
		} catch (e) {
			cleanupFiles(files);
			console.error("[called] forward failed:", e && e.message ? e.message : e);
			return message.reply("❌ Could not send to the Bot Repair Shop. Please try again.");
		}
		cleanupFiles(files);

		registerReply(out && out.messageID, {
			commandName: "called",
			type: "calledToUser",
			senderUID: uid,
			senderName: displayName,
			sourceThreadID: String(event.threadID),
			sourceThreadName: gcName,
			sourceMessageID: event.messageID ? String(event.messageID) : undefined,
			controllerThreadID: controllerTID,
			controllerMessageID: out && out.messageID ? String(out.messageID) : undefined,
			isGroup: Boolean(event.isGroup),
			author: uid
		});

		return message.reply("✅ Sent to Bot Repair Shop.\n⏳ Admin reply will come here mentioning you.");
	},

	onReply: async function ({ message, event, api, args, Reply, usersData, senderName, role, prefix }) {
		if (!Reply || !["calledToUser", "calledToAdmin"].includes(Reply.type)) return;
		const { threadID: defaultControllerTID } = calledSettings();
		const controllerTID = String(Reply.controllerThreadID || defaultControllerTID);
		const body = cleanReplyBody(textOf(args), prefix);
		// Only attachments on the replying message itself are forwarded.
		// event.messageReply.attachments would be the quoted original media.
		const { files, failed, mediaCount, pageLinks } = await collectMedia(event.attachments || []);

		if (!body && !mediaCount && !pageLinks.length) {
			cleanupFiles(files);
			return message.reply("✏️ Write a reply (or attach a photo/video/audio) first.");
		}

		if (Reply.type === "calledToUser") {
			if (!isPrivilegedReply(event.senderID, event.threadID, role, controllerTID)) {
				cleanupFiles(files);
				return;
			}

			const mentionName = cleanName(Reply.senderName, "User");
			const text = clip(body, 1800);
			const payload = {
				body: text ? `@${mentionName}\n${text}` : `@${mentionName}`
			};
			for (const link of pageLinks) payload.body += `\n${link}`;
			if (Reply.isGroup) payload.mentions = [{ tag: `@${mentionName}`, id: String(Reply.senderUID) }];

			let out;
			try {
				out = await sendPayload(api, payload, Reply.sourceThreadID, Reply.sourceMessageID, files);
			} catch (e) {
				cleanupFiles(files);
				return message.reply(`❌ Could not deliver the reply: ${e && e.message ? e.message : e}`);
			}
			cleanupFiles(files);

			registerReply(out && out.messageID, {
				...Reply,
				type: "calledToAdmin",
				author: Reply.senderUID,
				sourceReplyMessageID: out && out.messageID ? String(out.messageID) : undefined
			});
			return message.reply("✅ Delivered.");
		}

		// calledToAdmin: the original user answering the shop's reply.
		if (String(event.senderID) !== String(Reply.author || Reply.senderUID)) {
			cleanupFiles(files);
			return;
		}

		const userName = await resolveName(usersData, senderName, String(event.senderID || ""));
		const content =
			shopCard("↩️ USER REPLY", {
				gcName: Reply.sourceThreadName || Reply.sourceThreadID,
				userName,
				text: body,
				mediaCount,
				failed,
				pageLinks
			}) +
			"\n↩️ Reply to this message to answer again.";

		let out;
		try {
			out = await sendPayload(api, { body: content }, controllerTID, Reply.controllerMessageID, files);
		} catch (e) {
			cleanupFiles(files);
			return message.reply(`❌ Could not send your reply: ${e && e.message ? e.message : e}`);
		}
		cleanupFiles(files);

		registerReply(out && out.messageID, {
			...Reply,
			type: "calledToUser",
			senderName: userName,
			controllerMessageID: out && out.messageID ? String(out.messageID) : Reply.controllerMessageID
		});
		return message.reply("✅ Sent to Bot Repair Shop.");
	}
};
