"use strict";

// KnightBot metrics

const brand = require("./brand");

const startedAt = Date.now();

function snapshot(extra = {}) {
	return {
		bot: brand.BRAND_NAME,
		versionLabel: brand.BRAND_VERSION_LABEL,
		uptimeSec: Math.floor(process.uptime()),
		memoryMB: Math.round(process.memoryUsage().rss / 1048576),
		node: process.version,
		platform: `${process.platform}/${process.arch}`,
		...extra
	};
}

module.exports = { snapshot, startedAt };
