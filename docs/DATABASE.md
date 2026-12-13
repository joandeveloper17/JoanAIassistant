# Knowledge database (`database/knowledge.json`)

| Key | Content |
|---|---|
| `field_policy` | Visibility of each field name. A field not listed is never published. |
| `records[]` | Facts, one topic each. |
| `availability` | Schedule (see README). |
| `contact_policy` | `public_url`: an https contact page, or `null`. |

## Record fields

| Field | Meaning |
|---|---|
| `id` | Unique name |
| `visibility` | `PUBLIC`, `INTERNAL`, `CONFIDENTIAL` or `RESTRICTED`. **Required.** Only `PUBLIC` is retrieved. |
| `topic` | `profile`, `interests`, `skills`, `music`, `flightvector`, `flightvector_vision`, `flightvector_values`, `flightvector_features`, `apex`, `aircraft` |
| `status` | `confirmed`, `released`, `in_development`, `planned`, `unconfirmed` |
| `text` | The answer in `en`, `es`, `de`, `ru`, `it` (all five) |
| `name`, `aliases` | Aircraft only; aliases are what visitors type |
| `field_visibility` | Optional per-record override; can only restrict |

## Common edits

- **Release an aircraft:** set its `status` to `released`. Do this only when it is true.
- **Add an aircraft:** copy an `ac-…` line, change `id`, `name`, `aliases`.
- **Change a fact:** edit all five translations. They are what visitors see in limited mode.
- **A new topic** also needs a pattern in `public/js/core/intents.js` and a line in `selectRecords`.

## Rules

- Do not put private data in this file at all if the repository is public: the filter protects the website and
  API, not the repository.
- Names: "Joan" only, in Latin letters.

## Initial content choices to confirm

- All nine aircraft are `in_development`; APEX is `unconfirmed`.
- Availability is Monday–Friday 09:00–14:00 (Europe/Madrid), confirmed by Joan. No contact URL is set.
