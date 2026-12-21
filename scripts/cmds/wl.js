"use strict";
// Whitelist mode per group: open to everyone or bot admins only.

const fs = require("fs-extra");
const wl = require("../../knight/wl");

const OWNER_LINE = "ᴋɴꫝɢʜᴛʙᴏᴛᴍᴀᴅᴇ ʙʏ 0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ";
const DISP = "ᴋɴꫝɢʜᴛʙᴏᴛ";

function saveConfig(config) {
	const file = global.client && global.client.dirConfig;
	if (!file) throw new Error("config.json path is not available");
	fs.writeFileSync(file, JSON.stringify(config, null, 2) + "\n", "utf8");
}

module.exports = {
	config: {
		name: "wl",
		aliases: ["whitelistmode"],
		version: "1.0.0",
		author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
		countDown: 5,
		role: 0,
		category: "admin",
		shortDescription: { en: "Open or restrict the bot per group (whitelist mode)" },
		guide: {
			en: "{pn} — status of this group\n" +
				"{pn} on | off — group admin: allow everyone / bot admins only in this group\n" +
				"{pn} reset — group admin: follow the all-groups default again\n" +
				"{pn} on all | off all — bot admin: apply to every group"
		}
	},

	onStart: async function ({ message, args, event, threadsData, role, prefix }) {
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

		if (!action || ["status", "info", "show"].includes(action)) {
			return message.reply(
				`🌐 ${DISP} WHITELIST MODE\n` +
				`━━━━━━━━━━━━━━━━━━\n` +
				`📍 This group : ${wl.modeLabel(effective)}${threadMode === undefined ? " (following all-groups default)" : " (group override)"}\n` +
				`🌍 All groups : ${wl.modeLabel(config.wlModeAll !== false)}\n` +
				`🧵 Group ID   : ${threadID}\n` +
				`👤 Your role  : ${role}\n` +
				`━━━━━━━━━━━━━━━━━━\n` +
				`${p}wl on | off  — change this group (group admin)\n` +
				`${p}wl reset     — follow all-groups default (group admin)\n` +
				`${p}wl on all | off all  — every group (bot admin)\n\n` +
				OWNER_LINE
			);
		}

		if (!["on", "off", "reset"].includes(action))
			return message.reply(`Unknown option "${action}". Use ${p}wl for usage.`);

		if (scope === "all") {
			if (!isBotAdmin)
				return message.reply("⛔ Only bot admins can change the mode for all groups.");
			config.wlModeAll = action !== "off";
			try { saveConfig(config); }
			catch (err) { return message.reply("❌ Could not save config.json: " + err.message); }

			// "all" applies everywhere: drop per-group overrides.
			let cleared = 0;
			try {
				const all = await threadsData.getAll();
				for (const thread of all || []) {
					if (thread && thread.data && thread.data.wlMode !== undefined) {
						await threadsData.set(thread.threadID, null, "data.wlMode");
						cleared++;
					}
				}
			} catch (_) {}

			return message.reply(
				`✅ All groups are now ${wl.modeLabel(action !== "off")}.\n` +
				`🧹 Cleared ${cleared} group override(s).\n\n${OWNER_LINE}`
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
