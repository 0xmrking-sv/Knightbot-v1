const axios = require("axios");
const fs = require("fs-extra");
const path = require("path");


// FB rejects some reaction emojis (e.g. ⌛️ with VS16) silently, so use the
// plain widely-supported ones and never let a reaction failure kill the command.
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

function normalizeResult(v = {}) {
  const direct = v.noWatermark || v.hdplay || v.play || v.video_url || v.url || v.download_url || "";
  return {
    title: v.title || v.desc || v.name || "",
    views: v.views ?? v.play_count ?? v.view_count ?? 0,
    likes: v.likes ?? v.digg_count ?? v.like_count ?? 0,
    comments: v.comments ?? v.comment_count ?? 0,
    cover: v.cover || v.thumbnail || v.origin_cover || "",
    noWatermark: v.noWatermark || v.hdplay || v.play || direct,
    hdplay: v.hdplay || v.noWatermark || v.play || direct,
    play: v.play || v.hdplay || v.video_url || v.url || direct,
    video_url: v.video_url || v.hdplay || v.play || v.url || v.download_url || direct,
    download_url: v.download_url || v.noWatermark || v.video_url || v.url || direct,
    url: v.url || v.video_url || v.play || direct,
    tiktok_url: v.tiktok_url || v.webpage || ""
  };
}

// Search: Knight API first (xsaim8x endpoint currently returns HTTP 500), xsaim as fallback.
async function searchTikTok(query) {
  const base = String(process.env.API_BASE_URL || "https://0x-mr-king-api-server-i73g.vercel.app").replace(/\/+$/, "");
  const sources = [
    () => axios.get(`${base}/api/tiktok`, { params: { query }, timeout: 30000 }),
    () => axios.get(`https://xsaim8x-xxx-api.onrender.com/api/tiktok?query=${encodeURIComponent(query)}`, { timeout: 15000 })
  ];
  let lastErr = null;
  for (const fn of sources) {
    try {
      const res = await fn();
      const arr = res.data?.data || res.data?.results || [];
      if (Array.isArray(arr) && arr.length) return arr.map(normalizeResult);
    } catch (e) { lastErr = e; }
  }
  throw lastErr || new Error("no TikTok results from any source");
}

// Download a real video file; TikTok CDNs often answer a block page to
// bare axios requests, so send browser headers and verify the bytes.
async function downloadVideo(selected) {
  const raw = [selected.noWatermark, selected.hdplay, selected.play, selected.video_url, selected.download_url, selected.url].filter(Boolean);
  const urls = [...new Set(raw.map((u) => String(u)))];
  let lastErr = null;
  for (const url of urls) {
    try {
      const res = await axios.get(url, {
        responseType: "arraybuffer",
        timeout: 60000,
        maxRedirects: 5,
        headers: {
          "User-Agent": "Mozilla/5.0 (Linux; Android 12; M2102J20SG) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/101.0.0.0 Mobile Safari/537.36",
          "Referer": "https://www.tiktok.com/",
          "Accept": "video/webm,video/mp4,*/*"
        }
      });
      const buffer = Buffer.from(res.data);
      const isMp4 = buffer.length > 8 && buffer.toString("ascii", 4, 8) === "ftyp";
      const isWebm = buffer.length > 4 && buffer[0] === 0x1a && buffer[1] === 0x45 && buffer[2] === 0xdf && buffer[3] === 0xa3;
      if (!isMp4 && !isWebm) { lastErr = new Error("downloaded bytes are not a video"); continue; }
      return { buffer, ext: isMp4 ? "mp4" : "webm" };
    } catch (e) { lastErr = e; }
  }
  throw lastErr || new Error("no video url");
}

