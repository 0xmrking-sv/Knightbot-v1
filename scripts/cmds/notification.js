/**
 * notification (noti) - admin broadcast from the Bot Repair Shop group.
 *
 * Upgraded like called, in the opposite direction: a bot admin (or a
 * Bot Repair Shop group admin) posts `(noti <message>` in the shop
 * group, and the bot forwards that exact message - with any replied or
 * attached photo/video/mp3 as a direct file - to every other group it
 * is in, tagging members with characters already present in the text.
 *
 * Outside the shop group the command refuses: a broadcast must never be
 * triggerable from a random group. The shop invite link is never
 * printed to public groups.
 */
"use strict";

const axios = require("axios");
const fs = require("fs");
const path = require("path");
const { pipeline } = require("stream/promises");
const { Transform } = require("stream");
const { execFile } = require("child_process");
const { promisify } = require("util");
const execFileAsync = promisify(execFile);

let resolveFfmpeg = null;
try { resolveFfmpeg = require("../../pinVideo.js").resolveFfmpeg; } catch (_e) {}
let blockGuard = null;
try { blockGuard = require("../../bot/login/blockGuard.js"); } catch (_e) {}
function ffmpegBin() {
	try { if (resolveFfmpeg) return resolveFfmpeg(); } catch (_e) {}
	return process.env.FFMPEG_PATH || "ffmpeg";
}

const AUTHOR = "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ";
const DEFAULT_THREAD_ID = "1710105880758468"; // Bot Repair Shop / controller group
const MEDIA_TYPES = new Set(["photo", "animated_image", "video", "audio", "file"]);
const CACHE_DIR = path.join(__dirname, "cache");
const MAX_BYTES = 25 * 1024 * 1024;
const USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";
const cooldown = new Map();

function notiSettings() {
	const cfg = (global.KnightBot && global.KnightBot.config) || {};
	const s = cfg.notiGroup || cfg.calledGroup || cfg.botRepairShop || cfg.controllerGroup || {};
	return { threadID: String(s.threadID || s.tid || s.groupID || s.id || DEFAULT_THREAD_ID) };
}

function isPrivileged(senderID, threadID, role, controllerThreadID) {
	const cfg = (global.KnightBot && global.KnightBot.config) || {};
	const ids = new Set([...(cfg.adminBot || []), ...(cfg.developer || [])].map(String));
	if (ids.has(String(senderID)) || Number(role) >= 3) return true;
	if (String(threadID) === String(controllerThreadID) && Number(role) >= 1) return true;
	return false;
}

// Calls an API method that may use a callback, a Promise, or both.
function callApi(fn, args, timeoutMs = 8000) {
	return new Promise(resolve => {
		let done = false;
		let timer = null;
		const finish = (err, data) => {
			if (done) return;
			done = true;
			if (timer) clearTimeout(timer);
			resolve({ err: err || null, data: data === undefined ? null : data });
		};
		let returned;
		try { returned = fn(...args, (err, data) => finish(err, data)); }
		catch (e) { return finish(e, null); }
		if (returned && typeof returned.then === "function")
			returned.then(data => finish(null, data)).catch(e => finish(e, null));
		timer = setTimeout(() => finish(null, null), timeoutMs);
	});
}

// all.js style: tag members using characters already present in the text.
function buildMentions(body, ids, max = 50) {
	const chars = Array.from(String(body || ""));
	const mentions = [];
	const total = Math.min(chars.length, ids.length, max);
	for (let i = 0; i < total; i++) {
		mentions.push({ tag: chars[i], id: String(ids[i]), fromIndex: i });
	}
	return mentions;
}

// ---- direct media (same handling as called.js) ----
// Download once to a temp file, attach a fresh stream per group, then
// delete the temp files. Voice audio in an .mp4 container is transcoded
// to .m4a first because the Messenger upload rejects it as-is.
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
		const filePath = path.join(CACHE_DIR, `noti_${Date.now()}_${i}.${extFor(url, type)}`);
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
			console.error("[noti] media download failed:", type, e && e.message ? e.message : e);
			await fs.promises.unlink(filePath).catch(() => {});
		}
	}
	return { files, failed, count: candidates.length };
}

