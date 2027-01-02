// set bash title
process.stdout.write("\x1b]2;ᴋɴꫝɢʜᴛʙᴏᴛ V1 - ᴋɴꫝɢʜᴛʙᴏᴛᴍᴀᴅᴇ ʙʏ 0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ\x1b\x5c");
require("../../knight/license").assertKnightBotLicense();
const defaultRequire = require;

function decode(text) {
	text = Buffer.from(text, 'hex').toString('utf-8');
	text = Buffer.from(text, 'hex').toString('utf-8');
	text = Buffer.from(text, 'base64').toString('utf-8');
	return text;
}

const gradient = defaultRequire("gradient-string");
const axios = defaultRequire("axios");
const path = defaultRequire("path");
const readline = defaultRequire("readline");
const fs = defaultRequire("fs-extra");
const toptp = defaultRequire("totp-generator");
const login = defaultRequire(`${process.cwd()}/fb-chat-api`);
const qr = new (defaultRequire("qrcode-reader"));
// Native canvas is optional at boot: on Android shared storage (/storage/...
// Documents copies) dlopen is blocked (ERR_DLOPEN_FAILED) and a top-level
// require would crash-loop the whole bot. Only QR 2FA decoding needs it.
let Canvas = null;
try { Canvas = defaultRequire("canvas"); } catch (_e) { /* unavailable on this host */ }
const https = defaultRequire("https");

async function getName(userID) {
	try {
		const user = await axios.post(`https://www.facebook.com/api/graphql/?q=${`node(${userID}){name}`}`);
		return user.data[userID].name;
	}
	catch (error) {
		return null;
	}
}


function compareVersion(version1, version2) {
	const v1 = version1.split(".");
	const v2 = version2.split(".");
	for (let i = 0; i < 3; i++) {
		if (parseInt(v1[i]) > parseInt(v2[i]))
			return 1; // version1 > version2
		if (parseInt(v1[i]) < parseInt(v2[i]))
			return -1; // version1 < version2
	}
	return 0; // version1 = version2
}

const { writeFileSync, readFileSync, existsSync, watch } = require("fs-extra");
const handlerWhenListenHasError = require("./handlerWhenListenHasError.js");
const blockGuard = require("./blockGuard.js");
const remoteState = require("./remoteState.js");
const stateBackup = require("./stateBackup.js");
const checkLiveCookie = require("./checkLiveCookie.js");
const { callbackListenTime, storage5Message } = global.KnightBot;
const isDuplicateMessage = require("./messageDedupe.js").createMessageDedupe(storage5Message, { size: 50 });
const { log, logColor, getPrefix, createOraDots, jsonStringifyColor, getText, convertTime, colors, randomString } = global.utils;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
// Use .dev variant in development only when present.
function devRequire(name) {
	const dev = name.replace(/\.js$/, ".dev.js");
	return require(process.env.NODE_ENV === 'development' && existsSync(path.join(__dirname, dev)) ? dev : name);
}

const currentVersion = require(`${process.cwd()}/package.json`).version;

function centerText(text, length) {
	const width = process.stdout.columns;
	const leftPadding = Math.floor((width - (length || text.length)) / 2);
	const rightPadding = width - leftPadding - (length || text.length);
	// Build the padded string using the calculated padding values
	const paddedString = ' '.repeat(leftPadding > 0 ? leftPadding : 0) + text + ' '.repeat(rightPadding > 0 ? rightPadding : 0);
	// Print the padded string to the terminal
	console.log(paddedString);
}

// logo
const titles = [
	[
		"█  █ █  █ ███  ███  █  █ █████ ███   ███  █████",
		"█ █  ██ █  █  █     █  █   █   █  █ █   █   █",
		"██   █ ██  █  █  ██ ████   █   ███  █   █   █",
		"█ █  █  █  █  █   █ █  █   █   █  █ █   █   █",
		"█  █ █  █ ███  ███  █  █   █   ███   ███    █"
	],
	[
		"ᴋɴꫝɢʜᴛʙᴏᴛ V1"
	],
	[
		"KNIGHTBOT @" + currentVersion
	],
	[
		"KNIGHTBOT"
	]
];
const maxWidth = process.stdout.columns;
const title = maxWidth > 58 ?
	titles[0] :
	maxWidth > 36 ?
		titles[1] :
		maxWidth > 26 ?
			titles[2] :
			titles[3];

console.log(gradient("#f5af19", "#f12711")(createLine(null, true)));
console.log();
for (const text of title) {
	const textColor = gradient("#FA8BFF", "#2BD2FF", "#2BFF88")(text);
	centerText(textColor, text.length);
}
let subTitle = `ᴋɴꫝɢʜᴛʙᴏᴛ V1@${currentVersion} - A simple Bot chat messenger use personal account`;
const subTitleArray = [];
if (subTitle.length > maxWidth) {
	while (subTitle.length > maxWidth) {
		let lastSpace = subTitle.slice(0, maxWidth).lastIndexOf(' ');
		lastSpace = lastSpace == -1 ? maxWidth : lastSpace;
		subTitleArray.push(subTitle.slice(0, lastSpace).trim());
		subTitle = subTitle.slice(lastSpace).trim();
	}
	subTitle ? subTitleArray.push(subTitle) : '';
}
else {
	subTitleArray.push(subTitle);
}
const author = ("ᴋɴꫝɢʜᴛʙᴏᴛᴍᴀᴅᴇ ʙʏ 0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ");
const srcUrl = ("ᴋɴꫝɢʜᴛʙᴏᴛ V1 source: https://github.com/0xmrking-sv/-");
const fakeRelease = ("ALL VERSIONS NOT RELEASED HERE ARE FAKE");
for (const t of subTitleArray) {
	const textColor2 = gradient("#9F98E8", "#AFF6CF")(t);
	centerText(textColor2, t.length);
}
centerText(gradient("#9F98E8", "#AFF6CF")(author), author.length);
centerText(gradient("#9F98E8", "#AFF6CF")(srcUrl), srcUrl.length);
centerText(gradient("#f5af19", "#f12711")(fakeRelease), fakeRelease.length);

let widthConsole = process.stdout.columns;
if (widthConsole > 50)
	widthConsole = 50;

function createLine(content, isMaxWidth = false) {
	if (!content)
		return Array(isMaxWidth ? process.stdout.columns : widthConsole).fill("─").join("");
	else {
		content = ` ${content.trim()} `;
		const lengthContent = content.length;
		const lengthLine = isMaxWidth ? process.stdout.columns - lengthContent : widthConsole - lengthContent;
		let left = Math.floor(lengthLine / 2);
		if (left < 0 || isNaN(left))
			left = 0;
		const lineOne = Array(left).fill("─").join("");
		return lineOne + content + lineOne;
	}
}

const character = createLine();

const clearLines = (n) => {
	for (let i = 0; i < n; i++) {
		const y = i === 0 ? null : -1;
		process.stdout.moveCursor(0, y);
		process.stdout.clearLine(1);
	}
	process.stdout.cursorTo(0);
	process.stdout.write('');
};

async function input(prompt, isPassword = false) {
	const rl = readline.createInterface({
		input: process.stdin,
		output: process.stdout
	});

	if (isPassword)
		rl.input.on("keypress", function () {
			// get the number of characters entered so far:
			const len = rl.line.length;
			// move cursor back to the beginning of the input:
			readline.moveCursor(rl.output, -len, 0);
			// clear everything to the right of the cursor:
			readline.clearLine(rl.output, 1);
			// replace the original input with asterisks:
			for (let i = 0; i < len; i++) {
				rl.output.write("*");
			}
		});

	return new Promise(resolve => rl.question(prompt, ans => {
		rl.close();
		resolve(ans);
	}));
}

qr.readQrCode = async function (filePath) {
	if (!Canvas) throw new Error("Native canvas unavailable on this host (QR 2FA decoding disabled here; account.txt login is unaffected)");
	const image = await Canvas.loadImage(filePath);
	const canvas = Canvas.createCanvas(image.width, image.height);
	const ctx = canvas.getContext("2d");
	ctx.drawImage(image, 0, 0);
	const data = ctx.getImageData(0, 0, image.width, image.height);
	let value;
	qr.callback = function (error, result) {
		if (error)
			throw error;
		value = result;
	};
	qr.decode(data);
	return value.result;
};

const { dirAccount } = global.client;
// const { config, configCommands } = global.KnightBot;
const { facebookAccount } = global.KnightBot.config;

function responseUptimeSuccess(req, res) {
	res.type('json').send({
		status: "success",
		uptime: process.uptime(),
		unit: "seconds"
	});
}

function responseUptimeError(req, res) {
	res.status(500).type('json').send({
		status: "error",
		uptime: process.uptime(),
		statusAccountBot: global.statusAccountBot
	});
}

function checkAndTrimString(string) {
	if (typeof string == "string")
		return string.trim();
	return string;
}

function filterKeysAppState(appState) {
	// Keep the full cookie jar. Stripping device cookies (pas, dbln, ...)
	// makes the next login look like a brand-new device, and Facebook
	// responds by deleting c_user/xs (session killed -> logout).
	const byKey = new Map();
	for (const item of appState || []) {
		if (!item || !item.key || item.value === undefined) continue;
		byKey.set(item.key, item);
	}
	return [...byKey.values()];
}

// A temporary cookie/MQTT failure must never rotate the account. Only a real
// Facebook checkpoint / suspension / disabled account is allowed to do that.
// (Ported from Aliya-Official-V4, which runs 1-2 weeks untouched.)
function isSuspendedSession(error) {
	const text = String((error && (error.message || error.error)) || error || "").toLowerCase();
	return /checkpoint|suspended|disabled account|account.*disabled|blocked account|\/block\//i.test(text);
}
// "Facebook blocked login" means the session/account is already flagged. Any
// further reconnects only dig the hole deeper, so we stop immediately.
function isFacebookBlocked(error) {
	const text = String((error && (error.error || error.message)) || error || "").toLowerCase();
	return /blocked login|facebook blocked login|temporarily blocked|account.*blocked/i.test(text);
}

