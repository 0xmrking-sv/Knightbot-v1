// Durable copy of the rotated Facebook session.
//
// Render/Railway/Replit containers have an ephemeral disk: account.txt is
// reset to the (older) committed copy on every deploy or restart, while the
// cookies Facebook actually rotated are lost. The bot then presents a stale
// xs, Facebook rejects it, and every retry looks like a fresh login - the
// usual path from "bot keeps going offline" to a checkpoint/restriction.
//
// When MongoDB is configured, the state written after a successful login is
// also stored there and restored after a rejected local state. This module is
// strictly best effort: any database problem must leave the existing local
// login flow untouched.
"use strict";

const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..", "..");
const COLLECTION = "aliya_session";
const DOC_ID = "fbstate";
const CONNECT_TIMEOUT_MS = 8000;
const ALLOWED_KEYS = ["c_user", "xs", "datr", "fr", "sb", "i_user"];

let connectPromise = null;
let warned = false;

function warnOnce(message) {
        if (warned) return;
        warned = true;
        console.warn(message);
}

function readConfig() {
        try {
                return JSON.parse(fs.readFileSync(path.join(ROOT, "config.json"), "utf8"));
        }
        catch (_e) {
                return {};
        }
}

function mongoUri() {
        const explicit = process.env.MONGODB_URI || process.env.MONGODB_URL;
        if (explicit) return String(explicit).trim();
        const database = readConfig().database || {};
        if (database.type && database.type !== "mongodb") return "";
        return typeof database.uriMongodb === "string" ? database.uriMongodb.trim() : "";
}

function cleanState(state) {
        if (!Array.isArray(state)) return [];
        return state
                .filter(item => item && item.key && item.value !== undefined && ALLOWED_KEYS.includes(item.key))
                .map(item => ({ key: item.key, value: String(item.value) }));
}

function userIdOf(state) {
        if (!Array.isArray(state)) return "";
        const hit = state.find(item => item && item.key === "c_user");
        return hit && hit.value != null ? String(hit.value) : "";
}

function cookiesOf(state) {
        const map = new Map();
        for (const item of Array.isArray(state) ? state : []) {
                if (item && item.key != null) map.set(String(item.key), String(item.value == null ? "" : item.value));
        }
        return map;
}

function sameCookies(a, b) {
        // Compare only the session cookies. The local file can hold 15
        // browser cookies while the saved copy holds just the 6 session
        // ones; comparing map sizes made every state look "different" and
        // triggered pointless restores of the identical xs.
        const ca = cookiesOf(a);
        const cb = cookiesOf(b);
        return ALLOWED_KEYS.every(k => (ca.get(k) || "") === (cb.get(k) || ""));
}

// The xs cookie carries an expiry stamp that grows on each rotation. Only a
// genuinely newer saved session may replace the local one; otherwise a fresh
// appState pasted before a restart would be overwritten by an older copy.
function xsStamp(state) {
        const hit = (Array.isArray(state) ? state : []).find(item => item && item.key === "xs");
        if (!hit || hit.value == null) return 0;
        let value = String(hit.value);
        try { value = decodeURIComponent(value); } catch (_e) { /* keep raw */ }
        const numbers = value.match(/\d{9,}/g);
        return numbers ? Math.max(...numbers.map(Number)) : 0;
}

// Same identity hash login.js uses for a state (loginStampKey): sha1 over
// the six session cookies. The saved MongoDB doc records the stamp of the
// account.txt state present when its session was produced, so a later
// deploy can tell "this file is the paste my saved copy rotated from"
// apart from "the owner has pasted a newer state".
function stampKeyOf(state) {
        const basis = ALLOWED_KEYS.map(k => {
                const hit = (Array.isArray(state) ? state : []).find(item => item && item.key === k);
                return `${k}=${hit && hit.value != null ? hit.value : ""}`;
        }).join(";");
        return require("crypto").createHash("sha1").update(basis).digest("hex").slice(0, 16);
}

function withTimeout(promise, ms) {
        return Promise.race([
                promise,
                new Promise((_, reject) => setTimeout(() => reject(new Error("MongoDB session store timed out")), ms).unref?.())
        ]);
}

