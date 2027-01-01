"use strict";
// KnightBot per-thread whitelist mode

// Resolution order: this thread's own setting, then the "all groups"
// default in config.wlModeAll, then OPEN (current behavior).
function modeOf(threadData, config) {
	const threadMode = threadData && threadData.data ? threadData.data.wlMode : undefined;
	if (threadMode === true || threadMode === false) return threadMode;
	return (config && config.wlModeAll) !== false;
}

function isAllowed(threadData, config, role, senderID) {
	if (Number(role || 0) >= 3) return true; // bot admins / developers always
	// Per-user permission (`wl add`): explicit allow-list wins over the mode.
	// This group's list lives in threadData.data.wlAllowed, the global one
	// (added with `wl add all`) in config.wlAllowedUsers.
	const sid = senderID == null ? "" : String(senderID);
	if (sid) {
		const threadAllowed = threadData && threadData.data ? threadData.data.wlAllowed : undefined;
		if (Array.isArray(threadAllowed) && threadAllowed.map(String).includes(sid)) return true;
		const globalAllowed = config ? config.wlAllowedUsers : undefined;
		if (Array.isArray(globalAllowed) && globalAllowed.map(String).includes(sid)) return true;
	}
	return modeOf(threadData, config);
}

function modeLabel(mode) {
	return mode ? "OPEN (everyone can use the bot)" : "RESTRICTED (only bot admins)";
}

module.exports = { modeOf, isAllowed, modeLabel };
