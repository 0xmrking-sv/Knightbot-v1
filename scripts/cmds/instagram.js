const axios = require("axios");
const fs = require("fs-extra");
const path = require("path");

const AUTODL_API = "https://xsaim8x-xxx-api.onrender.com/api/auto";
const SUPPORTED_AUTODL_DOMAINS = [
  "facebook.com", "fb.watch", "youtube.com", "youtu.be", "tiktok.com",
  "instagram.com", "instagr.am", "likee.com", "likee.video", "capcut.com",
  "spotify.com", "terabox.com", "twitter.com", "x.com", "drive.google.com",
  "soundcloud.com", "ndown.app", "pinterest.com", "pin.it"
];

function isAutoDlSupported(url = "") {
  return SUPPORTED_AUTODL_DOMAINS.some(domain => url.includes(domain));
}

async function getDownloadUrl(url, baseUrl) {
  if (!url) return null;
  let finalUrl = url;
  if (finalUrl.startsWith("/")) finalUrl = `${baseUrl}${finalUrl}`;

  if (isAutoDlSupported(finalUrl)) {
    try {
      const res = await axios.get(AUTODL_API, {
        params: { url: finalUrl },
        timeout: 60000
      });
      const mediaURL = res.data?.high_quality || res.data?.low_quality || res.data?.data?.high_quality || res.data?.data?.low_quality;
      if (mediaURL) return mediaURL;
    } catch (e) {}
  }
  return finalUrl;
}

// Never let a reaction failure kill the command (also guards test harnesses without api).
function react(api, emoji, messageID) {
  try {
    if (api && typeof api.setMessageReaction === "function")
      api.setMessageReaction(emoji, messageID, (err) => {
        if (err) console.error("Reaction error:", err.message || err);
      }, true);
  } catch (e) {
    console.error("Reaction error:", e.message);
  }
}

function isVideoBuffer(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 8) return false;
  const isMp4 = buffer.toString("ascii", 4, 8) === "ftyp";
  const isWebm = buffer[0] === 0x1a && buffer[1] === 0x45 && buffer[2] === 0xdf && buffer[3] === 0xa3;
  return isMp4 || isWebm;
}

async function downloadBuffer(url) {
  const res = await axios.get(url, {
    responseType: "arraybuffer",
    timeout: 120000,
    maxContentLength: Infinity,
    maxBodyLength: Infinity,
    headers: { "user-agent": "Mozilla/5.0" }
  });
  return Buffer.from(res.data);
}

const defaultQueries = [
  "gojo edit",
  "anime reel edit",
  "aesthetic reel",
  "phonk edit",
  "attitude reel",
  "lofi edit",
  "viral reel",
  "goku aura editz",
  "knightbot anime"
];

module.exports = {
  config: {
    name: "instagram",
    aliases: ["ig"],
    version: "1.0.0",
    author: "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ",
    countDown: 5,
    role: 0,
    shortDescription: "Fetch and send random or searched Instagram reels",
    longDescription: "Sends random or searched Instagram reel videos using 0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ API.",
    category: "media",
    guide: "{pn} [optional query]"
  },

  onStart: async function ({ api, message, event, args }) {
    let query = args.join(" ").trim();

    if (!query) {
      query = defaultQueries[Math.floor(Math.random() * defaultQueries.length)];
    }

    react(api, "⏳", event.messageID);

    const baseUrl = String(process.env.API_BASE_URL || "https://0x-mr-king-api-server-i73g.vercel.app").replace(/\/+$/, "");

    try {
      const res = await axios.get(`${baseUrl}/api/instagram`, {
        params: { query: query }
      });

      const payload = res.data && res.data.data ? res.data.data : null;
      const candidate = Array.isArray(payload)
        ? payload[Math.floor(Math.random() * payload.length)]
        : payload;

      const rawVideoUrl = candidate
        ? (candidate.download_api_url
            ? `${baseUrl}${candidate.download_api_url}`
            : candidate.download_url || candidate.video_url || candidate.url)
        : null;

      if (!res.data || !res.data.success || !rawVideoUrl) {
        throw new Error("No Instagram videos found!");
      }

      const videoUrl = await getDownloadUrl(rawVideoUrl, baseUrl);
      if (!videoUrl) throw new Error("No downloadable video URL found!");

      let buffer = await downloadBuffer(videoUrl);
      if (!isVideoBuffer(buffer)) {
        // CDN/proxy sometimes answers an HTML error page instead of the mp4; retry the direct link.
        const direct = candidate.download_url || candidate.video_url || candidate.url;
        if (!direct || direct === videoUrl) throw new Error("Downloaded file is not a video");
        buffer = await downloadBuffer(direct);
        if (!isVideoBuffer(buffer)) throw new Error("Downloaded file is not a video");
      }
      const filePath = path.join(__dirname, "cache", `ig_${Date.now()}.mp4`);

      await fs.ensureDir(path.dirname(filePath));
      fs.writeFileSync(filePath, Buffer.from(buffer));

      react(api, "✅", event.messageID);

      const infoCard =
        `╭─────────────────────────────────⬣\n` +
        `│ ᴋɴꫝɢʜᴛʙᴏᴛ ᴍᴀᴅᴇ ʙʏ 0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ\n` +
        `╰─────────────────────────────────⬣`;

      const videoStream = fs.createReadStream(filePath);
      videoStream.on("error", (streamErr) => {
        console.error("Instagram stream error:", streamErr.message);
        react(api, "❌", event.messageID);
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      });

      return message.reply(
        { body: infoCard, attachment: videoStream },
        () => {
          if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
        }
      );
    } catch (error) {
      console.error("Instagram Error:", error.message);
      react(api, "❌", event.messageID);
      return message.reply({ body: "Failed to fetch Instagram video, please try again!" });
    }
  }
};
        
