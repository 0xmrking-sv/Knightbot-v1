const axios = require("axios");

function toFont(text) {
  // Local only: the old version called an external font API (plus a GitHub
  // raw fetch) on EVERY quiz message - wrong answers, notices, results.
  // That doubled outbound traffic per round for zero benefit.
  return text;
}

// One active quiz per user and per thread (module-level locks).
const activeQuizUsers = new Set();
const activeQuizThreads = new Set();

module.exports = {
  config: {
    name: "aotquiz",
    aliases: ["attackontitanquiz", "aotqz", "attackontitankqz"],
    version: "1.1.0",
    author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
    countDown: 30,
    role: 0,
    category: "game",
    guide: { en: "{pn} — Attack on Titan character guessing quiz" }
  },

  onStart: async function ({ api, event }) {
    try {
      if (activeQuizUsers.has(String(event.senderID)) || activeQuizThreads.has(String(event.threadID))) return; // silent: already running
      const GITHUB_RAW = "https://raw.githubusercontent.com/Saim-x69x/sakura/main/ApiUrl.json";
      const rawRes = await axios.get(GITHUB_RAW);
      const quizApiBase = rawRes.data.apiv1;

      const { data } = await axios.get(`${quizApiBase}/api/attackontitanqz`);
      const { image, options, answer } = data;

      const imageStream = await axios({ method: "GET", url: image, responseType: "stream" });

      const body = await toFont(`🛡️ 𝐀𝐭𝐭𝐚𝐜𝐤 𝐨𝐧 𝐓𝐢𝐭𝐚𝐧 𝐐𝐮𝐢𝐳 ⚔️
━━━━━━━━━━━━━━
📷 Guess the AOT character!

🅐 ${options.A}
🅑 ${options.B}
🅒 ${options.C}
🅓 ${options.D}

⏳ You have 1 minute 30 seconds!
💡 You have 3 chances! Reply with A, B, C or D.`);

      api.sendMessage(
        { body, attachment: imageStream.data },
        event.threadID,
        async (err, info) => {
          if (err) return console.error(err);

          activeQuizUsers.add(String(event.senderID));
          activeQuizThreads.add(String(event.threadID));
          global.KnightBot.onReply.set(info.messageID, {
            commandName: this.config.name,
            type: "reply",
            messageID: info.messageID,
            author: event.senderID,
            correctAnswer: answer,
            chances: 3,
            answered: false
          });

          setTimeout(async () => {
            const quizData = global.KnightBot.onReply.get(info.messageID);
            if (quizData && !quizData.answered) {
              try {
                await api.unsendMessage(info.messageID);
                global.KnightBot.onReply.delete(info.messageID);
                activeQuizUsers.delete(String(event.senderID));
                activeQuizThreads.delete(String(event.threadID));
              } catch (e) {
                console.error("Failed to unsend quiz message:", e.message);
              }
            }
          }, 120000);
        },
        event.messageID
      );
    } catch (err) {
      console.error(err);
      const failMsg = await toFont("❌ Failed to fetch Attack on Titan quiz data.");
      api.sendMessage(failMsg, event.threadID, event.messageID);
    }
  },

  onReply: async function ({ api, event, Reply, usersData }) {
    let { author, correctAnswer, messageID, chances } = Reply;
    const reply = event.body?.trim().toUpperCase();

    const noticeReady = () => {
      const now = Date.now();
      if (now - Number(Reply.lastNoticeAt || 0) < 30000) return false;
      Reply.lastNoticeAt = now;
      return true;
    };

    if (event.senderID !== author) {
      if (!noticeReady()) return;
      const msg = await toFont("⚠️ This is not your quiz!");
      return api.sendMessage(msg, event.threadID, event.messageID);
    }

    if (!reply || !["A", "B", "C", "D"].includes(reply)) {
      if (!noticeReady()) return;
      const msg = await toFont("❌ Please reply with A, B, C or D.");
      return api.sendMessage(msg, event.threadID, event.messageID);
    }

    // Pacing: valid attempts at most one per 5s (silent between tries).
    const nowTry = Date.now();
    if (Reply.lastTryAt && nowTry - Number(Reply.lastTryAt) < 5000) return;
    Reply.lastTryAt = nowTry;

    if (reply === correctAnswer) {
      try {
        await api.unsendMessage(messageID);
      } catch (e) {
        console.error("Failed to unsend quiz message:", e.message);
      }

      const rewardCoin = 400;
      const rewardExp = 150;
      const userData = await usersData.get(event.senderID);
      userData.money += rewardCoin;
      userData.exp += rewardExp;
      await usersData.set(event.senderID, userData);

      const rewardCoinText = global.utils?.formatCompact ? global.utils.formatCompact(rewardCoin) : rewardCoin;
      const correctMsg = await toFont(`⚔️ Shinzou wo Sasageyo! 🎉

✅ You answered correctly!
💰 +${rewardCoinText} Coins
🌟 +${rewardExp} EXP

🔥 You're a true Scout Regiment warrior!`);

      if (global.KnightBot.onReply.has(messageID)) {
        global.KnightBot.onReply.get(messageID).answered = true;
        global.KnightBot.onReply.delete(messageID);
      }
      activeQuizUsers.delete(String(event.senderID));
      activeQuizThreads.delete(String(event.threadID));

      return api.sendMessage(correctMsg, event.threadID, event.messageID);
    } else {
      chances--;

      if (chances > 0) {
        global.KnightBot.onReply.set(messageID, { ...Reply, chances });
        const wrongTryMsg = await toFont(`❌ Wrong answer!
⏳ You still have ${chances} chance(s) left. Try again!`);
        return api.sendMessage(wrongTryMsg, event.threadID, event.messageID);
      } else {
        try {
          await api.unsendMessage(messageID);
        } catch (e) {
          console.error("Failed to unsend quiz message:", e.message);
        }
        activeQuizUsers.delete(String(event.senderID));
        activeQuizThreads.delete(String(event.threadID));
        const wrongMsg = await toFont(`🥺 Out of chances!
✅ The correct option was: ${correctAnswer}`);
        return api.sendMessage(wrongMsg, event.threadID, event.messageID);
      }
    }
  }
};
