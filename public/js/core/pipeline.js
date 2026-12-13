// The single question-answering pipeline, used by the Worker and by the in-browser offline fallback.
import { LANGS, normalize, detectLanguage } from "./text.js";
import { classifyRequest, isSafeOutput, isGroundedAnswer } from "./guard.js";
import { SMALL_TALK, COMMITMENT, CONTACT, AVAILABILITY, UNVERIFIABLE, MORE, TOPICS } from "./intents.js";
import { REPLIES } from "./messages.js";

const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

// 2024-01-01 was a Monday.
const dayName = (day, lang) =>
  new Intl.DateTimeFormat(lang, { weekday: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2024, 0, 1 + DAYS.indexOf(day))));

export function describeAvailability(kb, lang, now = new Date()) {
  const t = REPLIES[lang];
  if (kb.availabilityHidden) return t.availabilityHidden;
  const a = kb.availability;
  let tz = typeof a?.timezone === "string" ? a.timezone : null;
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz ?? "invalid" });
  } catch {
    tz = null;
  }
  const slots = (Array.isArray(a?.schedule) ? a.schedule : []).filter(
    (s) => Array.isArray(s?.days) && s.days.length && s.days.every((d) => DAYS.includes(d)) && TIME.test(s.from) && TIME.test(s.to) && s.from < s.to,
  );
  if (!tz || !slots.length) return t.availabilityUnknown;

  const schedule = slots.map((s) => `${s.days.map((d) => dayName(d, lang)).join(", ")} ${s.from}–${s.to}`).join("; ");
  const parts = [t.availability.replace("{schedule}", schedule).replace("{tz}", tz)];
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(now);
  const off = (a.unavailable_dates ?? []).filter((d) => DATE.test(d) && d >= today).sort().slice(0, 10);
  if (off.length) parts.push(t.unavailable.replace("{dates}", off.join(", ")));
  if (typeof a.appointment_note?.[lang] === "string") parts.push(a.appointment_note[lang]);
  parts.push(t.availabilityNote);
  return parts.join(" ");
}

function findAircraft(kb, n) {
  return kb.records.filter((r) => r.topic === "aircraft" && (r.aliases ?? []).some((al) => n.includes(normalize(al))));
}

/** Lexical retrieval: returns the matched topic names. */
export function matchTopics(kb, message) {
  const n = normalize(message);
  const topics = Object.keys(TOPICS).filter((t) => TOPICS[t].test(n));
  if (findAircraft(kb, n).length) topics.unshift("aircraft_named");
  return topics;
}

function selectRecords(kb, topics, message) {
  const byTopic = (topic) => kb.records.filter((r) => r.topic === topic);
  const has = (t) => topics.includes(t);
  if (has("aircraft_named")) return findAircraft(kb, normalize(message));
  if (has("apex")) return byTopic("apex");
  // "Vision" and "values" only mean the studio's when the studio is also mentioned.
  if (has("flightvector")) {
    if (has("flightvector_vision")) return byTopic("flightvector_vision");
    if (has("flightvector_values")) return byTopic("flightvector_values");
  }
  if (has("flightvector_features")) return byTopic("flightvector_features");
  if (has("aircraft")) return byTopic("aircraft");
  if (has("flightvector")) return byTopic("flightvector");
  if (has("music")) return byTopic("music");
  if (has("projects")) return [...byTopic("flightvector"), ...byTopic("apex"), ...byTopic("aircraft")];
  if (has("skills")) return byTopic("skills");
  if (has("interests")) return byTopic("interests");
  if (has("profile")) return byTopic("profile");
  return [];
}

