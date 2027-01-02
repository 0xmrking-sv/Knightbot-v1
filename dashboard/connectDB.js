const path = require("path");

const fs = require("fs");
function pickConfig(name, devName) {
	const devPath = path.join(__dirname, "..", devName);
	if (process.env.NODE_ENV === "development" && fs.existsSync(devPath)) return devPath;
	return path.join(__dirname, "..", name);
}
const dirConfig = pickConfig("config.json", "config.dev.json");
const dirConfigCommands = pickConfig("configCommands.json", "configCommands.dev.json");

// Merge into the KnightBot registry instead of replacing it, so a
// dashboard-first boot never wipes the command/event Maps.
global.KnightBot = Object.assign(global.KnightBot || {}, {
	config: require(dirConfig),
	configCommands: require(dirConfigCommands)
});
// Legacy alias for old downloaded commands (see KnightBot.js).
global.GoatBot = global.KnightBot;
global.utils = require("../utils.js");
global.client = {
	database: {
		creatingThreadData: [],
		creatingUserData: [],
		creatingDashBoardData: []
	}
};
global.db = {
	allThreadData: [],
	allUserData: [],
	globalData: []
};

module.exports = async function () {
	const controller = await require(path.join(__dirname, "..", "database/controller/index.js"))(null); // data is loaded here
	const { threadModel, userModel, dashBoardModel, globalModel, threadsData, usersData, dashBoardData, globalData } = controller;
	return {
		threadModel,
		userModel,
		dashBoardModel,
		globalModel,
		threadsData,
		usersData,
		dashBoardData,
		globalData
	};
};