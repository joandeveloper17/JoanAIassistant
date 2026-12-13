# Joan — AI Representative

A multilingual (es, en, de, ru, it) public information assistant for Joan. No runtime dependencies.
It is **not deployed yet**; follow the steps below.

## Before you publish anything: keep the surname private

The code never contains it, but publishing can leak it in places the code does not control:

| Where | What to check |
|---|---|
| Git commits | Set a name and e-mail **for this repository** before the first commit: `git config user.name "Joan"` and `git config user.email "<your GitHub no-reply address>"` |
| GitHub user name | It appears in the Pages URL `https://<name>.github.io/...` |
| Cloudflare `workers.dev` subdomain | It appears in the API URL, visible to every visitor |
| Custom domain | Its name and WHOIS record |

Also set `FORBIDDEN_TERMS` (GitHub secret **and** Worker secret) to the surname: the build then fails, and the API
refuses to answer, if it ever appears.

## Run locally

Node 20.10 or newer.

```
npm test
npm run dev
```

Open http://localhost:8787. Locally there is no AI binding, so it runs in limited knowledge mode.

## Deploy (free tiers)

### A. Website only — limited knowledge mode, no accounts besides GitHub

1. Create a GitHub repository (GitHub Pages on the free plan needs it to be public) and push this folder to `main`.
2. Settings → Pages → Source: **GitHub Actions**.
3. The included workflow tests, builds and publishes `dist/`. Leave `API_URL` unset.

Answers come from the approved knowledge file, in the browser. No model is used.

### B. Add the Worker backend — AI mode

1. Create a free Cloudflare account. Install nothing globally; use `npx wrangler` (version 4.36 or newer).
2. In `wrangler.toml`, set `ALLOWED_ORIGINS` to your site's origin, e.g. `https://name.github.io` (no path, no trailing slash).
3. Deploy:
   ```
   npx wrangler login
   npx wrangler secret put FORBIDDEN_TERMS
   npx wrangler deploy
   ```
4. In the GitHub repository: Settings → Secrets and variables → Actions → variable `API_URL` = the Worker URL;
   secret `FORBIDDEN_TERMS`. Re-run the workflow.
5. Check `https://<worker>/api/health` returns `{"status":"ok","mode":"ai"}`, then ask a question on the site and
   confirm the status reads "Online · AI mode".

### C. Alternative: one Worker serves site and API

Gives real HTTP security headers (GitHub Pages cannot send them) and no CORS.
Uncomment `[assets]` in `wrangler.toml`, then:

```
API_URL=/ npm run build
npx wrangler deploy
```

(PowerShell: `$env:API_URL="/"; npm run build`.)

## Free-tier limits (checked 2026-12-13; they change)

- Workers Free: 100,000 requests/day, 10 ms CPU per request.
- Workers AI: 10,000 neurons/day, reset at 00:00 UTC. When used up, requests fail and the site answers in limited knowledge mode. AI inference is **not** unlimited.
- GitHub Pages: 1 GB site, 100 GB/month soft bandwidth.

## Secrets

Set with `npx wrangler secret put NAME`. Local development: `.dev.vars` (git-ignored); see `.env.example`.
Nothing secret goes in `public/`, `wrangler.toml` or `knowledge.json`.

## Change the AI provider

Edit `AI_PROVIDER` / `AI_MODEL` in `wrangler.toml` and redeploy.

| `AI_PROVIDER` | Needs | Cost |
|---|---|---|
| `workers-ai` (default, `@cf/zai-org/glm-4.7-flash`) | `[ai]` binding | free daily allocation |
| `openai-compatible` | `AI_BASE_URL` (https), `AI_MODEL`, secret `AI_API_KEY` | depends on the provider |
| `anthropic` (default model `claude-opus-5-5`) | secret `AI_API_KEY`; `AI_MODEL=claude-haiku-5-5` is far cheaper | paid |
| `none` | — | free, limited mode |

A different API shape needs one new entry in `PROVIDERS` in `backend/ai-provider.js`. Update the privacy notice
when you change provider.

## Update the knowledge base

Edit `database/knowledge.json`, run `npm test`, then redeploy **both** the Worker and the website. See
[docs/DATABASE.md](docs/DATABASE.md).

## Change availability

In `database/knowledge.json` → `availability`. Currently set to Monday–Friday 09:00–14:00, `Europe/Madrid`.
An empty `schedule` makes the assistant say it has no verified availability. Format:

```json
"schedule": [{ "days": ["mon", "tue", "wed", "thu", "fri"], "from": "09:00", "to": "14:00" }],
"unavailable_dates": ["2027-01-06"]
```

- `days`: `mon` … `sun`; times are 24-hour in `timezone` (IANA name).
- `"publicly_visible": false` disables disclosure entirely.

## Optional: Cloudflare D1

```
npx wrangler d1 create joan-knowledge
node scripts/seed-d1.mjs
npx wrangler d1 execute joan-knowledge --remote --file=database/schema.sql
npx wrangler d1 execute joan-knowledge --remote --file=database/seed.sql
```

Then uncomment `[[d1_databases]]` in `wrangler.toml`. D1 only feeds the Worker; the website's offline fallback is
still built from `knowledge.json`, so keep the two in step.

## Layout

```
public/            website (the only thing Pages publishes, via dist/)
  js/core/         shared pipeline: language, policy guard, intents, replies
backend/           Worker: access filter, validation, rate limit, AI adapter
database/          knowledge.json, D1 schema
scripts/  tests/  docs/  config/
```

More: [Architecture](docs/ARCHITECTURE.md) · [Database](docs/DATABASE.md) · [Test report](docs/TEST_REPORT.md) ·
[Privacy](PRIVACY.md) · [Security](SECURITY.md)
