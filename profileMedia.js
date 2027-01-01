'use strict';

// Shared profile-picture source for pfp.js and every command that shows an
// avatar. Uses the same stalk API as pfp.js; callers decide how to render.
//
// The graph.facebook.com/<id>/picture endpoint is unreliable when many
// avatars are requested at once (a poster with 50 members): some requests
// just fail and the caller draws an empty placeholder. installAvatarFetcher()
// routes EVERY graph avatar request in the process through one small queue:
// max 2 in flight, 3 attempts with backoff, then the pfp stalk API as the
// last fallback. Commands keep their own code unchanged.

const axios = require('axios');

const API_URL = 'https://stalk-six.vercel.app/api/stalk';
const AVATAR_URL_RE = /graph\.facebook\.com\/\d+\/picture/;

function imageUrls(profile) {
	if (!profile || typeof profile !== 'object') return [];
	const urls = [profile.profilePictureUrl, profile.coverPhotoUrl]
		.filter((url, i, all) => Boolean(url && String(url).trim()) && all.indexOf(url) === i);
	return urls;
}

async function getProfile(query) {
	const response = await axios.get(API_URL, {
		params: { userId: String(query) },
		timeout: 15000
	});
	const profile = response.data && response.data.data;
	return profile && typeof profile === 'object' ? profile : null;
}

// Short cache: repeated cards (pair, rank, posters) for the same user must
// not hit the stalk API every time. 30 minutes is well within an avatar's
// lifetime and cuts the per-command latency to almost nothing.
const profileCache = new Map();
const PROFILE_TTL = 30 * 60 * 1000;

async function getImageUrls(query) {
	const key = String(query);
	const hit = profileCache.get(key);
	if (hit && Date.now() - hit.at < PROFILE_TTL) return hit.urls;
	const urls = imageUrls(await getProfile(key));
	// Never cache an empty result: one transient stalk failure would
	// otherwise blank every avatar for this user for the full TTL.
	if (urls.length) profileCache.set(key, { at: Date.now(), urls });
	if (profileCache.size > 500) profileCache.delete(profileCache.keys().next().value);
	return urls;
}

async function getImages(profile) {
	const results = await Promise.all(
		imageUrls(profile).map(url =>
			axios.get(url, { responseType: 'stream', timeout: 10000 })
				.then(response => response.data)
				.catch(() => null)
		)
	);
	return results.filter(Boolean);
}

function isAvatarUrl(url) {
	return typeof url === 'string' && AVATAR_URL_RE.test(url);
}

// Testable factory. Everything (http getter, stalk lookup, sleep) is
// injectable so the queue/retry/fallback logic can be verified offline.
function createAvatarFetcher(options = {}) {
	const doGet = options.get || ((url, config) => axios.get(url, config));
	const stalkUrls = options.stalkUrls || getImageUrls;
	const wait = options.wait || (ms => new Promise(resolve => setTimeout(resolve, ms)));
	const max = Math.max(1, Number(options.max) || 4);
	const retries = Math.max(1, Number(options.retries) || 2);
	const requestTimeout = Math.max(1000, Number(options.requestTimeout) || 8000);
	const cacheTtl = Math.max(0, Number(options.cacheTtl) || 10 * 60 * 1000);
	const cacheMax = Math.max(1, Number(options.cacheMax) || 300);
	const cache = new Map();

	function cacheGet(url) {
		const hit = cache.get(url);
		if (!hit) return null;
		if (Date.now() - hit.at > cacheTtl) { cache.delete(url); return null; }
		cache.delete(url); // LRU touch
		cache.set(url, hit);
		return hit;
	}
	function cacheSet(url, entry) {
		cache.set(url, entry);
		if (cache.size > cacheMax) cache.delete(cache.keys().next().value);
	}

	let active = 0;
	const queue = [];
	let peak = 0;

	function drain() {
		while (active < max && queue.length) {
			const run = queue.shift();
			active++;
			peak = Math.max(peak, active);
			run().finally(() => {
				active--;
				drain();
			});
		}
	}

	function get(url, config) {
		return new Promise((resolve, reject) => {
			queue.push(async () => {
				const cached = cacheGet(url);
				if (cached) return resolve({ data: cached.data, headers: cached.headers, status: 200, statusText: "OK" });
				// A request without a timeout can hang the whole queue.
				const cfg = { ...(config || {}), timeout: (config && config.timeout) || requestTimeout };
				let lastErr;
				for (let attempt = 0; attempt < retries; attempt++) {
					try {
						const res = await doGet(url, cfg);
						if (res && Buffer.isBuffer(res.data))
							cacheSet(url, { at: Date.now(), data: res.data, headers: res.headers || {} });
						return resolve(res);
					}
					catch (err) {
						lastErr = err;
						if (attempt < retries - 1) await wait(300 * (attempt + 1));
					}
				}
				// Stream consumers cannot take an arraybuffer, so the stalk
				// fallback only applies to buffer-style requests.
				const responseType = config && config.responseType;
				if (!responseType || responseType === 'arraybuffer') {
					const match = String(url).match(/graph\.facebook\.com\/(\d+)\//);
					if (match) {
						try {
							for (const imgUrl of await stalkUrls(match[1])) {
								try {
									return resolve(await doGet(imgUrl, { responseType: 'arraybuffer', timeout: 12000 }));
								}
								catch (err) { lastErr = err; }
							}
						}
						catch (err) { lastErr = lastErr || err; }
					}
				}
				reject(lastErr || new Error(`Avatar request failed: ${url}`));
			});
			drain();
		});
	}

	return { get, stats: () => ({ peak, active, queued: queue.length, cached: cache.size }) };
}

function installAvatarFetcher() {
	if (axios.__knightbotAvatarPatched) return;
	const original = axios.get.bind(axios);
	const fetcher = createAvatarFetcher({ get: original });
	axios.get = function (url, config) {
		if (isAvatarUrl(url)) return fetcher.get(url, config);
		return original(url, config);
	};
	axios.__knightbotAvatarPatched = true;
}

module.exports = {
	API_URL, imageUrls, getProfile, getImageUrls, getImages,
	isAvatarUrl, createAvatarFetcher, installAvatarFetcher
};
