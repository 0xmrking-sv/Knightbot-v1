"use strict";

// ᴋɴꫝɢʜᴛʙᴏᴛ V1 dashboard — thin compat entry.
// The real server lives in ./server/ (config, security, static, health).
// Kept so bot/login/login.js require("../../dashboard/app.js") is unchanged,
// including the start-once promise guard for repeated relogin calls.

let __dashboardInitPromise = null;

module.exports = async (api) => {
	if (__dashboardInitPromise) return __dashboardInitPromise;
	__dashboardInitPromise = require("./server").startDashboard(api);
	return __dashboardInitPromise;
};
