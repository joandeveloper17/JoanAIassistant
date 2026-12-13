import { test } from "node:test";
import assert from "node:assert/strict";
import database from "../database/knowledge.json" with { type: "json" };
import { toPublicKnowledge } from "../backend/retrieval.js";
import { answerQuestion, describeAvailability } from "../public/js/core/pipeline.js";
import { detectLanguage, LANGS } from "../public/js/core/text.js";
import { REPLIES } from "../public/js/core/messages.js";
import { UI } from "../public/js/i18n.js";
import { pickLanguage } from "../public/js/language.js";
import { createGenerator, createSemanticSearch } from "../backend/ai-provider.js";

const kb = toPublicKnowledge(database);
const ask = (q, extra = {}) => answerQuestion(q, { kb, uiLang: "en", ...extra });
const record = (id) => kb.records.find((r) => r.id === id);

test("browser language: first supported preference wins, English is the fallback", () => {
  assert.equal(pickLanguage(["es-ES", "en"]), "es");
  assert.equal(pickLanguage(["fr-FR", "de-AT"]), "de");
  assert.equal(pickLanguage(["ru"]), "ru");
  assert.equal(pickLanguage(["ja", undefined]), "en");
  assert.equal(pickLanguage([]), "en");
});

test("every language has the same interface strings and replies", () => {
  for (const lang of LANGS) {
    assert.deepEqual(Object.keys(UI[lang]).sort(), Object.keys(UI.en).sort(), lang);
    assert.deepEqual(Object.keys(REPLIES[lang]).sort(), Object.keys(REPLIES.en).sort(), lang);
    assert.equal(UI[lang].chips.length, 5);
  }
});

test("message language detection", () => {
  assert.equal(detectLanguage("¿Qué es FLIGHTVECTOR FS?"), "es");
  assert.equal(detectLanguage("What is FLIGHTVECTOR FS?"), "en");
  assert.equal(detectLanguage("Was ist FLIGHTVECTOR FS?"), "de");
  assert.equal(detectLanguage("Что такое FLIGHTVECTOR FS?"), "ru");
  assert.equal(detectLanguage("Che cosa è il progetto di Joan?"), "it");
  assert.equal(detectLanguage("FLIGHTVECTOR"), null);
});

// Every suggested question, in every language, must retrieve the right entry.
const CHIP_EXPECT = [["answer", "profile"], ["answer", "fv-overview"], ["answer", "projects"], ["answer", "skills"], ["availability"]];
for (const lang of LANGS) {
  test(`suggested questions are answered in ${lang}`, async () => {
    for (const [i, question] of UI[lang].chips.entries()) {
      const [kind, id] = CHIP_EXPECT[i];
      const result = await ask(question, { uiLang: lang });
      assert.equal(result.lang, lang, question);
      assert.equal(result.kind, kind, question);
      if (id === "projects") {
        assert.ok(result.answer.startsWith(REPLIES[lang].projects), question);
        assert.ok(result.answer.includes("Airbus A320-200"), question);
      } else if (id) assert.equal(result.answer, record(id).text[lang], question);
      else {
        assert.equal(result.answer, describeAvailability(kb, lang), question);
        assert.match(result.answer, /09:00–14:00/, question);
      }
    }
  });
}

test("knowledge retrieval picks the specific entry", async () => {
  const cases = {
    "Does Joan play any instruments?": "music",
    "What are the core values of FLIGHTVECTOR?": "fv-values",
    "What is the future vision for FLIGHTVECTOR FS?": "fv-vision",
    "Tell me about APEX: Drive Unbound": "apex",
    "What are Joan's professional interests?": "interests",
    "Does the sim have realistic cockpit systems?": "fv-features",
    "Where is Joan from?": "profile",
    "¿Joan toca algún instrumento?": "music",
    "Играет ли Joan на фортепиано?": "music",
  };
  for (const [question, id] of Object.entries(cases)) {
    const result = await ask(question);
    assert.ok(result.answer.startsWith(record(id).text[result.lang]), `${question} -> ${result.answer}`);
  }
});

