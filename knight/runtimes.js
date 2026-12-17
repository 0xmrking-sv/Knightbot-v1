"use strict";
// KnightBot multi-language runtimes

const { spawnSync } = require("child_process");
const path = require("path");

function hasBinary(cmd) {
	try {
		const r = spawnSync(cmd, ["--version"], { stdio: "ignore", timeout: 3000 });
		return !r.error;
	} catch (_) { return false; }
}

const LANGS = {
	js: { label: "JavaScript (Node)", file: "main.js", bins: ["node"] },
	javascript: { label: "JavaScript (Node)", file: "main.js", bins: ["node"] },
	python: { label: "Python", file: "main.py", bins: ["python3", "python"] },
	py: { label: "Python", file: "main.py", bins: ["python3", "python"] },
	php: { label: "PHP", file: "main.php", bins: ["php"] },
	java: { label: "Java", file: "Main.java", bins: ["javac", "java"] },
	sh: { label: "Shell", file: "main.sh", bins: ["sh", "bash"] },
	bash: { label: "Shell", file: "main.sh", bins: ["sh", "bash"] }
};

const CANONICAL = ["js", "python", "php", "java", "sh"];

function resolveRuntime(lang) {
	const key = String(lang || "").toLowerCase().trim();
	const def = LANGS[key];
	if (!def) return null;
	if (key === "java") {
		if (!hasBinary("javac") || !hasBinary("java")) return null;
		return { lang: "java", label: def.label, file: def.file, binary: "java", java: true };
	}
	for (const bin of def.bins) {
		if (hasBinary(bin)) return { lang: key === "javascript" ? "js" : key === "py" ? "python" : key, label: def.label, file: def.file, binary: bin, args: (dir) => [path.join(dir, def.file)] };
	}
	return null;
}

function detectRuntimes() {
	const out = {};
	for (const key of CANONICAL) out[key] = !!resolveRuntime(key);
	return out;
}

function runtimeList() {
	return CANONICAL.map((key) => ({ lang: key, label: LANGS[key].label, available: !!resolveRuntime(key) }));
}

module.exports = { LANGS, CANONICAL, resolveRuntime, detectRuntimes, runtimeList, hasBinary };
