const { getPrefix } = global.utils;
const { commands } = global.KnightBot;

const CATEGORIES_PER_PAGE = 5;
const AUTO_DELETE_MS = 120000;

function valueOf(value, fallback = "") {
	if (typeof value === "string") return value;
	if (value && typeof value === "object") {
		return value.en || value.bn || value.vi || Object.values(value)[0] || fallback;
	}
	return fallback;
}

function clean(value) {
	return String(value || "").replace(/\s+/g, " ").trim();
}

function roleText(role) {
	const labels = ["All users", "Group admin", "Bot admin", "Bot owner", "Bot developer"];
	return labels[role] || "All users";
}

function getAllCommands() {
	const list = [];
	for (const [key, cmd] of commands) {
		if (!cmd || !cmd.config) continue;
		const c = cmd.config;
		const name = clean(c.name || key);
		if (!name) continue;
		list.push({
			name,
			category: clean(c.category || "UNCATEGORIZED").toUpperCase(),
			shortDescription: clean(valueOf(c.shortDescription, valueOf(c.description, valueOf(c.longDescription, "")))),
			aliases: Array.isArray(c.aliases) ? c.aliases.map(clean).filter(Boolean) : [],
			version: clean(c.version || "4.0.0"),
			role: Number.isInteger(c.role) ? c.role : 0,
			countDown: c.countDown || 5,
			author: clean(c.author || "Uɴᴋɴᴏᴡɴ"),
			guide: valueOf(c.guide, "")
		});
	}
	list.sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
	return list;
}

function groupByCategory(list) {
	const categories = {};
	for (const item of list) {
		if (!categories[item.category]) {
			categories[item.category] = [];
		}
		categories[item.category].push(item.name);
	}
	return categories;
}

function findCommand(list, input) {
	const query = clean(input).toLowerCase();
	if (!query) return null;
	return list.find(item => item.name.toLowerCase() === query)
		|| list.find(item => item.aliases.some(alias => alias.toLowerCase() === query))
		|| null;
}

async function sendAutoDeleteMessage(api, event, message, body, replyMeta = null) {
	const { messageID, threadID } = event;

	// Love effect, same way as `.effect love` in effect.js: the help text
	// itself is the bubble text of a "love" chat-effect message. No video
	// attachment anymore. If the effect send fails, fall back to a plain
	// reply so the help menu always reaches the user.
	let info = null;
	try {
		if (typeof api.sendEffect !== "function")
			throw new Error("sendEffect unavailable");
		info = await api.sendEffect(body, threadID, "love");
	} catch (effectErr) {
		console.error("Help love effect failed, falling back to plain reply:", effectErr);
		info = await new Promise(resolve => {
			try {
				message.reply({ body }, (err, replyInfo) => resolve(err ? null : replyInfo));
			} catch (_) {
				resolve(null);
			}
		});
	}

	if (!info || !info.messageID) {
		if (messageID) api.setMessageReaction("❌", messageID, () => {}, true);
		return;
	}

	if (messageID) api.setMessageReaction("🍃", messageID, () => {}, true);

	if (replyMeta) {
		global.KnightBot.onReply.set(info.messageID, {
			commandName: "help",
			messageID: info.messageID,
			author: replyMeta.author,
			page: replyMeta.page,
			totalPages: replyMeta.totalPages
		});
	}

	setTimeout(() => {
		api.unsendMessage(info.messageID, () => {});
		if (replyMeta) {
			global.KnightBot.onReply.delete(info.messageID);
		}
	}, AUTO_DELETE_MS);
}

function buildDetailMessage(c, prefix) {
	const aliasText = c.aliases.length ? c.aliases.join(", ") : "None";
	const usage = clean(c.guide).replace(/\{pn\}/g, `${prefix}${c.name}`).replace(/\{(?:p|prefix)\}/g, prefix).replace(/\{(?:n|name)\}/g, c.name) || `${prefix}${c.name}`;

	return `𓍢ִ໋🌸✧ ── ͟͟͞͞ᴋɴꫝɢʜᴛʙᴏᴛ V1 ── ✧🌸𓍢ִ໋🌷͙֒
✦ 𝐂𝐨𝐦𝐦𝐚𝐧𝐝 𝐃𝐞𝐭𝐚𝐢𝐥𝐬 ✦

ᥫ᭡ 𝐍𝐀𝐌𝐄 : ${c.name}
ᥫ᭡ 𝐂𝐀𝐓𝐄𝐆𝐎𝐑𝐘 : ${(c.category || "UNCATEGORIZED").toUpperCase()}
ᥫ᭡ 𝐃𝐄𝐒𝐂𝐑𝐈𝐏𝐓𝐈𝐎𝐍 : ${c.shortDescription || "N/A"}
ᥫ᭡ 𝐀𝐋𝐈𝐀𝐒𝐄𝐒 : ${aliasText}
ᥫ᭡ 𝐕𝐄𝐑𝐒𝐈𝐎𝐍 : ${c.version || "4.0.0"}
ᥫ᭡ 𝐏𝐄𝐑𝐌𝐈𝐒𝐒𝐈𝐎𝐍 : ${roleText(c.role)}
ᥫ᭡ 𝐂𝐎𝐎𝐋𝐃𝐎𝐖𝐍 : ${c.countDown || 5}s
ᥫ᭡ 𝐀𝐔𝐓𝐇𝐎𝐑 : ${c.author || "Uɴᴋɴᴏᴡɴ"}
ᥫ᭡ 𝐔𝐒𝐀𝐆𝐄 : ${usage}

𓍢ִ໋🌷 𝐀𝐮𝐭𝐨 𝐝𝐞𝐥𝐞𝐭𝐢𝐧𝐠 𝐢𝐧 𝟐 𝐦𝐢𝐧𝐮𝐭𝐞𝐬... ✨`;
}

