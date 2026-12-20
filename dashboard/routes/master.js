"use strict";
// KnightBot master control: commands, groups, database. Admin only.

const express = require("express");
const router = express.Router();
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { spawnSync } = require("child_process");
const cmdControl = require("../../knight/cmdControl");
const dbAdmin = require("../../knight/dbAdmin");
const { verifyMasterLogin } = require("../../knight/masterAuth");
const ringlog = require("../../knight/ringlog");

const CMDS_DIR = path.join(__dirname, "..", "..", "scripts", "cmds");
const BOT_NAME = "ᴋɴꫝɢʜᴛʙᴏᴛ";

function callApi(fn, args, timeoutMs = 15000) {
	return new Promise((resolve) => {
		let settled = false;
		const done = (err, data) => {
			if (settled) return;
			settled = true;
			resolve({ err: err || null, data: data === undefined ? null : data });
		};
		let returned;
		try { returned = fn(...args, (err, data) => done(err, data)); }
		catch (err) { return done(err); }
		if (returned && typeof returned.then === "function")
			returned.then((data) => done(null, data), (err) => done(err));
		setTimeout(() => done(new Error("api timeout")), timeoutMs).unref?.();
	});
}

function ensureCsrf(req) {
	if (!req.session) req.session = {};
	if (!req.session.csrfToken)
		req.session.csrfToken = crypto.randomBytes(24).toString("hex");
	return req.session.csrfToken;
}

function csrfOk(req) {
	const expected = req.session && req.session.csrfToken;
	const given = String((req.body && req.body._csrf) || req.headers["x-csrf-token"] || "");
	if (!expected || !given) return false;
	const a = Buffer.from(String(expected));
	const b = Buffer.from(given);
	return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function isMaster(req, config) {
	if (req.session && req.session.knightMaster) return true;
	const fbid = req.user && req.user.facebookUserID;
	if (!fbid) return false;
	const ids = [...((config && config.adminBot) || []), ...((config && config.developer) || [])].map(String);
	return ids.includes(String(fbid));
}

function roleOf(configRole) {
	if (Number.isInteger(configRole)) return configRole;
	if (configRole && typeof configRole === "object" && !Array.isArray(configRole)) return Number(configRole.onStart) || 0;
	return 0;
}

function listCommandsFromFiles() {
	const out = [];
	let files = [];
	try { files = fs.readdirSync(CMDS_DIR).filter((f) => f.endsWith(".js")); } catch (_) {}
	for (const file of files) {
		try {
			const head = fs.readFileSync(path.join(CMDS_DIR, file), "utf8").slice(0, 8000);
			const nameMatch = head.match(/name:\s*["']([^"']+)["']/);
			if (!nameMatch) continue;
			const roleMatch = head.match(/role:\s*(\d+)/);
			const categoryMatch = head.match(/category:\s*["']([^"']+)["']/);
			const versionMatch = head.match(/version:\s*["']([^"']+)["']/);
			const aliasesMatch = head.match(/aliases:\s*\[([^\]]*)\]/);
			out.push({
				name: nameMatch[1].toLowerCase(),
				file,
				aliases: aliasesMatch ? [...aliasesMatch[1].matchAll(/["']([^"']+)["']/g)].map((m) => m[1]) : [],
				category: categoryMatch ? categoryMatch[1] : "",
				version: versionMatch ? versionMatch[1] : "",
				author: "",
				role: roleMatch ? Number(roleMatch[1]) : 0,
				desc: ""
			});
		} catch (_) {}
	}
	return out;
}

