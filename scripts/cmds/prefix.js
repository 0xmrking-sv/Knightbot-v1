const fs = require("fs-extra");
const path = require("path");
const { utils } = global;

const DCIM_PATH = path.join(__dirname, "..", "..", "func", "dcim.jpeg");

function replyWithDcim(message, form, ...rest) {
	let payload = form;
	try {
		if (typeof form === "string" && fs.existsSync(DCIM_PATH)) payload = { body: form, attachment: fs.createReadStream(DCIM_PATH) };
	} catch (_) {}
	return message.reply(payload, ...rest);
}

const OWNER_LINE = "ᴋɴꫝɢʜᴛʙᴏᴛᴍᴀᴅᴇ ʙʏ 0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ";

function isDeveloper(senderID, role) {
	if (Number(role || 0) >= 3) return true;
	const devs = (global.KnightBot && global.KnightBot.config && global.KnightBot.config.developer) || [];
	return devs.map(String).includes(String(senderID));
}

function effectivePrefix(threadID) {
	try {
		if (utils && typeof utils.getPrefix === "function") return utils.getPrefix(threadID);
	} catch (_) {}
	return global.KnightBot.config.prefix;
}

module.exports = {
	config: {
		name: "prefix",
		version: "1.0.0",
		author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
		countDown: 5,
		role: 0,
		category: "config",
		shortDescription: "Show the current prefix (developer only can change it)",
		longDescription: "Anyone can run prefix to see the current prefix. Only bot developers can change the global prefix; after a change every command guide/example automatically uses the new prefix.",
		guide: {
			en: "{pn} — show current prefix\n{pn} <new> — developer only: set global prefix for everything\n{pn} reset — developer only: reset global prefix to !",
			vi: "{pn} — xem prefix hiện tại\n{pn} <mới> — chỉ developer: đặt prefix toàn hệ thống\n{pn} reset — chỉ developer: đặt lại prefix về !"
		}
	},

	langs: {
		en: {
			onlyDev: "⛔ Only bot developer can change the prefix.\nCurrent prefix: %1",
			successGlobal: "✅ Global prefix changed to: %1\nEvery command now uses this prefix automatically.",
			invalid: "❌ Invalid prefix. Use 1-5 symbols without spaces, e.g. ! # / .",
			resetDone: "✅ Prefix reset to the global prefix: %1"
		},
		vi: {
			onlyDev: "⛔ Chỉ developer mới đổi được prefix.\nPrefix hiện tại: %1",
			successGlobal: "✅ Đã đổi prefix toàn hệ thống thành: %1",
			invalid: "❌ Prefix không hợp lệ. Dùng 1-5 ký tự không có khoảng trắng, ví dụ ! # / .",
			resetDone: "✅ Đã đặt lại prefix toàn hệ thống: %1"
		}
	},

	onStart: async function ({ message, role, args, event, threadsData, getLang }) {
		const globalPrefix = global.KnightBot.config.prefix;
		const current = effectivePrefix(event.threadID);
		const sub = String((args && args[0]) || "").toLowerCase();

		if (!sub || ["show", "status", "current"].includes(sub)) {
			return replyWithDcim(message, 
				`ᴋɴꫝɢʜᴛʙᴏᴛ V1 prefix\n` +
				`🌐 Global prefix: ${globalPrefix}\n` +
				`💬 This group prefix: ${current}\n` +
				`Only bot developer can change the prefix.\n` +
				`💬 Support GC: https://m.me/j/jrTU6ndVrSI-4HL3/?send_source=gc%3Acopy_invite_link_t\n` +
				`${OWNER_LINE}`
			);
		}

		if (!isDeveloper(event.senderID, role))
			return replyWithDcim(message, getLang("onlyDev", current));

		const newPrefix = ["reset", "default"].includes(sub) ? "!" : String(args[0]);
		if (newPrefix.length > 5 || /\s/.test(newPrefix))
			return replyWithDcim(message, getLang("invalid"));

		const oldPrefix = global.KnightBot.config.prefix;
		global.KnightBot.config.prefix = newPrefix;
		try {
			fs.writeFileSync(global.client.dirConfig, JSON.stringify(global.KnightBot.config, null, 2) + "\n", "utf8");
		} catch (err) {
			global.KnightBot.config.prefix = oldPrefix;
			return replyWithDcim(message, "❌ Could not save config.json: " + err.message);
		}

		try {
			const all = await threadsData.getAll();
			for (const thread of all || []) {
				if (thread && thread.data && thread.data.prefix != null)
					await threadsData.set(thread.threadID, null, "data.prefix");
			}
		} catch (_) {}

		return replyWithDcim(message, getLang(["reset", "default"].includes(sub) ? "resetDone" : "successGlobal", newPrefix));
	},

	onChat: async function ({ event, message, api }) {
		if (event.body && event.body.toLowerCase() === "prefix") {
			return async () => {
				const threadInfo = await api.getThreadInfo(event.threadID);
				const groupName = threadInfo.threadName || "Unnamed Group";
				const globalPrefix = global.KnightBot.config.prefix;
				const threadPrefix = effectivePrefix(event.threadID);

				const statusMessage =
`𓍢ִ໋🌸✧ ── ͟͟͞͞ᴋɴꫝɢʜᴛʙᴏᴛ V1 System Status ── ✧🌸𓍢ִ໋🌷͙֒

ᥫ᭡ Group : "${groupName}"
ᥫ᭡ System Prefix : ${globalPrefix}
ᥫ᭡ Group Prefix : ${threadPrefix}
ᥫ᭡ Support GC: https://m.me/j/jrTU6ndVrSI-4HL3/?send_source=gc%3Acopy_invite_link_t
ᥫ᭡ ${OWNER_LINE}`;

				return replyWithDcim(message, statusMessage);
			};
		}
	}
};
