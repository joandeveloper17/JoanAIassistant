// Builds dist/: copies public/, writes the PUBLIC-only knowledge file and the API endpoint.
//   API_URL          "" (no backend) | "/" (same origin) | "https://your-worker.workers.dev"
//   FORBIDDEN_TERMS  comma-separated strings that must never appear in the output
import { cp, readFile, writeFile, mkdir, rm, readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join, dirname } from "node:path";
import { toPublicKnowledge } from "../backend/retrieval.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

export async function build({ apiUrl = "", forbidden = [], outDir = join(root, "dist") } = {}) {
  let api = apiUrl.trim();
  if (api && api !== "/") {
    const url = new URL(api);
    if (url.protocol !== "https:") throw new Error("API_URL must use https");
    api = url.origin;
  }

  await rm(outDir, { recursive: true, force: true });
  await cp(join(root, "public"), outDir, { recursive: true });

  const db = JSON.parse(await readFile(join(root, "database", "knowledge.json"), "utf8"));
  const hidden = (db.records ?? []).filter((r) => r.visibility !== "PUBLIC").length;
  if (hidden) console.warn(`Warning: ${hidden} non-public record(s) in knowledge.json. Keep this repository private.`);
  await mkdir(join(outDir, "data"), { recursive: true });
  await writeFile(join(outDir, "data", "knowledge.public.json"), JSON.stringify(toPublicKnowledge(db)));

  await writeFile(join(outDir, "js", "config.js"), `export const API_URL = ${JSON.stringify(api)};\n`);
  if (api && api !== "/") {
    const file = join(outDir, "index.html");
    const html = await readFile(file, "utf8");
    await writeFile(file, html.replace("connect-src 'self'", `connect-src 'self' ${api}`));
  }

  const terms = forbidden.map((t) => t.trim().toLowerCase()).filter(Boolean);
  if (terms.length) {
    for (const entry of await readdir(outDir, { recursive: true, withFileTypes: true })) {
      if (!entry.isFile()) continue;
      const path = join(entry.parentPath ?? entry.path, entry.name);
      const content = (await readFile(path, "utf8")).toLowerCase();
      if (terms.some((t) => content.includes(t))) throw new Error(`Forbidden term found in ${path}. Build stopped.`);
    }
  }
  return outDir;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = await build({ apiUrl: process.env.API_URL ?? "", forbidden: (process.env.FORBIDDEN_TERMS ?? "").split(",") });
  console.log(`Built ${out}`);
}