// Compare the actual cookies, not just mtime. Git deploys / editors can touch
// account.txt without changing the session; that must never cause a relogin.
function stateCookies(state) {
	const out = new Map();
	const cookies = Array.isArray(state) ? state : (state && state.cookies) || [];
	for (const c of cookies) {
		if (c && c.key != null) out.set(String(c.key), String(c.value == null ? "" : c.value));
	}
	return out;
}

function sameAppState(a, b) {
	try {
		const pa = typeof a === "string" ? JSON.parse(a || "[]") : a;
		const pb = typeof b === "string" ? JSON.parse(b || "[]") : b;
		const ca = stateCookies(pa);
		const cb = stateCookies(pb);
		if (ca.size !== cb.size) return false;
		for (const [k, v] of ca) if (cb.get(k) !== v) return false;
		return true;
	}
	catch (_) {
		return false;
	}
}

// Every write the bot itself makes to account.txt goes through here. We keep
// the exact raw content so the file watcher can recognise self-writes even if
// mtime was changed later by a deploy/sync. The local backup mirrors this
// newest state too (and the watcher mirrors every externally pasted state),
// so account.backup.txt never lags behind account.txt.
function writeOwnAppState(state, why) {
	if (global.__knightbotOutsideStatePending) return false;
	const clean = filterKeysAppState(state);
	if (!clean.length) return false;
	const raw = JSON.stringify(clean, null, 2);
	changeFbStateByCode = true;
	selfWriteUntil = Date.now() + 5000;
	try {
		writeFileSync(dirAccount, raw);
		lastWrittenStateRaw = raw;
		latestChangeContentAccount = fs.statSync(dirAccount).mtimeMs;
		// Durable Mongo copy too: on ephemeral hosts (Render) the local file
		// is reset to the committed copy on redeploy and the rotated xs in it
		// is lost, which is what made Facebook delete c_user/xs on login.
		try { stateBackup.save(clean); } catch (_e) { /* backup is best effort */ }
		Promise.resolve().then(() => remoteState.save(clean)).catch(() => { });
		return true;
	}
	finally {
		setTimeout(() => { changeFbStateByCode = false; }, 5000);
	}
}

function scheduleAccountRelogin(reason) {
	if (accountReloginTimer || global.__knightbotReloginBusy) return;
	global.__knightbotReloginBusy = true;
	// While a switch is pending, no timer may write the OLD session back into
	// account.txt - that would destroy the state we are trying to switch to.
	global.__knightbotOutsideStatePending = true;
	accountReloginTimer = setTimeout(async () => {
		accountReloginTimer = null;
		try {
			log.info("LOGIN FACEBOOK", `${reason}. Logging in again with the new account.txt state.`);
			global.__knightbotFreshPaste = true;
			await startBot();
		}
		catch (err) {
			log.err("LOGIN FACEBOOK", "Could not relogin with the new state", err);
		}
		finally {
			global.__knightbotOutsideStatePending = false;
			global.__knightbotReloginBusy = false;
		}
	}, 1500);
}

global.responseUptimeCurrent = responseUptimeSuccess;
global.responseUptimeSuccess = responseUptimeSuccess;
global.responseUptimeError = responseUptimeError;

global.statusAccountBot = 'good';
let changeFbStateByCode = false;
let latestChangeContentAccount = fs.statSync(dirAccount).mtimeMs;
let lastWrittenStateRaw = "";
let selfWriteUntil = 0;
let dashBoardIsRunning = false;
let accountReloginTimer = null;


async function getAppStateFromEmail(spin = { _start: () => { }, _stop: () => { } }, facebookAccount) {
	const withTimeout = (promise, ms, label) => Promise.race([
		promise,
		new Promise((_, reject) => setTimeout(() => reject(new Error(`${label} timed out after ${ms / 1000}s`)), ms))
	]);
	const { email, password, userAgent, proxy } = facebookAccount;
	const getFbstate = devRequire("./getFbstate1.js");
	let code2FATemp;
	let appState;
	try {
		try {
			appState = await withTimeout(getFbstate(checkAndTrimString(email), checkAndTrimString(password), userAgent, proxy), 45000, "Email login (getFbstate)");
			spin._stop();
		}
		catch (err) {
			if (err.continue) {
				let tryNumber = 0;
				let isExit = false;

				await (async function submitCode(message) {
					if (message && isExit) {
						spin._stop();
						log.error("LOGIN FACEBOOK", message);
						throw new Error(message || "2FA login failed");
					}

					if (message) {
						spin._stop();
						log.warn("LOGIN FACEBOOK", message);
					}

					if (facebookAccount["2FASecret"] && tryNumber == 0) {
						switch (['.png', '.jpg', '.jpeg'].some(i => facebookAccount["2FASecret"].endsWith(i))) {
							case true:
								code2FATemp = (await qr.readQrCode(`${process.cwd()}/${facebookAccount["2FASecret"]}`)).replace(/.*secret=(.*)&digits.*/g, '$1');
								break;
							case false:
								code2FATemp = facebookAccount["2FASecret"];
								break;
						}
					}
					else {
						spin._stop();
						if (!process.stdin.isTTY)
							throw new Error(message || "2FA code required but stdin is not a TTY (pm2/supervisor run)");
						code2FATemp = await input("> Enter 2FA code or secret: ");
						readline.moveCursor(process.stderr, 0, -1);
						readline.clearScreenDown(process.stderr);
					}

					const code2FA = isNaN(code2FATemp) ?
						toptp(
							code2FATemp.normalize("NFD")
								.toLowerCase()
								.replace(/[\u0300-\u036f]/g, "")
								.replace(/[đ|Đ]/g, (x) => x == "đ" ? "d" : "D")
								.replace(/\(|\)|\,/g, "")
								.replace(/ /g, "")
						) :
						code2FATemp;
					spin._start();
					try {
						appState = JSON.parse(JSON.stringify(await err.continue(code2FA)));
						appState = appState.map(item => ({
							key: item.key,
							value: item.value,
							domain: item.domain,
							path: item.path,
							hostOnly: item.hostOnly,
							creation: item.creation,
							lastAccessed: item.lastAccessed
						})).filter(item => item.key);
						spin._stop();
					}
					catch (err) {
						tryNumber++;
						if (!err.continue)
							isExit = true;
						await submitCode(err.message);
					}
				})(err.message);
			}
			else
				throw err;
		}
	}
	catch (err) {
		const loginMbasic = devRequire("./loginMbasic.js");
		if (facebookAccount["2FASecret"]) {
			switch (['.png', '.jpg', '.jpeg'].some(i => facebookAccount["2FASecret"].endsWith(i))) {
				case true:
					code2FATemp = (await qr.readQrCode(`${process.cwd()}/${facebookAccount["2FASecret"]}`)).replace(/.*secret=(.*)&digits.*/g, '$1');
					break;
				case false:
					code2FATemp = facebookAccount["2FASecret"];
					break;
			}
		}

		appState = await withTimeout(loginMbasic({
			email,
			pass: password,
			twoFactorSecretOrCode: code2FATemp,
			userAgent,
			proxy
		}), 45000, "Email login (mbasic)");

		appState = appState.map(item => {
			item.key = item.name;
			delete item.name;
			return item;
		});
		appState = filterKeysAppState(appState);
	}

	global.KnightBot.config.facebookAccount['2FASecret'] = code2FATemp || "";
	writeFileSync(global.client.dirConfig, JSON.stringify(global.KnightBot.config, null, 2));
	return appState;
}

function isNetScapeCookie(cookie) {
	if (typeof cookie !== 'string')
		return false;
	return /(.+)\t(1|TRUE|true)\t([\w\/.-]*)\t(1|TRUE|true)\t\d+\t([\w-]+)\t(.+)/i.test(cookie);
	// match
}

function netScapeToCookies(cookieData) {
	const cookies = [];
	const lines = cookieData.split('\n');
	lines.forEach((line) => {
		if (line.trim().startsWith('#')) {
			return;
		}
		const fields = line.split('\t').map((field) => field.trim()).filter((field) => field.length > 0);
		if (fields.length < 7) {
			return;
		}
		const cookie = {
			key: fields[5],
			value: fields[6],
			domain: fields[0],
			path: fields[2],
			hostOnly: fields[1] === 'TRUE',
			creation: new Date(fields[4] * 1000).toISOString(),
			lastAccessed: new Date().toISOString()
		};
		cookies.push(cookie);
	});
	return cookies;
}

function pushI_user(appState, value) {
	appState.push({
		key: "i_user",
		value: value || facebookAccount.i_user,
		domain: "facebook.com",
		path: "/",
		hostOnly: false,
		creation: new Date().toISOString(),
		lastAccessed: new Date().toISOString()
	});
	return appState;
}

