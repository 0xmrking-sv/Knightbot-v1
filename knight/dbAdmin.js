"use strict";
// KnightBot database admin

const fs = require("fs");
const path = require("path");
const { backupDatabase } = require("../database/backup");
const { checkDatabase } = require("../database/health");

const STARTING_BALANCE = 10000000;

function jsonDbFile(name) {
	return path.join(__dirname, "..", "database", "data", name + ".json");
}

async function getDbStatus() {
	return checkDatabase({ light: false });
}

async function setUserBalance(usersData, uid, amount) {
	const user = await usersData.get(uid);
	if (!user) return false;
	await usersData.set(uid, { money: amount });
	return true;
}

async function addUserBalance(usersData, uid, delta) {
	if (typeof usersData.addMoney === "function")
		return usersData.addMoney(uid, delta);
	const user = await usersData.get(uid);
	if (!user) return null;
	const balance = Math.max(0, Math.floor(Number(user.money) || 0) + delta);
	await usersData.set(uid, { money: balance });
	return balance;
}

async function setAllBalances(usersData, amount) {
	if (!usersData || typeof usersData.getAll !== "function" || typeof usersData.set !== "function")
		throw new Error("The user database is not ready yet.");
	const users = await usersData.getAll();
	let updated = 0, skipped = 0;
	for (const user of users) {
		if (!user || user.userID == null || isNaN(user.userID)) { skipped++; continue; }
		try { await usersData.set(user.userID, { money: amount }); updated++; }
		catch (_) { skipped++; }
	}
	return { total: updated, skipped };
}

function clearJsonDatabase() {
	for (const name of ["usersData", "threadsData", "dashBoardData", "globalData"])
		fs.writeFileSync(jsonDbFile(name), "[]\n", "utf8");
}

async function clearFullDatabase() {
	let backup = null, backupError = null;
	try { backup = await backupDatabase(); }
	catch (err) { backupError = String((err && err.message) || err); }

	const db = global.db || {};
	const databaseType = db.databaseType || "json";
	if (databaseType === "mongodb") {
		for (const model of [db.threadModel, db.userModel, db.dashBoardModel, db.globalModel])
			if (model && typeof model.deleteMany === "function") await model.deleteMany({});
	} else if (databaseType === "sqlite") {
		for (const model of [db.threadModel, db.userModel, db.dashBoardModel, db.globalModel])
			if (model && typeof model.destroy === "function") await model.destroy({ where: {}, truncate: true });
	} else {
		clearJsonDatabase();
	}
	for (const key of ["allUserData", "allThreadData", "allDashBoardData", "allGlobalData"])
		if (Array.isArray(db[key])) db[key].length = 0;

	return { databaseType, backup: backup ? backup.backup : null, backupError };
}

module.exports = { STARTING_BALANCE, getDbStatus, setUserBalance, addUserBalance, setAllBalances, clearFullDatabase };
