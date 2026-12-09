// Läuft den Max-Server auf einem eigenen Rechner/VPS (Node 20+). Guthaben liegt in einer JSON-Datei.
//   ANTHROPIC_API_KEY=… OPENAI_API_KEY=… ELEVENLABS_API_KEY=… ELEVEN_VOICES='[{"id":"…","name":"…"}]' node server.mjs
// Hinter einen HTTPS-Proxy (Caddy, nginx) stellen: die App akzeptiert nur https://.
import http from "node:http";
import { Readable } from "node:stream";
import fs from "node:fs";
import { handle } from "./worker.js";

const PORT = Number(process.env.PORT || 8787);
const FILE = process.env.USAGE_FILE || "./usage.json";
let db = {};
try { db = JSON.parse(fs.readFileSync(FILE, "utf8")); } catch {}
let dirty = false;
const KV = {
  async get(k) { const v = db[k]; return v ? JSON.parse(v.v) : null; },
  async put(k, v) { db[k] = { v, t: Date.now() }; dirty = true; },
};
setInterval(() => {
  if (!dirty) return;
  const cutoff = Date.now() - 70 * 24 * 3600 * 1000;
  for (const k of Object.keys(db)) if (db[k].t < cutoff) delete db[k];
  fs.writeFileSync(FILE + ".tmp", JSON.stringify(db));
  fs.renameSync(FILE + ".tmp", FILE);
  dirty = false;
}, 5000).unref();

const env = { ...process.env, USAGE: KV };

http.createServer(async (req, res) => {
  try {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = chunks.length ? Buffer.concat(chunks) : undefined;
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) if (typeof v === "string") headers.set(k, v);
    const r = new Request("http://" + (req.headers.host || "localhost") + req.url, { method: req.method, headers, body: ["GET", "HEAD"].includes(req.method) ? undefined : body });
    const out = await handle(r, env, { waitUntil: (p) => p.catch(() => {}) });
    res.writeHead(out.status, Object.fromEntries(out.headers));
    if (out.body) Readable.fromWeb(out.body).pipe(res); else res.end();
  } catch (e) {
    res.writeHead(500, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: { code: "server", message: String(e && e.message || e) } }));
  }
}).listen(PORT, () => console.log("better/vok Max-Server läuft auf Port " + PORT));
