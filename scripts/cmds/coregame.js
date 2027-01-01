"use strict";
// KnightBot core game loader: auto-registers every game in games/cmds/

const fs = require("fs");
const path = require("path");

const GAMES_DIR = path.join(__dirname, "..", "..", "games", "cmds");

// Loader parameters captured from our own onLoad (api, threadsData, ...),
// forwarded to each game's onLoad hook.
let gameLoadCtx = null;

function gameFiles() {
	try {
		return fs.readdirSync(GAMES_DIR)
			.filter((f) => f.endsWith(".js") && !f.endsWith("eg.js") && !f.endsWith(".dev.js"))
			.sort();
	} catch (_) {
		return [];
	}
}

async function registerGame(file) {
	const kb = global.KnightBot;
	if (!kb || !kb.commands || !kb.aliases) return { ok: false, error: "registry not ready" };
	const fullPath = path.join(GAMES_DIR, file);
	try {
		// Always read the file fresh from disk: without this, `reload` and
		// re-`load` kept returning the cached first version forever.
		try { delete require.cache[require.resolve(fullPath)]; } catch (_e) { /* not cached yet */ }
		const mod = require(fullPath);
		const cfg = mod && mod.config;
		if (!cfg || !cfg.name) return { ok: false, error: "missing config.name" };
		if (typeof mod.onStart !== "function") return { ok: false, error: "missing onStart function" };
		const name = String(cfg.name).toLowerCase();
		const existing = kb.commands.get(name);
		if (existing && String(existing.location || "") !== fullPath)
			return { ok: false, skipped: true, error: `command "${name}" already exists` };
		// Same file already loaded: unregister first so `load` and the
		// `reload` subcommand actually pick up edits instead of skipping.
		if (existing) unloadGame(name);

		mod.location = fullPath;
		kb.commands.set(name, mod);

		for (const alias of cfg.aliases || []) {
			const key = String(alias);
			if (kb.commands.has(key.toLowerCase()) || kb.aliases.has(key)) continue;
			kb.aliases.set(key, name);
		}

		if (typeof mod.onChat === "function" && Array.isArray(kb.onChat)) kb.onChat.push(name);
		if (typeof mod.onEvent === "function" && Array.isArray(kb.onEvent)) kb.onEvent.push(name);
		if (typeof mod.onAnyEvent === "function" && Array.isArray(kb.onAnyEvent)) kb.onAnyEvent.push(name);
		if (typeof mod.onFirstChat === "function" && Array.isArray(kb.onFirstChat))
			kb.onFirstChat.push({ commandName: name, threadIDsChattedFirstTime: [] });
		if (Array.isArray(kb.commandFilesPath))
			kb.commandFilesPath.push({ filePath: fullPath, commandName: name, command: mod });
		if (typeof mod.onLoad === "function") {
			try {
				const ctx = (gameLoadCtx && Object.keys(gameLoadCtx).length)
					? gameLoadCtx
					: { api: kb.fcaApi, threadsData: kb.threadsData, usersData: kb.usersData };
				await mod.onLoad(ctx);
			}
			catch (_e) { /* a game's own onLoad must not stop the loader */ }
		}
		return { ok: true, name };
	} catch (err) {
		return { ok: false, error: String((err && err.message) || err) };
	}
}

async function loadAllGames() {
	const result = { loaded: [], skipped: [], failed: [] };
	for (const file of gameFiles()) {
		const r = await registerGame(file);
		if (r.ok) result.loaded.push(r.name);
		else if (r.skipped) result.skipped.push(`${file}: ${r.error}`);
		else result.failed.push(`${file}: ${r.error}`);
	}
	return result;
}

function unloadGame(name) {
	const kb = global.KnightBot;
	const key = String(name || "").toLowerCase();
	const command = kb.commands.get(key);
	if (!command) return false;
	for (const [alias, target] of [...kb.aliases])
		if (String(target).toLowerCase() === key) kb.aliases.delete(alias);
	for (const hook of ["onChat", "onEvent", "onAnyEvent"]) {
		if (Array.isArray(kb[hook]))
			kb[hook] = kb[hook].filter((item) => (typeof item === "string" ? item !== key : item && String(item.commandName).toLowerCase() !== key));
	}
	if (Array.isArray(kb.onFirstChat))
		kb.onFirstChat = kb.onFirstChat.filter((item) => !item || String(item.commandName).toLowerCase() !== key);
	if (Array.isArray(kb.commandFilesPath) && command.location)
		kb.commandFilesPath = kb.commandFilesPath.filter((item) => path.normalize((item && item.filePath) || "") !== path.normalize(command.location));
	kb.commands.delete(key);
	try { delete require.cache[require.resolve(command.location)]; } catch (_) {}
	return true;
}

module.exports = {
	config: {
		name: "coregame",
		aliases: ["gameloader"],
		version: "1.1.0",
		author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
		countDown: 5,
		role: 2,
		category: "System",
		shortDescription: { en: "Auto-load every game from games/cmds/" },
		longDescription: { en: "Every file dropped into games/cmds/ becomes a command automatically at boot. Admin can reload/list/load/unload at runtime." },
		guide: { en: "{pn} list\n{pn} reload\n{pn} load <file.js>\n{pn} unload <command name>" }
	},

	async onLoad(loadCtx) {
		gameLoadCtx = loadCtx || {};
		const result = await loadAllGames();
		const log = (global.utils && global.utils.log) || console;
		const info = log.info ? log.info.bind(log) : console.log;
		const warn = log.warn ? log.warn.bind(log) : console.warn;
		info("CORE_GAME", `Loaded ${result.loaded.length} game(s) from games/cmds/`);
		for (const s of result.skipped) warn("CORE_GAME", "Skipped " + s);
		for (const f of result.failed) warn("CORE_GAME", "Failed " + f);
	},

	onStart: async function ({ message, args, role }) {
		if (Number(role || 0) < 2)
			return message.reply("⛔ Only bot admins can manage games.");
		const sub = String((args && args[0]) || "list").toLowerCase();
		const kb = global.KnightBot;

		if (sub === "list") {
			const lines = gameFiles().map((file) => {
				const loaded = [...kb.commands.values()].find((cmd) => cmd.location && path.basename(cmd.location) === file);
				return `${loaded ? "🟢" : "⚪"} ${file}${loaded ? ` → ${loaded.config.name}` : ""}`;
			});
			return message.reply(`🎮 games/cmds/ (${lines.length} files)\n\n${lines.join("\n")}`);
		}
		if (sub === "reload") {
			const result = await loadAllGames();
			return message.reply(`🔄 Reload done: ${result.loaded.length} loaded, ${result.skipped.length} skipped, ${result.failed.length} failed${result.failed.length ? "\n" + result.failed.slice(0, 8).join("\n") : ""}`);
		}
		if (sub === "load" && args[1]) {
			const file = path.basename(String(args[1]));
			if (!gameFiles().includes(file)) return message.reply(`❌ ${file} not found in games/cmds/`);
			const r = await registerGame(file);
			return message.reply(r.ok ? `✅ Loaded ${r.name} from ${file}` : `❌ ${file}: ${r.error}`);
		}
		if (sub === "unload" && args[1]) {
			const ok = unloadGame(args[1]);
			return message.reply(ok ? `✅ Unloaded ${args[1]}` : `❌ Command ${args[1]} is not loaded.`);
		}
		return message.reply("Usage: coregame list | reload | load <file.js> | unload <name>");
	}
};
