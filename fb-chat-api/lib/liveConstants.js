// ============================================================
//  Made by 0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ
//  GitHub: https://github.com/0xmrking-sv
// ============================================================

"use strict";
/**
 * lib/liveConstants.js — values Facebook changes with its deployments, fetched live instead of hard-coded.
 *
 * 1) LightSpeed version id: every MQTT send carries it. Read from the "LSVersion" JS module of the
 *    logged-in messenger.com page (the anonymous page is a login wall without it). Cached 6 h, a failed lookup is not
 *    repeated for 30 min, parallel callers share one lookup. If anything fails the last known id is used.
 * 2) Page tokens (fb_dtsg + jazoest) and the client revision: refreshed from the Facebook start page every
 *    ~6 hours (option dtsgRefreshHours, 0 = off), like a browser that loads the page again.
 *
 * LS lookup method: pro-vao (MIT). The scheduling and the refresh are new for pro-vao.
 */

const log = require("npmlog");
const utils = require("../utils");

const DEFAULT_LS_VERSION = "24804310205905615"; // last known id (what 0.2.x used before)
const TTL_OK = 6 * 60 * 60 * 1000;
const TTL_FAIL = 30 * 60 * 1000;
const LS_PATTERN = /LSVersion[\s\S]{0,300}?\.exports\s*=\s*"(\d{10,})"/;
const MAX_BUNDLES = 15;

function fetchBody(ctx, url, authenticated) {
	// The anonymous messenger.com page is a login wall with no LSVersion module (verified
	// 2026-12-21: 1 bundle, no match), so the page fetch must ride the logged-in session jar,
	// the same way mautrix-meta reads it. Bundle JS is public and fetched anonymously, so
	// session cookies never go to the CDN.
	const jar = authenticated && ctx && ctx.jar ? ctx.jar : utils.getJar();
	// saveCookies: Facebook rotates xs/fr on page loads; dropping the rotated
	// values leaves the jar holding a stale session cookie.
	return utils.get(url, jar, null, ctx.globalOptions || {}, ctx)
		.then(utils.saveCookies(jar))
		.then(res => String((res && res.body) || ""));
}

async function crawlLsVersion(ctx) {
	for (const page of ["https://www.messenger.com/", "https://www.facebook.com/messages/"]) {
		let html = "";
		try { html = await fetchBody(ctx, page, true); } catch (_) { html = ""; }
		let m = html.match(LS_PATTERN);
		if (m && m[1]) return m[1];
		const srcs = [];
		for (const tag of html.match(/<script[^>]+src="(https:\/\/[^"]+\.js[^"]*)"/g) || []) {
			const s = tag.match(/src="([^"]+)"/);
			if (s && !srcs.includes(s[1])) srcs.push(s[1]);
			if (srcs.length >= MAX_BUNDLES) break;
		}
		for (const src of srcs) {
			try {
				m = (await fetchBody(ctx, src)).match(LS_PATTERN);
				if (m && m[1]) return m[1];
			} catch (_) { /* try the next one */ }
		}
	}
	return null;
}

/** the version id to put in a request: the live one when known, else `fallback` (or the last known id) */
function lsVersionId(ctx, fallback) {
	const v = ctx._lsVersion;
	if (v && v.ok && v.id) return v.id;
	return fallback || DEFAULT_LS_VERSION;
}

/** starts a lookup when the cached value is missing or stale. Never throws, never blocks. */
function refreshLsVersion(ctx, force) {
	if (ctx._lsVersionCrawl) return ctx._lsVersionCrawl;
	const v = ctx._lsVersion;
	if (!force && v && Date.now() - v.ts < (v.ok ? TTL_OK : TTL_FAIL)) return Promise.resolve(lsVersionId(ctx));
	ctx._lsVersionCrawl = crawlLsVersion(ctx).then(function (id) {
		ctx._lsVersion = { id: id, ok: Boolean(id), ts: Date.now() };
		if (id) log.info("pro-vao", "LightSpeed version id: " + id);
		else log.warn("pro-vao", "could not read the LightSpeed version id, using the last known one");
		return lsVersionId(ctx);
	}, function () {
		ctx._lsVersion = { id: null, ok: false, ts: Date.now() };
		return lsVersionId(ctx);
	}).then(function (r) { ctx._lsVersionCrawl = null; return r; });
	return ctx._lsVersionCrawl;
}

/** call before using the id: fire-and-forget refresh when stale */
function touchLsVersion(ctx) {
	const v = ctx._lsVersion;
	if (!v || Date.now() - v.ts >= (v.ok ? TTL_OK : TTL_FAIL)) refreshLsVersion(ctx);
}

/* ------------------------------------------------------------ page tokens */

async function refreshPageTokens(ctx, jar) {
	const res = await utils.get("https://www.facebook.com/", jar, null, ctx.globalOptions || {}, ctx)
		.then(utils.saveCookies(jar));
	const html = String((res && res.body) || "");
	const dtsg = utils.extractDtsg(html);
	if (!dtsg) throw new Error("fb_dtsg not found (session expired or checkpoint?)");
	if (dtsg.length < 10 || dtsg.length > 200 || !/^[A-Za-z0-9_\-:]+$/.test(dtsg)) throw new Error("the token found on the page looks wrong, keeping the old one");
	ctx.fb_dtsg = dtsg;
	ctx.ttstamp = utils.dtsgToJazoest(dtsg);
	const rev = /"client_revision":(\d+)/.exec(html) || /revision":(\d+)/.exec(html);
	if (rev) ctx.__rev = rev[1];
	ctx._pageTokensAt = Date.now();
	return { dtsg: dtsg, rev: rev ? rev[1] : null };
}

/** refreshes the page tokens every `hours` hours (±10 %). Returns a stop function. */
function startPageRefresh(ctx, jar, hours) {
	if (!(hours > 0)) return function () { };
	let timer = null;
	let stopped = false;
	ctx._pageTokensAt = ctx._pageTokensAt || Date.now();
	function schedule() {
		if (stopped) return;
		const ms = Math.round(hours * 3600 * 1000 * (0.9 + Math.random() * 0.2));
		timer = setTimeout(async function () {
			if (stopped) return;
			try {
				const r = await refreshPageTokens(ctx, jar);
				log.info("pro-vao", "page tokens refreshed" + (r.rev ? " (revision " + r.rev + ")" : ""));
			} catch (e) {
				log.warn("pro-vao", "page token refresh failed: " + (e && e.message ? e.message : e));
			}
			schedule();
		}, ms);
		if (timer.unref) timer.unref();
	}
	schedule();
	return function stop() { stopped = true; if (timer) clearTimeout(timer); };
}

module.exports = { lsVersionId, refreshLsVersion, touchLsVersion, refreshPageTokens, startPageRefresh, DEFAULT_LS_VERSION, LS_PATTERN };
