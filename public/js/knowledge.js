// Talks to the backend; if it is absent or unreachable, answers locally from the PUBLIC knowledge file.
import { API_URL } from "./config.js";
import { answerQuestion } from "./core/pipeline.js";

const base = API_URL === "/" ? "" : API_URL.replace(/\/+$/, "");
let publicKnowledge = null;

export class RateLimitedError extends Error {}

async function loadPublicKnowledge() {
  if (!publicKnowledge) {
    const response = await fetch(new URL("../data/knowledge.public.json", import.meta.url));
    if (!response.ok) throw new Error("knowledge_unavailable");
    publicKnowledge = await response.json();
  }
  return publicKnowledge;
}

const request = (path, init = {}) =>
  fetch(base + path, { ...init, credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(25_000) });

export async function checkStatus() {
  if (!API_URL) return "limited";
  try {
    const response = await request("/api/health");
    return response.ok && (await response.json()).mode === "ai" ? "ai" : "limited";
  } catch {
    return "limited";
  }
}

export async function ask(message, lang, lastTopics) {
  if (API_URL) {
    let response = null;
    try {
      response = await request("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message, lang, lastTopics }),
      });
    } catch { /* offline: fall through to local answers */ }
    if (response?.status === 429) throw new RateLimitedError();
    if (response?.ok) return response.json();
    // A rejected request (4xx) is not retried locally; a missing or failing backend is.
    if (response && response.status >= 400 && response.status < 500 && response.status !== 404) throw new Error("rejected");
  }
  const result = await answerQuestion(message, { kb: await loadPublicKnowledge(), uiLang: lang, lastTopics });
  return { ...result, offline: true };
}
