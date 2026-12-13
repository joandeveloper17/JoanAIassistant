// Local preview: serves the built site and runs the real Worker code on /api/*.
// AI bindings do not exist here, so it runs in limited knowledge mode unless AI_* env vars point at a provider.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join, extname, normalize, sep } from "node:path";
import { build } from "./build.mjs";
import worker from "../backend/worker.js";

const port = Number(process.env.PORT) || 8787;
const dist = await build({ apiUrl: process.env.API_URL ?? "/" });
const TYPES = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml" };

createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (url.pathname.startsWith("/api/")) {
      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 65536) return res.writeHead(413).end();
        chunks.push(chunk);
      }
      const request = new Request(url, {
        method: req.method,
        headers: { ...req.headers, "cf-connecting-ip": req.socket.remoteAddress },
        body: ["GET", "HEAD", "OPTIONS"].includes(req.method) ? undefined : Buffer.concat(chunks),
      });
      const response = await worker.fetch(request, process.env);
      res.writeHead(response.status, Object.fromEntries(response.headers));
      return res.end(Buffer.from(await response.arrayBuffer()));
    }
    const path = normalize(join(dist, url.pathname === "/" ? "index.html" : decodeURIComponent(url.pathname)));
    if (!path.startsWith(dist + sep)) return res.writeHead(403).end();
    const body = await readFile(path);
    res.writeHead(200, { "content-type": `${TYPES[extname(path)] ?? "application/octet-stream"}; charset=utf-8`, "x-content-type-options": "nosniff" });
    res.end(body);
  } catch {
    res.writeHead(404).end("Not found");
  }
}).listen(port, "127.0.0.1", () => console.log(`http://localhost:${port}`));