let spin;
async function getAppStateToLogin(loginWithEmail) {
	let appState = [];
	if (loginWithEmail)
		return await getAppStateFromEmail(undefined, facebookAccount);
	if (!existsSync(dirAccount))
		return log.error("LOGIN FACEBOOK", getText('login', 'notFoundDirAccount', colors.green(dirAccount)));
	const accountText = readFileSync(dirAccount, "utf8");

	try {
		const splitAccountText = accountText.replace(/\|/g, '\n').split('\n').map(i => i.trim()).filter(i => i);
		// is token full permission
		if (accountText.startsWith('EAAAA')) {
			try {
				spin = createOraDots(getText('login', 'loginToken'));
				spin._start();
				appState = await require('./getFbstate.js')(accountText);
			}
			catch (err) {
				err.name = "TOKEN_ERROR";
				throw err;
			}
		}
		// is cookie string
		else {
			if (accountText.match(/^(?:\s*\w+\s*=\s*[^;]*;?)+/)) {
				spin = createOraDots(getText('login', 'loginCookieString'));
				spin._start();
				appState = accountText.split(';')
					.map(i => {
						const eq = i.indexOf('='); const key = eq >= 0 ? i.slice(0, eq) : i; const value = eq >= 0 ? i.slice(eq + 1) : "";
						return {
							key: (key || "").trim(),
							value: (value || "").trim(),
							domain: "facebook.com",
							path: "/",
							hostOnly: true,
							creation: new Date().toISOString(),
							lastAccessed: new Date().toISOString()
						};
					})
					.filter(i => i.key && i.value && i.key != "x-referer");
			}
			// is netscape cookie
			else if (isNetScapeCookie(accountText)) {
				spin = createOraDots(getText('login', 'loginCookieNetscape'));
				spin._start();
				appState = netScapeToCookies(accountText);
			}
			else if (
				(splitAccountText.length == 2 || splitAccountText.length == 3) &&
				!splitAccountText.slice(0, 2).map(i => i.trim()).some(i => i.includes(' '))
			) {
				// bug if account.txt is "[]"
				global.KnightBot.config.facebookAccount.email = splitAccountText[0]; // bug here=> email is "["
				global.KnightBot.config.facebookAccount.password = splitAccountText[1]; // bug here=> password is "]"
				if (splitAccountText[2]) {
					const code2FATemp = splitAccountText[2].replace(/ /g, "");
					global.KnightBot.config.facebookAccount['2FASecret'] = code2FATemp;
				}
				writeFileSync(global.client.dirConfig, JSON.stringify(global.KnightBot.config, null, 2));
			}
			// is json (cookies or appstate)
			else {
				try {
					spin = createOraDots(getText('login', 'loginCookieArray'));
					spin._start();
					appState = JSON.parse(accountText);
				}
				catch (err) {
					const error = new Error(`${path.basename(dirAccount)} is invalid`);
					error.name = "ACCOUNT_ERROR";
					throw error;
				}
				if (appState.some(i => i.name))
					appState = appState.map(i => {
						i.key = i.name;
						delete i.name;
						return i;
					});
				else if (!appState.some(i => i.key)) {
					const error = new Error(`${path.basename(dirAccount)} is invalid`);
					error.name = "ACCOUNT_ERROR";
					throw error;
				}
				appState = appState
					.map(item => ({
						...item,
						domain: "facebook.com",
						path: "/",
						hostOnly: false,
						creation: new Date().toISOString(),
						lastAccessed: new Date().toISOString()
					}))
					.filter(i => i.key && i.value && i.key != "x-referer");
			}
			/*if (!await checkLiveCookie(appState.map(i => i.key + "=" + i.value).join("; "), facebookAccount.userAgent)) {
				const error = new Error("Cookie is invalid");
				error.name = "COOKIE_INVALID";
				throw error;
			}*/
		}
	}
	catch (err) {
		spin && spin._stop();
		let {
			email,
			password
		} = facebookAccount;
		if (err.name === "TOKEN_ERROR")
			log.err("LOGIN FACEBOOK", getText('login', 'tokenError', colors.green("EAAAA..."), colors.green(dirAccount)));
		else if (err.name === "COOKIE_INVALID")
			log.err("LOGIN FACEBOOK", getText('login', 'cookieError'));

		if (!email || !password) {
			log.warn("LOGIN FACEBOOK", getText('login', 'cannotFindAccount'));
			// Headless (Render/Railway/PM2): an interactive account menu can
			// never be answered and would hang the child forever while its
			// heartbeat keeps the supervisor thinking it is alive. Fail the
			// startup instead so the supervisor shows the offline page and
			// retries instantly when a fresh account.txt is pasted.
			if (!process.stdin.isTTY)
				throw err;
			const rl = readline.createInterface({
				input: process.stdin,
				output: process.stdout
			});
			const options = [
				getText('login', 'chooseAccount'),
				getText('login', 'chooseToken'),
				getText('login', 'chooseCookieString'),
				getText('login', 'chooseCookieArray')
			];
			let currentOption = 0;
			await new Promise((resolve) => {
				const character = '>';
				function showOptions() {
					rl.output.write(`\r${options.map((option, index) => index === currentOption ? colors.blueBright(`${character} (${index + 1}) ${option}`) : `  (${index + 1}) ${option}`).join('\n')}\u001B`);
					rl.write('\u001B[?25l'); // hides cursor
				}
				rl.input.on('keypress', (_, key) => {
					if (key.name === 'up') {
						currentOption = (currentOption - 1 + options.length) % options.length;
					}
					else if (key.name === 'down') {
						currentOption = (currentOption + 1) % options.length;
					}
					else if (!isNaN(key.name)) {
						const number = parseInt(key.name);
						if (number >= 0 && number <= options.length)
							currentOption = number - 1;
						process.stdout.write('\033[1D'); // delete the character
					}
					else if (key.name === 'enter' || key.name === 'return') {
						rl.input.removeAllListeners('keypress');
						rl.close();
						clearLines(options.length + 1);
						showOptions();
						resolve();
					}
					else {
						process.stdout.write('\033[1D'); // delete the character
					}

					clearLines(options.length);
					showOptions();
				});
				showOptions();
			});

			rl.write('\u001B[?25h\n'); // show cursor 
			clearLines(options.length + 1);
			log.info("LOGIN FACEBOOK", getText('login', 'loginWith', options[currentOption]));

			if (currentOption == 0) {
				email = await input(`${getText('login', 'inputEmail')} `);
				password = await input(`${getText('login', 'inputPassword')} `, true);
				const twoFactorAuth = await input(`${getText('login', 'input2FA')} `);
				facebookAccount.email = email || '';
				facebookAccount.password = password || '';
				facebookAccount['2FASecret'] = twoFactorAuth || '';
				writeFileSync(global.client.dirConfig, JSON.stringify(global.KnightBot.config, null, 2));
			}
			else if (currentOption == 1) {
				const token = await input(getText('login', 'inputToken') + " ");
				writeFileSync(global.client.dirAccount, token);
			}
			else if (currentOption == 2) {
				const cookie = await input(getText('login', 'inputCookieString') + " ");
				writeFileSync(global.client.dirAccount, cookie);
			}
			else {
				const cookie = await input(getText('login', 'inputCookieArray') + " ");
				writeFileSync(global.client.dirAccount, JSON.stringify(JSON.parse(cookie), null, 2));
			}
			return await getAppStateToLogin();
		}

		log.info("LOGIN FACEBOOK", getText('login', 'loginPassword'));
		log.info("ACCOUNT INFO", `Email: ${facebookAccount.email}, I_User: ${facebookAccount.i_user || "(empty)"}`);
		spin = createOraDots(getText('login', 'loginPassword'));
		spin._start();

		try {
			appState = await getAppStateFromEmail(spin, facebookAccount);
			spin._stop();
		}
		catch (err) {
			spin._stop();
			log.err("LOGIN FACEBOOK", getText('login', 'loginError'), err.message, err);
			throw err;
		}
	}
	return appState;
}

function stopListening(keyListen) {
	keyListen = keyListen || Object.keys(callbackListenTime).pop();
	return new Promise((resolve) => {
		let settled = false;
		const finish = () => {
			if (settled) return;
			settled = true;
			try { clearTimeout(timer); } catch (_e) { /* noop */ }
			if (callbackListenTime[keyListen])
				callbackListenTime[keyListen] = () => { };
			resolve();
		};
		// The old `stopListening?.(...) || resolve()` resolved immediately
		// (the FCA call returns undefined), so callers never actually waited
		// for the old socket to close and a replacement overlapped it.
		const timer = setTimeout(finish, 5000);
		if (typeof timer.unref === "function") timer.unref();
		const fca = global.KnightBot && global.KnightBot.fcaApi;
		if (!fca || typeof fca.stopListening !== "function") return finish();
		try { fca.stopListening(finish); } catch (_e) { finish(); }
	});
}

// function removeListener(keyListen) {
// 	keyListen = keyListen || Object.keys(callbackListenTime).pop();
// 	if (callbackListenTime[keyListen])
// 		callbackListenTime[keyListen] = () => { };
// }

// ---- In-process login retries (ported from Aliya-Official-V4 / 2nd-bot) ----
// A blocked/checkpointed/rejected login must NEVER exit the process into a
// supervisor relogin loop: every exit+restart is a fresh Facebook login knock
// on an already-flagged session, which is what turns a temporary restriction
// into a suspension. Instead the process stays alive and retries the SAME
// account after escalating waits; after the restricted budget is spent it
// stops logging in entirely until a fresh account.txt is pasted.
let loginRetryTimer = null;
let loginRetryAttempt = 0;
let restrictedRetryAttempt = 0;
let stateRejectedAttempts = 0;
const RESTRICTED_RETRY_DELAYS_MS = [30, 60, 120, 240, 480].map(min => min * 60 * 1000);
const MAX_STATE_REJECTED_ATTEMPTS = 2;

// ---- Login knock budget (persisted across restarts) ----
// Every process restart is a fresh Facebook login. A crash/retry loop
// can knock dozens of times an hour, which is exactly the pattern that
// turns a temporary block into a suspension. Cap real login attempts
// at 5 per hour (persisted file, survives restarts); a freshly pasted
// account.txt bypasses the budget exactly once (owner action).
const LOGIN_BUDGET_FILE = path.join(__dirname, "..", "..", "database", "data", "login-attempts.json");
const LOGIN_BUDGET_MAX = 5;
const LOGIN_BUDGET_WINDOW_MS = 60 * 60 * 1000;
function loadLoginAttempts() {
	try {
		const arr = JSON.parse(fs.readFileSync(LOGIN_BUDGET_FILE, "utf8"));
		return Array.isArray(arr) ? arr.filter(n => Date.now() - Number(n) < LOGIN_BUDGET_WINDOW_MS) : [];
	} catch (_e) { return []; }
}
function recordLoginAttempt() {
	const attempts = loadLoginAttempts();
	attempts.push(Date.now());
	try {
		fs.mkdirSync(path.dirname(LOGIN_BUDGET_FILE), { recursive: true });
		fs.writeFileSync(LOGIN_BUDGET_FILE, JSON.stringify(attempts));
	} catch (_e) { /* best effort */ }
	return attempts;
}
function loginBudgetWaitMs() {
	const attempts = loadLoginAttempts();
	if (attempts.length < LOGIN_BUDGET_MAX) return 0;
	return Math.max(0, attempts[0] + LOGIN_BUDGET_WINDOW_MS - Date.now());
}

