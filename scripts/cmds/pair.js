const fs = require("fs");
const path = require("path");

const PAIR_DIR = path.join(__dirname, "..", "..", "pair", "cmds");

/**
 * ᴋɴꫝɢʜᴛʙᴏᴛ V1 Pair auto-loader.
 *
 * Usage:
 *   pair        -> loads pair/cmds/pair.js
 *   pair 2      -> loads pair/cmds/2.js
 *   pair N      -> loads pair/cmds/N.js
 *
 * Any new file dropped into pair/cmds/ is auto-loaded — no aliases or
 * names needed in scripts/cmds/. Pair commands only.
 */
module.exports = {
	config: {
		name: "pair",
		aliases: ["pair"],
		author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
		version: "1.1.0",
		role: 0,
		category: "love",
		shortDescription: { en: "💘 Auto-load pair commands from pair/cmds/" },
		longDescription: { en: "Dynamic pair loader. `pair` runs pair/cmds/pair.js, `pair 2` runs pair/cmds/2.js, etc." },
		guide: { en: "{p}pair — default pair\n{p}pair 2 — runs pair/cmds/2.js" }
	},

	async onStart({ api, event, args, usersData, threadData, global }) {
		const react = emoji => {
			try {
				if (typeof api.setMessageReaction === "function")
					api.setMessageReaction(emoji, event.messageID, () => {}, true);
			} catch (_e) {}
		};
		react("⏳");

		// Determine which pair file to load
		let target = "pair";
		if (args && args.length > 0) {
			target = String(args[0]).toLowerCase();
		}

		// Available pair cmds in display order: the default "pair" first,
		// then the numbered files in numeric order (1, 2, ... 18), then any
		// other names A-Z. The count/range come from the real folder, so
		// dropping a new file in pair/cmds/ updates this list by itself.
		const listAvailable = () => {
			let names = [];
			try {
				names = fs.readdirSync(PAIR_DIR)
					.filter(f => f.endsWith(".js"))
					.map(f => f.replace(/\.js$/, ""));
			} catch (_) {}
			const numeric = names.filter(n => /^\d+$/.test(n)).sort((a, b) => Number(a) - Number(b));
			const rest = names.filter(n => !/^\d+$/.test(n) && n !== "pair").sort();
			return [...(names.includes("pair") ? ["pair"] : []), ...numeric, ...rest];
		};

		// Only a plain command name may be loaded - never a path like "../x".
		const filePath = /^[a-z0-9_-]+$/.test(target) ? path.join(PAIR_DIR, `${target}.js`) : null;

		if (!filePath || !fs.existsSync(filePath)) {
			react("❌");
			const available = listAvailable();
			const nums = available.filter(n => /^\d+$/.test(n));
			const range = nums.length ? ` (${nums[0]}-${nums[nums.length - 1]})` : "";
			return api.sendMessage(
				`❌ Pair command not found: "${target}"\n\n` +
				`Available pair cmds (${available.length})${range}: ${available.length ? available.join(", ") : "none"}\n` +
				`Usage: (pair | pair 2 | pair N)`,
				event.threadID,
				event.messageID
			);
		}

		let pairModule;
		try {
			// Clear require cache so updates to pair/cmds/*.js take effect without restart
			delete require.cache[require.resolve(filePath)];
			pairModule = require(filePath);
		} catch (err) {
			console.error("[PAIR-LOADER] Failed to load", filePath, err.message);
			return api.sendMessage(
				`❌ Failed to load pair command "${target}".`,
				event.threadID,
				event.messageID
			);
		}

		// The loaded module must export { config, onStart } like a normal cmd
		if (typeof pairModule.onStart !== "function") {
			return api.sendMessage(
				`❌ Pair command "${target}" has no onStart handler.`,
				event.threadID,
				event.messageID
			);
		}

		const result = await pairModule.onStart({ api, event, args, usersData, threadData, global });
		react("🤍");
		return result;
	}
};
