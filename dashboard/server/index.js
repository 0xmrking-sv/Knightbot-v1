"use strict";

// KnightBot V1 dashboard server

const express = require("express");
const app = express();
const fileUpload = require("express-fileupload");
const rateLimit = require("express-rate-limit");
const fs = require("fs-extra");
const session = require("express-session");
const eta = require("eta");
const bodyParser = require("body-parser");
const { google } = require("googleapis");
const nodemailer = require("nodemailer");
const cookieParser = require("cookie-parser");
const flash = require("connect-flash");
const Passport = require("passport");
const bcrypt = require("bcryptjs");
const axios = require("axios");
const mimeDB = require("mime-db");
const http = require("http");
const path = require("path");
const dashboardConfigModule = require("./config");
const dashboardSecurity = require("./security");
const dashboardStatic = require("./static");
const ACCOUNT_FILE = path.join(__dirname, "..", "..", "account.txt");
const server = http.createServer(app);

const imageExt = ["png", "gif", "webp", "jpeg", "jpg"];
const videoExt = ["webm", "mkv", "flv", "vob", "ogv", "ogg", "rrc", "gifv",
        "mng", "mov", "avi", "qt", "wmv", "yuv", "rm", "asf", "amv", "mp4",
        "m4p", "m4v", "mpg", "mp2", "mpeg", "mpe", "mpv", "m4v", "svi", "3gp",
        "3g2", "mxf", "roq", "nsv", "flv", "f4v", "f4p", "f4a", "f4b", "mod"
];
const audioExt = ["3gp", "aa", "aac", "aax", "act", "aiff", "alac", "amr",
        "ape", "au", "awb", "dss", "dvf", "flac", "gsm", "iklax", "ivs",
        "m4a", "m4b", "m4p", "mmf", "mp3", "mpc", "msv", "nmf",
        "ogg", "oga", "mogg", "opus", "ra", "rm", "raw", "rf64", "sln", "tta",
        "voc", "vox", "wav", "wma", "wv", "webm", "8svx", "cd"
];


