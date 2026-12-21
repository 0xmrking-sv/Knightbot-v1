const fs = require("fs-extra");
const path = require("path");

const DCIM_PATH = path.join(__dirname, "..", "..", "func", "dcim.jpeg");
const OWNER_LINE = "ᴋɴꫝɢʜᴛʙᴏᴛᴍᴀᴅᴇ ʙʏ 0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ";

function formatUptime(totalSec) {
	let sec = Math.max(0, Math.floor(Number(totalSec) || 0));
	const d = Math.floor(sec / 86400); sec %= 86400;
	const h = Math.floor(sec / 3600); sec %= 3600;
	const m = Math.floor(sec / 60); const s = sec % 60;
	return [d ? d + "d" : "", h || d ? h + "h" : "", m || h || d ? m + "m" : "", s + "s"].filter(Boolean).join(" ");
}

module.exports = {
  config: {
    name: "uptime",
    aliases: ["upt"],
    version: "1.0.0",
    author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
    countDown: 2,
    role: 0,
    shortDescription: "Check bot uptime status",
    category: "system",
    guide: "{pn}"
  },

  onStart: async function ({ api, message, event, threadsData }) {
    let groupName = "Private Chat / Direct Message";
    let ping = 0;
    try {
      const started = Date.now();
      const threadInfo = await threadsData.get(event.threadID);
      ping = Date.now() - started;
      if (threadInfo && threadInfo.threadName) groupName = threadInfo.threadName;
    } catch (_) {}

    const upTimeStr = formatUptime(process.uptime());
    const captionText =
`𓍢ִ໋🌸✧ ── ͟͟͞͞ᴋɴꫝɢʜᴛʙᴏᴛ V1 System Status ── ✧🌸𓍢ִ໋🌷͙֒

ᥫ᭡ Group : ${groupName}
ᥫ᭡ Uptime : ${upTimeStr}
ᥫ᭡ Ping : ${ping}ms
ᥫ᭡ Status : ACTIVE & READY
ᥫ᭡ Maintainer : ${OWNER_LINE}`;

    try {
      if (fs.existsSync(DCIM_PATH)) {
        const attachment = fs.createReadStream(DCIM_PATH);
        attachment.on("error", () => {});
        return await message.reply({ body: captionText, attachment });
      }
      return await message.reply(captionText);
    } catch (err) {
      console.error("Uptime command error:", err);
      if (Number(global.__knightbotSendBlockedUntil || 0) > Date.now())
        return;
      return message.reply({ body: "❌ Error sending uptime status!" }).catch(() => {});
    }
  }
};
