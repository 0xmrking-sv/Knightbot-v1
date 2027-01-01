<div align="center">

# ᴋɴꫝɢʜᴛʙᴏᴛ V1

### ᴍᴇꜱꜱᴇɴɢᴇʀ ʙᴏᴛ • ᴏᴡɴ ꜱᴛʀᴜᴄᴛᴜʀᴇ • ꜱᴜᴘᴇʀᴠɪꜱᴏʀ + ᴇɴɢɪɴᴇ

<p align="center">
  <img src="https://capsule-render.vercel.app/api?type=waving&color=0:0f172a,50:3b0764,100:06b6d4&height=175&section=header&text=KNIGHTBOT%20V1&fontSize=38&fontColor=ffffff&animation=twinkling&fontAlignY=35&desc=Crafted%20by%200xmrking_tanin-islam&descAlignY=58&descAlign=50" alt="ᴋɴꫝɢʜᴛʙᴏᴛ V1 Header" />
</p>

<p align="center">
  <img src="https://img.shields.io/badge/VERSION-V1.16.0-06b6d4?style=for-the-badge&logo=github&logoColor=white" alt="Version" />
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

## ⚔️ The Knight

**ᴋɴꫝɢʜᴛʙᴏᴛ ᴍᴀᴅᴇ ʙʏ 0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ**

> He walks where even shadows fear to tread,
> A silent tempest forged in blackened steel.
> No crown upon his scarred and heavy head,
> Yet kings and empires tremble when he kneels.
> Through blinding smoke and ash of fallen thrones,
> The crimson cloak trails like a dying flame.
> The wind itself carries the hollow groans
> Of legions shattered just to speak his name.
> He does not boast, he does not beg for grace,
> His visor hides a gaze as cold as stone.
> One steady step—the darkness clears a space,
> A god of war who claims the field alone.
> Let armies gather at the edge of night,
> And raise their banners to a weeping sky;
> One blade unsheathed will outshine all their might—
> For legends do not bleed, and never die

### Stability architecture

A knight is one who died but never got scared or surrendered — so the
engine is built to absorb errors instead of dying from them:

- **Error isolation** — a broken command, stream, timer or Facebook call
  is logged and skipped; the process stays online. Post-startup uncaught
  exceptions never take the bot down.
- **Load protection** — user commands run through a bounded concurrency
  limiter (global + per-user slots, FIFO queue, timed drops), so 10 or
  100 busy groups cannot saturate the event loop or the send queue.
- **Facebook pacing** — outgoing messages are paced globally and per
  thread, reactions are deduped and gapped, and a circuit breaker plus
  the 1357001 block guard pause sending instead of hammering a
  restricted account into suspension. Background auto-commands stay
  quiet while a send block is active.
- **Login discipline** — escalating backoffs, restricted sessions stop
  retrying, and `account.txt` is the single live state: every pasted
  state instantly becomes the backup mirror, so a stale jar can never
  be presented again.
- **Supervision** — heartbeat freeze detection, supervisor restarts
  with exponential backoff, and PM2 exponential backoff
  (`ecosystem.index.config.js`) so a crash loop can never become a
  login hammer bank.
- **Hygiene** — daily cache/disk cleanup, bounded in-memory caches,
  temporary media downloaded per request and deleted right after send.

> Note: Facebook-side restrictions (1357001 / checkpoint) are
> account-level and cannot be overridden by code. The bot's job is to
> never make them worse: pause, wait, and resume smoothly.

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
# 1. Clone the repository
git clone https://github.com/0xmrking-sv/Knightbot-v1.git

# 2. Enter project directory
cd Knightbot-v1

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

> **Termux note — `npm install` EACCES symlink error fixed permanently:**
> the committed `.npmrc` sets `bin-links=false`, so npm never creates
> `.bin` symlinks (the step that crashed on Android shared storage).
> Plain `npm install` therefore works
> on Android shared storage (`/storage/emulated/0/...`, no symlink
> support) as well as Linux / Railway / Render / Docker with no extra
> flags. `npm run setup` (`scripts/cli/install.js`) does the same thing
> with filesystem detection and guidance. One caveat: native binaries
> (canvas, sharp, sqlite3, ffmpeg-static) cannot execute from shared
> storage — for those features on Termux, run the bot from Termux home
> (`cp -r` the project to `$HOME/Knightbot-v1` and install there).

---


---

## 📱 Full Setup — GitHub → Render / Railway (step by step)

You need three free accounts: **GitHub**, **Render or Railway**, and a
**Facebook account for the bot** (a dedicated account is recommended —
never use your main personal account as the bot).

### Step 1 — Fork this repository on GitHub

