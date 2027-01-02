// Keeps a last-known-good copy of account.txt so a corrupted, emptied or
// deploy-reset state file never forces the owner to paste a fresh FB state.
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..", "..");
const FILE = process.env.FBSTATE_FILE || path.join(ROOT, "account.txt");
const BACKUP = process.env.FBSTATE_BACKUP_FILE || path.join(ROOT, "account.backup.txt");

function parseState(raw) {
  try {
    const state = JSON.parse(String(raw || "").trim());
    return Array.isArray(state) ? state : null;
  } catch (_) {
    return null;
  }
}

function isValidState(raw) {
  const state = parseState(raw);
  return !!state && state.some(item => item && item.key && item.value !== undefined);
}

function userIdOf(raw) {
  const state = parseState(raw);
  if (!state) return "";
  const hit = state.find(item => item && item.key === "c_user");
  return hit && hit.value != null ? String(hit.value) : "";
}

function hasPlausibleUser(state) {
  const hit = (Array.isArray(state) ? state : []).find(item => item && item.key === "c_user");
  // Modern Facebook IDs (6159...) are 14 digits, older ones 15+; accepting
  // only 15-17 silently rejected every current account state, so the
  // backup froze on whatever older account had been saved before.
  return !!hit && /^\d{10,20}$/.test(String(hit.value || ""));
}

function save(state) {
  try {
    const clean = (Array.isArray(state) ? state : []).filter(item => item && item.key && item.value !== undefined);
    if (!clean.length) return false;
    // Never persist a state whose c_user cannot be a real Facebook account
    // (a test/fake state once landed here and got pushed to the server,
    // where restoreIfNeeded could have presented it at login).
    if (!hasPlausibleUser(clean)) return false;
    fs.writeFileSync(BACKUP, JSON.stringify(clean, null, 2));
    return true;
  } catch (_) {
    return false;
  }
}

function saveFromFile() {
  try {
    if (!fs.existsSync(FILE)) return false;
    return save(JSON.parse(fs.readFileSync(FILE, "utf8")));
  } catch (_) {
    return false;
  }
}

function restoreIfNeeded() {
  try {
    if (fs.existsSync(FILE) && isValidState(fs.readFileSync(FILE, "utf8"))) return false;
    if (!fs.existsSync(BACKUP)) return false;
    const backup = fs.readFileSync(BACKUP, "utf8");
    if (!isValidState(backup)) return false;
    // Same plausibility guard as save(): a stale/fake backup must never be
    // presented at login just because account.txt went missing.
    if (!hasPlausibleUser(parseState(backup))) return false;
    fs.writeFileSync(FILE, backup);
    return true;
  } catch (_) {
    return false;
  }
}

/**
 * Make account.txt usable before login.
 *
 * Only a missing/invalid account.txt is restored from the
 * account.backup.txt copy. A valid account.txt is NEVER overwritten by
 * the backup: after a run the backup can hold an older cookie jar whose
 * xs Facebook has already rotated away, and presenting that stale jar
 * again is exactly what gets the session deleted ("logout"). The live
 * account.txt is rewritten continuously during a run, so it is always
 * the freshest state; the backup is only a disaster copy.
 * (appstate.json stays blank on purpose — it is not used for state.)
 */
function prepare() {
  // Newest-wins by mtime, same account only:
  // - owner pastes a fresh account.txt (newest) -> backup mirrors it.
  // - rotated backup is newer (bot persists rotated cookies now, or a
  //   deploy reset account.txt to an old committed copy) -> restore
  //   account.txt FROM the backup instead of clobbering the backup
  //   with the stale file. Presenting a stale xs is what makes
  //   Facebook delete c_user/xs at login.
  try {
    if (fs.existsSync(FILE) && isValidState(fs.readFileSync(FILE, "utf8"))) {
      try {
        if (fs.existsSync(BACKUP)) {
          const bakRaw = fs.readFileSync(BACKUP, "utf8");
          const bakM = fs.statSync(BACKUP).mtimeMs;
          const fileM = fs.statSync(FILE).mtimeMs;
          if (bakM > fileM + 1000 && isValidState(bakRaw) && hasPlausibleUser(parseState(bakRaw))
            && userIdOf(bakRaw) && userIdOf(bakRaw) === userIdOf(fs.readFileSync(FILE, "utf8"))) {
            fs.writeFileSync(FILE, bakRaw);
            return true;
          }
        }
      } catch (_) {}
      saveFromFile();
      return false;
    }
  } catch (_) {}
  return restoreIfNeeded();
}

// True when login.js has marked the CURRENT session as restricted by
// Facebook. A restricted cookie cannot log in again, so an env-provided
// state for the same account is the owner's intended recovery and may
// replace it. The stamp check matters: an old restriction for a different
// state must never let a static env overwrite healthy rotated cookies.
const crypto = require("crypto");
function stampKeyOf(raw) {
  const state = parseState(raw);
  if (!state) return "";
  const basis = ["c_user", "xs", "datr", "fr", "sb", "i_user"].map(k => {
    const hit = state.find(item => item && item.key === k);
    return `${k}=${hit && hit.value != null ? hit.value : ""}`;
  }).join(";");
  return crypto.createHash("sha1").update(basis).digest("hex").slice(0, 16);
}
function guardRestricted(currentRaw) {
  try {
    const file = path.join(ROOT, "database", "data", "login-guard.json");
    if (!fs.existsSync(file)) return false;
    const guard = JSON.parse(fs.readFileSync(file, "utf8")) || {};
    if (!(Number(guard.restrictedUntil) > Date.now())) return false;
    return !!guard.stampKey && guard.stampKey === stampKeyOf(currentRaw);
  } catch (_) {
    return false;
  }
}

/**
 * Cloud bootstrap: apply ACCOUNT_TXT/FBSTATE only when the file has no usable
 * state, when it points at a DIFFERENT account, or when the stored session is
 * already restricted. An env var must never overwrite healthy rotated cookies
 * of the same account on every restart - that was a direct cause of "paste a
 * fresh FB state again and again".
 */
function bootstrapFromEnv(envRaw) {
  try {
    if (!isValidState(envRaw)) return false;
    const currentRaw = fs.existsSync(FILE) ? fs.readFileSync(FILE, "utf8") : "";
    const currentId = userIdOf(currentRaw);
    const envId = userIdOf(envRaw);

    // The file is the live state: the bot rewrites it after every login and
    // the dashboard writes it when the owner pastes a new one. A static env
    // var is only a bootstrap value, so it must not overwrite a valid state
    // for the same account on every restart/deploy (that replaced freshly
    // rotated cookies with an old copy and forced a new login each time).
    //
    // Exception: when the stored state is already under a Facebook
    // restriction, that state is dead anyway. In that case a different env
    // value for the same account is the owner's intended recovery seed and
    // must be applied, otherwise FBSTATE can never bring the bot back.
    const sameAccountValid = isValidState(currentRaw) && currentId && currentId === envId;
    if (sameAccountValid && !guardRestricted(currentRaw)) return false;
    if (String(currentRaw || "").trim() === String(envRaw).trim()) return false;
    fs.writeFileSync(FILE, String(envRaw).trim());
    return true;
  } catch (_) {
    return false;
  }
}

module.exports = {
  save,
  saveFromFile,
  restoreIfNeeded,
  prepare,
  bootstrapFromEnv,
  FILE,
  BACKUP,
  isValidState,
  userIdOf
};