export function composeAnswer(records, lang) {
  const t = REPLIES[lang];
  const aircraft = records.filter((r) => r.topic === "aircraft");
  const others = records.filter((r) => r.topic !== "aircraft");
  const line = (r) => `${r.name}: ${t.status[r.status] ?? t.status.unconfirmed}`;
  const parts = [];
  // A projects overview gets one short intro instead of every long entry.
  if (aircraft.length && others.length) parts.push(t.projects);
  else parts.push(...others.map((r) => r.text?.[lang] ?? r.text?.en).filter(Boolean));
  if (aircraft.length > 1) parts.push(`${t.aircraftList}\n${aircraft.map((r) => "• " + line(r)).join("\n")}`);
  else if (aircraft.length === 1) parts.push(line(aircraft[0]) + ".");
  return parts.join("\n\n");
}

/**
 * @param {string} message visitor text (already size-validated)
 * @param {object} options kb (PUBLIC data only), uiLang, lastTopics, forbiddenTerms, generate?, semantic?, now?
 */
export async function answerQuestion(message, options) {
  const { kb, uiLang, lastTopics = [], forbiddenTerms = [], generate, semantic, now } = options;
  const lang = detectLanguage(message) ?? (LANGS.includes(uiLang) ? uiLang : "en");
  const t = REPLIES[lang];
  const n = normalize(message);
  const reply = (answer, kind, extra = {}) => {
    const safe = isSafeOutput(answer, forbiddenTerms);
    return { answer: safe ? answer : t.unknown, kind: safe ? kind : "unknown", lang, mode: "policy", topics: [], ...extra };
  };

  const blocked = classifyRequest(message);
  if (blocked) return reply(t[blocked], blocked);
  for (const [kind, pattern] of Object.entries(SMALL_TALK)) if (pattern.test(n)) return reply(t[kind], kind);

  if (COMMITMENT.test(n)) return reply(t.commitment, "commitment");
  if (UNVERIFIABLE.test(n)) return reply(t.unknown, "unknown");
  let topics = matchTopics(kb, message);
  if (AVAILABILITY.test(n) && !topics.some((x) => x.startsWith("aircraft") || x === "apex" || x.startsWith("flightvector"))) {
    return reply(describeAvailability(kb, lang, now), "availability");
  }
  if (CONTACT.test(n)) {
    const url = kb.contact?.public_url;
    const extra = typeof url === "string" && url.startsWith("https://") ? t.contactUrl.replace("{url}", url) : "";
    return reply([t.contact, extra].filter(Boolean).join(" "), "contact");
  }

  if (!topics.length && MORE.test(n)) {
    // Topic ids sent by the client are honoured only if they are known topic names.
    topics = lastTopics.filter((x) => Object.hasOwn(TOPICS, x));
    if (!topics.length) return reply(t.clarify, "clarify");
    if (topics.includes("flightvector")) topics = ["flightvector_features"];
  }
  let records = selectRecords(kb, topics, message);

  if (!records.length && semantic) {
    try {
      records = await semantic(message);
      topics = [...new Set(records.map((r) => r.topic))];
    } catch {
      records = [];
    }
  }
  if (!records.length) return reply(t.unknown, "unknown");

  const local = composeAnswer(records, lang);
  const result = reply(local, "answer", { topics: topics.filter((x) => Object.hasOwn(TOPICS, x)), mode: "limited" });
  if (!generate || result.kind !== "answer") return result;

  try {
    const context = records
      .map((r) => r.text?.en ?? `${r.name}: ${REPLIES.en.status[r.status] ?? "status not confirmed"}.`)
      .concat(local)
      .join("\n");
    const generated = (await generate({ question: message, context, lang }))?.trim();
    if (!generated) return { ...result, degraded: true };
    if (/^["'*\s]*UNKNOWN\b/.test(generated)) return reply(t.unknown, "unknown", { mode: "ai" });
    const allowReleased = records.some((r) => r.status === "released");
    if (isGroundedAnswer(generated, context, { allowReleased }) && isSafeOutput(generated, forbiddenTerms)) {
      return { ...result, answer: generated, mode: "ai" };
    }
    // The model answered but failed verification: use the reviewed database text instead.
    return result;
  } catch {
    return { ...result, degraded: true };
  }
}
