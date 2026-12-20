"use strict";
// Story chain: the whole group builds one funny story, line by line.

const OWNER_LINE = "ᴋɴꫝɢʜᴛʙᴏᴛᴍᴀᴅᴇ ʙʏ 0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ";
const MAX_LINES = 8;

const OPENINGS = [
	"🌙 Ekdin midnight e group er sobai ghumacchilo, hothat ke jeno group call diye bollo: \"emergency!\"",
	"🐸 Ekdin ᴋɴꫝɢʜᴛʙᴏᴛ market e giye dekho ek dukan e boleche: \"tomar kotha shune amar robot mon knape!\"",
	"🚀 Ekdin ekjon chat e likhlo: \"ami ekhon e space e gechi\", ar sathe sathe tar ceiling fan er chobi aslo.",
	"🍜 Ekdin biriyani er plate ta nijei bole uthlo: \"amake ke kheechhe? ami to karo na!\",",
	"🕵️ Ekdin group e ekjon secret message pathalo: \"kal 3 tar somoy keu jeno amar chara khai nai\","
];

const TWISTS = [
	"hothat police ashlo ar bollo: \"tomader moddhe ke ᴋɴꫝɢʜᴛʙᴏᴛ er owner?\"",
	"tarpor dekha gelo oi lok ta asole chilo ekta ghumanto hathi. 🐘",
	"ar tokhonai ke jeno enke dilo ek plate chocolate, sob problem sesh! 🍫",
	"tarpore sobai mile siddhanto nilo: kal theke group e sudhu emoji te kotha bolbe. 😼",
	"hothat bijli chole gelo, ar abar ashlo - kintu sob mobile er battery 100%! ⚡",
	"ek jon bollo: \"ei golpo ta to amar nijer jibon er sathe milche!\" 😭",
	"tar pothe ekta bilai eshe sabar mathay boshe ghumai gelo. 🐈",
	"ar sob sesh e discover holo - puro ghotonata chilo ekta swapno, ar sobai abar ghumay porlo. 😴"
];

function nextTwist(used) {
	const pool = TWISTS.filter((t) => !used.includes(t));
	const from = pool.length ? pool : TWISTS;
	const chosen = from[Math.floor(Math.random() * from.length)];
	used.push(chosen);
	return chosen;
}

function board(game) {
	return game.lines.map((l, i) => `${i + 1}. ${l}`).join("\n");
}

function prompt(game) {
	return `📖 GROUP STORY • line ${game.lines.length + 1}/${game.lines.length + MAX_LINES} remaining cap\n\n${board(game)}\n\n✍️ Reply one line to continue (anyone can add). Reply "end" to finish now.`;
}

function endSession(messageID) {
	try { if (global.KnightBot && global.KnightBot.onReply) global.KnightBot.onReply.delete(messageID); } catch (_) {}
}

async function finish(api, game, threadID) {
	const story = game.lines.map((l, i) => `${i + 1}. ${l}`).join("\n");
	const contributors = [...new Set(game.authors)].join(", ");
	await api.sendMessage(
		`📖 THE END\n\n${story}\n\n🎬 Moral of the story: ${nextTwist([])}\n\n✍️ Story by: ${contributors}\n${OWNER_LINE}`,
		threadID
	);
}

module.exports = {
	config: {
		name: "story",
		aliases: ["golpo", "storychain"],
		version: "1.0.0",
		author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
		countDown: 5,
		role: 0,
		category: "game",
		shortDescription: { en: "Group story chain: everyone adds a line, bot ends it funny" },
		guide: { en: "{pn} — start a story, everyone replies lines, {pn} end or reply end to finish" }
	},

	onStart: async function ({ api, event, message, args }) {
		const sub = String((args && args[0]) || "").toLowerCase();
		if (sub === "end" || sub === "stop") return message.reply("No story is running. Start one with !story");
		const opener = OPENINGS[Math.floor(Math.random() * OPENINGS.length)];
		const game = {
			lines: [opener],
			authors: ["ᴋɴꫝɢʜᴛʙᴏᴛ"],
			lastAuthor: null,
			used: [],
			createdAt: Date.now()
		};
		const info = await message.reply(`🎬 ${prompt(game)}`);
		if (info && info.messageID)
			global.KnightBot.onReply.set(info.messageID, { commandName: "story", messageID: info.messageID, author: null, game });
		return info;
	},

	onReply: async function ({ api, event, Reply, message }) {
		const game = Reply && Reply.game;
		if (!game) return;
		const sender = String(event.senderID);
		const text = String(event.body || "").trim();
		if (!text) return;

		const isEnd = /^(end|stop|sesh|finish)$/i.test(text);
		if (!isEnd && sender === game.lastAuthor)
			return message.reply("😅 Ek jon por por duibar likhte parbe na — onno keu line add koruk!");

		endSession(Reply.messageID);
		try { await api.unsendMessage(Reply.messageID); } catch (_) {}

		if (isEnd || game.lines.length >= 20) {
			await finish(api, game, event.threadID);
			return;
		}

		const line = isEnd ? "" : text.slice(0, 200);
		if (!isEnd) {
			game.lines.push(`🗣️ ${line}`);
			if (sender !== game.lastAuthor) game.authors.push(sender);
			game.lastAuthor = sender;
			game.lines.push(nextTwist(game.used));
		}

		if (game.lines.length >= MAX_LINES * 2) {
			await finish(api, game, event.threadID);
			return;
		}

		const info = await message.reply(`🎬 ${prompt(game)}`);
		if (info && info.messageID)
			global.KnightBot.onReply.set(info.messageID, { commandName: "story", messageID: info.messageID, author: null, game });
		return info;
	}
};
