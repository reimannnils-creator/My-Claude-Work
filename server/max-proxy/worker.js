// ============================================================================
// better/vok Max-Server: gibt Max-Abonnenten Claude, ChatGPT und ElevenLabs (Stimme + Spracherkennung), ohne dass Schlüssel in der App liegen.
//
// Die App schickt als Ausweis die signierte StoreKit-Transaktion ihres Max-Abos (JWS) im Header
//   Authorization: Bearer <JWS>      (oder x-api-key: <JWS>, so sendet es die Anthropic-Schicht der App)
// Der Server prüft: Apples Signatur (Zertifikatskette bis Apple Root CA G3), Bundle, Produkt (…max.*), Ablaufdatum, nicht widerrufen.
// Dann zählt er das Monats-Guthaben je Abo (originalTransactionId) und reicht die Anfrage mit DEINEM Schlüssel an den Anbieter weiter.
//
// Läuft unverändert auf Cloudflare Workers (KV-Namespace „USAGE“) und in Node 20+ (server.mjs).
// Nur Web-Standards: fetch, Request, Response, crypto.subtle. Keine Abhängigkeiten.
// ============================================================================

// Apple Root CA - G3 (SHA-256 des Zertifikats). Quelle: https://www.apple.com/certificateauthority/AppleRootCA-G3.cer
const APPLE_ROOT_G3_SHA256 = "63343abfb89a6a03ebb57e9b3f5fa7be7c4f5c756f3017b3a8c488c3653e9179";
const OID_LEAF = [0x06, 0x0a, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x63, 0x64, 0x06, 0x0b, 0x01];        // 1.2.840.113635.100.6.11.1
const OID_INTERMEDIATE = [0x06, 0x0a, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x63, 0x64, 0x06, 0x02, 0x01]; // 1.2.840.113635.100.6.2.1

const DEFAULTS = {
  BUNDLE_ID: "com.nilsreimann.bettervok",
  PRODUCT_PREFIX: "com.nilsreimann.bettervok.max.",
  ALLOW_SANDBOX: "1",               // TestFlight und Sandbox-Käufe zulassen (zum Testen). Im Live-Betrieb auf "0" stellen.
  LIMIT_CHAT_TOKENS: "1500000",     // Token (Eingabe + Ausgabe) je Monat und Abo
  LIMIT_TTS_CHARS: "150000",        // Zeichen Sprachausgabe je Monat
  LIMIT_STT_SECONDS: "3600",        // Sekunden Spracherkennung je Monat
  MAX_OUT_TOKENS: "4000",
  MAX_CHAT_BYTES: "8000000",        // Fotos in Chat-Anfragen
  MAX_AUDIO_BYTES: "10000000",
  MAX_TTS_CHARS_PER_CALL: "1500",
  RATE_PER_MINUTE: "90",
  CLAUDE_MODEL: "claude-sonnet-4-5",
  GPT_MODEL: "gpt-4.1-mini",
  ELEVEN_TTS_MODEL: "eleven_multilingual_v2",
  ELEVEN_STT_MODEL: "scribe_v1",
  STT_LANGS: "de,en,fr,es,it,pt,nl,pl,ru,tr,ja,zh,ko,ar,sv,da,fi,no,cs,el,hu,ro,uk",
  ANTHROPIC_URL: "https://api.anthropic.com",
  OPENAI_URL: "https://api.openai.com",
  ELEVEN_URL: "https://api.elevenlabs.io",
};
const cfg = (env, k) => (env && env[k] !== undefined && env[k] !== "" ? String(env[k]) : DEFAULTS[k]);
const num = (env, k) => Number(cfg(env, k));

// ---------------------------------------------------------------- kleine Helfer