module.exports = {
  config: {
    name: "tiktok",
    aliases: ["tt"],
    version: "1.0.0",
    author: "Saimx69x",
    role: 0,
    shortDescription: "Search and download TikTok videos",
    longDescription: "Paginated TikTok video search (10 per page) ",
    category: "media",
    guide: "{p}tiktok <keyword>"
  },

  onStart: async function ({ api, event, args }) {
    const query = args.join(" ");
    if (!query)
      return api.sendMessage("🌀 | Type a keyword!\nExample: /tiktok sakura haruka", event.threadID, event.messageID);

    try {
      react(api, "⏳", event.messageID);
    } catch (e) {
      console.error("Reaction error (start):", e.message);
    }

    try {
      const data = await searchTikTok(query);

      if (!data || data.length === 0) {
        try { react(api, "❌", event.messageID); } catch {}
        return api.sendMessage("❌ | No TikTok videos found!", event.threadID, event.messageID);
      }

      const allResults = Array.isArray(data) ? data.slice(0, 30) : [];
      try { react(api, "✅", event.messageID); } catch {}

      await sendPage(api, event, allResults, 1, query);
    } catch (err) {
      console.error("Fetch error:", err?.message || err);
      try { react(api, "❌", event.messageID); } catch {}
      api.sendMessage("⚠️ | Failed to fetch TikTok results. Try again later.", event.threadID, event.messageID);
    }
  },

  onReply: async function ({ api, event, Reply }) {
    try {
      if (event.senderID !== Reply.author) return;

      const body = event.body.trim().toLowerCase();

      try { react(api, "⏳", event.messageID); } catch {}

      if (body === "next") {
        const nextPage = Reply.page + 1;
        const maxPage = Math.ceil(Reply.results.length / 10);
        if (nextPage > maxPage) {
          try { react(api, "❌", event.messageID); } catch {}
          return api.sendMessage("⚠️ | No more results!", event.threadID, event.messageID);
        }

        try { api.unsendMessage(Reply.resultMsgID); } catch {}
        try { react(api, "✅", event.messageID); } catch {}
        return await sendPage(api, event, Reply.results, nextPage, Reply.query);
      }

      const choice = parseInt(body);
      if (isNaN(choice) || choice < 1 || choice > 10) {
        try { react(api, "❌", event.messageID); } catch {}
        return api.sendMessage("⚠️ | Reply a number (1–10) or 'next'.", event.threadID, event.messageID);
      }

      const index = (Reply.page - 1) * 10 + (choice - 1);
      const selected = Reply.results[index];
      if (!selected) {
        try { react(api, "❌", event.messageID); } catch {}
        return api.sendMessage("❌ | Invalid choice!", event.threadID, event.messageID);
      }

      try { api.unsendMessage(Reply.resultMsgID); } catch {}

      let filePath = null;
      try {
        const video = await downloadVideo(selected);
        filePath = path.join(__dirname, `cache_tt_video_${event.senderID}_${Date.now()}.${video.ext}`);
        fs.writeFileSync(filePath, video.buffer);

        try { react(api, "✅", event.messageID); } catch {}

        const videoStream = fs.createReadStream(filePath);
        videoStream.on("error", (streamErr) => {
          console.error("Video stream error:", streamErr.message);
          react(api, "❌", event.messageID);
          try { fs.unlinkSync(filePath); } catch {}
        });

        api.sendMessage(
          {
            body: `🎬 ${selected.title ? (selected.title.length > 60 ? selected.title.slice(0, 57) + "..." : selected.title) : "TikTok Video"}\n👁️ ${selected.views || "0"} | ❤️ ${selected.likes || "0"} | 💬 ${selected.comments || "0"}`,
            attachment: videoStream
          },
          event.threadID,
          (err) => {
            try { fs.unlinkSync(filePath); } catch {}
            if (err) {
              console.error("Send video error:", err);
              try { react(api, "❌", event.messageID); } catch {}
              api.sendMessage("❌ | Failed to send video.", event.threadID, event.messageID);
            }
          },
          event.messageID
        );
      } catch (err2) {
        console.error("Download/send error:", err2?.message || err2);
        try { react(api, "❌", event.messageID); } catch {}
        api.sendMessage("❌ | Failed to download or send TikTok video.", event.threadID, event.messageID);
      }
    } catch (err) {
      console.error("onReply error:", err);
      try { react(api, "❌", event.messageID); } catch {}
      api.sendMessage("⚠️ | Something went wrong while replying!", event.threadID, event.messageID);
    }
  }
};
async function sendPage(api, event, allResults, page, query) {
  const start = (page - 1) * 10;
  const end = start + 10;
  const pageResults = allResults.slice(start, end);

  let message = `🎵 𝗧𝗶𝗸𝗧𝗼𝗸 𝗥𝗲𝘀𝘂𝗹𝘁𝘀 (${query}) - Page ${page}\n\n`;
  const attachments = [];

  for (let i = 0; i < pageResults.length; i++) {
    const v = pageResults[i];
    const shortTitle = v && v.title ? (v.title.length > 45 ? v.title.slice(0, 45) + "..." : v.title) : "Untitled";
    message += `${i + 1}. 🎬 ${shortTitle}\n👁️ ${v.views || 0} views\n\n`;

    try {
      const imgPath = path.join(__dirname, `cache_tt_${event.senderID}_${page}_${i}.jpg`);
      const imgRes = await axios.get(v.cover, {
        responseType: "arraybuffer",
        timeout: 10000,
        headers: {
          "User-Agent": "Mozilla/5.0 (Linux; Android 12; M2102J20SG) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/101.0.0.0 Mobile Safari/537.36",
          "Referer": "https://www.tiktok.com/"
        }
      });
      fs.writeFileSync(imgPath, Buffer.from(imgRes.data, "binary"));
      const coverStream = fs.createReadStream(imgPath);
      coverStream.on("error", (streamErr) => console.error("Cover stream error:", streamErr.message));
      attachments.push(coverStream);
    } catch (e) {
      console.error("Cover fetch failed:", e.message);
    }
  }

  message += "👉 Reply with a number (1–10) to download.\n➡️ Type 'next' for more results.";

  return new Promise((resolve) => {
    api.sendMessage(
      { body: message.trim(), attachment: attachments.length ? attachments : undefined },
      event.threadID,
      (err, info) => {
        if (err) {
          console.error("sendPage error:", err);
          try { react(api, "❌", event.messageID); } catch {}
          api.sendMessage("⚠️ | Failed to send results.", event.threadID, event.messageID);
          attachments.forEach((att) => {
            try { fs.unlinkSync(att.path); } catch {}
          });
          return resolve();
        }

        global.KnightBot?.onReply?.set(info.messageID, {
          commandName: "tiktok",
          author: event.senderID,
          results: allResults,
          query,
          page,
          resultMsgID: info.messageID
        });

        setTimeout(() => {
          attachments.forEach((att) => {
            try { fs.unlinkSync(att.path); } catch {}
          });
        }, 60000);

        resolve();
      },
      event.messageID
    );
  });
        }