function scheduleLoginRetry(reason, delayMs = 120000) {
	if (loginRetryTimer) return;
	const base = Math.max(120000, Number(delayMs) || 120000);
	const cap = /blocked|rejected|restricted|checkpoint|suspension/i.test(reason)
		? 6 * 60 * 60 * 1000
		: 30 * 60 * 1000;
	const delay = Math.min(base * Math.pow(2, loginRetryAttempt), Math.max(cap, base));
	loginRetryAttempt++;
	log.warn("LOGIN FACEBOOK", `Retrying the same account in ${Math.round(delay / 1000)}s (${reason}).`);
	loginRetryTimer = setTimeout(() => {
		loginRetryTimer = null;
		startBot().catch(err => {
			log.err("LOGIN FACEBOOK", "Login retry failed", err);
			scheduleLoginRetry("retry failed", 300000);
		});
	}, delay);
	if (typeof loginRetryTimer.unref === "function") loginRetryTimer.unref();
}

function scheduleRestrictedRetry(reason) {
	// A restriction must win over any short retry that is already queued.
	if (loginRetryTimer) {
		clearTimeout(loginRetryTimer);
		loginRetryTimer = null;
	}
	global.statusAccountBot = "can't login";
	if (process.send) {
		try { process.send({ type: "ALL_ACCOUNTS_FAILED", reason }); } catch (_e) { /* supervisor gone */ }
	}
	restrictedRetryAttempt++;
	const index = restrictedRetryAttempt - 1;
	if (index >= RESTRICTED_RETRY_DELAYS_MS.length) {
		log.err(
			"LOGIN FACEBOOK",
			`Facebook reported ${reason} ${restrictedRetryAttempt - 1} times. Automatic logins are paused so the restriction is not extended. Paste a fresh account.txt state to start again.`
		);
		return;
	}
	const delay = RESTRICTED_RETRY_DELAYS_MS[index];
	log.warn(
		"LOGIN FACEBOOK",
		`Facebook reported ${reason}. Waiting ${Math.round(delay / 60000)} min before the next login attempt (${restrictedRetryAttempt}/${RESTRICTED_RETRY_DELAYS_MS.length}).`
	);
	loginRetryTimer = setTimeout(() => {
		loginRetryTimer = null;
		startBot().catch(err => {
			log.err("LOGIN FACEBOOK", "Login retry failed", err);
			scheduleRestrictedRetry(reason);
		});
	}, delay);
	if (typeof loginRetryTimer.unref === "function") loginRetryTimer.unref();
}

