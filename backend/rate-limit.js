// Two layers: an in-memory window per isolate, plus Cloudflare's Rate Limiting binding when configured.
// A client IP is used only as a salted hash held in memory; it is never written anywhere.
const WINDOW_MS = 60_000;
const hits = new Map();
let salt = null;

async function clientKey(request) {
  salt ??= crypto.randomUUID(); // rotates whenever the isolate restarts
  const ip = request.headers.get("cf-connecting-ip") ?? "unknown";
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(salt + ip));
  return Array.from(new Uint8Array(digest).slice(0, 12), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function isRateLimited(request, env, now = Date.now()) {
  const key = await clientKey(request);
  const limit = Number(env.RATE_LIMIT_PER_MINUTE) || 12;

  if (hits.size > 5000) {
    for (const [k, v] of hits) if (now - v.start >= WINDOW_MS) hits.delete(k);
    if (hits.size > 5000) hits.clear();
  }
  let entry = hits.get(key);
  if (!entry || now - entry.start >= WINDOW_MS) hits.set(key, (entry = { start: now, count: 0 }));
  if (++entry.count > limit) return true;

  if (env.RATE_LIMITER) {
    const { success } = await env.RATE_LIMITER.limit({ key });
    if (!success) return true;
  }
  return false;
}

export function resetRateLimits() {
  hits.clear();
}