function cleanupFiles(files) {
	for (const file of files || []) {
		try { fs.unlinkSync(file); } catch (_e) {}
	}
}

function streamOf(file) {
	const stream = fs.createReadStream(file);
	stream.on("error", () => {});
	return stream;
}

function isSendBlockedErr(e) {
	return !!e && (e.code === "KNIGHTBOT_SEND_BLOCKED" || /temporarily blocked/i.test(String(e.message || "")));
}

// A broadcast outlasts a Facebook sending block instead of failing every
// remaining group: wait out the pause, then continue with the same group.
async function waitWhileUnblocked(maxWaitMs = 20 * 60 * 1000) {
	if (!blockGuard) return true;
	const start = Date.now();
	while (blockGuard.isBlocked()) {
		if (Date.now() - start >= maxWaitMs) return false;
		const wait = Math.min(Math.max(blockGuard.remainingMs(), 0) + 1000, 20000);
		await new Promise(resolve => setTimeout(resolve, wait));
	}
	return true;
}

module.exports = {
	config: {
		name: "notification",
		aliases: ["notice", "noti", "announce"],
		version: "2.0.0",
		author: AUTHOR,
		countDown: 5,
		role: 0,
		category: "owner",
		shortDescription: {
			en: "Broadcast a notice from the Bot Repair Shop to every joined group"
		},
		longDescription:
			"Only works inside the Bot Repair Shop (controller) group by its admins. Sends the exact text - plus any replied/attached photo, video or mp3 as a direct file - to every other group the bot is in, tagging members.",
		guide: {
			en: "{pn} <message> (only in the Bot Repair Shop group)\n" +
				"{pn} <message> (reply to a photo/video/mp3 to attach it too)"
		}
	},

	onStart: async function ({ api, event, args, threadsData, message, role, senderName, prefix }) {
		const { threadID: controllerTID } = notiSettings();
		const uid = String(event.senderID || "");
		const pfx = prefix || "(";
		const reply = text => (message && typeof message.reply === "function")
			? message.reply(text)
			: api.sendMessage(text, event.threadID, event.messageID);

		if (String(event.threadID) !== controllerTID) {
			return reply("📢 Broadcast sudhu Bot Repair Shop group theke deya jabe.");
		}
		if (!isPrivileged(uid, event.threadID, role, controllerTID)) {
			return reply("🚫 Sudhu bot admin / shop group admin ra broadcast korte parbe.");
		}

		const last = cooldown.get(uid) || 0;
		if (uid && Date.now() - last < 60000)
			return reply("⏳ Please wait 60 seconds before the next broadcast.");
		if (uid) cooldown.set(uid, Date.now());

		const replied = event.type === "message_reply" ? (event.messageReply || {}) : {};
		const attachments = [
			...(event.attachments || []),
			...(replied.attachments || [])
		];

		let noticeMsg = args.join(" ").trim().replace(/^["'“”‘’]+|["'“”‘’]+$/g, "").trim();
		if (!noticeMsg) noticeMsg = String(replied.body || "").trim();

		const { candidates, pageLinks } = mediaCandidates(attachments);
		const { files, failed } = await downloadMedia(candidates);
		const mediaCount = candidates.length;

		if (!noticeMsg && !mediaCount && !pageLinks.length) {
			cleanupFiles(files);
			return reply(`📢 Usage: ${pfx}noti <message>\n📎 Photo/video/mp3-te reply diyeo broadcast kora jabe.`);
		}
		if (pageLinks.length) noticeMsg = [noticeMsg, ...pageLinks].filter(Boolean).join("\n");

		try { api.setMessageReaction("📢", event.messageID, () => {}, true); }
		catch (e) { /* reaction is optional */ }

		let successCount = 0, skippedCount = 0, failCount = 0;
		let aborted = false;
		let remainingThreads = 0;
		try {
			if (!threadsData || typeof threadsData.getAll !== "function")
				throw new Error("group list unavailable");

			const allThreads = await threadsData.getAll();
			const botID = String(api.getCurrentUserID());
			const candidatesThreads = (allThreads || []).filter(t =>
				t && String(t.threadID || "").length > 8 && String(t.threadID) !== controllerTID
			);

			if (!candidatesThreads.length)
				return reply("⚠️ Kono group record nei.");

			let blockNoticeSent = false;
			for (let ti = 0; ti < candidatesThreads.length; ti++) {
				const thread = candidatesThreads[ti];
				const tid = String(thread.threadID);
				let participants = Array.isArray(thread.participantIDs) ? thread.participantIDs.map(String) : null;
				let isGroup = thread.isGroup;

				// Records without members/group flag: verify with the API
				// (cached 5 minutes by the bot's getThreadInfo wrapper).
				if (!participants || isGroup === undefined) {
					const info = await callApi(api.getThreadInfo.bind(api), [tid], 8000);
					if (!info.err && info.data) {
						if (!participants && Array.isArray(info.data.participantIDs)) participants = info.data.participantIDs.map(String);
						if (isGroup === undefined) isGroup = info.data.isGroup;
					}
				}

				const looksGroup = isGroup === true || (participants && participants.length > 2);
				if (!looksGroup || !participants || !participants.some(id => id === botID)) {
					skippedCount++;
					continue;
				}

				const members = participants.filter(id => id !== botID);
				const payload = { body: noticeMsg };
				if (noticeMsg && members.length) payload.mentions = buildMentions(noticeMsg, members, 25);

				let sentOk = false;
				let tries = 0;
				let blockedWaits = 0;
				while (!sentOk && tries < 2) {
					const made = [];
					try {
						const msg = { ...payload };
						if (files.length) msg.attachment = files.map((f) => { const s = streamOf(f); made.push(s); return s; });
						await api.sendMessage(msg, tid);
						sentOk = true;
					} catch (e) {
						if (isSendBlockedErr(e)) {
							// Facebook pause (1357001): wait it out and retry
							// this same group instead of failing the whole
							// remaining broadcast.
							if (blockedWaits >= 2) { aborted = true; break; }
							blockedWaits++;
							if (!blockNoticeSent) {
								blockNoticeSent = true;
								console.warn(`[noti] Facebook sending block - waiting ${blockGuard ? blockGuard.describe(blockGuard.remainingMs()) : "15m"}, then continuing broadcast.`);
							}
							const resumed = await waitWhileUnblocked();
							if (!resumed) { aborted = true; break; }
							continue;
						}
						tries++;
						if (tries >= 2) console.error("[noti] send failed to", tid, e && e.message ? e.message : e);
					} finally {
						for (const s of made) { try { s.destroy(); } catch (_e) {} }
					}
				}
				if (sentOk) successCount++;
				else if (!aborted) failCount++;
				if (aborted) {
					remainingThreads = candidatesThreads.length - ti;
					break;
				}

				await new Promise(resolve => setTimeout(resolve, 4000));
			}
		} catch (error) {
			cleanupFiles(files);
			try { api.setMessageReaction("❌", event.messageID, () => {}, true); }
			catch (e) { /* ignore */ }
			return reply(`⚠️ Broadcast stop hoyeche: ${error.message || error}`);
		}
		cleanupFiles(files);

		try { api.setMessageReaction("✅", event.messageID, () => {}, true); }
		catch (e) { /* ignore */ }

		const summary =
			`📢 Broadcast done\n✅ Sent ${successCount} | ⏭️ Skip ${skippedCount} | ❌ Fail ${failCount}` +
			(failed ? `\n⚠️ ${failed} media file load hoy nai` : "") +
			(aborted ? `\n⏸️ Facebook block er karone baki ${remainingThreads}ta group e ekhono pathano hoy nai` : "");
		try {
			return await reply(summary);
		} catch (_e) {
			// Still blocked: the summary itself cannot be sent right now.
			console.warn("[noti] summary reply blocked; counts:", summary.replace(/\n/g, " | "));
		}
	}
};
