const { db, utils, KnightBot } = global;
const { config } = KnightBot;
const { log, getText } = utils;
const { creatingThreadData, creatingUserData } = global.client.database;

const threadRetryAt = new Map();
const THREAD_RETRY_MS = 5 * 60 * 1000;

module.exports = async function (usersData, threadsData, event) {
	const { threadID } = event;
	const senderID = event.senderID || event.author || event.userID;

	// ———————————— CHECK THREAD DATA ———————————— //
	if (threadID) {
		try {
			const retryAt = threadRetryAt.get(String(threadID)) || 0;
			if (Date.now() >= retryAt) {
				const findInCreatingThreadData = creatingThreadData.find(t => t.threadID == threadID);
				if (findInCreatingThreadData) {
					await findInCreatingThreadData.promise;
				}
				else if (!(global.db.allThreadData || []).some(t => t.threadID == threadID)) {
					const threadData = await threadsData.create(threadID);
					threadRetryAt.delete(String(threadID));
					log.info("DATABASE", `New Thread: ${threadID} | ${threadData.threadName} | ${config.database.type}`);
				}
			}
		}
		catch (err) {
			if (err.name != "DATA_ALREADY_EXISTS") {
				threadRetryAt.set(String(threadID), Date.now() + THREAD_RETRY_MS);
				if (!global.temp.createThreadDataError.includes(threadID))
					global.temp.createThreadDataError.push(threadID);
				log.err("DATABASE", getText("handlerCheckData", "cantCreateThread", threadID), err);
			}
		}
	}


	// ————————————— CHECK USER DATA ————————————— //
	if (senderID) {
		try {
			const findInCreatingUserData = creatingUserData.find(u => u.userID == senderID);
			if (!findInCreatingUserData) {
				if ((db.allUserData || []).some(u => u.userID == senderID))
					return;

				const userData = await usersData.create(senderID);
				log.info("DATABASE", `New User: ${senderID} | ${userData.name} | ${config.database.type}`);
			}
			else {
				await findInCreatingUserData.promise;
			}
		}
		catch (err) {
			if (err.name != "DATA_ALREADY_EXISTS")
				log.err("DATABASE", getText("handlerCheckData", "cantCreateUser", senderID), err);
		}
	}
};