async function startDashboard(api) {
        if (!api)
                await require("../connectDB.js")();

        const { utils, utils: { drive } } = global;
        const { config } = global.KnightBot;
        const { expireVerifyCode } = config.dashBoard;
        const { gmailAccount, gRecaptcha } = config.credentials;

        const getText = global.utils.getText;

        const {
                email,
                clientId,
                clientSecret,
                refreshToken
        } = gmailAccount;

        const OAuth2 = google.auth.OAuth2;
        const hasGoogleAuth = Boolean(email && clientId && clientSecret && refreshToken);
        let accessToken = null;

        if (hasGoogleAuth) {
                try {
                        const OAuth2_client = new OAuth2(clientId, clientSecret);
                        OAuth2_client.setCredentials({ refresh_token: refreshToken });
                        const token = await OAuth2_client.getAccessToken();
                        accessToken = typeof token === "string" ? token : (token && token.token);
                }
                catch (err) {
                        console.warn("[DASHBOARD] Google OAuth refresh failed; continuing without mail:", err && err.message ? err.message : err);
                }
        }

        // Dashboard must still open on Render/local hosts without valid Google credentials.
        // A JSON transport keeps sendMail() from crashing; registration/reset mail is skipped.
        const transporter = (hasGoogleAuth && accessToken)
                ? nodemailer.createTransport({
                        host: "smtp.gmail.com",
                        service: "Gmail",
                        auth: {
                                type: "OAuth2",
                                user: email,
                                clientId,
                                clientSecret,
                                refreshToken,
                                accessToken
                        }
                })
                : nodemailer.createTransport({ jsonTransport: true });


        const {
                threadModel,
                userModel,
                dashBoardModel,
                threadsData,
                usersData,
                dashBoardData
        } = global.db;


        // const verifyCodes = {
        //     fbid: [],
        //     register: [],
        //     forgetPass: []
        // };

        eta.configure({
                useWith: true
        });

        app.set("views", `${__dirname}/../views`);
        app.engine("eta", eta.renderFile);
        app.set("view engine", "eta");

	const dashCfg = dashboardConfigModule.resolveDashboardConfig(config);
	dashboardSecurity.applySecurityHeaders(app, dashCfg);

        app.use(bodyParser.json());
        app.use(bodyParser.urlencoded({ extended: true }));
        app.use(cookieParser());
        app.use(session({
                secret: process.env.KNIGHTBOT_DASHBOARD_SECRET || randomStringApikey(32),
                resave: false,
                saveUninitialized: false,
                cookie: {
                        secure: dashCfg.secureCookie,
					sameSite: "lax",
                        httpOnly: true,
                        maxAge: 1000 * 60 * 60 * 24 * 7 // 7 days
                }
        }));


        // public folder 
        app.use("/css", express.static(`${__dirname}/../css`, dashboardStatic.staticOptions("css")));
        app.use("/js", express.static(`${__dirname}/../js`, dashboardStatic.staticOptions("js")));
        app.use("/images", express.static(`${__dirname}/../images`, dashboardStatic.staticOptions("images")));
        app.use("/media", express.static(`${__dirname}/../media`, dashboardStatic.staticOptions("media")));

        require("../passport-config.js")(Passport, dashBoardData, bcrypt);
        app.use(Passport.initialize());
        app.use(Passport.session());
        app.use(fileUpload());

        app.use(flash());
        app.use(function (req, res, next) {
                res.locals.gRecaptcha_siteKey = gRecaptcha.siteKey;
                res.locals.__dirname = path.join(__dirname, "..");
                res.locals.success = req.flash("success") || [];
                res.locals.errors = req.flash("errors") || [];
                res.locals.warnings = req.flash("warnings") || [];
                res.locals.user = req.user || null;
                next();
        });

        const generateEmailVerificationCode = require("../scripts/generate-Email-Verification.js");

        // ————————————————— MIDDLEWARE ————————————————— //
        const createLimiter = (ms, max) => rateLimit({
                windowMs: ms, // 5 minutes
                max,
                handler: (req, res) => {
                        res.status(429).send({
                                status: "error",
                                message: getText("app", "tooManyRequests")
                        });
                }
        });

        const middleWare = require("../middleware/index.js")(checkAuthConfigDashboardOfThread);

        // ————————————————————————————————————————————— //

        async function checkAuthConfigDashboardOfThread(threadData, userID) {
                if (!isNaN(threadData))
                        threadData = await threadsData.get(threadData);
                return threadData.adminIDs?.includes(userID) || threadData.members?.some(m => m.userID == userID && m.permissionConfigDashboard == true) || false;
        }

        const isVideoFile = (mimeType) => videoExt.includes(mimeDB[mimeType]?.extensions?.[0]);

        async function isVerifyRecaptcha(responseCaptcha) {
                const secret = gRecaptcha.secretKey;
                const verifyUrl = `https://www.google.com/recaptcha/api/siteverify?secret=${secret}&response=${responseCaptcha}`;
                const verify = await axios.get(verifyUrl);
                return verify.data.success;
        }


        // ROUTES & MIDDLWARE
        const {
                unAuthenticated,
                isWaitVerifyAccount,
                isAuthenticated,
                isAdmin,
                isVeryfiUserIDFacebook,
                checkHasAndInThread,
                middlewareCheckAuthConfigDashboardOfThread
        } = middleWare;

        const paramsForRoutes = {
                unAuthenticated, isWaitVerifyAccount, isAdmin, isAuthenticated,
                isVeryfiUserIDFacebook, checkHasAndInThread, middlewareCheckAuthConfigDashboardOfThread,

                isVerifyRecaptcha, validateEmail, randomNumberApikey, transporter,
                generateEmailVerificationCode, dashBoardData, expireVerifyCode, Passport, isVideoFile,

                threadsData, api, createLimiter, config, checkAuthConfigDashboardOfThread,
                imageExt, videoExt, audioExt, convertSize, drive, usersData
        };

        const registerRoute = require("../routes/register.js")(paramsForRoutes);
        const loginRoute = require("../routes/login.js")(paramsForRoutes);
        const forgotPasswordRoute = require("../routes/forgotPassword.js")(paramsForRoutes);
        const changePasswordRoute = require("../routes/changePassword.js")(paramsForRoutes);
        const dashBoardRoute = require("../routes/dashBoard.js")(paramsForRoutes);
        const verifyFbidRoute = require("../routes/verifyfbid.js")(paramsForRoutes);
        const apiRouter = require("../routes/api.js")(paramsForRoutes);

        function formatUptime(totalSec) {
	let sec = Math.max(0, Math.floor(Number(totalSec) || 0));
	const d = Math.floor(sec / 86400); sec %= 86400;
	const h = Math.floor(sec / 3600); sec %= 3600;
	const m = Math.floor(sec / 60); const s = sec % 60;
	const parts = [];
	if (d) parts.push(d + "d");
	if (h || d) parts.push(h + "h");
	if (m || h || d) parts.push(m + "m");
	parts.push(s + "s");
	return parts.join(" ");
}

function countJsonData(file) {
	try {
		const arr = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "database", "data", file), "utf8"));
		return Array.isArray(arr) ? arr.length : 0;
	} catch (_) { return 0; }
}

