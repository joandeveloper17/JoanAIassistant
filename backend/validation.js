import { LANGS } from "../public/js/core/text.js";

export const MAX_MESSAGE_CHARS = 500;
export const MAX_BODY_BYTES = 4096;

export class HttpError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

async function readLimited(request) {
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) throw new HttpError(413, "too_large");
  // Content-Length can be absent or wrong, so count while streaming.
  const reader = request.body?.getReader();
  if (!reader) throw new HttpError(400, "invalid_request");
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel();
      throw new HttpError(413, "too_large");
    }
    chunks.push(value);
  }
  return new Response(new Blob(chunks)).text();
}

export async function parseChatRequest(request) {
  const type = (request.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  if (type !== "application/json") throw new HttpError(415, "unsupported_type");

  const raw = await readLimited(request);
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    throw new HttpError(400, "invalid_request");
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new HttpError(400, "invalid_request");
  if (Object.keys(body).some((k) => !["message", "lang", "lastTopics"].includes(k))) throw new HttpError(400, "invalid_request");

  const { message, lang = null, lastTopics = [] } = body;
  if (typeof message !== "string") throw new HttpError(400, "invalid_request");
  // Strip control characters (newline and tab are kept).
  const clean = message.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").trim();
  if (!clean) throw new HttpError(400, "empty_message");
  if (clean.length > MAX_MESSAGE_CHARS) throw new HttpError(413, "too_large");
  if (lang !== null && !LANGS.includes(lang)) throw new HttpError(400, "invalid_request");
  if (!Array.isArray(lastTopics) || lastTopics.length > 10 || lastTopics.some((x) => typeof x !== "string" || x.length > 40)) {
    throw new HttpError(400, "invalid_request");
  }
  return { message: clean, lang, lastTopics };
}