function listCommands() {
	const reg = global.KnightBot && global.KnightBot.commands;
	const byName = new Map();
	if (reg && typeof reg.entries === "function" && reg.size > 0) {
		for (const [key, cmd] of reg.entries()) {
			if (!cmd || !cmd.config) continue;
			const name = String(cmd.config.name || key).toLowerCase();
			if (byName.has(name)) continue;
			const desc = typeof cmd.config.shortDescription === "string" ? cmd.config.shortDescription
				: (cmd.config.shortDescription && cmd.config.shortDescription.en) || cmd.config.description?.en || "";
			byName.set(name, {
				name,
				file: cmd.location ? path.basename(cmd.location) : "",
				aliases: cmd.config.aliases || [],
				category: String(cmd.config.category || ""),
				version: String(cmd.config.version || ""),
				author: String(cmd.config.author || ""),
				role: roleOf(cmd.config.role),
				desc: String(desc || "")
			});
		}
	}
	if (!byName.size)
		for (const c of listCommandsFromFiles()) byName.set(c.name, c);
	return [...byName.values()]
		.sort((a, b) => a.name.localeCompare(b.name))
		.map((c) => {
			const override = cmdControl.getRoleOverride(c.name);
			return { ...c, locked: cmdControl.isLocked(c.name), roleOverride: override, effectiveRole: override !== null ? override : c.role };
		});
}

function safeCommandFile(name) {
	if (!/^[a-z0-9_-]{1,64}$/i.test(String(name || ""))) return null;
	const resolved = path.resolve(CMDS_DIR, String(name).toLowerCase() + ".js");
	if (!resolved.startsWith(path.resolve(CMDS_DIR) + path.sep)) return null;
	return resolved;
}