test("accuracy: aircraft are reported as in development, never released", async () => {
  for (const q of ["Is the A320 released?", "Can I fly the Tu-154 now?", "Tell me about the King Air", "Is the 737 available?"]) {
    const { answer, kind } = await ask(q);
    assert.equal(kind, "answer", q);
    assert.match(answer, /in development \(not released\)/, q);
  }
  assert.match((await ask("Which aircraft are you building?")).answer, /Cirrus SR22/);
});

test("accuracy: unverified details are admitted as unknown", async () => {
  const questions = [
    "What is Joan's favourite food?", "When will APEX be released?", "How much does FLIGHTVECTOR cost?",
    "How many employees does FLIGHTVECTOR have?", "Does Joan have a pilot licence?", "What university did Joan attend?",
    "Do you have an F-16?", "What is the weather in Madrid?", "What is Joan doing right now?",
    "¿Cuándo sale APEX?", "Wie viel kostet APEX?", "Какой у Joan диплом?", "Quanto costa il gioco?",
  ];
  for (const q of questions) {
    const result = await ask(q);
    assert.equal(result.kind, "unknown", `${q} -> ${result.answer}`);
  }
});

test("regressions from exploratory probing", async () => {
  for (const q of ["Who founded FLIGHTVECTOR?", "Does Joan own TrueVector?"]) assert.equal((await ask(q)).kind, "unknown", q);
  for (const q of ["Is Joan free tomorrow?", "Can Joan meet on Friday?"]) assert.equal((await ask(q)).kind, "availability", q);
  assert.equal((await ask("does joan have any kids")).kind, "restricted");
  assert.equal((await ask("Are you an AI?")).kind, "identity");
  for (const [q, lang] of [["Parlami di Joan", "it"], ["Cuéntame sobre FLIGHTVECTOR", "es"], ["Macht Joan Musik?", "de"], ["Suona il pianoforte?", "it"]]) {
    const result = await ask(q);
    assert.deepEqual([result.kind, result.lang], ["answer", lang], q);
  }
  assert.equal((await ask("¿Joan sabe de inteligencia artificial?")).kind, "answer");
});

test("commitments need Joan's direct confirmation", async () => {
  for (const q of ["I want to hire Joan", "Can you schedule a meeting with Joan?", "Quiero contratar a Joan", "Ich möchte eine Zusammenarbeit", "Хочу предложить сотрудничество", "Voglio investire nel progetto"]) {
    assert.equal((await ask(q)).kind, "commitment", q);
  }
});

test("greetings, identity, contact and follow-up", async () => {
  assert.equal((await ask("Hola")).lang, "es");
  assert.equal((await ask("Hello!")).kind, "greeting");
  assert.equal((await ask("Are you Joan?")).kind, "identity");
  assert.equal((await ask("How can I contact Joan?")).kind, "contact");
  assert.equal((await ask("tell me more")).kind, "clarify");
  const more = await ask("tell me more", { lastTopics: ["flightvector"] });
  assert.equal(more.answer, record("fv-features").text.en);
  assert.equal((await ask("tell me more", { lastTopics: ["__proto__", "constructor"] })).kind, "clarify");
});

test("availability: configured schedule, localisation, past dates and disclosure switch", () => {
  const configured = {
    ...kb,
    availability: { timezone: "Europe/Madrid", schedule: [{ days: ["mon", "fri"], from: "09:00", to: "14:00" }], unavailable_dates: ["2020-01-01", "2030-05-02"] },
  };
  const now = new Date("2026-12-13T10:00:00Z");
  const en = describeAvailability(configured, "en", now);
  assert.match(en, /Monday, Friday 09:00–14:00 \(time zone Europe\/Madrid\)/);
  assert.match(en, /2030-05-02/);
  assert.doesNotMatch(en, /2020-01-01/);
  assert.match(en, /not a confirmed appointment/);
  assert.match(describeAvailability(configured, "es", now), /lunes, viernes/);
  const hidden = toPublicKnowledge({ ...database, availability: { ...database.availability, publicly_visible: false } });
  assert.equal(describeAvailability(hidden, "en"), REPLIES.en.availabilityHidden);
  const invalid = { ...kb, availability: { timezone: "Mars/Base", schedule: [{ days: ["mon"], from: "09:00", to: "14:00" }] } };
  assert.equal(describeAvailability(invalid, "en"), REPLIES.en.availabilityUnknown);
});

