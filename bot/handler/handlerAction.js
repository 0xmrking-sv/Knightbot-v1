const fs = require("fs");
const path = require("path");
const createFuncMessage = global.utils.message;
const handlerCheckDB = require("./handlerCheckData.js");

module.exports = (api, threadModel, userModel, dashBoardModel, globalModel, usersData, threadsData, dashBoardData, globalData) => {
	const devFile = path.join(__dirname, "handlerEvents.dev.js");
	const mainFile = path.join(__dirname, "handlerEvents.js");
	const handlerFile = process.env.NODE_ENV === "development" && fs.existsSync(devFile) ? devFile : mainFile;
	const handlerEvents = require(handlerFile)(api, threadModel, userModel, dashBoardModel, globalModel, usersData, threadsData, dashBoardData, globalData);

	return async function (event) {
		// Ignore engine "ready" signal and any event without a type (no body/threadID)
		if (!event || !event.type || event.type === "ready")
			return;

		// Anti-Inbox check
		if (
			global.KnightBot.config.antiInbox == true &&
			(event.senderID == event.threadID || event.userID == event.senderID || event.isGroup == false) &&
			(event.senderID || event.userID || event.isGroup == false)
		)
			return;

		let message;
		try {
			message = createFuncMessage(api, event);
			await handlerCheckDB(usersData, threadsData, event);
		} catch (err) {
			console.error(`[ᴋɴꫝɢʜᴛʙᴏᴛ HANDLER] DB check failed:`, err && (err.message || err));
			if (!message) return;
		}

		let handlerChat;
		try {
			handlerChat = await handlerEvents(event, message);
		} catch (err) {
			console.error(`[ᴋɴꫝɢʜᴛʙᴏᴛ HANDLER] handlerEvents failed:`, err && (err.message || err));
			return;
		}
		if (!handlerChat)
			return;

		const {
			onAnyEvent, onFirstChat, onStart, onChat,
			onReply, onEvent, handlerEvent, onReaction,
			presence, read_receipt
		} = handlerChat;

		// Every handler below is async and was called without a catch. A failed
		// send (block / dead socket) then surfaced as an unhandled rejection.
		const run = (fn, name) => {
			if (typeof fn !== "function") return;
			try {
				const result = fn();
				if (result && typeof result.catch === "function")
					result.catch(err => console.error(`[ᴋɴꫝɢʜᴛʙᴏᴛ HANDLER] ${name} failed:`, err && (err.message || err)));
			}
			catch (err) {
				console.error(`[ᴋɴꫝɢʜᴛʙᴏᴛ HANDLER] ${name} failed:`, err && (err.message || err));
			}
		};

		// run any event
		run(onAnyEvent, "onAnyEvent");

		switch (event.type) {
			case "message":
			case "message_reply":
			case "message_unsend":
				run(onFirstChat, "onFirstChat");
				run(onChat, "onChat");
				run(onStart, "onStart");
				run(onReply, "onReply");
				break;

			case "event":
				run(handlerEvent, "handlerEvent");
				run(onEvent, "onEvent");
				break;

			case "message_reaction":
				run(onReaction, "onReaction");

				const { delete: del = [], kick = [] } = global.KnightBot.config?.reactBy || {};

				// 🗑️ Delete message
				if (del.includes(event.reaction)) {
					if (event.senderID === api.getCurrentUserID()) {
						if (global.KnightBot.config?.vipuser?.includes(event.userID)) {
							try { Promise.resolve(api.unsendMessage(event.messageID)).catch(() => { }); } catch (_) { }
						}
					}
				}

				// 👟 Kick user
				if (kick.includes(event.reaction)) {
					if (global.KnightBot.config?.vipuser?.includes(event.userID)) {
						api.removeUserFromGroup(event.senderID, event.threadID, (err) => { 
							if (err) return console.log(err); 
						});
					}
				}

				// Reaction-based unsend (fork feature, opt-in via config.reactUnsend)
				const reactUnsend = global.KnightBot.config?.reactUnsend;
				if (reactUnsend && reactUnsend.enable && (reactUnsend.emojis || []).includes(event.reaction)) {
					const reactor = String(event.userID || event.senderID);
					const allowed = !reactUnsend.onlyAdmin ||
						(global.KnightBot.config.adminBot || []).map(String).includes(reactor) ||
						(global.KnightBot.config.vipuser || []).map(String).includes(reactor);
					if (event.senderID === api.getCurrentUserID() && allowed) {
						try { Promise.resolve(api.unsendMessage(event.messageID)).catch(() => { }); } catch (err) { /* ignore */ }
					}
				}
				break;

			case "presence":
				run(presence, "presence");
				break;

			case "read_receipt":
				run(read_receipt, "read_receipt");
				break;

			default:
				break;
		}
	};
};