async function gatherHomeStats() {
                let totalThread = 0;
                let totalUser = 0;
                try {
                        totalThread = (await global.db.threadsData.getAll()).length;
                } catch (_) {}
                try {
                        totalUser = (await global.db.usersData.getAll()).length;
                } catch (_) {}
                if (!totalThread) totalThread = countJsonData("threadsData.json");
                if (!totalUser) totalUser = countJsonData("usersData.json");
                return {
                        online: Boolean(global.botID),
                        uptime: Math.floor(process.uptime()),
                        memoryMB: (process.memoryUsage().rss / 1024 / 1024).toFixed(2),
                        totalThread,
                        totalUser,
                        node: process.version
                };
        }

        app.get(["/", "/home"], async (req, res) => {
                const stats = await gatherHomeStats();
                res.render("home", { ...stats, uptimeText: formatUptime(stats.uptime) });
        });

        app.get("/api/status", async (req, res) => {
                res.json(await gatherHomeStats());
        });

	app.get("/api/healthz", require("./health").createHealthHandler({ platform: dashCfg.platform }));

        app.get("/stats", async (req, res) => {
                let fcaVersion;
                try {
                        fcaVersion = require("../../fb-chat-api/package.json").version;
                }
                catch (e) {
                        fcaVersion = "unknown";
                }

                const totalThread = (await threadsData.getAll()).filter(t => t.threadID.toString().length > 15).length;
                const totalUser = (await usersData.getAll()).length;
                const prefix = config.prefix;
                const uptime = utils.convertTime(process.uptime() * 1000);

                res.render("stats", {
                        fcaVersion,
                        totalThread,
                        totalUser,
                        prefix,
                        uptime,
                        uptimeSecond: process.uptime()
                });
        });

        app.get("/profile", isAuthenticated, async (req, res) => {
                res.render("profile", {
                        userData: await usersData.get(req.user.facebookUserID) || {}
                });
        });

        app.get("/donate", (req, res) => res.render("donate"));

	app.get("/knight3d", (req, res) => res.render("knight3d"));

        app.get("/logout", (req, res, next) => {
                req.logout(function (err) {
                        if (err)
                                return next(err);
                        res.redirect("/");
                });
        });

        app.post("/changefbstate", isAuthenticated, isVeryfiUserIDFacebook, (req, res) => {
                if (!global.KnightBot.config.adminBot.includes(req.user.facebookUserID))
                        return res.send({
                                status: "error",
                                message: getText("app", "notPermissionChangeFbstate")
                        });
                const { fbstate } = req.body;
                if (!fbstate)
                        return res.send({
                                status: "error",
                                message: getText("app", "notFoundFbstate")
                        });

                // A malformed paste used to be written as-is and the process
                // restarted on it, so one bad copy kept the bot offline until
                // someone fixed account.txt by hand. Validate before writing.
                let parsed;
                try {
                        parsed = JSON.parse(typeof fbstate === "string" ? fbstate : JSON.stringify(fbstate));
                }
                catch (_e) {
                        return res.send({
                                status: "error",
                                message: "Invalid JSON. Paste the full Facebook cookie array (it must start with [ and end with ])."
                        });
                }
                const cookieState = Array.isArray(parsed) ? parsed.filter(item => item && item.key && item.value !== undefined) : [];
                const hasCookie = key => cookieState.some(item => item.key === key && String(item.value).trim());
                if (!hasCookie("c_user") || !hasCookie("xs")) {
                        return res.send({
                                status: "error",
                                message: "The cookie state must contain c_user and xs. Copy it again from the browser extension."
                        });
                }

                fs.writeFileSync(ACCOUNT_FILE, JSON.stringify(cookieState, null, 2));
                res.send({
                        status: "success",
                        message: getText("app", "changedFbstateSuccess")
                });

                res.on("finish", () => {
                        process.exit(2);
                });
        });
        app.get("/uptime", global.responseUptimeCurrent || ((_req, res) => res.json({ status: "ok", uptime: process.uptime() })));

        app.get("/changefbstate", isAuthenticated, isVeryfiUserIDFacebook, isAdmin, (req, res) => {
                res.render("changeFbstate", {
                        currentFbstate: fs.existsSync(ACCOUNT_FILE) ? fs.readFileSync(ACCOUNT_FILE, "utf8") : ""
                });
        });

        app.use("/register", registerRoute);
        app.use("/login", loginRoute);
        app.use("/forgot-password", forgotPasswordRoute);
        app.use("/change-password", changePasswordRoute);
        app.use("/dashboard", dashBoardRoute);
        app.use("/verifyfbid", verifyFbidRoute);
        app.use("/api", apiRouter);
	app.use("/master", require("../routes/master.js")(paramsForRoutes));

        app.post("/api/db/backup", isAuthenticated, isAdmin, require("./health").createDbBackupHandler());

	app.get("*", (req, res) => {
                res.status(404).render("404");
        });

        // catch global error        
        app.use((err, req, res, next) => {
		if (res.headersSent) return next(err);
		console.error("[DASHBOARD] request error:", err && err.message ? err.message : err);
		if (req.path && req.path.startsWith("/api/"))
			return res.status(500).json({ status: "error", message: "Internal server error" });
		return res.status(500).send(getText("app", "serverError"));
	});

        const PORT = dashCfg.port;
	const dashBoardUrl = dashboardConfigModule.detectPublicUrl(dashCfg);
	await server.listen(PORT, dashCfg.host);
        utils.log.info("DASHBOARD", `Dashboard is running: ${dashBoardUrl}`);
        // Render free tier spins the instance down after ~15 min without an
        // HTTP hit (outbound MQTT does not count), which looks like the bot
        // logging out. Ping our own dashboard locally every 4 minutes on
        // Render so the instance stays awake; an external ping (e.g.
        // UptimeRobot hitting the public URL) is still the reliable option.
        if (dashCfg.platform === "render") {
                const http = require("http");
                const selfPing = setInterval(() => {
                        try {
                                const req = http.get({ host: "127.0.0.1", port: PORT, path: "/", timeout: 10000 }, (res) => { res.resume(); });
                                req.on("error", () => {});
                        } catch (_e) { /* best effort */ }
                }, 4 * 60 * 1000);
                if (typeof selfPing.unref === "function") selfPing.unref();
        }
        if (config.serverUptime.socket.enable == true)
                require("../../bot/login/socketIO.js")(server);
}

function randomStringApikey(max) {
        let text = "";
        const possible = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
        for (let i = 0; i < max; i++)
                text += possible.charAt(Math.floor(Math.random() * possible.length));
        return text;
}

function randomNumberApikey(maxLength) {
        let text = "";
        const possible = "0123456789";
        for (let i = 0; i < maxLength; i++)
                text += possible.charAt(Math.floor(Math.random() * possible.length));
        return text;
}

function validateEmail(email) {
        const re = /^(([^<>()\[\]\\.,;:\s@\"]+(\.[^<>()[\]\\.,;:\s@\"]+)*)|(\".+\"))@((\[[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\])|(([a-zA-Z\-0-9]+\.)+[a-zA-Z]{2,}))$/;
        return re.test(email);
}

function convertSize(byte) {
        return byte > 1024 ? byte > 1024 * 1024 ? (byte / 1024 / 1024).toFixed(2) + " MB" : (byte / 1024).toFixed(2) + " KB" : byte + " Byte";
                  }

module.exports = { startDashboard };
