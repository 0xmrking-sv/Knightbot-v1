const { colors } = require('../func/colors.js');
const moment = require("moment-timezone");
const knightLogger = require('../knight/logger.js'); // JSON delegate, env checked per call
function jsonMsg(v) {
	if (v instanceof Error) return v.stack || String(v);
	if (typeof v === "object" && v !== null) { try { return JSON.stringify(v); } catch (_) { return String(v); } }
	return v;
}
const characters = '';
const getCurrentTime = () => {
	let tz = "Asia/Dhaka";
	try { const z = global.KnightBot && global.KnightBot.config && global.KnightBot.config.timeZone; if (z) tz = String(z); } catch (_e) {}
	return colors.gray(moment().tz(tz).format("HH:mm:ss DD/MM/YYYY"));
};

function logError(prefix, message) {
	if (message === undefined) {
		message = prefix;
		prefix = "ERROR";
	}
	if (knightLogger.jsonMode()) {
		console.log(knightLogger.format("error", prefix, message));
		const extra = Object.values(arguments).slice(2);
		for (let err of extra)
			console.log(knightLogger.format("error", prefix, jsonMsg(err)));
		return;
	}
	console.log(`${getCurrentTime()} ${colors.redBright(`${characters} ${prefix}:`)}`, message);
	const error = Object.values(arguments).slice(2);
	for (let err of error) {
		if (typeof err == "object" && !err.stack)
			err = JSON.stringify(err, null, 2);
		console.log(`${getCurrentTime()} ${colors.redBright(`${characters} ${prefix}:`)}`, err);
	}
}

module.exports = {
	err: logError,
	error: logError,
	warn: function (prefix, message) {
		if (message === undefined) {
			message = prefix;
			prefix = "WARN";
		}
		if (knightLogger.jsonMode())
			return console.log(knightLogger.format("warn", prefix, message));
		console.log(`${getCurrentTime()} ${colors.yellowBright(`${characters} ${prefix}:`)}`, message);
	},
	info: function (prefix, message) {
		if (message === undefined) {
			message = prefix;
			prefix = "INFO";
		}
		if (knightLogger.jsonMode())
			return console.log(knightLogger.format("info", prefix, message));
		console.log(`${getCurrentTime()} ${colors.greenBright(`${characters} ${prefix}:`)}`, message);
	},
	success: function (prefix, message) {
		if (message === undefined) {
			message = prefix;
			prefix = "SUCCES";
		}
		if (knightLogger.jsonMode())
			return console.log(knightLogger.format("info", prefix, message));
		console.log(`${getCurrentTime()} ${colors.cyanBright(`${characters} ${prefix}:`)}`, message);
	},
	master: function (prefix, message) {
		if (message === undefined) {
			message = prefix;
			prefix = "MASTER";
		}
		if (knightLogger.jsonMode())
			return console.log(knightLogger.format("info", prefix, message));
		console.log(`${getCurrentTime()} ${colors.hex("#eb6734", `${characters} ${prefix}:`)}`, message);
	},
	dev: (...args) => {
		if (["development", "production"].includes(process.env.NODE_ENV) == false)
			return;
		try {
			throw new Error();
		}
		catch (err) {
			const at = err.stack.split('\n')[2];
			let position = at.slice(at.indexOf(process.cwd()) + process.cwd().length + 1);
			position.endsWith(')') ? position = position.slice(0, -1) : null;
			if (knightLogger.jsonMode())
				return console.log(knightLogger.format("info", position, args.map(a => { const m = jsonMsg(a); return typeof m === "object" ? JSON.stringify(m) : String(m); }).join(" ")));
			console.log(`\x1b[36m${position} =>\x1b[0m`, ...args);
		}
	}
};