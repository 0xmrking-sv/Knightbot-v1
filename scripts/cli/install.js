#!/usr/bin/env node
// Cross-platform installer: `npm run setup`
//
// Plain `npm install` already works everywhere thanks to the committed
// project `.npmrc` (bin-links=false — see that file for why). This script
// is a safety net + helper for Termux:
//   * detects filesystems that cannot create symlinks (Android shared
//     storage /storage/emulated/0, FAT, exFAT) by actually trying one,
//   * passes --no-bin-links explicitly when symlinks are unsupported
//     (in case .npmrc was ever removed), so npm never attempts symlinks,
//   * cleans stale/broken entries in node_modules/.bin left behind by a
//     previously failed install (half-created symlinks),
//   * on Android shared storage, warns that native binaries
//     (canvas/sharp/sqlite3/ffmpeg-static) cannot execute from there and
//     recommends running the bot from Termux home ($HOME), where
//     symlinks and executable bits work — but still installs here so
//     pure-JS deps succeed in place.
// On Linux / Railway / Render / Docker symlinks work, so it simply runs
// a plain `npm install`. Exit code mirrors npm's.
"use strict";

const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const ROOT = path.join(__dirname, "..", "..");

function symlinkSupported(dir) {
  const target = path.join(dir, `.knightbot-link-target-${process.pid}`);
  const link = path.join(dir, `.knightbot-link-test-${process.pid}`);
  try {
    fs.writeFileSync(target, "ok");
    fs.symlinkSync(target, link);
    return true;
  } catch (_) {
    return false;
  } finally {
    try { fs.unlinkSync(link); } catch (_) {}
    try { fs.unlinkSync(target); } catch (_) {}
  }
}

function cleanBrokenBinLinks() {
  const binDir = path.join(ROOT, "node_modules", ".bin");
  let removed = 0;
  try {
    for (const name of fs.readdirSync(binDir)) {
      const p = path.join(binDir, name);
      try {
        if (fs.lstatSync(p).isSymbolicLink() && !fs.existsSync(p)) {
          fs.unlinkSync(p);
          removed++;
        }
      } catch (_) {}
    }
  } catch (_) { /* no .bin dir yet — fine */ }
  return removed;
}

const cwd = process.cwd();
const isAndroidShared =
  cwd.startsWith("/storage/emulated") || fs.existsSync("/storage/emulated/0");
const linksOk = symlinkSupported(ROOT);

if (!linksOk) {
  console.log("[setup] This filesystem cannot create symlinks (Android shared storage / FAT / exFAT detected).");
  console.log("[setup] npm will skip .bin symlinks (bin-links=false) — npm install will not fail with EACCES symlink errors. This bot runs via `node index.js` and never executes .bin entries, so nothing is lost.");
  if (isAndroidShared) {
    console.log("[setup] NOTE (Termux): native modules (canvas, sharp, sqlite3, ffmpeg-static) cannot execute binaries from /storage/emulated/0.");
    console.log("[setup] For full functionality run the bot from Termux home instead, e.g.:");
    console.log("[setup]   cp -r \"" + ROOT + "\" \"$HOME/Knightbot-v1\" && cd \"$HOME/Knightbot-v1\" && npm run setup");
    console.log("[setup] Installing here anyway for pure-JS dependencies...");
  }
}
else {
  console.log("[setup] Symlinks supported — plain npm install (Linux/Railway/Render/Docker-style).");
}

const removed = cleanBrokenBinLinks();
if (removed) console.log(`[setup] Removed ${removed} broken .bin entr${removed === 1 ? "y" : "ies"} from a previous failed install.`);

const args = ["install", "--no-audit", "--no-fund"];
if (!linksOk) args.push("--no-bin-links");

const npmCmd = process.platform === "win32" ? "npm.cmd" : "npm";
const result = spawnSync(npmCmd, args, {
  cwd: ROOT,
  stdio: "inherit",
  shell: process.platform === "win32",
});

if (result.error) {
  console.error("[setup] Failed to run npm:", result.error.message);
  process.exit(1);
}
process.exit(result.status == null ? 1 : result.status);
