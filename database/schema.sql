DROP TABLE IF EXISTS knowledge;
CREATE TABLE knowledge (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('record', 'availability', 'contact_policy', 'field_policy')),
  -- No default: a row without a classification cannot be inserted.
  visibility TEXT NOT NULL CHECK (visibility IN ('PUBLIC', 'INTERNAL', 'CONFIDENTIAL', 'RESTRICTED')),
  body TEXT NOT NULL CHECK (json_valid(body))
);