async function collection() {
        const uri = mongoUri();
        if (!uri) return null;
        const mongoose = require("mongoose");
        if (mongoose.connection.readyState !== 1) {
                if (!connectPromise) {
                        connectPromise = mongoose.connect(uri, {
                                serverSelectionTimeoutMS: CONNECT_TIMEOUT_MS,
                                connectTimeoutMS: CONNECT_TIMEOUT_MS,
                                maxPoolSize: 2
                        }).catch(err => {
                                connectPromise = null;
                                throw err;
                        });
                }
                await withTimeout(connectPromise, CONNECT_TIMEOUT_MS + 2000);
        }
        return mongoose.connection.db.collection(COLLECTION);
}

// One document per Facebook account. The old single "fbstate" document was
// overwritten by whichever account logged in last, so a second account (the
// owner testing on Termux while Render ran the main account) destroyed the
// rotated session of the first one. The next deploy then presented the stale
// committed copy, Facebook rejected it, and the bot sat offline although a
// perfectly good session had existed minutes earlier.
function docId(cUser) {
        return cUser ? `${DOC_ID}:${cUser}` : DOC_ID;
}

async function load(cUser) {
        try {
                const col = await collection();
                if (!col) return null;
                let doc = await withTimeout(col.findOne({ _id: docId(cUser) }), CONNECT_TIMEOUT_MS);
                if (!doc && cUser) {
                        // Backwards compatibility with the single shared document.
                        // It is accepted ONLY when it really belongs to this
                        // account; handing another account's cookies to the login
                        // would get the real one rejected.
                        const legacy = await withTimeout(col.findOne({ _id: DOC_ID }), CONNECT_TIMEOUT_MS);
                        if (legacy && userIdOf(legacy.state) === cUser) doc = legacy;
                        else if (legacy) {
                                const other = userIdOf(legacy.state) || "unknown";
                                if (other !== cUser) console.warn(`[SESSION_STORE] Ignoring the shared session doc: it belongs to account ${other}, not ${cUser}.`);
                        }
                }
                const state = cleanState(doc && doc.state);
                if (!state.length) return null;
                return { state, savedAt: doc.savedAt || null, sourceStamp: doc.sourceStamp || null };
        }
        catch (err) {
                warnOnce("[SESSION_STORE] Could not read the saved session: " + (err && err.message ? err.message : err));
                return null;
        }
}

async function save(state, sourceStamp) {
        const clean = cleanState(state);
        if (!clean.length) return false;
        try {
                const col = await collection();
                if (!col) return false;
                const cUser = userIdOf(clean);
                await withTimeout(col.updateOne(
                        { _id: docId(cUser) },
                        { $set: { state: clean, cUser, savedAt: new Date(), sourceStamp: sourceStamp || null } },
                        { upsert: true }
                ), CONNECT_TIMEOUT_MS);
                return true;
        }
        catch (err) {
                // Saving is an optimisation; never break the login because of it.
                warnOnce("[SESSION_STORE] Could not save the session: " + (err && err.message ? err.message : err));
                return false;
        }
}

/**
 * Replace a rejected local state with the last session the bot saved.
 * Returns true only when a different state for the SAME account was written.
 * A different c_user is never applied: the bot must not switch accounts.
 */
async function recoverLocal(accountFile, localRaw) {
        let localState = [];
        try { localState = JSON.parse(localRaw || "[]"); } catch (_e) { localState = []; }
        const localId = userIdOf(localState);
        // Read the document for THIS account only. A shared document could
        // belong to a second account and must never be written into account.txt.
        const remote = await load(localId);
        if (!remote) return false;
        const remoteId = userIdOf(remote.state);
        if (localId && remoteId && localId !== remoteId) {
                console.warn("[SESSION_STORE] Saved session belongs to another account; ignoring it.");
                return false;
        }
        if (sameCookies(localState, remote.state)) return false;
        // Deliberately NO mtime guard here. This function runs only after
        // Facebook has just rejected the local state, so the local copy is
        // dead by definition. The old "local file newer than savedAt" guard
        // blocked every restore on Render: a deploy checkout stamps
        // account.txt with the deploy time, which is always newer than the
        // last saved session. Render logs proved it twice on 2026-12-07
        // (16:53:41 and 16:55:26: "Local state is newer than the saved
        // session; keeping the local state") while the bot sat offline
        // retrying the rejected committed copy every 30 minutes. The
        // same-account and different-cookies checks above are the real
        // safety conditions; one restore attempt is then made with a state
        // Facebook itself rotated at the last successful login.
        // NOTE: no xs-stamp comparison here. This runs only AFTER Facebook
        // has just rejected the local state, so the local copy is dead by
        // definition. The stamp heuristic (largest number inside xs) is not
        // a recency measure — a browser-exported xs can carry a farther
        // expiry than the rotated one Facebook issued at login — and it
        // reliably blocked every restore on Render ("Local session is newer
        // than the saved copy") while the bot sat offline. Any different
        // saved state for the same account is worth one try.
        console.warn("[SESSION_STORE] Local state was rejected; restoring the last saved session from MongoDB.");
        void xsStamp;
        fs.writeFileSync(accountFile, JSON.stringify(remote.state, null, 2));
        try { require("./stateBackup").save(remote.state); } catch (_e) { /* backup is best effort */ }
        return true;
}

