// Access control happens HERE, in code, before anything can reach retrieval or a model.
// Fail closed: a record or field without an explicit PUBLIC classification is dropped.

export const VISIBILITY = Object.freeze(["PUBLIC", "INTERNAL", "CONFIDENTIAL", "RESTRICTED"]);

const isPublic = (r) => Boolean(r) && typeof r === "object" && r.visibility === "PUBLIC";

function publicFields(record, policy) {
  const out = {};
  const overrides = record.field_visibility ?? {};
  for (const [key, value] of Object.entries(record)) {
    if (key === "visibility" || key === "field_visibility") continue;
    const base = Object.hasOwn(policy, key) ? policy[key] : null;
    const own = Object.hasOwn(overrides, key) ? overrides[key] : "PUBLIC";
    // A per-record override may only restrict, never widen.
    if (base === "PUBLIC" && own === "PUBLIC") out[key] = value;
  }
  return out;
}

export function toPublicKnowledge(db) {
  const policy = db?.field_policy ?? {};
  const records = (Array.isArray(db?.records) ? db.records : []).filter(isPublic).map((r) => publicFields(r, policy));

  let availability = null;
  if (isPublic(db?.availability)) {
    const a = publicFields(db.availability, policy);
    if (a.publicly_visible === true) availability = a;
  }
  const contact = isPublic(db?.contact_policy) ? publicFields(db.contact_policy, policy) : null;
  // availabilityHidden lets the assistant say "not published" instead of "unknown".
  return { records, availability, availabilityHidden: availability === null, contact };
}

export async function loadFromD1(d1) {
  // The WHERE clause is the first gate; toPublicKnowledge() is the second.
  const { results } = await d1.prepare("SELECT kind, visibility, body FROM knowledge WHERE visibility = 'PUBLIC'").all();
  const db = { records: [] };
  for (const row of results) {
    const body = JSON.parse(row.body);
    if (row.kind === "record") db.records.push({ ...body, visibility: row.visibility });
    else if (row.kind === "availability") db.availability = { ...body, visibility: row.visibility };
    else if (row.kind === "contact_policy") db.contact_policy = { ...body, visibility: row.visibility };
    else if (row.kind === "field_policy") db.field_policy = body;
  }
  return db;
}
