"use strict";
// KnightBot languages

const fs = require("fs");
const path = require("path");
const brand = require("./brand");

const ROOT = path.join(__dirname, "..");
const DEFAULT_LANGUAGE = "en";

const LANGUAGES = {
	en: { code: "en", name: "English", native: "English", font: brand.BRAND_NAME },
	bn: { code: "bn", name: "Bengali", native: "বাংলা", font: brand.BRAND_NAME },
	vi: { code: "vi", name: "Vietnamese", native: "Tiếng Việt", font: brand.BRAND_NAME }
};

function normalizeLanguage(code) {
	return String(code || "").toLowerCase().replace(/[-_].*$/, "");
}

function resolveLanguage(code) {
	const normalized = normalizeLanguage(code);
	return LANGUAGES[normalized] ? normalized : DEFAULT_LANGUAGE;
}

function languageFileExists(code) {
	const c = resolveLanguage(code);
	return fs.existsSync(path.join(ROOT, "languages", c + ".lang")) ||
		fs.existsSync(path.join(ROOT, "languages", "cmds", c + ".js")) ||
		fs.existsSync(path.join(ROOT, "languages", "events", c + ".js"));
}

function hasLanguage(code) {
	const normalized = normalizeLanguage(code);
	return !!LANGUAGES[normalized] && languageFileExists(normalized);
}

function listLanguages() {
	return Object.values(LANGUAGES).map((lang) => ({ ...lang, available: languageFileExists(lang.code) }));
}

module.exports = { LANGUAGES, DEFAULT_LANGUAGE, normalizeLanguage, resolveLanguage, hasLanguage, languageFileExists, listLanguages };