function gitFileInfo() {
        try {
                const { execFileSync } = require("child_process");
                const ct = execFileSync("git", ["log", "-1", "--format=%ct", "--", "account.txt"], { cwd: ROOT, timeout: 3000, encoding: "utf8" }).trim();
                const headRaw = execFileSync("git", ["show", "HEAD:account.txt"], { cwd: ROOT, timeout: 3000, encoding: "utf8" });
                const commitMs = Number(ct) * 1000;
                return commitMs > 0 ? { commitMs, headRaw } : null;
        }
        catch (_e) {
                return null;
        }
}

/**
 * Should the saved MongoDB session be used BEFORE the first login attempt,
 * instead of presenting the local file and only recovering after Facebook
 * rejects it? Presenting a stale committed xs can get the whole session
 * revoked by Facebook, after which even the good saved copy is dead
 * (observed 2026-12-07: both the committed copy and the 16:38 rotated copy
 * were rejected after deploy logins presented the old xs at 16:53/16:55).
 *
 * Decision: when git is available and the local file is byte-for-byte the
 * committed version (a deploy checkout), the MongoDB copy wins exactly
 * when it was saved after that commit — i.e. it is the rotation Facebook
 * issued for a login that used this very file. A locally edited/pasted
 * file (differs from HEAD) always wins, and a fresh paste committed by the
 * owner after the save also wins. Without git, fall back to the xs stamp.
 */
function shouldPreferRemote(localState, remote) {
        if (!remote || !Array.isArray(remote.state) || !remote.state.length) return false;
        if (sameCookies(localState, remote.state)) return false;
        const localId = userIdOf(localState);
        const remoteId = userIdOf(remote.state);
        if (!localId || !remoteId || localId !== remoteId) return false;
        // Precise path: the saved doc remembers the stamp of the account.txt
        // state present when it was produced. A match means this deploy's
        // file is exactly that state, so the saved copy is its rotation and
        // must be presented instead of the (now stale) file. A mismatch
        // usually means the owner pasted/committed a newer state, which wins.
        const savedAt = remote.savedAt ? new Date(remote.savedAt).getTime() : 0;
        const git = gitFileInfo();
        let headState = null;
        if (git) {
                headState = [];
                try { headState = JSON.parse(git.headRaw || "[]"); } catch (_e) { headState = []; }
        }
        if (remote.sourceStamp) {
                if (remote.sourceStamp === stampKeyOf(localState)) {
                        console.warn("[SESSION_STORE] sourceStamp matches local state; preferRemote=true");
                        return true;
                }
                // A deploy checkout is byte-identical to HEAD. When the saved
                // copy was written after that commit it is the rotation of a
                // state this file had at runtime (dashboard change, earlier
                // paste), so it is still the newest session for this account.
                if (git && savedAt && sameCookies(localState, headState)) {
                        const prefer = savedAt > git.commitMs;
                        console.warn(`[SESSION_STORE] sourceStamp differs; committed checkout is ${prefer ? "older" : "newer"} than the saved session; preferRemote=${prefer}`);
                        return prefer;
                }
                console.warn("[SESSION_STORE] sourceStamp differs from local state; preferRemote=false");
                return false;
        }
        if (git && savedAt) {
                if (sameCookies(localState, headState)) return savedAt > git.commitMs;
                return false;
        }
        return xsStamp(remote.state) > xsStamp(localState);
}

async function loadPreferredLocal(localRaw) {
        let localState = [];
        try { localState = JSON.parse(localRaw || "[]"); } catch (_e) { localState = []; }
        // Only the document for this account's c_user is considered.
        const remote = await load(userIdOf(localState));
        if (!remote) return null;
        return shouldPreferRemote(localState, remote) ? remote : null;
}

module.exports = {
        load,
        save,
        recoverLocal,
        loadPreferredLocal,
        shouldPreferRemote,
        stampKeyOf,
        userIdOf,
        sameCookies,
        mongoUri
};