function buildMenuMessage(list, page, prefix) {
	const categories = groupByCategory(list);
	const catNames = Object.keys(categories);
	const totalCmds = list.length;
	const totalPages = Math.max(1, Math.ceil(catNames.length / CATEGORIES_PER_PAGE));

	if (page < 1 || page > totalPages) page = 1;

	const pageCats = catNames.slice((page - 1) * CATEGORIES_PER_PAGE, page * CATEGORIES_PER_PAGE);

	let helpText = `𓍢ִ໋🌸✧ ── ͟͟͞͞ᴋɴꫝɢʜᴛʙᴏᴛ V1 𝐇𝐞𝐥𝐩 ── ✧🌸𓍢ִ໋🌷͙֒\n\n`;
	helpText += `ᥫ᭡ 𝐏𝐀𝐆𝐄 : ${page}/${totalPages}\n`;
	helpText += `ᥫ᭡ 𝐓𝐎𝐓𝐀𝐋 𝐂𝐌𝐃𝐒 : ${totalCmds}\n`;
	helpText += `ᥫ᭡ 𝐏𝐑𝐄𝐅𝐈𝐗 : ${prefix}\n\n`;

	pageCats.forEach((cat) => {
		helpText += `𓍢ִ໋🌷͙֒ ── ✦ ${cat} ✦ ──\n`;
		const cmds = categories[cat];
		helpText += `ᥫ᭡ ${cmds.join(" • ")}\n\n`;
	});

	helpText += `𓍢ִ໋🌷 𝐑𝐞𝐩𝐥𝐲 𝐰𝐢𝐭𝐡 𝐚 𝐩𝐚𝐠𝐞 𝐧𝐮𝐦𝐛𝐞𝐫 𝐟𝐨𝐫 𝐭𝐡𝐞 𝐧𝐞𝐱𝐭 𝐩𝐚𝐠𝐞 ✨\n`;
	helpText += `ᥫ᭡ 𝐀𝐮𝐭𝐨 𝐝𝐞𝐥𝐞𝐭𝐢𝐧𝐠 𝐢𝐧 𝟐 𝐦𝐢𝐧𝐮𝐭𝐞𝐬...`;

	return { helpText, page, totalPages };
}

module.exports = {
	config: {
		name: "help",
		aliases: ["menu-base", "cmds-base"],
		version: "1.1.0",
		author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
		countDown: 5,
		role: 0,
		category: "info",
		shortDescription: "Show all available commands",
		guide: "{pn} | {pn} <page> | {pn} <command>"
	},

	onStart: async function ({ api, message, args, event }) {
		const prefix = getPrefix(event.threadID);
		const list = getAllCommands();
		const input = args.join(" ").trim();

		if (input && !/^\d+$/.test(input)) {
			const c = findCommand(list, input);
			if (c) {
				const infoMsg = buildDetailMessage(c, prefix);
				return sendAutoDeleteMessage(api, event, message, infoMsg);
			}
		}

		const requestedPage = parseInt(input, 10) || 1;
		const { helpText, page, totalPages } = buildMenuMessage(list, requestedPage, prefix);

		return sendAutoDeleteMessage(api, event, message, helpText, {
			author: event.senderID,
			page,
			totalPages
		});
	},

	onReply: async function ({ api, message, event, Reply }) {
		if (event.senderID !== Reply.author) return;
		const body = clean(event.body);
		if (!/^\d+$/.test(body)) return;

		const requestedPage = parseInt(body, 10);
		if (requestedPage < 1 || requestedPage > Reply.totalPages) return;

		const prefix = getPrefix(event.threadID);
		const list = getAllCommands();
		const { helpText, page, totalPages } = buildMenuMessage(list, requestedPage, prefix);

		return sendAutoDeleteMessage(api, event, message, helpText, {
			author: event.senderID,
			page,
			totalPages
		});
	}
};
			
