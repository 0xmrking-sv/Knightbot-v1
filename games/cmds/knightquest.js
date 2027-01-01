"use strict";
/**
 * knightquest - KnightBot exclusive text adventure.
 * One text message per move, no images/uploads: a tiny dungeon run
 * (choose a path, gain sword/coins, fight the boss). Daily limit
 * 3 runs per user (rolling 24h quota, stored like slot/giftbox).
 * XP persists across runs; boss wins pay coins via the economy module.
 */

const eco = require("../../knight/economy");
const OWNER_LINE = "ᴋɴꫝɢʜᴛʙᴏᴛᴍᴀᴅᴇ ʙʏ 0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ";
const EXPIRE_MS = 5 * 60 * 1000;

const SCENES = {
	start: {
		text: "🏰 Tumi ekta ondhokar durgo-r samne daraye acho. Bhitore ki ache keu jane na...",
		choices: [
			{ label: "🌲 Forest e dhuko", next: "forest" },
			{ label: "🕳️ Cave e dhuko", next: "cave" }
		]
	},
	forest: {
		text: "🌲 Gobhir forest. Ekta chamkata talowar pore ache!",
		choices: [
			{ label: "⚔️ Talowar nao (+ATK)", next: "gate", give: { atk: 10 } },
			{ label: "🍞 Ekto rest nao (+HP)", next: "cave", give: { hp: 20 } }
		]
	},
	cave: {
		text: "🕳️ Cave-r vitore dragon ghumacche... ar pash-e soner mound!",
		choices: [
			{ label: "🐉 Dragon er sathe lorai", next: "gate", fight: { hp: -20, coins: 50 } },
			{ label: "💰 Gopone coins nao", next: "gate", give: { coins: 30 } }
		]
	},
	gate: {
		text: "🚪 Boss gate! Pichone boss er hashi shona jacche...",
		choices: [
			{ label: "👑 BOSS FIGHT!", next: "boss" },
			{ label: "🏃 Palao (vara ses)", next: "leave" }
		]
	},
	boss: { text: "", boss: true },
	leave: { text: "🏃 Tumi beche gele... kintu boss ekhono bhitorei ache.", end: true, xp: 5 }
};

function sceneText(state) {
	const scene = SCENES[state.node];
	if (!scene) return null;
	const head = `⚔️ KNIGHT QUEST\n❤️ HP ${state.hp} • ⚔️ ATK ${state.atk} • 💰 Coins ${state.coins}\n----------------\n${scene.text}`;
	if (scene.end) return head;
	return head + "\n" + scene.choices.map((c, i) => `${i + 1}. ${c.label}`).join("\n") + "\n(sthir number reply dao)";
}

function applyGive(state, give) {
	if (!give) return "";
	const notes = [];
	if (give.atk) { state.atk += give.atk; notes.push(`⚔️ ATK +${give.atk}`); }
	if (give.hp) { state.hp = Math.min(100, state.hp + give.hp); notes.push(`❤️ HP +${give.hp}`); }
	if (give.coins) { state.coins += give.coins; notes.push(`💰 +${give.coins} coins`); }
	return notes.length ? "\n" + notes.join(" • ") : "";
}

async function persistQuest(usersData, senderID, quotaNext, addXp) {
	try {
		const fresh = await usersData.get(senderID).catch(() => null);
		const prev = (fresh && fresh.data && fresh.data.knightquest) || {};
		const patch = {
			...prev,
			limit: quotaNext || prev.limit,
			xp: (Number(prev.xp) || 0) + (Number(addXp) || 0)
		};
		await usersData.set(senderID, { ...((fresh && fresh.data) || {}), knightquest: patch }, "data.knightquest");
		return patch;
	} catch (_e) { return null; }
}

