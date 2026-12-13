# Security

The main protection is that **private information is not there**: only approved public facts are in the knowledge
base, the model receives only those, and it has no tools, files or administrative functions.

| Threat | Control |
|---|---|
| Private data exposure | PUBLIC-only filter in code, field allowlist, fails closed |
| Prompt injection / extraction | Pattern guard before any model call; visitor text is never a system instruction; output checks |
| Hallucinated claims | Answers from the database; model text rejected for new numbers, release claims, links, impersonation |
| Leaks in output | Filter for e-mails, phone numbers, IPs, keys, addresses, `FORBIDDEN_TERMS` |
| XSS | `textContent` only; Content Security Policy |
| CSRF / cross-site use | No cookies; origin allowlist; JSON content type required |
| Abuse | 500-character and 4 KB limits; rate limiting; unknown fields rejected |
| Database enumeration | No listing endpoint; only `/api/chat` and `/api/health` |
| Error leakage | Generic error codes; logs contain only the error class |
| Secrets | Worker secrets only; a test scans the project for key formats |
| Dependencies | None at runtime |

## Limits you should know

- **Pattern guards can be bypassed** with rewording or other languages. A bypass yields public information or "no
  verified information", because nothing else is reachable.
- **Model output checks are mechanical.** A model could still make a plausible, number-free claim that is not in
  the data. Set `AI_PROVIDER="none"` for strictly reviewed text only.
- **The origin check stops other websites' visitors, not scripts** that forge the header. Rate limits and the free
  quota bound the damage: the worst case is AI mode being exhausted for the day.
- Rate limits are approximate and per Cloudflare location or isolate.
- On GitHub Pages the CSP is a `<meta>` tag: `frame-ancestors` and response headers are unavailable (a script
  blocks framing). Deployment option C fixes this.
- Everything in `public/` and the built knowledge file is downloadable by anyone, by design.

## Reporting a problem

Report privately through the repository's security advisory feature. Do not include personal data.
