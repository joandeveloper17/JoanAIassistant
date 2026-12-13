// Detection order: the visitor's own choice, then browser languages, then English.
// IP geolocation is deliberately not used: it says little about language and needs IP processing.
import { LANGS } from "./core/text.js";

const KEY = "lang"; // sessionStorage only: a manual choice, gone when the tab closes.

export function pickLanguage(preferences = []) {
  for (const tag of preferences) {
    const base = String(tag ?? "").toLowerCase().split(/[-_]/)[0];
    if (LANGS.includes(base)) return base;
  }
  return "en";
}

export function initialLanguage() {
  try {
    const saved = sessionStorage.getItem(KEY);
    if (LANGS.includes(saved)) return saved;
  } catch { /* storage can be blocked */ }
  return pickLanguage([...(navigator.languages ?? []), navigator.language]);
}

export function rememberLanguage(lang) {
  try {
    sessionStorage.setItem(KEY, lang);
  } catch { /* storage can be blocked */ }
}
