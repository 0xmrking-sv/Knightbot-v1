"use strict";

// KnightBot V1 static cache

function cacheHeader(seconds) {
	return (res) => res.setHeader("Cache-Control", `public, max-age=${seconds}`);
}

function staticOptions(kind) {
	const base = { etag: true, lastModified: true, index: false };
	if (kind === "media") {
		// Lily video + future media: cache hard, keep range support (express).
		return { ...base, maxAge: "7d", setHeaders: cacheHeader(604800) };
	}
	if (kind === "images") return { ...base, maxAge: "1d", setHeaders: cacheHeader(86400) };
	// css / js: one day, revalidated by etag after that.
	return { ...base, maxAge: "1d", setHeaders: cacheHeader(86400) };
}

module.exports = { staticOptions };