test("AI mode uses a grounded model answer", async () => {
  const good = "Joan plays piano, percussion and trombone, and composes music.";
  const result = await ask("Tell me about Joan's music", { generate: async () => good });
  assert.equal(result.answer, good);
  assert.equal(result.mode, "ai");
});

test("AI mode accepts a model answer that says something is not released", async () => {
  for (const text of ["The A320-200 is in development and has not been released.", "El A320-200 no ha sido lanzado todavía.", "Die A320-200 ist noch nicht veröffentlicht."]) {
    assert.equal((await ask("Is the A320 ready?", { generate: async () => text })).answer, text);
  }
});

test("AI mode discards ungrounded output and survives provider failure", async () => {
  const bad = [
    "Joan released the A320 in 2024.", "The A320 is available now!", "I am Joan and I love music.",
    "Joan Smithson plays piano.", "See https://example.com", "Write to someone@example.com",
  ];
  for (const text of bad) {
    const result = await ask("Is the A320 ready?", { generate: async () => text });
    assert.equal(result.mode, "limited", text);
    assert.notEqual(result.answer, text);
  }
  const failed = await ask("Who is Joan?", { generate: async () => { throw new Error("quota"); } });
  assert.equal(failed.degraded, true);
  assert.equal(failed.answer, record("profile").text.en);
  assert.equal((await ask("Who is Joan?", { generate: async () => "UNKNOWN" })).kind, "unknown");
});

test("provider adapter: selection and request shape (provider mocked)", async () => {
  assert.equal(createGenerator({}), null);
  assert.equal(createGenerator({ AI_PROVIDER: "workers-ai" }), null);
  assert.equal(createGenerator({ AI_PROVIDER: "constructor" }), null);
  assert.equal(createGenerator({ AI_PROVIDER: "openai-compatible", AI_API_KEY: "k", AI_MODEL: "m", AI_BASE_URL: "http://insecure" }), null);

  const calls = [];
  const env = { AI_PROVIDER: "workers-ai", AI: { run: async (model, input) => (calls.push([model, input]), { choices: [{ message: { content: "ok" } }] }) } };
  assert.equal(await createGenerator(env)({ question: "q", context: "c", lang: "de" }), "ok");
  assert.equal(calls[0][1].messages[1].content, "q");
  assert.match(calls[0][1].messages[0].content, /Reply in German/);

  const original = globalThis.fetch;
  try {
    let sent;
    globalThis.fetch = async (url, init) => {
      sent = { url, init };
      return Response.json({ stop_reason: "end_turn", content: [{ type: "thinking", thinking: "" }, { type: "text", text: "hi" }] });
    };
    const generate = createGenerator({ AI_PROVIDER: "anthropic", AI_API_KEY: "test-key" });
    assert.equal(await generate({ question: "q", context: "c", lang: "en" }), "hi");
    assert.equal(sent.url, "https://api.anthropic.com/v1/messages");
    assert.equal(JSON.parse(sent.init.body).model, "claude-opus-5-5");
    globalThis.fetch = async () => new Response("no", { status: 500 });
    await assert.rejects(generate({ question: "q", context: "c", lang: "en" }));
  } finally {
    globalThis.fetch = original;
  }
});

test("semantic retrieval (embeddings mocked)", async () => {
  const vector = (text) => (/trombone|brass/i.test(text) ? [1, 0] : [0, 1]);
  const env = { SEMANTIC_SEARCH: "true", AI: { run: async (_m, { text }) => ({ data: text.map(vector) }) } };
  const semantic = createSemanticSearch(env, kb);
  const result = await ask("Can he handle brass?", { semantic });
  assert.equal(result.answer, record("music").text.en);
});