1. Create a free account at [github.com](https://github.com) (or log in).
2. Open this repository and tap **Fork** (top-right) to copy it into
   your own GitHub account.
3. All later deployment (Render/Railway) deploys from **your fork**, so
   updates you make there are yours alone. To update later, use the
   fork's **Sync fork** button on GitHub.

### Step 2 — Get your Facebook state (appstate) with Lemur / Firefox + C3C UFC

The bot logs in with a Facebook **appstate** (cookie JSON), not a
password. Extract it like this:

1. Install **Lemur Browser** (Android, from the Play Store) — or use
   **Firefox** on desktop.
2. Open [facebook.com](https://www.facebook.com) in that browser and
   log in with the bot's Facebook account.
3. While on facebook.com, open/run the **C3C UFC** state utility in
   that browser and use its export/copy option. It produces one JSON
   appstate object (it must contain your `c_user` and `xs` cookies).
4. Copy that JSON exactly:
   - **Local / Termux / VPS:** save it as a file named **`account.txt`**
     in the bot folder (repo root). If you don't have one yet, copy
     `account.example.txt` to `account.txt` and replace its contents.
     `account.txt` is listed in `.gitignore` — never commit it to a
     public repo.
   - **Render / Railway:** do **not** commit it. Paste the same JSON
     into the host's environment variable **`ACCOUNT_TXT`** (Step 4).
     The bot writes it to `account.txt` automatically on first boot.
5. ⚠️ That JSON is a full login. Anyone who has it owns the account.
   Never share it, never commit it to a public repository. If the bot
   ever logs out, repeat this step and paste the fresh state — the
   newest state always wins.

### Step 3 — Edit `config.json`

Open `config.json` in your fork (GitHub web editor pencil icon, or
locally) and set:

- **`adminBot` / `developer` / `vipuser`** — replace
  `"enter your admin uid"` with **your own numeric Facebook UID**
  (numbers only, e.g. `"100012345678901"`). Bot owner commands only
  work for these IDs.
- **`prefix`** — command prefix (default `(` — so commands look like
  `(help`, `(effect fire hello`).
- **`botName` / `nickNameBot`**, `language`, `timeZone` — your taste.
- **`facebookProxy`** — leave `""` unless you use a residential/mobile
  proxy (format `http://user:pass@host:port`). A stable proxy IP
  greatly reduces Facebook checkpoint/logout risk on cloud hosts.

**Database — works with zero setup:** by default the bot uses the
built-in **SQLite** database with an automatic **JSON fallback** if the
native SQLite driver can't load (`database.type: "sqlite"`,
`database.fallbackToJson: true`, `uriMongodb: ""`). Nothing to create.

**Optional MongoDB Atlas:** create a free cluster at
[cloud.mongodb.com](https://cloud.mongodb.com) → Database Access →
create a DB user → Network Access → allow `0.0.0.0/0` → Connect →
Drivers → copy the `mongodb+srv://…` string. Then either paste it into
`database.uriMongodb` and set `database.type` to `"mongodb"`, or (better
on cloud hosts) set the **`MONGODB_URI`** environment variable. If
MongoDB is unreachable the bot falls back to JSON instead of stopping.

### Step 4a — Deploy on Render (free)

1. Create a free account at [render.com](https://render.com) and log in
   with GitHub.
2. **New → Web Service** → connect your fork. Render auto-detects
   `render.yaml` (Node 20, build `npm install …`, start `npm start`,
   health check `/health`).
3. In **Environment**, add:
   - `ACCOUNT_TXT` = your appstate JSON from Step 2 (**required**)
   - `MONGODB_URI` = *(optional, only if you did the Atlas step)*
   - `KNIGHTBOT_SELF_PING` = `1` (already set in `render.yaml`; keeps
     the free instance awake)
4. **Create Web Service.** First boot installs dependencies (a few
   minutes), then the bot comes online. On the free plan the service
   sleeps when idle; the self-ping keeps it awake most of the time.

### Step 4b — Deploy on Railway

1. Create an account at [railway.app](https://railway.app) (GitHub login).
2. **New Project → Deploy from GitHub repo** → select your fork.
   Railway reads `railway.json` (start `npm start`, healthcheck
   `/health`, restart on failure).
3. In the service **Variables**, add `ACCOUNT_TXT` (required, Step 2
   JSON) and optionally `MONGODB_URI`.
4. Deploy. Open the service logs — a successful boot ends with the bot
   READY and listening.

Node version is automatic: both hosts use Node **20** (pinned in
`.nvmrc` / `render.yaml`); `package.json` accepts `node >=20 <27`.

### Step 4c — Run locally / on a VPS instead

```bash
npm install          # Node 20+ (Termux users: run from $HOME, see note above)
# paste your appstate JSON into account.txt  (Step 2)
npm start            # or: npm run pm2  for PM2-managed long-running use
```

### Step 5 — First test

1. From another Facebook account (or the bot account itself), open a
   Messenger group containing the bot account and send `(help`.
2. Send `(uptime` — you should get the Knight status card with the
   fire effect. Send `(effect love hello` to try message effects.
3. If the bot stays silent: check the host logs/deploy logs first —
   almost always `ACCOUNT_TXT` is missing/wrong, or Facebook logged
   the state out (repeat Step 2 with a fresh state).

> Facebook-side restrictions (checkpoint / 1357001) are account-level
> and cannot be overridden by code. Use a dedicated aged account, keep
> `forceLogin`/`updatePresence` off (already default), avoid changing
> IP/location constantly, and give login rests — the bot's built-in
> backoffs and pacing already do this for you.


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