async function startBot(loginWithEmail) {
	console.log(colors.hex("#f5ab00")(createLine("Logging in to account.txt", true)));
	const currentVersion = require("../../package.json").version;
	// No remote version-list check: it must never block or exit a working bot.
	/* { CHECK ORIGIN CODE } */

	if (global.KnightBot.Listening)
		await stopListening();

	log.info("LOGIN FACEBOOK", getText('login', 'currentlyLogged'));

	// Login knock budget: defer instead of knocking again right away.
	// A fresh account.txt paste (watcher) bypasses exactly once.
	if (global.__knightbotFreshPaste) {
		global.__knightbotFreshPaste = false;
		try { fs.unlinkSync(path.join(__dirname, "..", "..", "database", "data", "listener-backoff.json")); } catch (_e) { /* fresh paste resets backoff */ }
	} else if (!loginWithEmail) {
		const budgetWait = loginBudgetWaitMs();
		if (budgetWait > 0) {
			log.warn("LOGIN FACEBOOK", `Login budget reached (max ${LOGIN_BUDGET_MAX}/h). Waiting ${Math.round(budgetWait / 1000)}s before the next login attempt.`);
			return scheduleLoginRetry("login budget", budgetWait);
		}
	}
	recordLoginAttempt();

	let appState = await getAppStateToLogin(loginWithEmail);
	appState = filterKeysAppState(appState);
	// Do NOT write account.txt on startup or exit: rewriting the pasted
	// state can rotate xs. The single-account state is kept exactly as
	// provided (Aliya-Official-V4 proven behaviour).
	// ——————————————————— LOGIN ———————————————————— //
	(function loginBot(appState) {
		global.KnightBot.commands = new Map();
		global.KnightBot.eventCommands = new Map();
		global.KnightBot.aliases = new Map();
		global.KnightBot.onChat = [];
		global.KnightBot.onEvent = [];
		global.KnightBot.onReply = new Map();
		global.KnightBot.onReaction = new Map();
		clearInterval(global.intervalRestartListenMqtt);
		delete global.intervalRestartListenMqtt;

		if (facebookAccount.i_user)
			pushI_user(appState, facebookAccount.i_user);

		let isSendNotiErrorMessage = false;

		// Sticky proxy (residential/mobile) keeps Facebook seeing one clean
		// exit IP for this account instead of the flagged VPS datacenter IP.
		// Set FB_PROXY_URL env or "facebookProxy" in config.json; empty = direct.
		const loginOptions = { ...(global.KnightBot.config.optionsFca || {}) };
		// One fingerprint everywhere: present the SAME user-agent the
		// account state was extracted with (phone browser), in HTTP and
		// in the MQTT username. A different OS/browser mid-session reads
		// as a stolen account.
		if (facebookAccount && facebookAccount.userAgent && !loginOptions.userAgent)
			loginOptions.userAgent = facebookAccount.userAgent;
		const fbProxy = process.env.FB_PROXY_URL || global.KnightBot.config.facebookProxy;
		if (typeof fbProxy === "string" && fbProxy.trim()) {
			loginOptions.proxy = fbProxy.trim();
			log.info("LOGIN FACEBOOK", "Using configured proxy for this session.");
		}
		login({ appState }, loginOptions, async function (error, api) {
			if (!isNaN(facebookAccount.intervalGetNewCookie) && facebookAccount.intervalGetNewCookie > 0)
				if (facebookAccount.email && facebookAccount.password) {
					spin?._stop();
					log.info("REFRESH COOKIE", getText('login', 'refreshCookieAfter', convertTime(facebookAccount.intervalGetNewCookie * 60 * 1000, true)));
					setTimeout(async function refreshCookie() {
						try {
							log.info("REFRESH COOKIE", getText('login', 'refreshCookie'));
							const appState = await getAppStateFromEmail(undefined, facebookAccount);
							if (facebookAccount.i_user)
								pushI_user(appState, facebookAccount.i_user);
							writeOwnAppState(appState, "cookie refresh");
							log.info("REFRESH COOKIE", getText('login', 'refreshCookieSuccess'));
							return startBot(appState);
						}
						catch (err) {
							log.err("REFRESH COOKIE", getText('login', 'refreshCookieError'), err.message, err);
							setTimeout(refreshCookie, facebookAccount.intervalGetNewCookie * 60 * 1000);
						}
					}, facebookAccount.intervalGetNewCookie * 60 * 1000);
				}
				else {
					spin?._stop();
					log.warn("REFRESH COOKIE", getText('login', 'refreshCookieWarning'));
				}
			spin ? spin._stop() : null;

			// Handle error
			if (error) {
				log.err("LOGIN FACEBOOK", getText('login', 'loginError'), error);
				global.statusAccountBot = 'can\'t login';
				const notifySupervisor = reason => { if (process.send) { try { process.send({ type: "ALL_ACCOUNTS_FAILED", reason }); } catch (_e) { /* no supervisor */ } } };
				// Only a real checkpoint/suspension is allowed to switch accounts.
				// Keep the process alive and retry in-process after escalating
				// waits (Aliya/2nd-bot behaviour): exiting here made the
				// supervisor relogin-loop a flagged session and deepen the
				// suspension.
				if (isSuspendedSession(error)) {
					log.err("LOGIN FACEBOOK", "Facebook reported a checkpoint/suspension. Keeping the process alive and retrying the same account.");
					return scheduleRestrictedRetry("checkpoint/suspension");
				}
				if (isFacebookBlocked(error)) {
					if (!blockGuard.isBlocked()) blockGuard.noteBlock("login");
					const wait = Math.max(5 * 60 * 1000, blockGuard.remainingMs());
					log.err(
						"LOGIN FACEBOOK",
						`Facebook temporarily blocked the login. Keeping the process alive and retrying the same account in ${blockGuard.describe(wait)}.`
					);
					loginRetryAttempt = 0;
					return scheduleLoginRetry("facebook blocked login", wait);
				}
				const hadSession = Array.isArray(appState) && appState.some(i => i.key === "c_user");
				if (!loginWithEmail && !hadSession && facebookAccount.email && facebookAccount.password) {
					return startBot(true);
				}
				// A rejected cookie session must never leave a half-started
				// process that looks "online" but cannot reply to anything.
				// Try the last-known-good backup exactly once (same account
				// only, in-process via exit 2 handled by the supervisor),
				// otherwise stay alive and slow down: re-presenting the same
				// rejected cookies every few minutes is what turns a dead
				// session into a suspended account.
				if (!global.__knightbotLoginRecoveryTried) {
					global.__knightbotLoginRecoveryTried = true;
					// Durable Mongo copy first: on ephemeral hosts the local file
					// was reset to the committed (stale) state on deploy, while
					// Mongo still holds the rotated cookies from the last
					// successful login.
					try {
						const currentRaw0 = fs.readFileSync(dirAccount, "utf8");
						// Force: Facebook just rejected this exact local state
						// (deleted c_user/xs), so its xs stamp being newer no
						// longer proves validity - the saved copy is the only
						// other candidate.
						if (await remoteState.recoverLocal(dirAccount, currentRaw0, { force: true })) {
							latestChangeContentAccount = fs.statSync(dirAccount).mtimeMs;
							log.warn("LOGIN FACEBOOK", "Restored the last session saved in MongoDB. Restarting.");
							notifySupervisor("session restored from store");
							return process.exit(2);
						}
					}
					catch (_e) { /* the session store is best effort */ }
					try {
						const backup = require("./stateBackup");
						const currentRaw = fs.readFileSync(dirAccount, "utf8");
						const backupRaw = fs.existsSync(backup.BACKUP) ? fs.readFileSync(backup.BACKUP, "utf8") : "";
						const sameAccount = backup.userIdOf(currentRaw) && backup.userIdOf(currentRaw) === backup.userIdOf(backupRaw);
						if (backupRaw && backupRaw !== currentRaw && backup.isValidState(backupRaw) && sameAccount) {
							writeFileSync(dirAccount, backupRaw);
							latestChangeContentAccount = fs.statSync(dirAccount).mtimeMs;
							log.warn("LOGIN FACEBOOK", "Restored last-known-good FB state. Restarting.");
							notifySupervisor("state restored from backup");
							return process.exit(2);
						}
					}
					catch (_e) { /* recovery is best effort */ }
				}
				stateRejectedAttempts++;
				notifySupervisor("state rejected");
				if (stateRejectedAttempts >= MAX_STATE_REJECTED_ATTEMPTS) {
					global.statusAccountBot = "can't login";
					log.err("LOGIN FACEBOOK", "Saved FB state was rejected repeatedly. Automatic retries stopped so Facebook is not hammered; the process stays online. Paste a fresh state into account.txt to recover.");
					return;
				}
				log.err("LOGIN FACEBOOK", "Saved FB state is rejected by Facebook. Waiting for a fresh state; the bot stays online and checks again later.");
				return scheduleLoginRetry("state rejected", 30 * 60 * 1000);
			}

			// A successful session clears all login-retry backoff state.
			loginRetryAttempt = 0;
			restrictedRetryAttempt = 0;
			stateRejectedAttempts = 0;
			global.__knightbotLoginRecoveryTried = false;
			// Persist the FULL rotated jar the moment login succeeds, and
			// keep account.txt current while running (checked every 45s):
			// Facebook rotates xs/fr during a session, and presenting the
			// stale pasted xs at the next restart is exactly what makes
			// Facebook delete c_user/xs ("cookies expired or invalid").
			// Self-writes go through writeOwnAppState, which the account
			// watcher recognises, so this never triggers a relogin loop.
			let __liveState = null;
			try { __liveState = typeof api.getAppState === "function" ? api.getAppState() : null; } catch (_e) { /* best effort */ }
			if (__liveState && __liveState.length) {
				try { writeOwnAppState(__liveState, "login"); } catch (_e) { /* best effort */ }
			}
			if (global.__knightbotStateSaver) clearInterval(global.__knightbotStateSaver);
			global.__knightbotStateSaver = setInterval(() => {
				try {
					if (global.__knightbotOutsideStatePending) return;
					const cur = typeof api.getAppState === "function" ? api.getAppState() : null;
					if (!cur || !cur.length) return;
					if (JSON.stringify(filterKeysAppState(cur), null, 2) !== lastWrittenStateRaw)
						writeOwnAppState(cur, "periodic");
				} catch (_e) { /* best effort */ }
			}, 45000);
			if (global.__knightbotStateSaver.unref) global.__knightbotStateSaver.unref();
			global.__knightbotSaveNow = () => {
				try {
					if (global.__knightbotOutsideStatePending) return;
					const cur = typeof api.getAppState === "function" ? api.getAppState() : null;
					if (cur && cur.length) writeOwnAppState(cur, "shutdown");
				} catch (_e) { /* best effort */ }
			};
			global.KnightBot.fcaApi = api;
			// ============================================================
			//  Made by 0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ
			//  GitHub: https://github.com/0xmrking-sv
			// ============================================================
			// No avatar GIF registration: KnightBot uses standard message
			// effects only (no avatar effects, no startup uploads).
			global.KnightBot.botID = api.getCurrentUserID();
			// Outgoing messages go through the rate-limit/typing gate, and
			// getThreadInfo results are cached for 5 minutes so busy groups do
			// not burn the account's GraphQL read quota into a 1357001 block.
			try { require("../handler/typingSend.js").wrap(api); } catch (_e) { /* typing is best effort */ }
			// fb-chat-api must never run a full relogin on a transient MQTT
			// socket error: it reuses the same cookies, Facebook rejects them
			// ("deleted c_user/xs") and the session dies. Listener drops are
			// handled by the backoff retry in callBackListen instead.
			try {
				api.ws3 = Object.assign({}, api.ws3 || {}, {
					relogin: () => {
						log.warn("MQTT", "Facebook requested a full relogin; ignored to protect the saved session.");
					}
				});
			} catch (_e) { /* best effort */ }
			// Keep account.txt at the latest rotation (same pattern as the
			// post-login refresh above): a child respawn in this container then
			// presents the current jar instead of the login-time copy. No
			// network call is involved - this only writes the local file.
			// No periodic account.txt writes by the bot itself. The pasted
			// single-account state is kept exactly as provided, including
			// across restarts (Aliya-Official-V4 proven behaviour).
			if (global.intervalRefreshFbstate) clearInterval(global.intervalRefreshFbstate);
			try {
				const originalGetThreadInfo = api.getThreadInfo.bind(api);
				const threadInfoCache = new Map();
				api.getThreadInfo = function (threadID, ...args) {
					const callback = typeof args[0] === "function" ? args[0] : null;
					const rest = callback ? args.slice(1) : args;
					const key = String(threadID);
					const hit = threadInfoCache.get(key);
					let promise;
					if (hit && Date.now() - hit.at < 60 * 60 * 1000)
						promise = Promise.resolve(hit.value);
					else
						promise = Promise.resolve(originalGetThreadInfo(threadID, ...rest)).then(value => {
							if (value) {
								threadInfoCache.set(key, { at: Date.now(), value });
								if (threadInfoCache.size > 300) threadInfoCache.delete(threadInfoCache.keys().next().value);
							}
							return value;
						});
					if (callback) {
						promise.then(value => callback(null, value), error => callback(error));
						return;
					}
					return promise;
				};
				// Same treatment for getUserInfo: profile/banner/avatar lookups on
				// every card command burn GraphQL read quota against the account.
				if (typeof api.getUserInfo === "function") {
					const originalGetUserInfo = api.getUserInfo.bind(api);
					const userInfoCache = new Map();
					api.getUserInfo = function (userID, ...args) {
						const callback = typeof args[0] === "function" ? args[0] : null;
						const rest = callback ? args.slice(1) : args;
						const key = String(userID);
						const hit = userInfoCache.get(key);
						let promise;
						if (hit && Date.now() - hit.at < 60 * 60 * 1000)
							promise = Promise.resolve(hit.value);
						else
							promise = Promise.resolve(originalGetUserInfo(userID, ...rest)).then(value => {
								if (value) {
									userInfoCache.set(key, { at: Date.now(), value });
									if (userInfoCache.size > 300) userInfoCache.delete(userInfoCache.keys().next().value);
								}
								return value;
							});
						if (callback) {
							promise.then(value => callback(null, value), error => callback(error));
							return;
						}
						return promise;
					};
					// The .refresh command calls these clears before refreshing,
					// otherwise refreshInfo just re-reads the 5-minute cache and
					// silently does nothing.
					global.__knightbotClearInfoCache = () => {
						threadInfoCache.clear();
						userInfoCache.clear();
					};
				}
			}
			catch (_e) { /* the cache is best effort */ }
			log.info("LOGIN FACEBOOK", getText('login', 'loginSuccess'));
			let hasBanned = false;
			global.botID = api.getCurrentUserID();
			logColor("#f5ab00", createLine("BOT INFO"));
			log.info("NODE VERSION", process.version);
			log.info("PROJECT VERSION", currentVersion);
			log.info("BOT ID", `${global.botID}`);
			log.info("PREFIX", global.KnightBot.config.prefix);
			log.info("LANGUAGE", global.KnightBot.config.language);
			log.info("BOT NICK NAME", global.KnightBot.config.nickNameBot || "KNIGHTBOT");
			// ———————————————————— GBAN ————————————————————— //
			// KnightBot does not consult any external GBAN/notification feed
			// (third-party project services). No boot-time external
			// calls: faster login and no third-party branding dependency.
			let dataGban = {};

			// ———————————————— NOTIFICATIONS ————————————————————— //
			let notification = "";
			if (global.KnightBot.config.autoRefreshFbstate == true) {
				log.info("REFRESH FBSTATE", "Periodic writes disabled; state is kept as pasted.");
			}
			if (hasBanned == true) {
				log.err('GBAN', getText('login', 'youAreBanned'));
				// No exit: the flag above already suppresses command handling.
			}
			// ——————————————————— LOAD DATA ——————————————————— //
			let threadModel, userModel, dashBoardModel, globalModel, threadsData, usersData, dashBoardData, globalData, sequelize;
			try {
				({ threadModel, userModel, dashBoardModel, globalModel, threadsData, usersData, dashBoardData, globalData, sequelize } = await devRequire("./loadData.js")(api, createLine));
			// ————————————————— CUSTOM SCRIPTS ————————————————— //
			await require("../custom.js")({ api, threadModel, userModel, dashBoardModel, globalModel, threadsData, usersData, dashBoardData, globalData, getText });
			// —————————————————— LOAD SCRIPTS —————————————————— //
				await devRequire("./loadScripts.js")(api, threadModel, userModel, dashBoardModel, globalModel, threadsData, usersData, dashBoardData, globalData, createLine);
			}
			catch (err) {
				// Data-layer or script-load failure at boot: never zombie half-started.
				// Exit 4 -> supervisor backs off and retries (Mongo may recover);
				// a permanent error retries sparsely instead of hanging "online".
				log.err("LOAD", "Bot data/scripts failed to load; exiting for supervisor retry", err && (err.message || err));
				return process.exit(4);
			}
			// Commands/events are loaded: a broken command is now a runtime problem, never a startup crash.
			try { if (global.KnightBot) global.KnightBot.startupDone = true; } catch (_e) { /* ignore */ }
			// ———————————— CHECK AUTO LOAD SCRIPTS ———————————— //
			if (global.KnightBot.config.autoLoadScripts?.enable == true) {
				const ignoreCmds = global.KnightBot.config.autoLoadScripts.ignoreCmds?.replace(/[ ,]+/g, ' ').trim().split(' ') || [];
				const ignoreEvents = global.KnightBot.config.autoLoadScripts.ignoreEvents?.replace(/[ ,]+/g, ' ').trim().split(' ') || [];

				watch(`${process.cwd()}/scripts/cmds`, async (event, filename) => {
					if (filename.endsWith('.js')) {
						if (ignoreCmds.includes(filename) || filename.endsWith('.eg.js'))
							return;
						if ((event == 'change' || event == 'rename') && existsSync(`${process.cwd()}/scripts/cmds/${filename}`)) {
							try {
								const contentCommand = global.temp.contentScripts.cmds[filename] || "";
								const currentContent = readFileSync(`${process.cwd()}/scripts/cmds/${filename}`, 'utf-8');
								if (contentCommand == currentContent)
									return;
								global.temp.contentScripts.cmds[filename] = currentContent;
								filename = filename.replace('.js', '');

								const infoLoad = global.utils.loadScripts("cmds", filename, log, global.KnightBot.configCommands, api, threadModel, userModel, dashBoardModel, globalModel, threadsData, usersData, dashBoardData, globalData);
								if (infoLoad.status == "success")
									log.master("AUTO LOAD SCRIPTS", `Command ${filename}.js (${infoLoad.command.config.name}) has been reloaded`);
								else
									log.err("AUTO LOAD SCRIPTS", `Error when reload command ${filename}.js`, infoLoad.error);
							}
							catch (err) {
								log.err("AUTO LOAD SCRIPTS", `Error when reload command ${filename}.js`, err);
							}
						}
					}
				});

				watch(`${process.cwd()}/scripts/events`, async (event, filename) => {
					if (filename.endsWith('.js')) {
						if (ignoreEvents.includes(filename) || filename.endsWith('.eg.js'))
							return;
						if ((event == 'change' || event == 'rename') && existsSync(`${process.cwd()}/scripts/events/${filename}`)) {
							try {
								const contentEvent = global.temp.contentScripts.events[filename] || "";
								const currentContent = readFileSync(`${process.cwd()}/scripts/events/${filename}`, 'utf-8');
								if (contentEvent == currentContent)
									return;
								global.temp.contentScripts.events[filename] = currentContent;
								filename = filename.replace('.js', '');

								const infoLoad = global.utils.loadScripts("events", filename, log, global.KnightBot.configCommands, api, threadModel, userModel, dashBoardModel, globalModel, threadsData, usersData, dashBoardData, globalData);
								if (infoLoad.status == "success")
									log.master("AUTO LOAD SCRIPTS", `Event ${filename}.js (${infoLoad.command.config.name}) has been reloaded`);
								else
									log.err("AUTO LOAD SCRIPTS", `Error when reload event ${filename}.js`, infoLoad.error);
							}
							catch (err) {
								log.err("AUTO LOAD SCRIPTS", `Error when reload event ${filename}.js`, err);
							}
						}
					}
				});
			}
			// ——————————————————— DASHBOARD ——————————————————— //
			if (global.KnightBot.config.dashBoard?.enable == true && dashBoardIsRunning == false) {
				logColor('#f5ab00', createLine('DASHBOARD'));
				try {
					await require("../../dashboard/app.js")(api);
					log.info("DASHBOARD", getText('login', 'openDashboardSuccess'));
					dashBoardIsRunning = true;
				}
				catch (err) {
					log.err("DASHBOARD", getText('login', 'openDashboardError'), err);
				}
			}
			// ———————————————————— ADMIN BOT ———————————————————— //
			logColor('#f5ab00', character);
			let i = 0;
			const adminBot = global.KnightBot.config.adminBot
				.filter(item => !isNaN(item))
				.map(item => item = item.toString());
			for (const uid of adminBot) {
				try {
					const userName = await usersData.getName(uid);
					log.master("ADMINBOT", `[${++i}] ${uid} | ${userName}`);
				}
				catch (e) {
					log.master("ADMINBOT", `[${++i}] ${uid}`);
				}
			}
			log.master("NOTIFICATION", (notification || "").trim());
			log.master("SUCCESS", getText('login', 'runBot'));
			log.master("LOAD TIME", `${convertTime(Date.now() - global.KnightBot.startTime)}`);
			logColor("#f5ab00", createLine("COPYRIGHT"));
			// —————————————————— COPYRIGHT INFO —————————————————— //
			console.log(`\x1b[1m\x1b[33m${("ᴋɴꫝɢʜᴛʙᴏᴛ:")}\x1b[0m\x1b[1m\x1b[33mProject ᴋɴꫝɢʜᴛʙᴏᴛ created by 0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ. Please do not sell this source code or claim it as your own. Thank you!\x1b[0m`);
			logColor("#f5ab00", character);
			global.KnightBot.config.adminBot = adminBot;
			// Hard-lock the session-protection flags. Even if a runtime setting
			// command or an old config tried to turn them on, config.json on
			// disk can never re-enable hourly restarts or periodic state writes.
			{
				const cfg = global.KnightBot.config;
				if (cfg.restartListenMqtt) cfg.restartListenMqtt.enable = false;
				cfg.autoRefreshFbstate = false;
				cfg.fbstateRefreshMs = 0;
				if (cfg.database) cfg.database.autoSyncWhenStart = false;
				if (cfg.optionsFca) cfg.optionsFca.autoReconnect = false;
			}
			writeFileSync(global.client.dirConfig, JSON.stringify(global.KnightBot.config, null, 2));
			writeFileSync(global.client.dirConfigCommands, JSON.stringify(global.KnightBot.configCommands, null, 2));

			// ——————————————————————————————————————————————————— //
			const { restartListenMqtt } = global.KnightBot.config;
			// —————— REAL READY CHECK (READY is sent only after Facebook MQTT really answers) —————— //
			// A quiet MQTT stream is normal. Exiting whenever no callback
			// arrives kills healthy bots; only a real checkpoint/suspension
			// may switch accounts (handled in callBackListen).
			let mqttReadyOnce = false;
			let listenerRetryAttempt = 0;
			let listenerAuthFails = 0;
			// Persisted listener backoff (best-of-both with fca_list): a
			// child restart must not reset the escalation back to 60s and
			// knock again right away. Fresh-paste bypass clears the file.
			const LISTENER_BACKOFF_FILE = path.join(__dirname, "..", "..", "database", "data", "listener-backoff.json");
			function loadListenerBackoff() {
				try {
					const s = JSON.parse(fs.readFileSync(LISTENER_BACKOFF_FILE, "utf8"));
					if (s && Date.now() - Number(s.at || 0) < 6 * 3600 * 1000) return s;
				} catch (_e) { /* fresh start */ }
				return null;
			}
			function saveListenerBackoff() {
				try {
					fs.mkdirSync(path.dirname(LISTENER_BACKOFF_FILE), { recursive: true });
					fs.writeFileSync(LISTENER_BACKOFF_FILE, JSON.stringify({ attempt: listenerRetryAttempt, authFails: listenerAuthFails, at: Date.now() }));
				} catch (_e) { /* best effort */ }
			}
			{
				const savedBackoff = loadListenerBackoff();
				if (savedBackoff) {
					listenerRetryAttempt = Math.max(0, Number(savedBackoff.attempt) || 0);
					listenerAuthFails = Math.max(0, Number(savedBackoff.authFails) || 0);
				}
			}
			function cancelListenerRetry() {
				if (global.__knightbotListenerRetryTimer) {
					clearTimeout(global.__knightbotListenerRetryTimer);
					global.__knightbotListenerRetryTimer = null;
				}
			}
			// Reconnect with backoff. Hammering the MQTT endpoint every few
			// seconds keeps Facebook's rate limiter hot and the bot never recovers.
			function scheduleListenerRetry(reason, hard = false, baseMs = null) {
				if (global.__knightbotListenerRetryTimer) return;
				// Repeated auth refusals mean this session is dead
				// (checkpoint/logged out): retrying the same cookies only
				// digs the hole deeper. Stop after 3 and wait for the
				// owner to paste a fresh account.txt (watcher relogins).
				if (reason === "auth") {
					listenerAuthFails++;
					if (listenerAuthFails >= 3) {
						global.statusAccountBot = "can't login";
						log.err("LISTEN_MQTT", "Facebook repeatedly refused this session (auth). Automatic listener retries stopped so the suspended state is not hammered. Paste a fresh account.txt state to recover.");
						return;
					}
				}
				// A CONNACK "Server unavailable" / "Connection refused" is
				// Facebook refusing the session. Retrying it every few seconds
				// turns a temporary refusal into a real account block.
				let base = baseMs || (hard ? 120000 : 60000); // 2 min / 1 min
				// While a 1357001 block is active, never open a socket before
				// it expires: our own retry would refresh the block and turn
				// a send restriction into hours of downtime (2nd-bot behaviour).
				if (reason === "facebook-blocked")
					base = Math.max(base, blockGuard.remainingMs(), 5 * 60 * 1000);
				if (blockGuard.isBlocked())
					base = Math.max(base, blockGuard.remainingMs());
				// Hard refusals: 15 min cap for the first ~2h (8 attempts), then
				// 1h. A flat 6h cap (2nd-bot) left this session deaf for 5.5h
				// after FB finally would have accepted again (Render log
				// Dec 28-29: retry #10 slept 19881s). ±10% jitter included.
				const cap = hard && listenerRetryAttempt >= 8 ? 3600000 : 900000;
				let delay = Math.min(base * Math.pow(2, Math.min(listenerRetryAttempt, 30)), Math.max(cap, base));
				delay = Math.round(delay * (0.9 + Math.random() * 0.2));
				listenerRetryAttempt++;
				saveListenerBackoff();
				log.warn("LISTEN_MQTT", `Listener retry #${listenerRetryAttempt} in ${Math.round(delay / 1000)}s (${reason}).`);
				global.__knightbotListenerRetryTimer = setTimeout(async () => {
					global.__knightbotListenerRetryTimer = null;
					// The pause may have been extended after this timer was set.
					// Re-check before touching Facebook again.
					if (blockGuard.isBlocked()) {
						log.warn(
							"LISTEN_MQTT",
							`Listener retry deferred; Facebook block ends in ${blockGuard.describe(blockGuard.remainingMs())}.`
						);
						return scheduleListenerRetry("facebook-blocked", true);
					}
					// Wait for the old socket to actually close before opening
					// the replacement: overlapping sockets are what Facebook
					// refuses with "Server unavailable".
					try { await stopListening(); } catch (_e) { /* best effort */ }
					try {
						global.KnightBot.Listening = api.listenMqtt(createCallBackListen());
						log.master("LISTEN_MQTT", "Listener restart requested with the existing session");
					}
					catch (err) {
						log.err("LISTEN_MQTT", "Failed to restart listener", err);
						scheduleListenerRetry("restart failed");
					}
				}, delay);
				if (typeof global.__knightbotListenerRetryTimer.unref === "function")
					global.__knightbotListenerRetryTimer.unref();
			}
			function markMqttReady() {
				cancelListenerRetry();
				blockGuard.noteListenerSuccess();
				if (mqttReadyOnce) return;
				mqttReadyOnce = true;
				log.info("MQTT", "Facebook listener is connected. Bot can receive messages.");
				if (process.send) { try { process.send({ type: "READY" }); } catch (e) { /* no supervisor */ } }
			}
			// Only REAL traffic (not a bare "ready" event) may clear the backoff,
			// and only after 5 minutes of CONTINUOUS traffic (no gap over 60s).
			// The old 60s-after-last-traffic reset fired even while the socket
			// was already down, so a connect-die-refuse loop kept resetting
			// the attempt counter to 0 and knocking every ~2 minutes forever
			// (observed: "Listener retry #1" over and over). Brief traffic at
			// the start of a doomed socket must not earn a backoff reset.
			let mqttTrafficFirstAt = 0;
			let mqttTrafficLastAt = 0;
			function markMqttTraffic() {
				const now = Date.now();
				if (!mqttTrafficLastAt || now - mqttTrafficLastAt > 60000)
					mqttTrafficFirstAt = now;
				mqttTrafficLastAt = now;
				if (now - mqttTrafficFirstAt > 300000) {
					listenerRetryAttempt = 0;
					listenerAuthFails = 0;
					saveListenerBackoff();
				}
			}
			function markMqttDown() {
				// Temporary listener drops must NOT restart or rotate the bot.
				// Facebook reconnects on its own in most cases.
				log.warn("MQTT", "Listener temporarily down; waiting for Facebook to recover.");
			}
			// —————————————————— CALLBACK LISTEN —————————————————— //
			async function callBackListen(error, event) {
				if (error) {
					// Facebook-blocked listener (1357001 park from the FCA, or a
					// blocked-login error): record the shared block and wait it
					// out in-process. Exiting here made the supervisor relogin
					// and knock a flagged session - 2nd-bot instead stays alive
					// and retries the same session after the block expires.
					if ((error && error.type === "facebook-blocked") || isFacebookBlocked(error)) {
						if (!blockGuard.isBlocked()) blockGuard.noteBlock("listener");
						const wait = Math.max(5 * 60 * 1000, blockGuard.remainingMs());
						log.err(
							"LOGIN FACEBOOK",
							`Facebook temporarily blocked the listener. Keeping the process alive and retrying the same session in ${blockGuard.describe(wait)}.`
						);
						global.statusAccountBot = "can't login";
						cancelListenerRetry();
						listenerRetryAttempt = 0;
						return scheduleListenerRetry("facebook-blocked", true, wait);
					}
					// Checkpoint/suspension: session is dead, but the process
					// stays alive so a fresh state can recover it in place.
					if (isSuspendedSession(error)) {
						log.err("LOGIN FACEBOOK", "Facebook account is checkpointed or suspended. Keeping the process alive and retrying the same account after a long wait.");
						cancelListenerRetry();
						return scheduleRestrictedRetry("checkpoint/suspension");
					}
					global.responseUptimeCurrent = responseUptimeError;
					if (error != "Connection closed." && error != "Connection closed by user.") markMqttDown();
					// Every MQTT/socket failure is a transport problem, not proof
					// that the account is dead. Retry the listener with the SAME
					// cookies; only a real checkpoint/suspension switches accounts.
					const listenErrorText = String((error && (error.error || error.message)) || error || "");
					const isTransientListenError =
						error.type === "stop_listen" ||
						error.error == "Not logged in" ||
						error.error == "Not logged in." ||
						error.error == "Connection refused: Server unavailable" ||
						/blocked login|server unavailable|connection closed|closed unexpectedly|temporar|timeout|timed out|ECONN|ETIMEDOUT|socket hang up|getseqid failed| MQTT/i.test(listenErrorText);
					if (isTransientListenError) {
						const authLost = /not logged in/i.test(listenErrorText);
						if (authLost)
							log.err("NOT LOGGEG IN", getText('login', 'notLoggedIn'), error);
						else
							log.warn("MQTT", "Connection dropped; retrying listener with the existing session.");
						global.responseUptimeCurrent = responseUptimeError;
						global.statusAccountBot = authLost ? 'can\'t login' : 'reconnecting';
						if (!isSendNotiErrorMessage && authLost) {
							await handlerWhenListenHasError({ api, threadModel, userModel, dashBoardModel, globalModel, threadsData, usersData, dashBoardData, globalData, error });
							isSendNotiErrorMessage = true;
						}

						if (global.KnightBot.config.autoRestartWhenListenMqttError)
							process.exit(2);
						else {
							// Neutralize the old callback so a late socket event from
							// the dead listener cannot start a second retry loop.
							const keyListen = Object.keys(callbackListenTime).pop();
							if (callbackListenTime[keyListen])
								callbackListenTime[keyListen] = () => { };
							const serverRefused = /server unavailable|connection refused/i.test(listenErrorText);
							scheduleListenerRetry(
								serverRefused ? "server-unavailable" : (authLost ? "auth" : "transport"),
								serverRefused
							);
						}
						return;
					}
					else if (error == "Connection closed." || error == "Connection closed by user.") /* by stopListening; */ {
						return;
					}
					else {
						await handlerWhenListenHasError({ api, threadModel, userModel, dashBoardModel, globalModel, threadsData, usersData, dashBoardData, globalData, error });
						return log.err("LISTEN_MQTT", getText('login', 'callBackError'), error);
					}
				}
				global.responseUptimeCurrent = responseUptimeSuccess;
				global.statusAccountBot = 'good';
				markMqttReady();
				if (event && event.type == "ready") return;
				markMqttTraffic();


				const configLog = global.KnightBot.config.logEvents;
				if (isSendNotiErrorMessage == true)
					isSendNotiErrorMessage = false;

				// "whiteListMode": {
				// 	"enable": false,
				// 	"whiteListIds": [],
				// 	"notes": "if you enable this feature, only the ids in the whiteListIds list can use the bot"
				// },
				// "whiteListModeThread": {
				// 	"enable": false,
				// 	"whiteListThreadIds": [],
				// 	"notes": "if you enable this feature, only the thread in the whiteListThreadIds list can use the bot",
				// 	"how_it_work": "if you enable both whiteListMode and whiteListModeThread, the system will check if the user is in whiteListIds, then check if the thread is in whiteListThreadIds, if one of the conditions is true, the user can use the bot"
				// },

				// "if you enable both whiteListMode and whiteListModeThread, the system will check if the user is in whiteListIds, then check if the thread is in whiteListThreadIds, if one of the conditions is true, the user can use the bot"
				// const whitelistMode = config.whiteListMode?.enable === true;
				// const whitelistModeThread = config.whiteListModeThread?.enable === true;
				// const isWhitelistedSender = config.whiteListMode?.whiteListIds.includes(event.senderID);
				// const isWhitelistedThread = config.whiteListModeThread?.whiteListThreadIds.includes(event.threadID);

				// if (
				// 	(whitelistMode && whitelistModeThread && !isWhitelistedSender && !isWhitelistedThread) ||
				// 	(whitelistMode && !isWhitelistedSender) ||
				// 	(whitelistModeThread && !isWhitelistedThread)
				// ) {
				// 	return;
				// }

				if (
					global.KnightBot.config.whiteListMode?.enable == true
					&& global.KnightBot.config.whiteListModeThread?.enable == true
					// admin
					&& !global.KnightBot.config.adminBot.includes(event.senderID)
				) {
					if (
						!global.KnightBot.config.whiteListMode.whiteListIds.includes(event.senderID)
						&& !global.KnightBot.config.whiteListModeThread.whiteListThreadIds.includes(event.threadID)
						// admin
						&& !global.KnightBot.config.adminBot.includes(event.senderID)
					)
						return;
				}
				else if (
					global.KnightBot.config.whiteListMode?.enable == true
					&& !global.KnightBot.config.whiteListMode.whiteListIds.includes(event.senderID)
					// admin
					&& !global.KnightBot.config.adminBot.includes(event.senderID)
				)
					return;
				else if (
					global.KnightBot.config.whiteListModeThread?.enable == true
					&& !global.KnightBot.config.whiteListModeThread.whiteListThreadIds.includes(event.threadID)
					// admin
					&& !global.KnightBot.config.adminBot.includes(event.senderID)
				)
					return;

				// check if listenMqtt loop
				// A duplicate messageID means another listener already handled it.
				// Skip it here; otherwise the command runs once and the duplicate
				// only produces the global "wait N seconds" spam-guard reply.
				if (isDuplicateMessage(event)) {
					Object.keys(callbackListenTime).slice(0, -1).forEach(key => {
						callbackListenTime[key] = () => { };
					});
					return;
				}


				if (configLog.disableAll === false && configLog[event.type] !== false) {
					// hide participantIDs (it is array too long)
					const participantIDs_ = [...event.participantIDs || []];
					if (event.participantIDs)
						event.participantIDs = 'Array(' + event.participantIDs.length + ')';

					console.log(colors.green((event.type || "").toUpperCase() + ":"), jsonStringifyColor(event, null, 2));

					if (event.participantIDs)
						event.participantIDs = participantIDs_;
				}

				if ((event.senderID && dataGban[event.senderID] || event.userID && dataGban[event.userID])) {
					if (event.body && event.threadID) {
						const prefix = getPrefix(event.threadID);
						if (event.body.startsWith(prefix))
							return api.sendMessage(getText('login', 'userBanned'), event.threadID);
						return;
					}
					else
						return;
				}

				const handlerAction = require("../handler/handlerAction.js")(api, threadModel, userModel, dashBoardModel, globalModel, usersData, threadsData, dashBoardData, globalData);

				if (hasBanned === false)
					handlerAction(event);
				else
					return log.err('GBAN', getText('login', 'youAreBanned'));
			}
			// ————————————————— CREATE CALLBACK ————————————————— //
			function createCallBackListen(key) {
				key = randomString(10) + (key || Date.now());
				callbackListenTime[key] = callBackListen;
				return function (error, event) {
					callbackListenTime[key](error, event);
				};
			}
			// ———————————————————— START BOT ———————————————————— //
			await stopListening();
			try { if (typeof api.setOptions == "function") api.setOptions({ emitReady: true }); } catch (e) { /* ignore */ }
			global.KnightBot.Listening = api.listenMqtt(createCallBackListen());
			global.KnightBot.callBackListen = callBackListen;
			// ——————————————————— UPTIME ——————————————————— //
			if (global.KnightBot.config.serverUptime.enable == true && !global.KnightBot.config.dashBoard?.enable && !global.serverUptimeRunning) {
				const http = require('http');
				const express = require('express');
				const app = express();
				const server = http.createServer(app);
				const html = `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>ᴋɴꫝɢʜᴛʙᴏᴛ</title><style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0d131f;color:#e2e8f0;font-family:Segoe UI,Arial,sans-serif;text-align:center}h1{color:#f472b6;font-size:42px;margin:0 0 8px}p{color:#94a3b8;margin:4px 0}a{color:#22d3ee}</style></head><body><div><h1>ᴋɴꫝɢʜᴛʙᴏᴛ</h1><p>Bot is running.</p><p><a href="/uptime">/uptime</a></p><p>ᴋɴꫝɢʜᴛʙᴏᴛ ᴍᴀᴅᴇ ʙʏ 0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ</p></div></body></html>`;
				const PORT = Number(process.env.PORT) || global.KnightBot.config.dashBoard?.port || (!isNaN(global.KnightBot.config.serverUptime.port) && global.KnightBot.config.serverUptime.port) || 3001;
				app.get('/', (req, res) => res.send(html));
				app.get('/uptime', global.responseUptimeCurrent);
				let nameUpTime;
				try {
					nameUpTime = `https://${process.env.REPL_OWNER ?
						`${process.env.REPL_SLUG}.${process.env.REPL_OWNER}.repl.co` :
						process.env.API_SERVER_EXTERNAL == "https://api.glitch.com" ?
							`${process.env.PROJECT_DOMAIN}.glitch.me` :
							`localhost:${PORT}`}`;
					nameUpTime.includes('localhost') && (nameUpTime = nameUpTime.replace('https', 'http'));
					await server.listen(PORT);
					log.info("UPTIME", getText('login', 'openServerUptimeSuccess', nameUpTime));
					if (global.KnightBot.config.serverUptime.socket?.enable == true)
						require('./socketIO.js')(server);
					global.serverUptimeRunning = true;
				}
				catch (err) {
					log.err("UPTIME", getText('login', 'openServerUptimeError'), err);
				}
			}


			// ———————————————————— RESTART LISTEN ———————————————————— //
			if (restartListenMqtt.enable == true) {
				if (restartListenMqtt.logNoti == true) {
					log.info("LISTEN_MQTT", getText('login', 'restartListenMessage', convertTime(restartListenMqtt.timeRestart, true)));
					log.info("BOT_STARTED", getText('login', 'startBotSuccess'));

					logColor("#f5ab00", character);
				}
				const restart = setInterval(async function () {
					if (restartListenMqtt.enable == false) {
						clearInterval(restart);
						return log.warn("LISTEN_MQTT", getText('login', 'stopRestartListenMessage'));
					}
					try {
						// Healthy socket: leave it alone. Tearing down a working
						// connection every hour is an extra Facebook knock and
						// a deaf window for nothing - the socket only gets
						// recreated when it actually drops (backoff retry).
						const liveClient = api && api.ctx && api.ctx.mqttClient;
						if (liveClient && liveClient.connected) return;
						// A pending error retry would open a second listener right
						// after this controlled restart. Cancel it first.
						cancelListenerRetry();
						listenerRetryAttempt = 0;
						await stopListening();
						await sleep(1000);
						global.KnightBot.Listening = api.listenMqtt(createCallBackListen());
						log.info("LISTEN_MQTT", getText('login', 'restartListenMessage2'));
					}
					catch (e) {
						log.err("LISTEN_MQTT", getText('login', 'restartListenMessageError'), e);
					}
				}, restartListenMqtt.timeRestart);
				global.intervalRestartListenMqtt = restart;
			}
			require('../autoUptime.js');
		});
	})(appState);

	// Always watch account.txt for an externally pasted state (e.g. a new
	// account after the old bot ID was suspended). This must not depend on
	// autoReloginWhenChangeAccount, which is off in the deployed config.
	// Registered once only: startBot() is called again on every relogin.
	if (!global.__knightbotAccountWatcher) {
		global.__knightbotAccountWatcher = true;
		setTimeout(function () {
			try {
				watch(dirAccount, async (type) => {
					// Editors and git deployments can replace the file via
					// rename instead of firing a plain change event.
					if (type !== 'change' && type !== 'rename') return;
					try {
						const currentMtime = fs.statSync(dirAccount).mtimeMs;
						// Ignore the bot's own write window and unchanged mtime.
						if (currentMtime === latestChangeContentAccount ||
							changeFbStateByCode || Date.now() < selfWriteUntil) return;

						const currentRaw = fs.readFileSync(dirAccount, "utf8");
						// A deploy/sync can rewrite the same cookies with a new
						// mtime. That is not a new account - do not relogin.
						if (currentRaw === lastWrittenStateRaw ||
							sameAppState(lastWrittenStateRaw, currentRaw)) {
							lastWrittenStateRaw = currentRaw;
							latestChangeContentAccount = currentMtime;
							return;
						}
						// Validate BEFORE touching the live session: a partial
						// paste or wrong file must never log out a working bot.
						let valid = false;
						try {
							const parsed = JSON.parse(currentRaw);
							const list = Array.isArray(parsed) ? parsed : [];
							const byKey = (k) => list.some(i => i && i.key === k && i.value);
							valid = byKey("c_user") && byKey("xs");
						} catch (_e) { valid = false; }
						if (!valid) {
							log.warn("LOGIN FACEBOOK", "account.txt change ignored: not a valid FB state yet (keeping current session).");
							return;
						}
						lastWrittenStateRaw = currentRaw;
						latestChangeContentAccount = currentMtime;
						log.warn("LOGIN FACEBOOK", "New account.txt state detected. Switching to the new state.");
						// The pasted state becomes the backup right away, so an
						// older paste can never be restored over it later.
						try { stateBackup.saveFromFile(); } catch (_e) { /* backup is best effort */ }
						scheduleAccountRelogin("New FB state detected");
					}
					catch (err) {
						log.err("LOGIN FACEBOOK", "Could not read account.txt change", err);
					}
				});
			}
			catch (err) {
				log.err("LOGIN FACEBOOK", "Could not watch account.txt", err);
			}
		}, 3000);
	}
}

global.KnightBot.reLoginBot = startBot;
startBot().catch(err => {
	log.err("LOGIN FACEBOOK", "Startup failed", err && (err.message || err));
	// No retry loop with the same state: the supervisor's account poll
	// restarts us instantly when a fresh account.txt arrives.
	if (process.send) { try { process.send({ type: "ALL_ACCOUNTS_FAILED", reason: "state rejected" }); } catch (_e) { /* no supervisor */ } }
	log.warn("LOGIN FACEBOOK", "Waiting for a fresh account.txt paste; not retrying with the same state.");
	// Exit cleanly so the supervisor owns the offline page + instant retry on
	// paste, instead of a half-started child lingering behind a heartbeat.
	process.exit(3);
});
