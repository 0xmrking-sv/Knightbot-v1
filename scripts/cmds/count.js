module.exports = {
	config: {
		name: "count",
		version: "1.0.0",
		author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
		countDown: 5,
		role: 0,
		description: {
			vi: "Xem số lượng tin nhắn của tất cả thành viên hoặc bản thân (tính từ lúc bot vào nhóm)",
			en: "View the number of messages of all members or yourself (since the bot joined the group)"
		},
		category: "box chat",
		guide: {
			vi: "   {pn}: dùng để xem số lượng tin nhắn của bạn"
				+ "\n   {pn} @tag: dùng để xem số lượng tin nhắn của những người được tag"
				+ "\n   {pn} all: dùng để xem số lượng tin nhắn của tất cả thành viên",
			en: "   {pn}: used to view the number of messages of you"
				+ "\n   {pn} @tag: used to view the number of messages of those tagged"
				+ "\n   {pn} all: used to view the number of messages of all members"
		}
	},

	langs: {
		vi: {
			count: "Số tin nhắn của các thành viên:",
			endMessage: "Những người không có tên trong danh sách là chưa gửi tin nhắn nào.",
			page: "Trang [%1/%2]",
			reply: "Phản hồi tin nhắn này kèm số trang để xem tiếp",
			result: "%1 hạng %2 với %3 tin nhắn",
			yourResult: "Bạn đứng hạng %1 và đã gửi %2 tin nhắn trong nhóm này",
			yourGlobalResult: "🌎• %1 tổng số tin nhắn Rank %2 với %3 tin nhắn",
			globalCount: "Tổng số tin nhắn toàn cầu của thành viên:",
			invalidPage: "Số trang không hợp lệ"
		},
		en: {
			count: "Number of messages of members:",
			endMessage: "Those who do not have a name in the list have not sent any messages.",
			page: "Page [%1/%2]",
			reply: "Reply to this message with the page number to view more",
			result: "%1 rank %2 with %3 messages",
			yourResult: "You are ranked %1 and have sent %2 messages in this group",
			yourGlobalResult: "🌎• %1 your global count Rank %2 with %3 messages",
			globalCount: "Global message count of members:",
			invalidPage: "Invalid page number"
		}
	},

	onStart: async function ({ args, threadsData, message, event, api, commandName, getLang }) {
		const { threadID, senderID } = event;
		const charac = "️️️️️️️️️️️️️️️️️"; // This character is banned from facebook chat (it is not an empty string)
		const cleanName = (name, uid) => (name && name.includes(charac) ? `Uid: ${uid}` : (name || `Uid: ${uid}`));
		let isGlobal = String(args[0] || "").toLowerCase() === "global";
		let arraySort = [];
		if (isGlobal) {
			args = args.slice(1);
			const allThreads = await threadsData.getAll();
			const acc = new Map();
			for (const thread of allThreads || []) {
				for (const member of (thread && thread.members) || []) {
					if (member.userID == null) continue;
					const uid = String(member.userID);
					const row = acc.get(uid) || { name: cleanName(member.name, uid), count: 0, uid };
					row.count += Number(member.count) || 0;
					if (member.name) row.name = cleanName(member.name, uid);
					acc.set(uid, row);
				}
			}
			arraySort = [...acc.values()].filter(row => row.count > 0);
		}
		else {
			const threadData = await threadsData.get(threadID);
			const { members } = threadData;
			const usersInGroup = (await api.getThreadInfo(threadID)).participantIDs;
			for (const user of members) {
				if (!usersInGroup.includes(user.userID))
					continue;
				arraySort.push({
					name: cleanName(user.name, user.userID),
					count: user.count,
					uid: user.userID
				});
			}
		}
		let stt = 1;
		arraySort.sort((a, b) => b.count - a.count);
		arraySort.map(item => item.stt = stt++);

		if (args[0]) {
			if (args[0].toLowerCase() == "all") {
				let msg = getLang(isGlobal ? "globalCount" : "count");
				const endMessage = getLang("endMessage");
				for (const item of arraySort) {
					if (item.count > 0)
						msg += `\n${item.stt}/ ${item.name}: ${item.count}`;
				}

				if ((msg + endMessage).length > 19999) {
					msg = "";
					let page = parseInt(args[1]);
					if (isNaN(page))
						page = 1;
					const splitPage = global.utils.splitPage(arraySort, 50);
					arraySort = splitPage.allPage[page - 1];
					for (const item of arraySort) {
						if (item.count > 0)
							msg += `\n${item.stt}/ ${item.name}: ${item.count}`;
					}
					msg += getLang("page", page, splitPage.totalPage)
						+ `\n${getLang("reply")}`
						+ `\n\n${endMessage}`;

					return message.reply(msg, (err, info) => {
						if (err || !info)
							return message.err(err);
						global.KnightBot.onReply.set(info.messageID, {
							commandName,
							messageID: info.messageID,
							splitPage,
							author: senderID
						});
					});
				}
				message.reply(msg);
			}
			else if (event.mentions) {
				let msg = "";
				for (const id in event.mentions) {
					const findUser = arraySort.find(item => String(item.uid) == String(id));
					if (findUser) msg += `\n${getLang("result", findUser.name, findUser.stt, findUser.count)}`;
				}
				message.reply(msg || "No tagged member has messages recorded.");
			}
		}
		else {
			const findUser = arraySort.find(item => String(item.uid) == String(senderID));
			if (!findUser) return message.reply(isGlobal ? "You have no messages recorded in any group yet." : "You have no messages recorded in this group yet.");
			return message.reply(isGlobal ? getLang("yourGlobalResult", findUser.name, findUser.stt, findUser.count) : getLang("yourResult", findUser.stt, findUser.count));
		}
	},

	onReply: ({ message, event, Reply, commandName, getLang }) => {
		const { senderID, body } = event;
		const { author, splitPage } = Reply;
		if (author != senderID)
			return;
		const page = parseInt(body);
		if (isNaN(page) || page < 1 || page > splitPage.totalPage)
			return message.reply(getLang("invalidPage"));
		let msg = getLang("count");
		const endMessage = getLang("endMessage");
		const arraySort = splitPage.allPage[page - 1];
		for (const item of arraySort) {
			if (item.count > 0)
				msg += `\n${item.stt}/ ${item.name}: ${item.count}`;
		}
		msg += getLang("page", page, splitPage.totalPage)
			+ "\n" + getLang("reply")
			+ "\n\n" + endMessage;
		message.reply(msg, (err, info) => {
			if (err || !info)
				return message.err(err);
			message.unsend(Reply.messageID);
			global.KnightBot.onReply.set(info.messageID, {
				commandName,
				messageID: info.messageID,
				splitPage,
				author: senderID
			});
		});
	},

	onChat: async ({ usersData, threadsData, event }) => {
		const { senderID, threadID } = event;
		const members = await threadsData.get(threadID, "members");
		const findMember = members.find(user => user.userID == senderID);
		if (!findMember) {
			members.push({
				userID: senderID,
				name: await usersData.getName(senderID),
				nickname: null,
				inGroup: true,
				count: 1
			});
		}
		else
			findMember.count += 1;
		await threadsData.set(threadID, members, "members");
	}

};