const te = new TextEncoder();
const td = new TextDecoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
function b64decode(s) {
  const t = s.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(t + "=".repeat((4 - (t.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
async function sha256hex(bytes) { return hex(await crypto.subtle.digest("SHA-256", bytes)); }
function json(obj, status = 200, extra = {}) {
  return new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json; charset=utf-8", ...extra } });
}
const fail = (status, code, message) => json({ error: { code, message } }, status);

// ---------------------------------------------------------------- DER / X.509 (nur, was die Prüfung braucht)

function der(buf, off) {
  const tag = buf[off];
  let len = buf[off + 1];
  let hs = 2;
  if (len & 0x80) {
    const n = len & 0x7f;
    len = 0;
    for (let i = 0; i < n; i++) len = len * 256 + buf[off + 2 + i];
    hs = 2 + n;
  }
  return { tag, off, start: off + hs, end: off + hs + len };
}
function kids(buf, node) {
  const out = [];
  let p = node.start;
  while (p < node.end) { const c = der(buf, p); out.push(c); p = c.end; }
  return out;
}
function oidString(buf, node) {
  const b = buf.slice(node.start, node.end);
  const parts = [Math.floor(b[0] / 40), b[0] % 40];
  let v = 0;
  for (let i = 1; i < b.length; i++) { v = v * 128 + (b[i] & 0x7f); if (!(b[i] & 0x80)) { parts.push(v); v = 0; } }
  return parts.join(".");
}
function parseTime(buf, node) {
  const s = td.decode(buf.slice(node.start, node.end));
  const m = node.tag === 0x17 ? s.match(/^(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)Z$/) : s.match(/^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)Z$/);
  if (!m) throw new Error("Zeitangabe im Zertifikat");
  let y = Number(m[1]);
  if (node.tag === 0x17) y += y >= 50 ? 1900 : 2000;
  return Date.UTC(y, Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6]));
}
function parseCert(buf) {
  const cert = der(buf, 0);
  const [tbs, sigAlg, sigVal] = kids(buf, cert);
  const t = kids(buf, tbs);
  let i = t[0].tag === 0xa0 ? 1 : 0;
  i++;                       // Seriennummer
  i++;                       // Signatur-Algorithmus im Inhalt
  const issuer = t[i++];
  const validity = t[i++];
  const subject = t[i++];
  const spki = t[i++];
  const [nb, na] = kids(buf, validity);
  const spkiParts = kids(buf, spki);
  const algParts = kids(buf, spkiParts[0]);
  return {
    raw: buf,
    tbs: buf.slice(tbs.off, tbs.end),
    sigOid: oidString(buf, kids(buf, sigAlg)[0]),
    sig: buf.slice(sigVal.start + 1, sigVal.end),
    issuer: buf.slice(issuer.off, issuer.end),
    subject: buf.slice(subject.off, subject.end),
    spki: buf.slice(spki.off, spki.end),
    curveOid: algParts[1] ? oidString(buf, algParts[1]) : "",
    notBefore: parseTime(buf, nb),
    notAfter: parseTime(buf, na),
  };
}
const CURVES = { "1.2.840.10045.3.1.7": ["P-256", 32], "1.3.132.0.34": ["P-384", 48] };
const SIG_HASH = { "1.2.840.10045.4.3.2": "SHA-256", "1.2.840.10045.4.3.3": "SHA-384" };
function derSigToRaw(sig, size) {
  const seq = der(sig, 0);
  const [r, s] = kids(sig, seq);
  const fix = (n) => {
    let v = sig.slice(n.start, n.end);
    while (v.length > size && v[0] === 0) v = v.slice(1);
    if (v.length > size) throw new Error("Signatur zu lang");
    const out = new Uint8Array(size);
    out.set(v, size - v.length);
    return out;
  };
  const out = new Uint8Array(size * 2);
  out.set(fix(r), 0);
  out.set(fix(s), size);
  return out;
}
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
function contains(hay, needle) {
  outer: for (let i = 0; i + needle.length <= hay.length; i++) {
    for (let j = 0; j < needle.length; j++) if (hay[i + j] !== needle[j]) continue outer;
    return true;
  }
  return false;
}
async function certSignedBy(child, issuer) {
  const curve = CURVES[issuer.curveOid];
  const hash = SIG_HASH[child.sigOid];
  if (!curve || !hash) return false;
  const key = await crypto.subtle.importKey("spki", issuer.spki, { name: "ECDSA", namedCurve: curve[0] }, false, ["verify"]);
  return crypto.subtle.verify({ name: "ECDSA", hash }, key, derSigToRaw(child.sig, curve[1]), child.tbs);
}

// ---------------------------------------------------------------- Apple-JWS prüfen

/** Prüft eine signierte StoreKit-Transaktion. Rückgabe { ok, payload } oder { ok:false, reason }. */
export async function verifyTransaction(jws, env = {}, now = Date.now()) {
  try {
    const parts = String(jws).split(".");
    if (parts.length !== 3) return { ok: false, reason: "kein JWS" };
    const header = JSON.parse(td.decode(b64decode(parts[0])));
    if (header.alg !== "ES256" || !Array.isArray(header.x5c) || header.x5c.length !== 3) return { ok: false, reason: "Kopf" };
    const payload = JSON.parse(td.decode(b64decode(parts[1])));
    const certs = header.x5c.map((c) => parseCert(b64decode(c.replace(/-/g, "+").replace(/_/g, "/"))));
    const [leaf, mid, root] = certs;
    const trusted = (env.TRUSTED_ROOT_SHA256 ? String(env.TRUSTED_ROOT_SHA256).split(",") : [APPLE_ROOT_G3_SHA256]).map((s) => s.trim().toLowerCase());
    if (!trusted.includes(await sha256hex(root.raw))) return { ok: false, reason: "Wurzel nicht von Apple" };
    if (!same(leaf.issuer, mid.subject) || !same(mid.issuer, root.subject)) return { ok: false, reason: "Kette passt nicht" };
    if (!(await certSignedBy(leaf, mid)) || !(await certSignedBy(mid, root)) || !(await certSignedBy(root, root))) return { ok: false, reason: "Kettensignatur" };
    if (String(env.REQUIRE_APPLE_OIDS ?? "1") !== "0" && (!contains(leaf.raw, OID_LEAF) || !contains(mid.raw, OID_INTERMEDIATE))) return { ok: false, reason: "Apple-Kennung fehlt" };
    const at = Number(payload.signedDate) || now;
    for (const c of certs) if (at < c.notBefore || at > c.notAfter) return { ok: false, reason: "Zertifikat abgelaufen" };
    const leafKey = await crypto.subtle.importKey("spki", leaf.spki, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
    const okSig = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, leafKey, b64decode(parts[2]), te.encode(parts[0] + "." + parts[1]));
    if (!okSig) return { ok: false, reason: "Signatur" };
    return { ok: true, payload };
  } catch (e) {
    return { ok: false, reason: "Fehler: " + (e && e.message ? e.message : e) };
  }
}

/** Gilt die Transaktion als aktives Max-Abo? */
export function checkMax(payload, env = {}, now = Date.now()) {
  if (payload.bundleId !== cfg(env, "BUNDLE_ID")) return "falsche App";
  if (!String(payload.productId || "").startsWith(cfg(env, "PRODUCT_PREFIX"))) return "kein Max-Abo";
  if (payload.revocationDate) return "widerrufen";
  if (!payload.expiresDate || Number(payload.expiresDate) <= now) return "abgelaufen";
  if (payload.environment === "Sandbox" && cfg(env, "ALLOW_SANDBOX") !== "1") return "Sandbox nicht erlaubt";
  if (!payload.originalTransactionId) return "keine Kennung";
  return null;
}

// ---------------------------------------------------------------- Guthaben

const KEYS = { chat: "chatTokens", tts: "ttsChars", stt: "sttSeconds" };
const month = (now) => new Date(now).toISOString().slice(0, 7);

async function readUsage(env, id, now) {
  const k = `u:${id}:${month(now)}`;
  const v = env.USAGE ? await env.USAGE.get(k, "json") : null;
  return { key: k, used: { chatTokens: 0, ttsChars: 0, sttSeconds: 0, ...(v || {}) } };
}
function limits(env) {
  return { chatTokens: num(env, "LIMIT_CHAT_TOKENS"), ttsChars: num(env, "LIMIT_TTS_CHARS"), sttSeconds: num(env, "LIMIT_STT_SECONDS") };
}
async function charge(env, id, kind, amount, now) {
  if (!env.USAGE || !(amount > 0)) return;
  const u = await readUsage(env, id, now);
  u.used[KEYS[kind]] = Math.round((u.used[KEYS[kind]] || 0) + amount);
  await env.USAGE.put(u.key, JSON.stringify(u.used), { expirationTtl: 60 * 60 * 24 * 70 });
}

const verifyCache = new Map();
const rate = new Map();

// ---------------------------------------------------------------- Anfrage bearbeiten

export async function handle(request, env = {}, ctx = { waitUntil() {} }, now = Date.now()) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";
  if (request.method === "GET" && (path === "/" || path === "/health")) return json({ ok: true, service: "bettervok-max" });
  if (request.method === "OPTIONS") return new Response(null, { status: 204 });

  // --- Ausweis prüfen
  const auth = request.headers.get("authorization") || "";
  const jws = (auth.toLowerCase().startsWith("bearer ") ? auth.slice(7) : request.headers.get("x-api-key") || "").trim();
  if (!jws) return fail(401, "no_token", "Kein Max-Ausweis gesendet.");
  const ck = await sha256hex(te.encode(jws));
  let v = verifyCache.get(ck);
  if (!v || v.until < now) {
    const r = await verifyTransaction(jws, env, now);
    v = { r, until: now + (r.ok ? 10 * 60 * 1000 : 60 * 1000) };
    verifyCache.set(ck, v);
    if (verifyCache.size > 2000) verifyCache.clear();
  }
  if (!v.r.ok) return fail(401, "bad_token", "Der Ausweis ist ungültig (" + v.r.reason + ").");
  const problem = checkMax(v.r.payload, env, now);
  if (problem) return fail(403, "not_max", "Kein aktives Max-Abo (" + problem + ").");
  const id = String(v.r.payload.originalTransactionId);

  // --- Tempo-Bremse
  const minute = Math.floor(now / 60000);
  const rk = id + ":" + minute;
  const n = (rate.get(rk) || 0) + 1;
  rate.set(rk, n);
  if (rate.size > 5000) rate.clear();
  if (n > num(env, "RATE_PER_MINUTE")) return fail(429, "slow_down", "Zu viele Anfragen. Warte kurz.");

  // --- Guthaben lesen
  const usage = await readUsage(env, id, now);
  const lim = limits(env);
  const left = (kind) => lim[KEYS[kind]] - usage.used[KEYS[kind]];

  if (request.method === "GET" && path === "/v1/usage") {
    return json({ plan: "max", month: month(now), limits: lim, used: usage.used });
  }
  if (request.method === "GET" && path === "/v1/voices") return json({ voices: voiceList(env) });
  if (request.method !== "POST") return fail(404, "not_found", "Unbekannter Weg.");

  if (path === "/v1/messages" || path === "/v1/chat/completions") {
    if (left("chat") <= 0) return fail(429, "quota", "Das Chat-Guthaben dieses Monats ist aufgebraucht.");
    const raw = await request.arrayBuffer();
    if (raw.byteLength > num(env, "MAX_CHAT_BYTES")) return fail(413, "too_big", "Die Anfrage ist zu groß.");
    let body;
    try { body = JSON.parse(td.decode(raw)); } catch { return fail(400, "bad_json", "Kein gültiges JSON."); }
    return path === "/v1/messages" ? chatClaude(env, ctx, id, body, raw.byteLength, now) : chatGpt(env, ctx, id, body, raw.byteLength, now);
  }
  if (path === "/v1/tts") {
    if (left("tts") <= 0) return fail(429, "quota", "Das Sprach-Guthaben dieses Monats ist aufgebraucht.");
    return tts(request, env, id, now, left("tts"));
  }
  if (path === "/v1/stt") {
    if (left("stt") <= 0) return fail(429, "quota", "Das Guthaben für Spracherkennung dieses Monats ist aufgebraucht.");
    return stt(request, env, url, id, now);
  }
  return fail(404, "not_found", "Unbekannter Weg.");
}

// ---------------------------------------------------------------- Claude

async function chatClaude(env, ctx, id, body, bytes, now) {
  if (!env.ANTHROPIC_API_KEY) return fail(500, "not_configured", "Der Server hat keinen Claude-Schlüssel.");
  body.model = cfg(env, "CLAUDE_MODEL");
  body.max_tokens = Math.min(Number(body.max_tokens) || 1024, num(env, "MAX_OUT_TOKENS"));
  const up = await fetch(cfg(env, "ANTHROPIC_URL") + "/v1/messages", {
    method: "POST",
    headers: { "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (body.stream && up.ok && up.body) {
    let inTok = 0, outTok = 0, buf = "";
    const ts = new TransformStream({
      transform(chunk, c) {
        c.enqueue(chunk);
        buf += td.decode(chunk, { stream: true });
        let i;
        while ((i = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, i).trim();
          buf = buf.slice(i + 1);
          if (!line.startsWith("data:")) continue;
          try {
            const o = JSON.parse(line.slice(5));
            if (o.type === "message_start") inTok = o.message?.usage?.input_tokens || 0;
            if (o.type === "message_delta") outTok = o.usage?.output_tokens || outTok;
          } catch {}
        }
      },
      flush() { ctx.waitUntil(charge(env, id, "chat", inTok + outTok || Math.ceil(bytes / 3.5), now)); },
    });
    return new Response(up.body.pipeThrough(ts), { status: up.status, headers: { "content-type": up.headers.get("content-type") || "text/event-stream" } });
  }
  const text = await up.text();
  if (up.ok) {
    try { const o = JSON.parse(text); ctx.waitUntil(charge(env, id, "chat", (o.usage?.input_tokens || 0) + (o.usage?.output_tokens || 0) || Math.ceil(bytes / 3.5), now)); } catch {}
  }
  return new Response(text, { status: up.status, headers: { "content-type": up.headers.get("content-type") || "application/json" } });
}

// ---------------------------------------------------------------- ChatGPT

async function chatGpt(env, ctx, id, body, bytes, now) {
  if (!env.OPENAI_API_KEY) return fail(500, "not_configured", "Der Server hat keinen OpenAI-Schlüssel.");
  body.model = cfg(env, "GPT_MODEL");
  const cap = num(env, "MAX_OUT_TOKENS");
  if (body.max_completion_tokens) body.max_completion_tokens = Math.min(Number(body.max_completion_tokens), cap);
  if (body.max_tokens) body.max_tokens = Math.min(Number(body.max_tokens), cap);
  if (!body.max_completion_tokens && !body.max_tokens) body.max_completion_tokens = 1024;
  const up = await fetch(cfg(env, "OPENAI_URL") + "/v1/chat/completions", {
    method: "POST",
    headers: { authorization: "Bearer " + env.OPENAI_API_KEY, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (body.stream && up.ok && up.body) {
    let outChars = 0, buf = "";
    const ts = new TransformStream({
      transform(chunk, c) {
        c.enqueue(chunk);
        buf += td.decode(chunk, { stream: true });
        let i;
        while ((i = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, i).trim();
          buf = buf.slice(i + 1);
          if (!line.startsWith("data:") || line.includes("[DONE]")) continue;
          try { outChars += (JSON.parse(line.slice(5)).choices?.[0]?.delta?.content || "").length; } catch {}
        }
      },
      flush() { ctx.waitUntil(charge(env, id, "chat", Math.ceil((bytes + outChars) / 3.5), now)); },
    });
    return new Response(up.body.pipeThrough(ts), { status: up.status, headers: { "content-type": up.headers.get("content-type") || "text/event-stream" } });
  }
  const text = await up.text();
  if (up.ok) {
    try { const o = JSON.parse(text); ctx.waitUntil(charge(env, id, "chat", o.usage?.total_tokens || Math.ceil(bytes / 3.5), now)); } catch {}
  }
  return new Response(text, { status: up.status, headers: { "content-type": up.headers.get("content-type") || "application/json" } });
}

// ---------------------------------------------------------------- ElevenLabs: Stimme

function voiceList(env) {
  try { const l = JSON.parse(env.ELEVEN_VOICES || "[]"); if (Array.isArray(l) && l.length) return l.filter((v) => v && v.id && v.name).slice(0, 30); } catch {}
  return env.ELEVEN_VOICE_ID ? [{ id: env.ELEVEN_VOICE_ID, name: "Standard" }] : [];
}

async function tts(request, env, id, now, remaining) {
  if (!env.ELEVENLABS_API_KEY) return fail(500, "not_configured", "Der Server hat keinen ElevenLabs-Schlüssel.");
  let b;
  try { b = await request.json(); } catch { return fail(400, "bad_json", "Kein gültiges JSON."); }
  const text = String(b.text || "").trim();
  if (!text) return fail(400, "no_text", "Kein Text.");
  if (text.length > num(env, "MAX_TTS_CHARS_PER_CALL")) return fail(413, "too_long", "Der Text ist zu lang für eine Sprachausgabe.");
  if (text.length > remaining) return fail(429, "quota", "Das Sprach-Guthaben reicht für diesen Text nicht mehr.");
  const allowed = voiceList(env);
  const voice = b.voice ? String(b.voice) : (allowed[0] && allowed[0].id);
  if (!voice) return fail(500, "not_configured", "Der Server hat keine Stimme eingestellt.");
  if (!allowed.some((v) => v.id === voice)) return fail(400, "bad_voice", "Diese Stimme ist nicht freigegeben.");
  const up = await fetch(`${cfg(env, "ELEVEN_URL")}/v1/text-to-speech/${encodeURIComponent(voice)}?output_format=mp3_44100_64`, {
    method: "POST",
    headers: { "xi-api-key": env.ELEVENLABS_API_KEY, "content-type": "application/json", accept: "audio/mpeg" },
    body: JSON.stringify({ text, model_id: cfg(env, "ELEVEN_TTS_MODEL") }),
  });
  if (!up.ok) return new Response(await up.text(), { status: up.status === 401 ? 502 : up.status, headers: { "content-type": "application/json" } });
  const audio = await up.arrayBuffer();
  await charge(env, id, "tts", text.length, now);
  return new Response(audio, { status: 200, headers: { "content-type": "audio/mpeg" } });
}

// ---------------------------------------------------------------- ElevenLabs: Spracherkennung (Scribe)

async function stt(request, env, url, id, now) {
  if (!env.ELEVENLABS_API_KEY) return fail(500, "not_configured", "Der Server hat keinen ElevenLabs-Schlüssel.");
  const ct = (request.headers.get("content-type") || "audio/wav").split(";")[0].trim().toLowerCase();
  if (!ct.startsWith("audio/")) return fail(415, "bad_type", "Erwartet wird eine Audio-Datei.");
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (!bytes.length) return fail(400, "no_audio", "Keine Aufnahme.");
  if (bytes.length > num(env, "MAX_AUDIO_BYTES")) return fail(413, "too_big", "Die Aufnahme ist zu groß.");
  const ext = ct.includes("wav") ? "wav" : ct.includes("mp3") || ct.includes("mpeg") ? "mp3" : ct.includes("ogg") ? "ogg" : "m4a";
  const fd = new FormData();
  fd.append("model_id", cfg(env, "ELEVEN_STT_MODEL"));
  const code = (url.searchParams.get("lang") || "").toLowerCase().split(/[-_]/)[0];
  if (code && cfg(env, "STT_LANGS").split(",").includes(code)) fd.append("language_code", code);
  fd.append("file", new Blob([bytes], { type: ct }), "audio." + ext);
  const up = await fetch(cfg(env, "ELEVEN_URL") + "/v1/speech-to-text", { method: "POST", headers: { "xi-api-key": env.ELEVENLABS_API_KEY }, body: fd });
  const txt = await up.text();
  if (!up.ok) return new Response(txt, { status: up.status === 401 ? 502 : up.status, headers: { "content-type": "application/json" } });
  let o;
  try { o = JSON.parse(txt); } catch { return fail(502, "bad_upstream", "Unerwartete Antwort der Spracherkennung."); }
  const words = Array.isArray(o.words) ? o.words : [];
  const dur = words.length ? Math.max(...words.map((w) => Number(w.end) || 0)) : bytes.length / (ct.includes("wav") ? 32000 : 16000);
  await charge(env, id, "stt", Math.max(1, Math.ceil(dur)), now);
  return json({ text: String(o.text || "") });
}

export default { fetch: (request, env, ctx) => handle(request, env, ctx) };
