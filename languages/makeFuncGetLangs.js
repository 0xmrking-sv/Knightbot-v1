"use strict";
// KnightBot language loader: requested language merged over English fallback

const fs = require("fs-extra");
const log = require("../logger/log.js");
const path = require("path");
const { resolveLanguage } = require("../knight/languages");

function readLangFile(code) {
	const file = path.join(__dirname, code + ".lang");
	if (!fs.existsSync(file)) {
		if (code !== "en") log.warn("LANGUAGE", `Can't find language file ${code}.lang, using en.lang`);
		return [];
	}
	return fs.readFileSync(file, "utf-8")
		.split(/\r?\n|\r/)
		.filter(line => line && !line.trim().startsWith("#") && !line.trim().startsWith("//") && line != "");
}

function convertLangObj(languageData) {
	const obj = {};
	for (const sentence of languageData) {
		const getSeparator = sentence.indexOf('=');
		if (getSeparator < 0) continue;
		const itemKey = sentence.slice(0, getSeparator).trim();
		const itemValue = sentence.slice(getSeparator + 1, sentence.length).trim();
		const head = itemKey.slice(0, itemKey.indexOf('.'));
		const key = itemKey.replace(head + '.', '');
		const value = itemValue.replace(/\\n/gi, '\n');
		if (!obj[head])
			obj[head] = {};
		obj[head][key] = value;
	}
	return obj;
}

function loadLanguage(code) {
	const base = convertLangObj(readLangFile("en"));
	const resolved = resolveLanguage(code);
	if (resolved === "en") return base;
	const over = convertLangObj(readLangFile(resolved));
	for (const head of Object.keys(over))
		base[head] = { ...(base[head] || {}), ...over[head] };
	return base;
}

const configuredLanguage = (global.KnightBot && global.KnightBot.config && global.KnightBot.config.language) || "en";
global.language = loadLanguage(configuredLanguage);

function getText(head, key, ...args) {
	let langObj;
	if (typeof head == "object") {
		const langCode = head.lang;
		head = head.head;
		langObj = loadLanguage(langCode);
	}
	else {
		langObj = global.language;
	}
	if (!langObj[head]?.hasOwnProperty(key))
		return `Can't find text: "${head}.${key}"`;
	let text = langObj[head][key];
	for (let i = args.length - 1; i >= 0; i--)
		text = text.replace(new RegExp(`%${i + 1}`, 'g'), args[i]);

	return text;
}

module.exports = getText;
