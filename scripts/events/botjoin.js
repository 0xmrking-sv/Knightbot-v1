// Credit : 0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ
const fs = require("fs-extra");
const path = require("path");
const axios = require("axios");
const { Readable } = require("stream");

const DIRECT_IMAGE_URL = "https://i.imgur.com/q1CYPUA.jpeg";

const ownerInfo = {
  name: "ᴋɴꫝɢʜᴛʙᴏᴛ V1",
  supportGroup: "https://m.me/j/jrTU6ndVrSI-4HL3/?send_source=gc%3Acopy_invite_link_t"
};

function getPrefix(threadID) {
  try {
    if (global.utils && typeof global.utils.getPrefix === "function")
      return global.utils.getPrefix(threadID) || "(";
  } catch (_) {}
  return (global.KnightBot && global.KnightBot.config && global.KnightBot.config.prefix) || "(";
}

function contactLink() {
  return "https://m.me/0xmrking";
}

async function getRemoteImageStream(url) {
  if (global.utils && typeof global.utils.getStreamFromURL === "function") {
    try {
      const stream = await global.utils.getStreamFromURL(url);
      if (stream) return stream;
    } catch (_) {}
  }

  try {
    const res = await axios.get(url, {
      responseType: "arraybuffer",
      timeout: 10000,
      headers: { "User-Agent": "Mozilla/5.0" }
    });
    const buffer = Buffer.from(res.data || []);
    if (buffer.length) return Readable.from([buffer]);
  } catch (_) {}
  return null;
}

module.exports = {
  config: {
    name: "botjoin",
    version: "1.0.0",
    author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
    category: "events"
  },

  onStart: async function ({ event, api }) {
    if (!event || event.logMessageType !== "log:subscribe") return;

    const threadID = String(event.threadID);
    let botID = "";
    try { botID = String(api.getCurrentUserID()); } catch (_) {}
    if (!botID) return;

    const added = (event.logMessageData && event.logMessageData.addedParticipants) || [];
    if (!added.some(user => String(user.userFbId) === botID)) return;

    // Delayed card: nickname change + image send right at join is a
    // burst of writes from a brand-new session - a classic checkpoint
    // trigger. Let the session settle 20s first.
    const sendJoinCard = async () => {
      try { if (require("../../bot/login/blockGuard.js").isBlocked()) return; } catch (_) {}
    const prefix = getPrefix(threadID);
    const nickNameBot = (global.KnightBot && global.KnightBot.config && global.KnightBot.config.nickNameBot) || "ᴋɴꫝɢʜᴛʙᴏᴛ V1";

    try {
      await api.changeNickname(nickNameBot, threadID, botID);
    } catch (_) {}

    const textMsg =
`𓍢ִ໋🌸✧ ── ͟͟͞͞Group Connected Successfully ── ✧🌸𓍢ִ໋🌷͙֒  

ᥫ᭡ 𝐁𝐨𝐭 𝐍𝐚𝐦𝐞 : ${nickNameBot}
ᥫ᭡ 𝐁𝐨𝐭 𝐏𝐫𝐞𝐟𝐢𝐱 : ${prefix}
ᥫ᭡ 𝐔𝐬𝐚𝐠𝐞 : Type ${prefix}help to see all commands

✧─────── ͟͟͞͞ᴋɴꫝɢʜᴛʙᴏᴛ V1 ───────✧
👑 𝐎𝐰𝐧𝐞𝐫 : ${ownerInfo.name}
💬 𝐂𝐨𝐧𝐭𝐚𝐜𝐭 : ${contactLink()}
🤖 𝐒𝐮𝐩𝐩𝐨𝐫𝐭 𝐆𝐂 : ${ownerInfo.supportGroup}`;

    // Local dcim image first, remote only as fallback.
    const dcimPath = path.join(__dirname, "..", "..", "func", "dcim.jpeg");
    if (fs.existsSync(dcimPath)) {
      try {
        const attachment = fs.createReadStream(dcimPath);
        attachment.on("error", () => {});
        await api.sendMessage({ body: textMsg, attachment }, threadID);
        return;
      } catch (_) {}
    }

    try {
      const stream = await getRemoteImageStream(DIRECT_IMAGE_URL);
      if (stream) {
        try {
          await api.sendMessage({ body: textMsg, attachment: stream }, threadID);
          return;
        } catch (_) {}
      }
    } catch (_) {}

    const imagePath = path.join(__dirname, "../../func/botconnect.jpeg");
    if (fs.existsSync(imagePath)) {
      try {
        const attachment = fs.createReadStream(imagePath);
        attachment.on("error", () => {});
        await api.sendMessage({ body: textMsg, attachment }, threadID);
        return;
      } catch (_) {}
    }

    try {
      await api.sendMessage(textMsg, threadID);
    } catch (_) {}
    };
    const joinTimer = setTimeout(() => { sendJoinCard().catch(() => {}); }, 20000);
    if (joinTimer && typeof joinTimer.unref === "function") joinTimer.unref();
  }
};
