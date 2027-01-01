"use strict";
// Whitelist mode per group: open to everyone or bot admins only.

const fs = require("fs-extra");
const path = require("path");
const wl = require("../../knight/wl");

const OWNER_LINE = "ᴋɴꫝɢʜᴛʙᴏᴛᴍᴀᴅᴇ ʙʏ 0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ";
const DISP = "ᴋɴꫝɢʜᴛʙᴏᴛ";
const BACKUP_DIR = path.join(__dirname, "..", "..", "database", "backups", "dashboard");

// Atomic save with a backup: a half-written config.json (power loss, second
// write racing) used to make the whole bot unbootable. Write a temp file,
// then rename over the original - rename is atomic on the same filesystem.
function saveConfig(config) {
	const file = global.client && global.client.dirConfig;
	if (!file) throw new Error("config.json path is not available");
	try {
		if (fs.existsSync(file)) {
			fs.mkdirSync(BACKUP_DIR, { recursive: true });
			const stamp = new Date().toISOString().replace(/[:.]/g, "-");
			fs.copyFileSync(file, path.join(BACKUP_DIR, "config.json." + stamp + ".bak"));
		}
	} catch (_) { /* backup is best effort */ }
	const tmp = path.join(path.dirname(file), ".tmp-wl-" + process.pid + "-" + Date.now());
	fs.writeFileSync(tmp, JSON.stringify(config, null, 2) + "\n", "utf8");
	try { fs.renameSync(tmp, file); }
	catch (err) { try { fs.unlinkSync(tmp); } catch (_) {} throw err; }
}

// Limited-concurrency runner: `wl on all` used to await one DB write per
// thread, one after another. With hundreds of threads on MongoDB that took
// minutes and kept the command "running" the whole time.
async function runLimited(items, limit, fn) {
	let index = 0;
	const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
		while (index < items.length) {
			const item = items[index++];
			try { await fn(item); } catch (_) { /* one bad thread must not stop the rest */ }
		}
	});
	await Promise.all(workers);
}

