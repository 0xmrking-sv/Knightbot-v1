"use strict";
// Game list: every game that lives in games/cmds/ (loaded by coregame).
// Listing only - loading/unloading games stays in `coregame`.

const fs = require("fs");
const path = require("path");

const GAMES_DIR = __dirname;
const OWNER_LINE = "ᴋɴꫝɢʜᴛʙᴏᴛᴍᴀᴅᴇ ʙʏ 0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ";

function gameFiles() {
	try {
		return fs.readdirSync(GAMES_DIR)
			.filter((f) => f.endsWith(".js") && !f.endsWith("eg.js") && !f.endsWith(".dev.js"))
			.sort();
	} catch (_) {
		return [];
	}
}

function readGameName(file) {
	try {
		const head = fs.readFileSync(path.join(GAMES_DIR, file), "utf8").slice(0, 8000);
		const match = head.match(/name:\s*["']([^"']+)["']/);
		return match ? match[1] : null;
	} catch (_) {
		return null;
	}
}

// Only true games belong in the game list: commands categorized as
// something else (fun, utility, ...) are not games even when their
// file lives in games/cmds/ (e.g. magic8 is a fun toy, not a game).
const EXCLUDED_NAMES = new Set(["gamelist", "magic8"]);

function readCategory(file) {
	try {
		const head = fs.readFileSync(path.join(GAMES_DIR, file), "utf8").slice(0, 20000);
		const match = head.match(/category:\s*["']([^"']+)["']/);
		return match ? match[1].toLowerCase() : null;
	} catch (_) {
		return null;
	}
}

function readGames() {
	const kb = global.KnightBot || null;
	const loadedByFile = new Map();
	if (kb && kb.commands) {
		for (const cmd of kb.commands.values()) {
			if (cmd && cmd.location)
				loadedByFile.set(path.basename(cmd.location), String(cmd.config.name || path.basename(cmd.location, ".js")));
		}
	}
	const games = [];
	for (const file of gameFiles()) {
		const loadedName = loadedByFile.get(file);
		const name = loadedName || readGameName(file) || file.replace(/\.js$/, "");
		if (!name || EXCLUDED_NAMES.has(String(name).toLowerCase())) continue;
		const category = readCategory(file);
		if (category && category !== "game") continue;
		games.push({ name, file, loaded: !!loadedName });
	}
	return games;
}

module.exports = {
	config: {
		name: "gamelist",
		aliases: ["games", "listgame"],
		version: "1.1.0",
		author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
		countDown: 3,
		role: 0,
		category: "game",
		shortDescription: { en: "List every game loaded from games/cmds/" },
		guide: { en: "{pn} | {pn} <keyword>" }
	},

	onStart: async function ({ message, args, prefix }) {
		const p = prefix || "!";
		const keyword = String((args || []).join(" ")).toLowerCase().trim();
		const all = readGames();
		const games = keyword ? all.filter((g) => g.name.toLowerCase().includes(keyword) || g.file.toLowerCase().includes(keyword)) : all;
		if (!games.length) return message.reply(`🎮 No game found${keyword ? ` for "${keyword}"` : ""}.`);

		const loadedCount = games.filter((g) => g.loaded).length;
		const header =
			`𓍢ִ໋🌸✧ ── ͟͟͞͞ᴋɴꫝɢʜᴛʙᴏᴛ V1 𝐆𝐚𝐦𝐞𝐬 ── ✧🌸𓍢ִ໋🌷͙֒\n\n` +
			`ᥫ᭡ 𝐓𝐨𝐭𝐚𝐥 : ${games.length} game(s)${keyword ? ` matching "${keyword}"` : ""}\n` +
			`ᥫ᭡ 🟢 Loaded : ${loadedCount} · ⚪ File only : ${games.length - loadedCount}\n` +
			`\n━━━━━━━━━━━━━━━━━━\n`;
		const lines = games.map((g, i) => `${i + 1}. ${g.loaded ? "🟢" : "⚪"} ${p}${g.name}`);
		const footer =
			`\n━━━━━━━━━━━━━━━━━━\n` +
			`ᥫ᭡ 𝐔𝐬𝐚𝐠𝐞 : ${p}${games[0].name}\n` +
			`ᥫ᭡ 🟢 loaded · ⚪ not loaded\n` +
			`${OWNER_LINE}`;

		const body = header + lines.join("\n") + footer;
		if (body.length <= 3500) return message.reply(body);

		const chunk = 40;
		for (let i = 0; i < lines.length; i += chunk)
			await message.reply((i === 0 ? header : "") + lines.slice(i, i + chunk).join("\n") + (i + chunk >= lines.length ? footer : ""));
	}
};
