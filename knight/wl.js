"use strict";
// KnightBot per-thread whitelist mode

// Resolution order: this thread's own setting, then the "all groups"
// default in config.wlModeAll, then OPEN (current behavior).
function modeOf(threadData, config) {
	const threadMode = threadData && threadData.data ? threadData.data.wlMode : undefined;
	if (threadMode === true || threadMode === false) return threadMode;
	return (config && config.wlModeAll) !== false;
}

function isAllowed(threadData, config, role) {
	if (Number(role || 0) >= 3) return true; // bot admins / developers always
	return modeOf(threadData, config);
}

function modeLabel(mode) {
	return mode ? "OPEN (everyone can use the bot)" : "RESTRICTED (only bot admins)";
}

module.exports = { modeOf, isAllowed, modeLabel };
