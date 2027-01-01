const fs = require("fs-extra");
const path = require("path");

const AUTHOR = "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ";
const BACKUP_DIR = path.join(__dirname, "..", "..", "database", "backups", "dashboard");

// Atomic config save with a timestamped backup (same pattern as wl.js):
// a half-written config.json must never be able to break the next boot.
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
	const tmp = path.join(path.dirname(file), ".tmp-admin-" + process.pid + "-" + Date.now());
	fs.writeFileSync(tmp, JSON.stringify(config, null, 2) + "\n", "utf8");
	try { fs.renameSync(tmp, file); }
	catch (err) { try { fs.unlinkSync(tmp); } catch (_) {} throw err; }
}

module.exports = {
	config: {
		name: "admin",
		aliases: ["ad", "botadmin"],
		version: "1.1.0",
		author: AUTHOR,
		countDown: 5,
		// Handler-level gate: bot admins (role 3) and developers (role 4) only.
		// Group admins (role 1) and VIPs (role 2) cannot even run this command.
		role: 3,
		description: {
			en: "Manage BOT admins (config.adminBot) - not group admins"
		},
		category: "owner",
		guide: {
			en: "{pn} add [<reply> | <@tag> | <uid>...] — give bot-admin role\n" +
				"{pn} remove [<reply> | <@tag> | <uid>...] — remove bot-admin role\n" +
				"{pn} list — show all bot admins"
		}
	},

	onStart: async function ({ message, args, usersData, event, role }) {
		const config = global.KnightBot.config;
		if (!Array.isArray(config.adminBot)) config.adminBot = [];
		const developers = Array.isArray(config.developer) ? config.developer.map(String) : [];
		const asStrings = (list) => (Array.isArray(list) ? list.map(String) : []);

		// Defense in depth: the handler already gates on config.role, but a
		// per-group role override must never let a non-bot-admin change the
		// bot-admin list.
		if (Number(role || 0) < 3)
			return message.reply("⛔ Only bot admins / developers can manage bot admins.");

		const nameOf = async (uid) => {
			try {
				if (usersData && typeof usersData.getName === "function") {
					const name = await usersData.getName(String(uid));
					if (name) return `${name} (${uid})`;
				}
			} catch (_) { /* fall through to the raw UID */ }
			return String(uid);
		};

		const resolveTargets = () => {
			const targets = [];
			const push = (id) => {
				const s = String(id || "").trim();
				if (/^\d+$/.test(s) && !targets.includes(s)) targets.push(s);
			};
			if (event.messageReply && event.messageReply.senderID) push(event.messageReply.senderID);
			const mentions = event.mentions || {};
			for (const id of Object.keys(mentions)) push(id);
			for (const arg of args.slice(1)) push(String(arg).trim());
			return targets;
		};

		const action = String(args[0] || "").toLowerCase();

		if (action === "list" || action === "-l") {
			const admins = asStrings(config.adminBot);
			if (!admins.length && !developers.length)
				return message.reply("👑 Bot admins: none configured.");
			const lines = [];
			if (admins.length) {
				const names = [];
				for (const uid of admins) names.push(await nameOf(uid));
				lines.push(`👑 Bot admins (${admins.length}):\n${names.map((n, i) => `${i + 1}. ${n}`).join("\n")}`);
			} else {
				lines.push("👑 Bot admins: none configured.");
			}
			if (developers.length) {
				const names = [];
				for (const uid of developers) names.push(await nameOf(uid));
				lines.push(`🛠 Developers (${developers.length}, managed in config):\n${names.map((n, i) => `${i + 1}. ${n}`).join("\n")}`);
			}
			return message.reply(lines.join("\n\n") + `\n\nMade by ${AUTHOR}`);
		}

		if (action === "add" || action === "-a" || action === "remove" || action === "-r" || action === "delete" || action === "del") {
			const isAdd = action === "add" || action === "-a";
			const targets = resolveTargets();
			if (!targets.length)
				return message.reply(isAdd
					? "⚠️ Kaake bot admin banaba? Tar message-e reply dao, @mention koro, ba UID dao."
					: "⚠️ Kar bot-admin role soraba? Tar message-e reply dao, @mention koro, ba UID dao.");

			const current = asStrings(config.adminBot);
			const added = [];
			const removed = [];
			const already = [];
			const notAdmin = [];
			const refused = [];

			for (const uid of targets) {
				if (developers.includes(uid)) {
					refused.push(uid);
					continue;
				}
				if (isAdd) {
					if (current.includes(uid)) already.push(uid);
					else { current.push(uid); added.push(uid); }
				} else {
					if (!current.includes(uid)) { notAdmin.push(uid); continue; }
					// Never remove the last way in: if this would leave the bot
					// with no bot admin AND no developer, refuse.
					const remainingAdmins = current.filter(id => id !== uid);
					if (!remainingAdmins.length && !developers.length) {
						refused.push(uid);
						continue;
					}
					config.adminBot = remainingAdmins.slice();
					removed.push(uid);
				}
			}
			if (isAdd) config.adminBot = current;

			if (added.length || removed.length) {
				try { saveConfig(config); }
				catch (err) { return message.reply("❌ Could not save config.json: " + err.message); }
			}

			const fmt = async (list) => {
				const names = [];
				for (const uid of list) names.push(await nameOf(uid));
				return names.map(n => `• ${n}`).join("\n");
			};
			const parts = [];
			if (added.length) parts.push(`✅ Bot admin add korlam (${added.length} jon):\n${await fmt(added)}`);
			if (removed.length) parts.push(`✅ Bot-admin role soriye dilam (${removed.length} jon):\n${await fmt(removed)}`);
			if (already.length) parts.push(`ℹ️ Agei bot admin (${already.length} jon):\n${await fmt(already)}`);
			if (notAdmin.length) parts.push(`⚠️ Bot admin na (${notAdmin.length} jon):\n${await fmt(notAdmin)}`);
			if (refused.length) parts.push(`⛔ Developer / sesh admin, ekhane change hobe na (${refused.length} jon):\n${await fmt(refused)}`);
			parts.push(`👑 Total bot admins: ${asStrings(config.adminBot).length}`);
			return message.reply(parts.join("\n") + `\n\nMade by ${AUTHOR}`);
		}

		return message.reply(`Usage:\n• admin add [<reply> | <@tag> | <uid>...]\n• admin remove [<reply> | <@tag> | <uid>...]\n• admin list`);
	}
};
