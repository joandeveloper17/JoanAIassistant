# Test report — 2026-12-13

Environment: Windows 11, Node 20.11.1, the desktop app's built-in browser. Nothing was deployed.

## Automated: 35 of 35 passed (`npm test`)

| Area | Covered |
|---|---|
| Functional | Language detection and fallback; five suggested questions in all five languages; retrieval; follow-ups; availability (schedule, past dates, disclosure off, bad time zone); commitments |
| Accuracy | Aircraft never reported as released; unverified details answered "no verified information"; ungrounded model output discarded |
| Security | Injection and private-information requests (five languages); false-positive check; fail-closed filter; output filter; XSS; CORS; methods and routes; size and type limits; rate limit; error leakage; build output; key-format scan |

The AI providers, embeddings, D1 and Cloudflare's rate limiter were **mocked**.

## Manual, in the browser (local server, limited mode)

| Check | Result |
|---|---|
| Spanish browser → Spanish interface | Pass |
| Suggested-question button, Enter key, Send button | Pass |
| Manual switch to Russian | Pass |
| Script injection typed in chat | Shown as text, not executed |
| Backend unreachable → local answer | Pass |
| HTTP 429 → localised message | Pass |
| CSP blocks requests to another site | Pass |
| No cookies, no `localStorage` | Pass |
| 375×812 emulation: no horizontal overflow | Pass |
| Console errors | None |

Contrast ratios (calculated): body 16.8, secondary text 7.7, visitor bubble 17.3, button 7.8, warning 9.2 — all above 4.5.

## Issues found and resolved

| Issue | Fix |
|---|---|
| "¿Joan toca algún instrumento?" answered as unknown | Added Spanish terms |
| "Weather in Madrid?" returned flight-simulator features | Narrowed the pattern |
| "Hola" answered in English | Greeting-based detection |
| Model text "available now" passed because the context said "not released" | Release check now ignores only negated phrases |
| "Who founded…", "Does Joan own…" returned a loosely related entry | Treated as unverified |
| Some short es/de/it questions answered in English | More detection cues |
| "Is Joan free tomorrow?", "children" questions | Routed to availability / privacy |
| `node --test tests/` would fail on Node 22 in CI | Test files listed explicitly |

## Not tested

- `wrangler deploy`, the GitHub Actions workflow, and any public URL.
- Any real model, real `bge-m3` output, or the 0.55 similarity threshold.
- D1: the seed script ran, but the SQL was not executed against SQLite or D1.
- Real Android/iOS devices, on-screen keyboards, tablet size, other browsers, screen readers.
- Translations were not reviewed by native speakers.
- Load testing or an independent security review.
