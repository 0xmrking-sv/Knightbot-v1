// ============================================================
//  Made by 0xᴍʀᴋꫝɴɢ_ᴛᴀɴꫝɴ-ɪꜱʟᴀᴍ
//  GitHub: https://github.com/0xmrking-sv
// ============================================================

"use strict";

// KnightBot message effects: the 9 standard Messenger text effects
// (NONE:0, LOVE:1, GIFT_WRAP:2, CELEBRATION:3, FIRE:4, HALLOWEEN:5,
// NOM_NOM_DASH:6, NEW_YEARS:7, VALENTINES_DAY:8, ANTI_VALENTINES:9).
// Standard message effects only.
const SEND_EFFECTS = Object.freeze([
  { name: "love", label: "Hearts", id: 1, textEffectId: "1", styleName: "LOVE", aliases: ["hearts", "heart", "love"] },
  { name: "gift_wrap", label: "Gift box", id: 2, textEffectId: "2", styleName: "GIFTWRAP", aliases: ["gift", "gift-box", "giftwrap", "gift_wrap"] },
  { name: "celebration", label: "Celebration", id: 3, textEffectId: "4", styleName: "CELEBRATION", aliases: ["confetti", "celebrate", "celebration"] },
  { name: "fire", label: "Fire", id: 4, textEffectId: "3", styleName: "FIRE", aliases: ["flame", "fire"] },
  { name: "halloween", label: "Halloween", id: 5, textEffectId: "5", styleName: "HALLOWEEN", aliases: ["halloween"] },
  { name: "nom_nom_dash", label: "Nom Nom Dash", id: 6, textEffectId: "6", styleName: "NOM_NOM_DASH", aliases: ["nom_nom_dash", "nomnomdash", "nom-nom-dash", "nom_nom"] },
  { name: "new_years", label: "New Year", id: 7, textEffectId: "7", styleName: "NEW_YEARS", aliases: ["new_years", "newyears", "new-year"] },
  { name: "valentines_day", label: "Valentine's Day", id: 8, textEffectId: "8", styleName: "VALENTINES_DAY", aliases: ["valentines_day", "valentine", "valentines"] },
  { name: "anti_valentines", label: "Anti-Valentine's", id: 9, textEffectId: "9", styleName: "ANTI_VALENTINES", aliases: ["anti_valentines", "anti-valentines", "antivalentines"] }
]);
const SEND_BY_ID = new Map(SEND_EFFECTS.filter(e => e.id != null).map(e => [e.id, e]));
const SEND_BY_TOKEN = new Map();
for (const effect of SEND_EFFECTS) {
  for (const token of [effect.name, effect.styleName].concat(effect.aliases)) {
    if (token != null) SEND_BY_TOKEN.set(String(token).toLowerCase(), effect);
  }
}

function normalizeToken(value) {
  return String(value == null ? "" : value).trim().toUpperCase().replace(/\s+/g, "_");
}

// Resolves a name / alias / styleName / numeric id to its table entry.
function effectFromStyle(value) {
  if (value == null || value === "") return null;
  const token = normalizeToken(value);
  if (token === "NONE" || token === "0") return null;
  const numeric = Number(token);
  if (Number.isFinite(numeric) && /^\d+$/.test(token)) {
    if (SEND_BY_ID.has(numeric)) return Object.assign({}, SEND_BY_ID.get(numeric));
    return { name: null, label: null, id: numeric, styleName: null };
  }
  if (SEND_BY_TOKEN.has(token.toLowerCase())) {
    return Object.assign({}, SEND_BY_TOKEN.get(token.toLowerCase()));
  }
  return {
    name: token.toLowerCase(),
    label: null,
    id: null,
    styleName: token,
  };
}

class EffectError extends Error {
  constructor(message, code) {
    super(message);
    this.name = "EffectError";
    this.code = code || "INVALID_EFFECT";
    this.error = this.code;
  }
}

function resolveSendEffect(input) {
  const def = effectFromStyle(input);
  if (!def || !SEND_EFFECTS.some(e => e.name === def.name)) {
    throw new EffectError(
      `Unknown effect '${input}'. Valid send effects: ${SEND_EFFECTS.map(e => e.name).join(", ")}.`,
      "INVALID_EFFECT"
    );
  }
  return Object.assign({}, def, { powerUpStyle: def.id });
}

module.exports = {
  SEND_EFFECTS,
  effectFromStyle,
  resolveSendEffect,
  EffectError
};
