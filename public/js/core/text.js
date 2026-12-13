export const LANGS = Object.freeze(["en", "es", "de", "ru", "it"]);

/** Lowercase, strip Latin diacritics (keeps Cyrillic й), collapse spaces, drop invisible characters. */
export function normalize(text) {
  return String(text)
    .normalize("NFKC")
    .replace(/[​-‏‪-‮⁠-⁤﻿­]/g, "")
    .toLowerCase()
    .replace(/ß/g, "ss")
    .replace(/ё/g, "е")
    .normalize("NFD")
    .replace(/([a-z])[̀-ͯ]+/g, "$1")
    .normalize("NFC")
    .replace(/[’‘`´]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

const STOPWORDS = {
  en: "the is are what who does do how when can you your about of and with tell me his he hello hi please which where have has any",
  es: "cuentame hablame sabe el la los las que quien es son como cuando puede puedes sobre de y con dime hola por favor cual donde tiene su esta estan para una un",
  de: "macht spielt der die das ist sind was wer wie wann kann kannst du uber und mit erzahl mir hallo bitte welche wo hat er sein seine ein eine arbeitet an gibt",
  it: "suona parlami il lo gli che chi e sono come quando puo puoi su di con dimmi ciao per favore quale dove ha suo sua della del una un sta cosa parlami",
};

const GREETINGS = [
  ["es", /^(hola|buenos dias|buenas|gracias|muchas gracias)(?!\p{L})/u],
  ["de", /^(hallo|guten (tag|morgen|abend)|danke|vielen dank)(?!\p{L})/u],
  ["it", /^(ciao|buongiorno|buonasera|salve|grazie)(?!\p{L})/u],
  ["en", /^(hello|hi|hey|thanks|thank you)(?!\p{L})/u],
];

/** Returns a supported language code when reasonably confident, otherwise null. */
export function detectLanguage(text) {
  const raw = String(text).toLowerCase();
  const n = normalize(text);
  const cyrillic = (n.match(/\p{Script=Cyrillic}/gu) ?? []).length;
  const latin = (n.match(/\p{Script=Latin}/gu) ?? []).length;
  // Project names are Latin, so a smaller share of Cyrillic is enough.
  if (cyrillic >= 3 && cyrillic >= latin * 0.3) return "ru";

  const greeting = GREETINGS.find(([, pattern]) => pattern.test(n) && n.split(" ").length <= 3);
  if (greeting) return greeting[0];

  const words = n.split(/[^\p{L}]+/u).filter(Boolean);
  const scores = Object.entries(STOPWORDS).map(([lang, list]) => {
    const set = new Set(list.split(" "));
    let score = words.filter((w) => set.has(w)).length;
    if (lang === "es" && /[¿¡ñ]/.test(raw)) score += 2;
    if (lang === "de" && /[äöüß]/.test(raw)) score += 2;
    return [lang, score];
  });
  scores.sort((a, b) => b[1] - a[1]);
  return (scores[0][1] >= 2 || /^(cuentame|hablame|macht|spielt|suona|parlami|erzahl)(?!\p{L})/u.test(n)) && scores[0][1] > scores[1][1] ? scores[0][0] : null;
}
