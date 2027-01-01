"use strict";

// KnightBot V1 dashboard security

const crypto = require("crypto");

const CSP = [
	"default-src 'self'",
	"script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://code.jquery.com https://www.google.com https://www.gstatic.com https://translate.google.com",
	"style-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com https://cdn.jsdelivr.net https://fonts.googleapis.com",
	"font-src 'self' data: https://cdnjs.cloudflare.com https://fonts.gstatic.com",
	"img-src 'self' data: blob: https://graph.facebook.com https://*.fbcdn.net https://*.google.com",
	"media-src 'self' blob:",
	"connect-src 'self' ws: wss: https://www.google.com https://translate.google.com https://cdn.jsdelivr.net",
	"frame-src https://www.google.com https://translate.google.com",
	"object-src 'none'",
	"base-uri 'self'",
	"form-action 'self'"
].join("; ");

function applySecurityHeaders(app, cfg) {
	if (cfg && cfg.trustProxy) app.set("trust proxy", 1);
	app.disable("x-powered-by");

	app.use((req, res, next) => {
		res.setHeader("X-Content-Type-Options", "nosniff");
		res.setHeader("X-Frame-Options", "SAMEORIGIN");
		res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
		res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
		res.setHeader("Content-Security-Policy", CSP);
		const requestId = String(req.headers["x-request-id"] || "").trim() || crypto.randomUUID();
		req.id = requestId;
		res.setHeader("X-Request-Id", requestId);
		next();
	});
}

module.exports = { applySecurityHeaders, CSP };
