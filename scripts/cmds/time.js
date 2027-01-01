const axios = require("axios");
const fs = require("fs-extra");
const path = require("path");

module.exports = {
  config: {
    name: "time",
    version: "1.0.0",
    author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
    role: 0,
    countDown: 3,
    shortDescription: "Fetches stylish time card from API",
    category: "tools",
    guide: { en: "{p}time - Get current neon time card" }
  },

  onStart: async ({ message, api, event }) => {
    if (api && typeof api.setMessageReaction === "function") {
      api.setMessageReaction("⌛️", event.messageID, () => {}, true);
    }

    try {
      const apiUrl = "https://xsaim8x-xxx-api.onrender.com/api/time";
      const response = await axios.get(apiUrl, { responseType: "arraybuffer" });

      const tmpDir = path.join(__dirname, "cache");
      await fs.ensureDir(tmpDir);

      const filePath = path.join(tmpDir, `time_card_${Date.now()}.png`);
      fs.writeFileSync(filePath, Buffer.from(response.data));

      if (api && typeof api.setMessageReaction === "function") {
        api.setMessageReaction("✅️", event.messageID, () => {}, true);
      }

      const signature = `╭─────────────────────────────────⬣\n│ ᴋɴꫝɢʜᴛʙᴏᴛ ᴍᴀᴅᴇ ʙʏ 0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ\n╰─────────────────────────────────⬣`;
      const dhakaNow = new Date().toLocaleString("en-US", { timeZone: "Asia/Dhaka", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true });

      return message.reply({
        body: `⏰ 𝐍𝐄𝐎𝐍 𝐓𝐈𝐌𝐄 𝐂𝐀𝐑𝐃 🌸\n🕐 Dhaka: ${dhakaNow}\n\n${signature}`,
        attachment: fs.createReadStream(filePath)
      }, () => fs.unlinkSync(filePath));

    } catch (err) {
      if (api && typeof api.setMessageReaction === "function") {
        api.setMessageReaction("❌️", event.messageID, () => {}, true);
      }
      return message.reply({ body: "❌ Failed to fetch time card, please try again!" });
    }
  }
};
    