module.exports = {
	config: {
		name: "wl",
		aliases: ["whitelistmode"],
		version: "1.1.0",
		author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
		countDown: 5,
		role: 0,
		category: "admin",
		shortDescription: { en: "Open or restrict the bot per group (whitelist mode)" },
		guide: {
			en: "{pn} — status of this group\n" +
				"{pn} on | off — group admin: allow everyone / bot admins only in this group\n" +
				"{pn} reset — group admin: follow the all-groups default again\n" +
				"{pn} on all | off all — bot admin: apply to every group\n" +
				"{pn} add — reply/mention/uid: give a user permission in this group\n" +
				"{pn} add all — bot admin: give a user permission in every group\n" +
				"{pn} remove — take that permission back (same scopes)\n" +
				"{pn} list — show users who have permission"
		}
	},

	onStart: async function ({ api, message, args, event, threadsData, usersData, role, prefix }) {
		const p = prefix || "!";
		const config = global.KnightBot.config;
		const threadID = String(event.threadID);
		const threadData = await threadsData.get(threadID) || {};
		const action = String(args[0] || "").toLowerCase();
		const scope = String(args[1] || "").toLowerCase();
		const threadMode = threadData?.data?.wlMode;
		const effective = wl.modeOf(threadData, config);
		const isGroupAdmin = Number(role || 0) >= 1;
		const isBotAdmin = Number(role || 0) >= 3;

		const allowedOf = (data) => (Array.isArray(data) ? [...new Set(data.map(String))] : []);
		const threadAllowed = allowedOf(threadData?.data?.wlAllowed);
		const globalAllowed = allowedOf(config.wlAllowedUsers);
		const nameOf = async (id) => {
			try {
				const u = usersData && typeof usersData.get === "function" ? await usersData.get(String(id)) : null;
				const name = u && (u.name || u.fullName || (u.data && (u.data.name || u.data.fullName)));
				return name ? `${name} (${id})` : String(id);
			} catch (_) { return String(id); }
		};
		const formatList = async (list) => {
			if (!list.length) return "None";
			const shown = list.slice(0, 50);
			const names = [];
			for (const id of shown) names.push(await nameOf(id));
			return names.join("\n") + (list.length > shown.length ? `\n…and ${list.length - shown.length} more` : "");
		};

		if (!action || ["status", "info", "show"].includes(action)) {
			return message.reply(
				`🌐 ${DISP} WHITELIST MODE\n` +
				`━━━━━━━━━━━━━━━━━━\n` +
				`📍 This group : ${wl.modeLabel(effective)}${threadMode === undefined ? " (following all-groups default)" : " (group override)"}\n` +
				`🌍 All groups : ${wl.modeLabel(config.wlModeAll !== false)}\n` +
				`👥 Allowed here : ${threadAllowed.length} user(s)\n` +
				`👥 Allowed global: ${globalAllowed.length} user(s)\n` +
				`🧵 Group ID   : ${threadID}\n` +
				`👤 Your role  : ${role}\n` +
				`━━━━━━━━━━━━━━━━━━\n` +
				`${p}wl on | off  — change this group (group admin)\n` +
				`${p}wl reset     — follow all-groups default (group admin)\n` +
				`${p}wl on all | off all  — every group (bot admin)\n` +
				`${p}wl add / remove / list  — per-user permission (reply or mention)\n\n` +
				OWNER_LINE
			);
		}

		// ---- Per-user permission: wl add / remove / list ----
		if (["add", "remove", "list"].includes(action)) {
			const rest = args.slice(1);
			const scopedAll = rest.some((a) => String(a).toLowerCase() === "all");

			if (action === "list") {
				const lines = [`👥 WHITELIST PERMISSIONS\n━━━━━━━━━━━━━━━━━━`];
				if (scopedAll || !rest.length) {
					lines.push(`\n🌍 Global (${globalAllowed.length}):`);
					lines.push(await formatList(globalAllowed));
				}
				if (!scopedAll) {
					lines.push(`\n📍 This group (${threadAllowed.length}):`);
					lines.push(await formatList(threadAllowed));
				}
				lines.push(`\n${OWNER_LINE}`);
				return message.reply(lines.join("\n"));
			}

			// add | remove: target from mention, then reply, then a numeric arg.
			let targetID = "";
			if (event.mentions && Object.keys(event.mentions).length)
				targetID = String(Object.keys(event.mentions)[0]);
			if (!targetID && event.messageReply && event.messageReply.senderID)
				targetID = String(event.messageReply.senderID);
			if (!targetID)
				targetID = (rest.find((a) => /^\d+$/.test(String(a).trim())) || "").toString().trim();
			if (!targetID || !/^\d+$/.test(targetID))
				return message.reply(`⚠️ Kaake permission dite chao seta bolo: tar message-e reply dao, @mention koro, ba UID dao.\nExample: ${p}wl add (reply / @tag / uid)`);

			if (scopedAll && !isBotAdmin)
				return message.reply("⛔ Global permission change korte bot admin lagbe.");
			if (!scopedAll && !isGroupAdmin)
				return message.reply("⛔ Only group admins (or bot admins) can change permissions in this group.");

			try {
				if (api && typeof api.getCurrentUserID === "function" && String(api.getCurrentUserID()) === targetID)
					return message.reply("ℹ️ Bot nije-i sob group-e kaj korte pare, take permission deyar dorkar nai।");
			} catch (_) {}

			const label = await nameOf(targetID);
			if (scopedAll) {
				const list = allowedOf(config.wlAllowedUsers);
				if (action === "add") {
					if (list.includes(targetID)) return message.reply(`ℹ️ ${label} already global permission ache।`);
					list.push(targetID);
					config.wlAllowedUsers = list;
					try { saveConfig(config); }
					catch (err) { return message.reply("❌ Could not save config.json: " + err.message); }
					return message.reply(`✅ ${label} ke GLOBAL permission dilam — sob restricted group-e use korte parbe।\n👥 Global allowed: ${list.length} user(s)\n\n${OWNER_LINE}`);
				}
				if (!list.includes(targetID)) return message.reply(`ℹ️ ${label} er global permission nai।`);
				config.wlAllowedUsers = list.filter((id) => id !== targetID);
				try { saveConfig(config); }
				catch (err) { return message.reply("❌ Could not save config.json: " + err.message); }
				return message.reply(`✅ ${label} er global permission soriye dilam।\n\n${OWNER_LINE}`);
			}

			const list = allowedOf(threadData?.data?.wlAllowed);
			if (action === "add") {
				if (list.includes(targetID)) return message.reply(`ℹ️ ${label} already ei group-e permission ache।`);
				list.push(targetID);
				await threadsData.set(threadID, list, "data.wlAllowed");
				return message.reply(`✅ ${label} ke ei group-e permission dilam — restricted mode-eo use korte parbe।\n👥 Allowed here: ${list.length} user(s)\n\n${OWNER_LINE}`);
			}
			if (!list.includes(targetID)) return message.reply(`ℹ️ ${label} ei group-er allowed list-e nai।`);
			const next = list.filter((id) => id !== targetID);
			await threadsData.set(threadID, next, "data.wlAllowed");
			return message.reply(`✅ ${label} er permission soriye dilam (ei group)।\n\n${OWNER_LINE}`);
		}

		if (!["on", "off", "reset"].includes(action))
			return message.reply(`Unknown option "${action}". Use ${p}wl for usage.`);

		if (scope === "all") {
			if (!isBotAdmin)
				return message.reply("⛔ Only bot admins can change the mode for all groups.");
			const nextMode = action !== "off";
			if (config.wlModeAll !== nextMode) {
				config.wlModeAll = nextMode;
				try { saveConfig(config); }
				catch (err) { return message.reply("❌ Could not save config.json: " + err.message); }
			}

			// "all" applies everywhere: drop per-group overrides. Update the
			// in-memory thread list first (instant effect for the handler),
			// then persist with limited concurrency.
			let cleared = 0;
			let failed = 0;
			try {
				const all = await threadsData.getAll();
				const overrides = (all || []).filter(thread => thread && thread.data && thread.data.wlMode !== undefined);
				for (const thread of overrides) {
					try { delete thread.data.wlMode; } catch (_) {}
					try {
						const inMemory = (global.db && global.db.allThreadData || []).find(t => String(t.threadID) === String(thread.threadID));
						if (inMemory && inMemory.data) delete inMemory.data.wlMode;
					} catch (_) {}
				}
				await runLimited(overrides, 5, async (thread) => {
					await threadsData.set(thread.threadID, null, "data.wlMode");
					cleared++;
				});
				failed = overrides.length - cleared;
			} catch (_) {}

			return message.reply(
				`✅ All groups are now ${wl.modeLabel(nextMode)}.\n` +
				`🧹 Cleared ${cleared} group override(s)${failed ? `, ${failed} failed` : ""}.\n\n${OWNER_LINE}`
			);
		}

		if (!isGroupAdmin)
			return message.reply("⛔ Only group admins (or bot admins) can change the mode in this group.");

		if (action === "reset") {
			await threadsData.set(threadID, null, "data.wlMode");
			const after = await threadsData.get(threadID) || {};
			return message.reply(`✅ This group now follows the all-groups default: ${wl.modeLabel(wl.modeOf(after, config))}.\n\n${OWNER_LINE}`);
		}

		await threadsData.set(threadID, action === "on", "data.wlMode");
		return message.reply(
			`✅ This group is now ${wl.modeLabel(action === "on")}.\n` +
			`Other groups are not affected.\n\n${OWNER_LINE}`
		);
	}
};
