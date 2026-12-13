# Privacy and data flows

This describes what the code does. It is not a legal assessment and makes no claim of GDPR compliance.

## What the application does not do

No accounts, profiles, cookies, analytics, stored chat history, conversation logging or training on conversations.
The only browser storage is the manually chosen language, in `sessionStorage`, cleared with the tab.

## Where data goes

| Step | Data | Who processes it |
|---|---|---|
| Loading the site | IP address, browser headers | GitHub Pages (or Cloudflare), under their own logging policies |
| Asking a question (backend configured) | Question, language, previous topic names, headers, IP | Cloudflare Workers, in memory |
| Rate limiting | Salted hash of the IP | Worker memory (salt changes on restart); Cloudflare's rate limiter if enabled |
| AI mode | Question text and public knowledge entries (no IP or headers) | The configured provider: Cloudflare Workers AI by default |
| Limited mode in the browser | Nothing leaves the device | — |

The application does not use IP geolocation and never writes IP addresses or questions to storage. Workers
observability logs are disabled in `wrangler.toml`.

## Your responsibilities

- Read the provider's data-use and retention terms before enabling it, especially a third-party API.
- Update the in-site privacy notice (`public/js/i18n.js`) if the data flow changes.
- If visitors are in the EU, check what notice, legal basis and processor terms apply to you.
