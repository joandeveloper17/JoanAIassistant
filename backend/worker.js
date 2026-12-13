import database from "../database/knowledge.json" with { type: "json" };
import { answerQuestion } from "../public/js/core/pipeline.js";
import { toPublicKnowledge, loadFromD1 } from "./retrieval.js";
import { parseChatRequest, HttpError } from "./validation.js";
import { isRateLimited } from "./rate-limit.js";
import { createGenerator, createSemanticSearch } from "./ai-provider.js";

const SECURITY_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "content-security-policy": "default-src 'none'; frame-ancestors 'none'",
  "strict-transport-security": "max-age=31536000; includeSubDomains",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "referrer-policy": "no-referrer",
  "permissions-policy": "geolocation=(), camera=(), microphone=()",
  "cross-origin-resource-policy": "cross-origin",
  vary: "Origin",
};

const list = (value) => String(value ?? "").split(",").map((s) => s.trim()).filter(Boolean);

function allowedOrigin(request, env) {
  const origin = request.headers.get("origin");
  if (!origin) return null;
  if (origin === new URL(request.url).origin) return origin;
  return list(env.ALLOWED_ORIGINS).includes(origin) ? origin : null;
}

function respond(status, body, origin, extra = {}) {
  const headers = { ...SECURITY_HEADERS, ...extra };
  if (origin) headers["access-control-allow-origin"] = origin;
  return new Response(body === null ? null : JSON.stringify(body), { status, headers });
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    const origin = allowedOrigin(request, env);
    try {
      if (pathname === "/api/health" && request.method === "GET") {
        return respond(200, { status: "ok", mode: createGenerator(env) ? "ai" : "limited" }, origin);
      }
      if (pathname !== "/api/chat") return respond(404, { error: "not_found" }, origin);

      if (request.method === "OPTIONS") {
        if (!origin) return respond(403, { error: "forbidden_origin" });
        return respond(204, null, origin, {
          "access-control-allow-methods": "POST",
          "access-control-allow-headers": "content-type",
          "access-control-max-age": "86400",
        });
      }
      if (request.method !== "POST") return respond(405, { error: "method_not_allowed" }, origin, { allow: "POST" });
      // CORS alone does not stop a request from being processed; reject other sites outright.
      if (!origin) return respond(403, { error: "forbidden_origin" });
      if (await isRateLimited(request, env)) return respond(429, { error: "rate_limited" }, origin, { "retry-after": "60" });

      const { message, lang, lastTopics } = await parseChatRequest(request);
      const header = request.headers.get("accept-language")?.slice(0, 2).toLowerCase();
      const kb = toPublicKnowledge(env.DB ? await loadFromD1(env.DB) : database);

      const result = await answerQuestion(message, {
        kb,
        uiLang: lang ?? header,
        lastTopics,
        forbiddenTerms: list(env.FORBIDDEN_TERMS),
        generate: createGenerator(env),
        semantic: createSemanticSearch(env, kb),
      });
      return respond(200, result, origin);
    } catch (error) {
      if (error instanceof HttpError) return respond(error.status, { error: error.code }, origin);
      // Log the error class only: never the message, body or visitor details.
      console.error("request_failed", error?.name ?? "Error");
      return respond(500, { error: "server_error" }, origin);
    }
  },
};
