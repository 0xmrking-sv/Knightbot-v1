const { getTime } = global.utils;
const __logsbotDmAt = new Map(); // digest guard: join storms must not DM admins per group

module.exports = {
	config: {
		name: "logsbot",
		isBot: true,
		version: "1.0.0",
		author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
		envConfig: {
			allow: true
		},
		category: "events"
	},

	langs: {
		en: {
			title: "====== ᴋɴꫝɢʜᴛʙᴏᴛ V1 Logs ======",
			added: "\n✅\nEvent: ᴋɴꫝɢʜᴛʙᴏᴛ V1 has been added to a new group\n- Added by: %1",
			kicked: "\n❌\nEvent: ᴋɴꫝɢʜᴛʙᴏᴛ V1 has been kicked\n- Kicked by: %1",
			footer: "\n- User ID: %1\n- Group: %2\n- Group ID: %3\n- Time: %4"
		}
	},

	onStart: async ({ usersData, threadsData, event, api, getLang }) => {
		const { logMessageType, logMessageData, author, threadID } = event;
		const botID = api.getCurrentUserID();

		if (author == botID) return;

		const isAdded = logMessageType === "log:subscribe" && logMessageData?.addedParticipants?.some(item => item.userFbId == botID);
		const isKicked = logMessageType === "log:unsubscribe" && logMessageData?.leftParticipantFbId == botID;

		if (!isAdded && !isKicked) return;

		try {
			let msg = getLang("title");
			let threadName = "";
			const authorName = await usersData.getName(author);
			const { config } = global.KnightBot;

			if (isAdded) {
				try {
					const threadInfo = await api.getThreadInfo(threadID);
					threadName = threadInfo.threadName || "Unnamed Group";
				} catch (e) {
					threadName = "Unknown Group";
				}
				msg += getLang("added", authorName);
			} else if (isKicked) {
				const threadData = await threadsData.get(threadID);
				threadName = threadData?.threadName || "Unknown Group";
				msg += getLang("kicked", authorName);
			}

			const time = getTime("DD/MM/YYYY HH:mm:ss");
			msg += getLang("footer", author, threadName, threadID, time);

			for (const adminID of config.adminBot) {
				const __dmNow = Date.now();
				if (__dmNow - (__logsbotDmAt.get(adminID) || 0) < 60000) continue;
				__logsbotDmAt.set(adminID, __dmNow);
				try {
					const p = api.sendMessage(msg, adminID);
					if (p && typeof p.catch === "function") p.catch(() => {});
				} catch (_) {}
			}
		} catch (err) {
			console.error("[ ᴋɴꫝɢʜᴛʙᴏᴛ V1 LOGSBOT ERROR ]", err);
		}
	}
};
