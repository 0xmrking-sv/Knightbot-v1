"use strict";
// KnightBot multi-language runner: JS / Python / PHP / Java / Shell

const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");
const { resolveRuntime, runtimeList } = require("../../knight/runtimes");

const OWNER = "0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ";
const MAX_CODE = 8000;
const MAX_OUTPUT = 5500;

function timeoutMs() {
	const n = Number(process.env.KNIGHTBOT_RUN_TIMEOUT_MS) || 8000;
	return Math.min(30000, Math.max(1000, n));
}

function runProcess(cmd, args, cwd) {
	return new Promise((resolve) => {
		const child = spawn(cmd, args, { cwd, shell: false });
		let out = "";
		const timer = setTimeout(() => { try { child.kill("SIGKILL"); } catch (_) {} }, timeoutMs());
		child.stdout.on("data", (d) => { if (out.length < 65536) out += d; });
		child.stderr.on("data", (d) => { if (out.length < 65536) out += d; });
		child.on("error", (err) => { clearTimeout(timer); resolve({ code: -1, output: out + String(err && err.message || err) }); });
		child.on("close", (code) => { clearTimeout(timer); resolve({ code: code == null ? -1 : code, output: out }); });
	});
}

module.exports = {
	config: {
		name: "run",
		aliases: ["runcode", "run-code"],
		version: "1.0.0",
		author: OWNER,
		countDown: 3,
		role: 2,
		category: "System",
		shortDescription: "Run JS/Python/PHP/Java/Shell code (bot admin)",
		longDescription: "Multi-language code runner. Usage: run langs | run python print(1) | run js console.log(1) | run php <?php echo 1; | run java with public class Main | run sh echo hi. Timeout via KNIGHTBOT_RUN_TIMEOUT_MS.",
		guide: { en: "{pn}run langs\n{pn}run python print('hello')\n{pn}run js console.log(1+1)\n{pn}run php <?php echo 1;\n{pn}run sh echo hi" }
	},

	onStart: async function ({ message, args, event, role }) {
		if (Number(role || 0) < 2)
			return message.reply("⛔ Only bot admins/developers can use run.");

		const body = String((event && event.body) || "");
		let lang = "";
		let code = "";
		const fence = body.match(/```(\w*)\s*([\s\S]*?)```/);
		if (fence) {
			lang = fence[1] || args[0] || "";
			code = fence[2];
		} else {
			lang = String(args[0] || "").toLowerCase();
			code = args.slice(1).join(" ");
		}

		if (lang === "langs" || lang === "list" || lang === "") {
			const lines = runtimeList().map((r) => `${r.available ? "✅" : "❌"} ${r.lang} — ${r.label}`);
			return message.reply(`🧑‍💻 KnightBot runtimes on this host:\n${lines.join("\n")}\n\nUsage: run <lang> <code>\nOwner: ${OWNER}`);
		}

		const runtime = resolveRuntime(lang);
		if (!runtime)
			return message.reply(`❌ Language "${lang}" is not supported or not installed on this host. Reply "run langs" to see what is available.`);
		if (!String(code).trim())
			return message.reply(`Usage: run ${runtime.lang} <code>`);
		if (code.length > MAX_CODE)
			return message.reply(`❌ Code too long (max ${MAX_CODE} chars).`);

		const dir = fs.mkdtempSync(path.join(os.tmpdir(), "knightbot-run-"));
		try {
			const started = Date.now();
			const filePath = path.join(dir, runtime.file);
			fs.writeFileSync(filePath, code, "utf8");

			let result;
			if (runtime.java) {
				const compiled = await runProcess("javac", [filePath], dir);
				if (compiled.code !== 0)
					return message.reply(`☕ Java compile error:\n${compiled.output.slice(0, MAX_OUTPUT)}`);
				result = await runProcess("java", ["-cp", dir, "Main"], dir);
			} else {
				result = await runProcess(runtime.binary, runtime.args(dir), dir);
			}
			const ms = Date.now() - started;
			let output = String(result.output || "").trim();
			if (output.length > MAX_OUTPUT) output = output.slice(0, MAX_OUTPUT) + "\n…(truncated)";
			if (!output) output = "(no output)";
			return message.reply(`🧑‍💻 ${runtime.label} • ${ms}ms • exit ${result.code}\n\n${output}`);
		} finally {
			try { fs.rmSync(dir, { recursive: true, force: true }); } catch (_) {}
		}
	}
};
