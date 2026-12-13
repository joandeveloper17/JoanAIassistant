# Architecture

```
Browser (static site)                     Cloudflare Worker
  app / chat / language / i18n              origin check → rate limit → validation
  knowledge.js ── POST /api/chat ────────▶  access filter (PUBLIC only) ◀── knowledge.json or D1
       │                                    pipeline ── AI adapter ──▶ model provider
       └─ backend absent or failing:
          same pipeline on knowledge.public.json (limited mode)
```

## Pipeline (`public/js/core/pipeline.js`)

1. Detect the question's language (fallback: selected UI language).
2. Policy guard: instruction attacks and private-information requests are refused before retrieval.
3. Fixed replies: greetings, identity, commitments, unverifiable details, availability, contact.
4. Retrieval: multilingual topic lexicon and aircraft aliases; optionally embeddings when the lexicon finds nothing.
5. Nothing found → "no verified information".
6. A database-text answer is composed.
7. AI mode: the model rephrases from the retrieved entries only. Its output is kept only if it passes the checks.
8. Output filter on everything.

## Decisions

- **Model last, database first.** The model never sees non-public data and cannot produce a refusal, availability
  or commitment answer. If it fails or misbehaves, the composed answer is used.
- **One pipeline, two hosts,** so offline behaviour cannot drift from the backend's.
- **Retrieval is mainly lexical.** It is predictable and costs nothing; unfamiliar phrasing ends in "no verified
  information" rather than a guess. `SEMANTIC_SEARCH=true` adds meaning-based matching with `bge-m3`.
- **Follow-ups** send only the previous topic names, never the transcript.
- **`public/` is separate from the rest** so Pages never serves the database, tests or config.

## Deviations from the suggested layout

`index.html`, `css/` and `js/` live under `public/`; shared logic is in `public/js/core/`; `scripts/build.mjs`
produces `dist/`.
