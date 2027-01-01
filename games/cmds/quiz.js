const axios = require("axios");

// One active quiz per user and per thread (module-level locks).
const activeQuizUsers = new Set();
const activeQuizThreads = new Set();

module.exports = {
  config: {
    name: "quiz",
    aliases: ["qz"],
    version: "1.1.0",
    author: "Saimx69x",
    countDown: 30,
    role: 0,
    category: "game",
    guide: { en: "{pn} — Answer quiz questions and earn rewards!" }
  },

  onStart: async function ({ api, event }) {
    try {
      if (activeQuizUsers.has(String(event.senderID)) || activeQuizThreads.has(String(event.threadID))) return; // silent: already running
      const GITHUB_RAW = "https://raw.githubusercontent.com/Saim-x69x/sakura/main/ApiUrl.json";
      const rawRes = await axios.get(GITHUB_RAW);
      const quizApiBase = rawRes.data.apiv1;

      const { data } = await axios.get(`${quizApiBase}/api/quiz`);
      const { question, options, answer } = data;

      const body = `╭──❖   𝐐𝐔𝐈𝐙  𝐆𝐀𝐌𝐄   ❖──╮

📜 প্রশ্ন: ${question}

🅐 ${options.a}
🅑 ${options.b}
🅒 ${options.c}
🅓 ${options.d}

────────────────
💡 ৩ বার চেষ্টা করতে পারবে!
(Reply দাও A, B, C বা D) 
╰───────────────╯`;

      api.sendMessage(
        { body },
        event.threadID,
        async (err, info) => {
          if (err) return;

          activeQuizUsers.add(String(event.senderID));
          activeQuizThreads.add(String(event.threadID));
          global.KnightBot.onReply.set(info.messageID, {
            commandName: this.config.name,
            type: "reply",
            messageID: info.messageID,
            author: event.senderID,
            correctAnswer: answer.trim(),
            chances: 3,
            answered: false,
            options
          });
          setTimeout(async () => {
            const quizData = global.KnightBot.onReply.get(info.messageID);
            if (quizData && !quizData.answered) {
              try { await api.unsendMessage(info.messageID); } catch {}
              global.KnightBot.onReply.delete(info.messageID);
              activeQuizUsers.delete(String(event.senderID));
              activeQuizThreads.delete(String(event.threadID));
            }
          }, 120000);
        },
        event.messageID
      );
    } catch (err) {
      console.error(err);
      api.sendMessage("❌ কুইজ ডাটা আনতে সমস্যা হয়েছে!", event.threadID, event.messageID);
    }
  },

  onReply: async function ({ api, event, Reply, usersData }) {
    let { author, correctAnswer, messageID, chances, options } = Reply;
    const reply = event.body?.trim().toUpperCase();

    const noticeReady = () => {
      const now = Date.now();
      if (now - Number(Reply.lastNoticeAt || 0) < 30000) return false;
      Reply.lastNoticeAt = now;
      return true;
    };

    if (event.senderID !== author) {
      if (!noticeReady()) return;
      return api.sendMessage("⚠️ এটা তোমার কুইজ না!", event.threadID, event.messageID);
    }

    if (!reply || !["A", "B", "C", "D"].includes(reply)) {
      if (!noticeReady()) return;
      return api.sendMessage("❌ Reply দাও শুধু A, B, C বা D দিয়ে!", event.threadID, event.messageID);
    }

    // Pacing: valid attempts at most one per 5s (silent between tries).
    const nowTry = Date.now();
    if (Reply.lastTryAt && nowTry - Number(Reply.lastTryAt) < 5000) return;
    Reply.lastTryAt = nowTry;

    const selectedText =
      reply === "A" ? options.a :
      reply === "B" ? options.b :
      reply === "C" ? options.c :
      reply === "D" ? options.d : "";

    if (selectedText.trim() === correctAnswer.trim()) {
      try { await api.unsendMessage(messageID); } catch {}

      const rewardCoin = 300;
      const rewardExp = 100;
      const userData = await usersData.get(event.senderID);
      userData.money += rewardCoin;
      userData.exp += rewardExp;
      await usersData.set(event.senderID, userData);

      const correctMsg = `╭──✅  𝐐𝐔𝐈𝐙 𝐑𝐄𝐒𝐔𝐋𝐓  ✅──╮
│ অবস্থা     : সঠিক উত্তর!
│ উত্তর       : ${correctAnswer}
│ পুরস্কার   : +${rewardCoin} Coin
│ অভিজ্ঞতা   : +${rewardExp} EXP
│ 🏆 তুমি দুর্দান্ত করেছো!
╰───────────────╯`;

      global.KnightBot.onReply.delete(messageID);
      activeQuizUsers.delete(String(event.senderID));
      activeQuizThreads.delete(String(event.threadID));
      return api.sendMessage(correctMsg, event.threadID, event.messageID);
    } else {
      chances--;

      if (chances > 0) {
        global.KnightBot.onReply.set(messageID, { ...Reply, chances });
        const wrongTryMsg = `❌ ভুল উত্তর!
🔁 তোমার হাতে আছে ${chances} বার সুযোগ! আবার চেষ্টা করো!`;
        return api.sendMessage(wrongTryMsg, event.threadID, event.messageID);
      } else {
        try { await api.unsendMessage(messageID); } catch {}
                activeQuizUsers.delete(String(event.senderID));
        activeQuizThreads.delete(String(event.threadID));
        const wrongMsg = `😢 সব সুযোগ শেষ!
✅ সঠিক উত্তর ছিল ➤ ${correctAnswer}`;
        return api.sendMessage(wrongMsg, event.threadID, event.messageID);
      }
    }
  }
};
