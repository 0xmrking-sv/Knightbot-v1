"use strict";
// Game list: every game auto-loaded from games/cmds/

const fs = require("fs");
const path = require("path");

const GAMES_DIR = path.join(__dirname);
const OWNER_LINE = "ᴋɴꫝɢʜᴛʙᴏᴛᴍᴀᴅᴇ ʙʏ 0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ";

function readGames() {
	let files = [];
	try { files = fs.readdirSync(GAMES_DIR).filter((f) => f.endsWith(".js") && !f.endsWith("eg.js") && !f.endsWith(".dev.js")).sort(); }
	catch (_) { return []; }
	const games = [];
	for (const file of files) {
		try {
			const head = fs.readFileSync(path.join(GAMES_DIR, file), "utf8");
			const name = (head.match(/name:\s*["']([^"']+)["']/) || [])[1];
			if (!name || name === "gamelist") continue;
			const aliases = (head.match(/aliases:\s*\[([^\]]*)\]/) || [])[1] || "";
			const aliasList = [...aliases.matchAll(/["']([^"']+)["']/g)].map((m) => m[1]).slice(0, 3);
			const desc = (head.match(/shortDescription:\s*\{\s*en:\s*["']([^"']+)["']/) || head.match(/shortDescription:\s*["']([^"']+)["']/) || [])[1] || "";
			games.push({ name, aliases: aliasList, desc: desc.slice(0, 90) });
		} catch (_) { /* skip unreadable game */ }
	}
	return games;
}

module.exports = {
	config: {
		name: "gamelist",
		aliases: ["games", "listgame"],
		version: "1.0.0",
		author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
		countDown: 3,
		role: 0,
		category: "game",
		shortDescription: { en: "List every game loaded from games/cmds/" },
		guide: { en: "{pn} | {pn} <keyword>" }
	},

	onStart: async function ({ message, args, prefix }) {
		const p = prefix || "!";
		const keyword = String(args.join(" ")).toLowerCase().trim();
		const all = readGames();
		const games = keyword
			? all.filter((g) => g.name.includes(keyword) || g.aliases.some((a) => a.toLowerCase().includes(keyword)) || g.desc.toLowerCase().includes(keyword))
			: all;
		if (!games.length) return message.reply(`🎮 No game found${keyword ? ` for "${keyword}"` : ""}.`);

		const lines = games.map((g, i) => `${i + 1}. ${p}${g.name}${g.aliases.length ? ` (${g.aliases.join(", ")})` : ""}${g.desc ? `\n    ${g.desc}` : ""}`);
		const header = `🎮 ᴋɴꫝɢʜᴛʙᴏᴛ GAMES (${games.length}/${all.length})${keyword ? ` matching "${keyword}"` : ""}\n━━━━━━━━━━━━━━━━━━\n`;
		const body = header + lines.join("\n");
		if (body.length <= 3500) return message.reply(body);

		const chunk = 40;
		for (let i = 0; i < lines.length; i += chunk)
			await message.reply((i === 0 ? header : "") + lines.slice(i, i + chunk).join("\n"));
	}
};
