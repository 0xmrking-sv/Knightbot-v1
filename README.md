<div align="center">

# ᴋɴꫝɢʜᴛʙᴏᴛ V1

### ᴍᴇꜱꜱᴇɴɢᴇʀ ʙᴏᴛ • ᴏᴡɴ ꜱᴛʀᴜᴄᴛᴜʀᴇ • ꜱᴜᴘᴇʀᴠɪꜱᴏʀ + ᴇɴɢɪɴᴇ

<p align="center">
  <img src="https://capsule-render.vercel.app/api?type=waving&color=0:0f172a,50:3b0764,100:06b6d4&height=175&section=header&text=KNIGHTBOT%20V1&fontSize=38&fontColor=ffffff&animation=twinkling&fontAlignY=35&desc=Crafted%20by%200xmrking_tanin-islam&descAlignY=58&descAlign=50" alt="ᴋɴꫝɢʜᴛʙᴏᴛ V1 Header" />
</p>

<p align="center">
  <img src="https://img.shields.io/badge/VERSION-V1.0.0-06b6d4?style=for-the-badge&logo=github&logoColor=white" alt="Version" />
  <img src="https://img.shields.io/badge/RUNTIME-Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white" alt="Node.js" />
  <img src="https://img.shields.io/badge/STATUS-ACTIVE-22c55e?style=for-the-badge&logo=vercel&logoColor=white" alt="Status" />
  <img src="https://img.shields.io/badge/AUTHOR-0xmrking_tanin--islam-a855f7?style=for-the-badge&logo=sparkles&logoColor=white" alt="Author" />
</p>

<p align="center">
  <a href="#-overview">Overview</a> •
  <a href="#️-structure-v1">Structure</a> •
  <a href="#-features">Features</a> •
  <a href="#-quick-setup">Setup</a> •
  <a href="#-environment">Environment</a>
</p>

</div>

---

## Overview

**ᴋɴꫝɢʜᴛʙᴏᴛᴍᴀᴅᴇ ʙʏ 0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ** is a Messenger bot (single
personal Facebook account via `account.txt`) with its own V1 structure:
a supervisor that keeps the bot online, an engine with hot-reloadable
config, a command/event registry, group protection guards, an economy/game
command set, and a web dashboard.

> ᴋɴꫝɢʜᴛʙᴏᴛ V1 — sob version ekhon theke V1 line-e.

---

## 🏗️ Structure (V1)

```
index.js            supervisor / launcher — port, proxy, restart, /health
KnightBot.js        engine entry — boot order: config → registry → login
knight/             own core (brand, env, registry, logger, metrics, config validation)
bot/login/          Facebook login flow, script loader, block guard
bot/handler/        message/event dispatch, spam guard, typing indicator
scripts/cmds/       Messenger commands (loaded live, hot-installable)
scripts/events/     group events (welcome, logs, join, protect hooks)
pair/               pair commands + images
dashboard/          web dashboard (Express + Eta views)
fb-chat-api/        Messenger protocol layer (MQTT listener, send pipeline)
database/           SQLite/MongoDB/JSON storage controllers
languages/          en/bn language files
api/status.js       serverless status endpoint (Vercel)
```

Runtime registry is `global.KnightBot` (created by `knight/registry.js`).
A legacy `global.GoatBot` alias points at the same object so previously
downloaded old-style commands keep working.

---

## ⚡ Features

| Module | Highlights |
| :--- | :--- |
| ⚡ **Supervisor** | Auto-restart with backoff, heartbeat freeze detection, offline page, self-ping keep-awake, `/health` with KnightBot metrics |
| 🎮 **Commands & Games** | Economy, daily board, quizzes, music/media, pair, rank cards and utilities |
| 🛡️ **Group Protection** | Anti-flood, anti-link, identity protect, warn/ban flows |
| ☁️ **Database** | SQLite default, MongoDB primary option with JSON fallback, config hot-reload |
| 🌐 **Dashboard** | Login, stats, config editing, multi-language UI |

---

## 🚀 Quick Setup

```bash
# 1. Clone the repository (repo rename to KnightBot pending on GitHub —
#    after renaming, change this URL; the folder name stays KnightBot)
git clone https://github.com/0xmrking-svg/Aliya-Bot.git

# 2. Enter project directory
cd KnightBot

# 3. Install dependencies
npm install

# 4. Configure: put your Facebook appState JSON into account.txt
#    and edit config.json (prefix, adminBot/developer IDs, nickname)
#    nickNameBot in config.json is the Messenger display name:
#    ᴋɴꫝɢʜᴛʙᴏᴛ

# 5. Start the project
npm start
```

Local / Termux long-running use: `npm run pm2` (ecosystem app name: `knightbot`).

---

## 🔑 Environment

V1 uses `KNIGHTBOT_*` names (see `.env.example`). Previous `ALIYA_*`
deployment variables are still accepted automatically through the
`knight/env.js` migration shim, so existing Render/Railway/Termux envs
keep working after the upgrade.

Key vars: `PORT`, `ACCOUNT_TXT`, `KNIGHTBOT_NO_PROXY`,
`KNIGHTBOT_SELF_URL`, `KNIGHTBOT_MEM_LIMIT_MB`, `KNIGHTBOT_LOG_JSON=1`
(structured JSON supervisor logs).

External API domains used by a few commands (album/anisr/avatar/store/raw)
are unchanged on purpose: they keep working until those services are
redeployed under KnightBot names.

---

<div align="center">

ᴋɴꫝɢʜᴛʙᴏᴛᴍᴀᴅᴇ ʙʏ 0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ 🦋

<img src="https://capsule-render.vercel.app/api?type=waving&color=0:06b6d4,50:3b0764,100:0f172a&height=110&section=footer" alt="Footer Banner" />
</div>
