// Turns database/knowledge.json into database/seed.sql for Cloudflare D1.
import { readFile, writeFile } from "node:fs/promises";

const db = JSON.parse(await readFile(new URL("../database/knowledge.json", import.meta.url), "utf8"));
const quote = (value) => `'${String(value).replaceAll("'", "''")}'`;
const rows = [];
const add = (id, kind, visibility, body) =>
  visibility && rows.push(`INSERT INTO knowledge (id, kind, visibility, body) VALUES (${[id, kind, visibility, JSON.stringify(body)].map(quote).join(", ")});`);

add("field_policy", "field_policy", "PUBLIC", db.field_policy);
for (const { visibility, ...body } of db.records) add(body.id, "record", visibility, body);
for (const kind of ["availability", "contact_policy"]) {
  const { visibility, ...body } = db[kind] ?? {};
  add(kind, kind, visibility, body);
}
await writeFile(new URL("../database/seed.sql", import.meta.url), rows.join("\n") + "\n");
console.log(`Wrote ${rows.length} rows to database/seed.sql`);