module.exports = {
	config: {
		name: "knightquest",
		aliases: ["kquest", "quest", "dungeon"],
		version: "1.0.0",
		author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
		countDown: 10,
		role: 0,
		category: "game",
		shortDescription: { en: "Knight Quest: text dungeon adventure - choose, fight the boss, win coins (3 runs/day)" },
		guide: { en: "{pn} - start a run, then reply 1/2 to choose" }
	},

	onStart: async function ({ api, event, usersData, message }) {
		const senderID = String(event.senderID);
		const ud = await usersData.get(senderID).catch(() => null);
		const prev = (ud && ud.data && ud.data.knightquest) || {};
		const quota = global.utils.playQuotaStatus(prev.limit, 3, 24 * 60 * 60 * 1000);
		if (!quota.allowed) {
			const wait = global.utils.formatDuration(Math.ceil((quota.resetAt - Date.now()) / 1000));
			return message.reply(`🚫 Daily limit hoye geche (3/3)\n⏳ ${wait} por abar try koro.`);
		}
		await persistQuest(usersData, senderID, quota.nextQuota, 0);

		const game = { author: senderID, node: "start", hp: 100, atk: 5, coins: 0, createdAt: Date.now() };
		const sent = await api.sendMessage(sceneText(game), event.threadID, event.messageID);
		if (sent && sent.messageID && global.KnightBot && global.KnightBot.onReply) {
			global.KnightBot.onReply.set(String(sent.messageID), { commandName: "knightquest", messageID: String(sent.messageID), author: senderID, game });
		}
	},

	onReply: async function ({ api, event, Reply, message, usersData }) {
		const game = Reply && Reply.game;
		if (!game) return;
		if (String(event.senderID) !== String(game.author)) return;
		if (Date.now() - game.createdAt > EXPIRE_MS) {
			try { global.KnightBot.onReply.delete(Reply.messageID); } catch (_e) {}
			return message.reply("⏰ Quest sesh (5 min). Abar (knightquest dao.");
		}

		const raw = String(event.body || "").trim();
		const num = parseInt(raw, 10);
		const scene = SCENES[game.node];
		if (!scene || !scene.choices || !Number.isInteger(num) || num < 1 || num > scene.choices.length || String(num) !== raw) {
			return message.reply(`⚠️ Thik number dao (1-${scene ? scene.choices.length : 0}).`);
		}
		const choice = scene.choices[num - 1];
		let note = applyGive(game, choice.give);
		if (choice.fight) {
			game.hp += choice.fight.hp;
			game.coins += choice.fight.coins;
			note += `\n🐉 Dragon fight! ❤️ ${choice.fight.hp} HP • 💰 +${choice.fight.coins} coins`;
		}
		if (game.hp <= 0) {
			try { global.KnightBot.onReply.delete(Reply.messageID); } catch (_e) {}
			await persistQuest(usersData, game.author, null, 10);
			return message.reply(`💀 Tumi pore gele...\n+10 XP\n\n${OWNER_LINE}`);
		}

		game.node = choice.next;
		game.createdAt = Date.now();
		const next = SCENES[game.node];

		const finish = async (headline, xpGain) => {
			try { global.KnightBot.onReply.delete(Reply.messageID); } catch (_e) {}
			if (game.coins > 0) { try { await eco.pay(usersData, game.author, game.coins); } catch (_e) {} }
			const patched = await persistQuest(usersData, game.author, null, xpGain);
			const totalXp = patched ? patched.xp : xpGain;
			return message.reply(`${headline}\n💰 Coins: ${game.coins} • ❤️ HP ${game.hp} • ⚔️ ATK ${game.atk}\n✨ Total XP: ${totalXp}\n\n${OWNER_LINE}`);
		};

		if (next && next.boss) {
			const winChance = game.atk >= 15 ? 0.9 : game.atk >= 10 ? 0.7 : 0.35;
			if (Math.random() < winChance) {
				game.coins += 200;
				return finish("👑 BOSS PORAJITO! Durgo ekhon tomar!", 50);
			}
			game.hp = 0;
			return finish("💀 Boss er kache pore gele...", 10);
		}
		if (next && next.end) {
			return finish(next.text, next.xp || 5);
		}

		const sent = await api.sendMessage(sceneText(game) + note, event.threadID, Reply.messageID);
		if (sent && sent.messageID && global.KnightBot && global.KnightBot.onReply) {
			global.KnightBot.onReply.set(String(sent.messageID), { ...Reply, messageID: String(sent.messageID), game });
		}
	}
};
