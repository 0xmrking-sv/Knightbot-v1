"use strict";

// KnightBot runtime registry

const brand = require("./brand");

function createRegistry(config, configCommands) {
	return {
		brand,
		versionInfo: require("./version").getVersionInfo(),
		startTime: Date.now() - process.uptime() * 1000,
		commands: new Map(),
		eventCommands: new Map(),
		commandFilesPath: [],
		eventCommandsFilesPath: [],
		aliases: new Map(),
		onFirstChat: [],
		onChat: [],
		onEvent: [],
		onReply: new Map(),
		onReaction: new Map(),
		onAnyEvent: [],
		config,
		configCommands,
		envCommands: (configCommands && configCommands.envCommands) || {},
		envEvents: (configCommands && configCommands.envEvents) || {},
		envGlobal: (configCommands && configCommands.envGlobal) || {},
		reLoginBot: function () { },
		Listening: null,
		oldListening: [],
		callbackListenTime: {},
		storage5Message: [],
		fcaApi: null,
		botID: null,
		activeAccountFile: "account.txt",
		startupDone: false
	};
}

module.exports = { createRegistry };