module.exports = function ({ isAuthenticated, isAdmin, createLimiter, config, threadsData, usersData, api }) {
	const masterLimiter = createLimiter ? createLimiter(60 * 1000, 30) : ((req, res, next) => next());
	const loginLimiter = createLimiter ? createLimiter(15 * 60 * 1000, 10) : ((req, res, next) => next());

	function guardPage(req, res, next) {
		res.setHeader("X-Robots-Tag", "noindex, nofollow");
		res.setHeader("Cache-Control", "no-store");
		if (isMaster(req, config)) return next();
		return res.redirect("/master/login");
	}

	function guardPost(req, res, next) {
		res.setHeader("X-Robots-Tag", "noindex, nofollow");
		res.setHeader("Cache-Control", "no-store");
		if (!isMaster(req, config))
			return res.status(401).json({ status: "error", message: "Master login required." });
		if (!csrfOk(req))
			return res.status(403).json({ status: "error", message: "Invalid CSRF token." });
		return next();
	}

	function redirectMsg(res, params) {
		const qs = new URLSearchParams(params).toString();
		return res.redirect("/master" + (qs ? "?" + qs : ""));
	}

	router
		.get("/login", (req, res) => {
			if (isMaster(req, config)) return res.redirect("/master");
			res.setHeader("X-Robots-Tag", "noindex, nofollow");
			res.setHeader("Cache-Control", "no-store");
			return res.render("master-login", { err: req.query.err || "", csrfToken: ensureCsrf(req) });
		})
		.post("/login", loginLimiter, (req, res) => {
			if (!csrfOk(req)) return res.status(403).send("Invalid CSRF token.");
			if (!verifyMasterLogin(req.body.username, req.body.password))
				return res.status(401).render("master-login", { err: "Invalid username or password.", csrfToken: ensureCsrf(req) });
			req.session.knightMaster = { user: "knightbot", at: Date.now() };
			ringlog.record("warn", "master", "Master login from " + (req.ip || "unknown"));
			return res.redirect("/master");
		})
		.get("/logout", (req, res) => {
			if (req.session) delete req.session.knightMaster;
			return res.redirect("/master/login");
		})
		.get("/", guardPage, async (req, res) => {
			const commands = listCommands();
			let groups = [];
			try {
				const all = await threadsData.getAll();
				groups = (all || []).filter((t) => t && t.threadID).map((t) => ({
					threadID: String(t.threadID),
					name: t.threadName || t.name || "Unnamed group",
					members: Array.isArray(t.members) ? t.members.filter((m) => m.inGroup !== false).length : 0,
					admins: Array.isArray(t.adminIDs) ? t.adminIDs.length : 0,
					approval: !!t.approvalMode
				}));
			} catch (_) {}

			let pending = [];
			let pendingNote = "";
			if (api && typeof api.getThreadList === "function") {
				try {
					const { err, data } = await callApi(api.getThreadList.bind(api), [100, null, ["PENDING"]]);
					if (err) pendingNote = "Could not load pending list from Facebook right now.";
					else pending = (Array.isArray(data) ? data : []).map((t) => ({ threadID: String(t.threadID), name: t.name || "Unnamed group" }));
				} catch (_) { pendingNote = "Could not load pending list from Facebook right now."; }
			} else {
				pendingNote = "Bot API is not connected in this session.";
			}

			let dbStatus = null;
			try { dbStatus = await dbAdmin.getDbStatus(); } catch (_) {}

			let suspended = [];
			try {
				const now = Date.now();
				const allUsers = await usersData.getAll();
				suspended = (allUsers || [])
					.filter((u) => u && Number(u?.data?.emojiGuard?.suspendedUntil || 0) > now)
					.map((u) => {
						const until = Number(u.data.emojiGuard.suspendedUntil);
						return {
							userID: String(u.userID),
							name: u.name || String(u.userID),
							reason: u.data.emojiGuard.reason || "suspended",
							until: new Date(until).toISOString(),
							minutesLeft: Math.ceil((until - now) / 60000)
						};
					});
			} catch (_) {}

			return res.render("master", {
				commands,
				groups,
				pending,
				pendingNote,
				dbStatus,
				suspended,
				stats: {
					commands: commands.length,
					groups: groups.length,
					pending: pending.length,
					approval: groups.filter((g) => g.approval).length,
					locked: commands.filter((c) => c.locked).length
				},
				csrfToken: ensureCsrf(req),
				msg: req.query.msg || "",
				err: req.query.err || ""
			});
		})
		.post("/cmd/lock", guardPost, masterLimiter, (req, res) => {
			const name = String(req.body.name || "").toLowerCase();
			const on = req.body.locked === "1";
			cmdControl.lock(name, on);
			ringlog.record("warn", "master", `Command ${name} ${on ? "locked" : "unlocked"}`);
			return redirectMsg(res, { msg: `Command "${name}" ${on ? "locked" : "unlocked"}.` });
		})
		.post("/cmd/role", guardPost, masterLimiter, (req, res) => {
			const name = String(req.body.name || "").toLowerCase();
			const role = Number(req.body.role);
			if (!Number.isInteger(role) || role < 0 || role > 4)
				return redirectMsg(res, { err: "Role must be 0 to 4." });
			cmdControl.setRole(name, role);
			ringlog.record("warn", "master", `Command ${name} role set to ${role}`);
			return redirectMsg(res, { msg: `Command "${name}" role set to ${role}.` });
		})
		.post("/cmd/delete", guardPost, masterLimiter, (req, res) => {
			const name = String(req.body.name || "").toLowerCase();
			if (String(req.body.confirm || "") !== name)
				return redirectMsg(res, { err: "Type the command name exactly to delete it." });
			const cmdInfo = listCommands().find((c) => c.name === name);
			const file = safeCommandFile(String((cmdInfo && cmdInfo.file || name + ".js").replace(/\.js$/, "")));
			if (!file || !fs.existsSync(file))
				return redirectMsg(res, { err: `Command file for "${name}" not found.` });
			try { fs.unlinkSync(file); } catch (err) { return redirectMsg(res, { err: "Delete failed: " + err.message }); }
			const reg = global.KnightBot;
			if (reg && reg.commands) {
				reg.commands.delete(name);
				for (const [alias, target] of [...reg.aliases.entries()])
					if (String(target).toLowerCase() === name) reg.aliases.delete(alias);
				for (const key of ["onChat", "onEvent", "onFirstChat", "onAnyEvent"])
					if (Array.isArray(reg[key])) reg[key] = reg[key].filter((item) => item !== name && !(item && typeof item === "object" && item.commandName === name));
			}
			ringlog.record("warn", "master", `Command ${name} deleted`);
			return redirectMsg(res, { msg: `Command "${name}" deleted.` });
		})
		.post("/cmd/add", guardPost, masterLimiter, (req, res) => {
			const name = String(req.body.name || "").toLowerCase().trim();
			const code = String(req.body.code || "");
			if (!/^[a-z0-9_-]{1,64}$/.test(name))
				return redirectMsg(res, { err: "Invalid command name. Use letters, numbers, - or _ (max 64)." });
			if (code.length < 30 || code.length > 100000)
				return redirectMsg(res, { err: "Code length must be 30 to 100,000 characters." });
			if (!/config\s*:/.test(code))
				return redirectMsg(res, { err: "Code must contain a config object." });
			const nameRe = new RegExp(`name:\\s*["']${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}["']`, "i");
			if (!nameRe.test(code))
				return redirectMsg(res, { err: `Code config.name must be "${name}".` });
			const target = safeCommandFile(name);
			if (!target || fs.existsSync(target))
				return redirectMsg(res, { err: `Command "${name}" already exists.` });

			const tmp = path.join(CMDS_DIR, `.tmp-${name}-${crypto.randomBytes(4).toString("hex")}.js`);
			try {
				fs.writeFileSync(tmp, code, "utf8");
				const check = spawnSync(process.execPath, ["--check", tmp], { encoding: "utf8", timeout: 15000 });
				if (check.status !== 0) {
					try { fs.unlinkSync(tmp); } catch (_) {}
					return redirectMsg(res, { err: "Syntax error, command not saved: " + String(check.stderr || "unknown").slice(0, 300) });
				}
				fs.renameSync(tmp, target);
			} catch (err) {
				try { if (fs.existsSync(tmp)) fs.unlinkSync(tmp); } catch (_) {}
				return redirectMsg(res, { err: "Save failed: " + err.message });
			}

			let loadedMsg = "saved — restart the bot to load it";
			try {
				delete require.cache[require.resolve(target)];
				const mod = require(target);
				if (!mod || !mod.config || String(mod.config.name).toLowerCase() !== name || typeof mod.onStart !== "function")
					throw new Error("invalid command module");
				const reg = global.KnightBot;
				if (reg && reg.commands && !reg.commands.has(name)) {
					reg.commands.set(name, mod);
					for (const alias of mod.config.aliases || [])
						if (!reg.aliases.has(alias)) reg.aliases.set(alias, name);
					if (typeof mod.onChat === "function" && Array.isArray(reg.onChat)) reg.onChat.push(name);
					if (typeof mod.onEvent === "function" && Array.isArray(reg.onEvent)) reg.onEvent.push(name);
					loadedMsg = "added and loaded";
				}
			} catch (_) {}
			ringlog.record("warn", "master", `Command ${name} added (${loadedMsg})`);
			return redirectMsg(res, { msg: `Command "${name}" ${loadedMsg}.` });
		})
		.post("/group/leave", guardPost, masterLimiter, async (req, res) => {
			const threadID = String(req.body.threadID || "");
			if (!/^\d+$/.test(threadID) || String(req.body.confirm || "") !== threadID)
				return redirectMsg(res, { err: "Type the group ID exactly to leave it." });
			if (!api || typeof api.removeUserFromGroup !== "function" || typeof api.getCurrentUserID !== "function")
				return redirectMsg(res, { err: "Bot API is not connected in this session." });
			const botID = String(api.getCurrentUserID());
			const { err } = await callApi(api.removeUserFromGroup.bind(api), [botID, threadID]);
			if (err) return redirectMsg(res, { err: "Leave failed: " + (err.message || err) });
			ringlog.record("warn", "master", `Bot left group ${threadID}`);
			return redirectMsg(res, { msg: `Bot left group ${threadID}.` });
		})
		.post("/db/balance/set", guardPost, masterLimiter, async (req, res) => {
			const uid = String(req.body.uid || "").trim();
			const amount = Number(req.body.amount);
			if (!/^\d+$/.test(uid)) return redirectMsg(res, { err: "Invalid user ID." });
			if (!Number.isInteger(amount) || amount < 0 || amount > 1e12) return redirectMsg(res, { err: "Amount must be 0 to 1,000,000,000,000." });
			try {
				const ok = await dbAdmin.setUserBalance(usersData, uid, amount);
				if (!ok) return redirectMsg(res, { err: `User ${uid} not found.` });
			} catch (err) { return redirectMsg(res, { err: "Set balance failed: " + err.message }); }
			ringlog.record("warn", "master", `Balance set for ${uid} to ${amount}`);
			return redirectMsg(res, { msg: `Balance of ${uid} set to $${amount.toLocaleString()}.` });
		})
		.post("/db/balance/add", guardPost, masterLimiter, async (req, res) => {
			const uid = String(req.body.uid || "").trim();
			const delta = Number(req.body.amount);
			if (!/^\d+$/.test(uid)) return redirectMsg(res, { err: "Invalid user ID." });
			if (!Number.isInteger(delta) || delta === 0 || Math.abs(delta) > 1e12) return redirectMsg(res, { err: "Amount must be a non-zero whole number." });
			try {
				const bal = await dbAdmin.addUserBalance(usersData, uid, delta);
				if (bal === null) return redirectMsg(res, { err: `User ${uid} not found.` });
				return redirectMsg(res, { msg: `User ${uid} balance is now $${Number(bal).toLocaleString()}.` });
			} catch (err) { return redirectMsg(res, { err: "Balance update failed: " + err.message }); }
		})
		.post("/db/balance/set-all", guardPost, masterLimiter, async (req, res) => {
			const amount = Number(req.body.amount);
			if (String(req.body.confirm || "") !== "SETALL") return redirectMsg(res, { err: "Type SETALL to confirm." });
			if (!Number.isInteger(amount) || amount < 0 || amount > 1e12) return redirectMsg(res, { err: "Amount must be 0 to 1,000,000,000,000." });
			try {
				const result = await dbAdmin.setAllBalances(usersData, amount);
				ringlog.record("warn", "master", `Set all balances to ${amount} (${result.total} users)`);
				return redirectMsg(res, { msg: `Set ${result.total} user balances to $${amount.toLocaleString()}${result.skipped ? `, skipped ${result.skipped}` : ""}.` });
			} catch (err) { return redirectMsg(res, { err: "Set all balances failed: " + err.message }); }
		})
		.post("/db/unban", guardPost, masterLimiter, async (req, res) => {
			const uid = String(req.body.uid || "").trim();
			if (!/^\d+$/.test(uid)) return redirectMsg(res, { err: "Invalid user ID." });
			try {
				await usersData.set(uid, { suspendedUntil: 0 }, "data.emojiGuard");
				try { if (typeof global.knightUnban === "function") await global.knightUnban(uid); } catch (_) {}
			} catch (err) { return redirectMsg(res, { err: "Unban failed: " + err.message }); }
			ringlog.record("warn", "master", `User ${uid} unbanned`);
			return redirectMsg(res, { msg: `User ${uid} unbanned. They can use the bot again.` });
		})
		.post("/db/clear", guardPost, masterLimiter, async (req, res) => {
			if (String(req.body.confirm || "") !== "CLEARALL") return redirectMsg(res, { err: "Type CLEARALL to confirm." });
			try {
				const result = await dbAdmin.clearFullDatabase();
				ringlog.record("warn", "master", `Full database cleared (${result.databaseType}) backup=${result.backup || "failed"}`);
				return redirectMsg(res, { msg: `Database cleared (${result.databaseType}). Backup: ${result.backup || result.backupError || "none"}.` });
			} catch (err) { return redirectMsg(res, { err: "Clear database failed: " + err.message }); }
		});

	return router;
};
