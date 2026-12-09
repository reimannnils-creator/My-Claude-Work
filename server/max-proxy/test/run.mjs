// Test des Max-Servers: eigene Zertifikatskette (openssl) mit Apple-Kennungen, echte ES256-Signatur, gespielte Anbieter.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { handle, verifyTransaction, checkMax } from "../worker.js";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "maxproxy-"));
const sh = (...a) => execFileSync("openssl", a, { cwd: dir, stdio: ["ignore", "pipe", "pipe"] });
function chain(prefix, validDays = 3650, oids = true) {
  const f = (n) => `${prefix}-${n}`;
  sh("ecparam", "-name", "secp384r1", "-genkey", "-noout", "-out", f("root.key"));
  sh("req", "-x509", "-new", "-key", f("root.key"), "-sha384", "-days", String(validDays), "-subj", `/CN=Test Root ${prefix}/O=Test`, "-out", f("root.pem"));
  sh("ecparam", "-name", "secp384r1", "-genkey", "-noout", "-out", f("mid.key"));
  sh("req", "-new", "-key", f("mid.key"), "-subj", `/CN=Test Mid ${prefix}/O=Test`, "-out", f("mid.csr"));
  fs.writeFileSync(path.join(dir, f("mid.ext")), "basicConstraints=critical,CA:TRUE\n" + (oids ? "1.2.840.113635.100.6.2.1=ASN1:NULL\n" : ""));
  sh("x509", "-req", "-in", f("mid.csr"), "-CA", f("root.pem"), "-CAkey", f("root.key"), "-CAcreateserial", "-sha384", "-days", String(validDays), "-extfile", f("mid.ext"), "-out", f("mid.pem"));
  sh("ecparam", "-name", "prime256v1", "-genkey", "-noout", "-out", f("leaf.key"));
  sh("req", "-new", "-key", f("leaf.key"), "-subj", `/CN=Test Leaf ${prefix}/O=Test`, "-out", f("leaf.csr"));
  fs.writeFileSync(path.join(dir, f("leaf.ext")), (oids ? "1.2.840.113635.100.6.11.1=ASN1:NULL\n" : "basicConstraints=CA:FALSE\n"));
  sh("x509", "-req", "-in", f("leaf.csr"), "-CA", f("mid.pem"), "-CAkey", f("mid.key"), "-CAcreateserial", "-sha256", "-days", String(validDays), "-extfile", f("leaf.ext"), "-out", f("leaf.pem"));
  const der = (n) => sh("x509", "-in", f(n + ".pem"), "-outform", "DER");
  const root = der("root");
  return {
    x5c: [der("leaf").toString("base64"), der("mid").toString("base64"), root.toString("base64")],
    leafKey: crypto.createPrivateKey(fs.readFileSync(path.join(dir, f("leaf.key")))),
    rootHash: crypto.createHash("sha256").update(root).digest("hex"),
  };
}
const b64u = (b) => Buffer.from(b).toString("base64url");
function jws(c, payload) {
  const h = b64u(JSON.stringify({ alg: "ES256", x5c: c.x5c }));
  const p = b64u(JSON.stringify(payload));
  const sig = crypto.sign("sha256", Buffer.from(h + "." + p), { key: c.leafKey, dsaEncoding: "ieee-p1363" });
  return h + "." + p + "." + b64u(sig);
}

const good = chain("good");
const evil = chain("evil");
const plain = chain("plain", 3650, false);
const NOW = Date.now();
const base = { bundleId: "com.nilsreimann.bettervok", productId: "com.nilsreimann.bettervok.max.monthly", originalTransactionId: "1000001", expiresDate: NOW + 20 * 86400000, signedDate: NOW, environment: "Production" };

// gespielte Anbieter
const calls = [];
globalThis.fetch = async (url, init) => {
  const u = String(url);
  calls.push({ u, init });
  if (u.includes("anthropic")) {
    const body = JSON.parse(init.body);
    if (body.stream) {
      const sse = `event: message_start\ndata: ${JSON.stringify({ type: "message_start", message: { usage: { input_tokens: 120, output_tokens: 1 } } })}\n\nevent: content_block_delta\ndata: ${JSON.stringify({ type: "content_block_delta", delta: { type: "text_delta", text: "Hallo" } })}\n\nevent: message_delta\ndata: ${JSON.stringify({ type: "message_delta", usage: { output_tokens: 30 } })}\n\n`;
      return new Response(sse, { status: 200, headers: { "content-type": "text/event-stream" } });
    }
    return new Response(JSON.stringify({ content: [{ type: "text", text: "Hi" }], usage: { input_tokens: 50, output_tokens: 20 } }), { status: 200, headers: { "content-type": "application/json" } });
  }
  if (u.includes("openai")) return new Response(JSON.stringify({ choices: [{ message: { content: "Hi" } }], usage: { total_tokens: 77 } }), { status: 200, headers: { "content-type": "application/json" } });
  if (u.includes("text-to-speech")) return new Response(new Uint8Array([1, 2, 3, 4, 5]), { status: 200, headers: { "content-type": "audio/mpeg" } });
  if (u.includes("speech-to-text")) return new Response(JSON.stringify({ text: "salve mundus", words: [{ end: 1.2 }, { end: 3.4 }] }), { status: 200, headers: { "content-type": "application/json" } });
  return new Response("?", { status: 404 });
};

class KV { m = new Map(); async get(k) { const v = this.m.get(k); return v ? JSON.parse(v) : null; } async put(k, v) { this.m.set(k, v); } }
const pend = [];
const ctx = { waitUntil: (p) => pend.push(p) };
let kv = new KV();
const env = () => ({ USAGE: kv, TRUSTED_ROOT_SHA256: good.rootHash, ANTHROPIC_API_KEY: "sk-ant-test", OPENAI_API_KEY: "sk-test", ELEVENLABS_API_KEY: "xi-test", ELEVEN_VOICES: JSON.stringify([{ id: "v1", name: "Anna" }, { id: "v2", name: "Marcus" }]), ...extra });
let extra = {};

let ok = 0, bad = 0;
const t = (name, cond, info = "") => { if (cond) { ok++; console.log("  ok   " + name); } else { bad++; console.log("  FAIL " + name + " " + info); } };
async function req(method, p, { token, body, headers = {}, now = NOW } = {}) {
  const h = { ...headers };
  if (token) h.authorization = "Bearer " + token;
  const r = new Request("https://max.test" + p, { method, headers: h, body: body === undefined ? undefined : (typeof body === "string" || body instanceof Uint8Array ? body : JSON.stringify(body)) });
  const res = await handle(r, env(), ctx, now);
  const text = await res.text();
  await Promise.all(pend.splice(0));
  let j = null; try { j = JSON.parse(text); } catch {}
  return { status: res.status, text, json: j, headers: res.headers };
}

console.log("Signatur und Abo");
const tok = jws(good, base);
t("echte Signatur wird akzeptiert", (await verifyTransaction(tok, { TRUSTED_ROOT_SHA256: good.rootHash }, NOW)).ok);
t("fremde Wurzel wird abgelehnt", !(await verifyTransaction(jws(evil, base), { TRUSTED_ROOT_SHA256: good.rootHash }, NOW)).ok);
t("Standard-Wurzel ist Apples: Test-Kette fällt durch", (await verifyTransaction(tok, {}, NOW)).reason === "Wurzel nicht von Apple");
const parts = tok.split(".");
const forged = parts[0] + "." + b64u(JSON.stringify({ ...base, productId: "com.nilsreimann.bettervok.max.yearly", expiresDate: NOW + 9e9 })) + "." + parts[2];
t("veränderte Nutzdaten fallen auf", (await verifyTransaction(forged, { TRUSTED_ROOT_SHA256: good.rootHash }, NOW)).reason === "Signatur");
t("kaputter Text", !(await verifyTransaction("abc", {}, NOW)).ok);
t("Kette mit Apple-Kennungen wird akzeptiert", (await verifyTransaction(tok, { TRUSTED_ROOT_SHA256: good.rootHash }, NOW)).ok);
t("Kette ohne Apple-Kennungen wird abgelehnt", (await verifyTransaction(jws(plain, base), { TRUSTED_ROOT_SHA256: plain.rootHash }, NOW)).reason === "Apple-Kennung fehlt");
t("checkMax: ok", checkMax(base, {}, NOW) === null);
t("checkMax: abgelaufen", checkMax({ ...base, expiresDate: NOW - 1 }, {}, NOW) === "abgelaufen");
t("checkMax: Super ist kein Max", checkMax({ ...base, productId: "com.nilsreimann.bettervok.super.monthly" }, {}, NOW) === "kein Max-Abo");
t("checkMax: widerrufen", checkMax({ ...base, revocationDate: NOW - 5 }, {}, NOW) === "widerrufen");
t("checkMax: andere App", checkMax({ ...base, bundleId: "x.y" }, {}, NOW) === "falsche App");
t("checkMax: Sandbox gesperrt", checkMax({ ...base, environment: "Sandbox" }, { ALLOW_SANDBOX: "0" }, NOW) === "Sandbox nicht erlaubt");

console.log("Weg und Ausweis");
let r = await req("GET", "/health");
t("Gesundheitscheck offen", r.status === 200 && r.json.ok);
r = await req("GET", "/v1/usage");
t("ohne Ausweis 401", r.status === 401 && r.json.error.code === "no_token");
r = await req("GET", "/v1/usage", { token: forged });
t("gefälschter Ausweis 401", r.status === 401 && r.json.error.code === "bad_token");
r = await req("GET", "/v1/usage", { token: jws(good, { ...base, productId: "com.nilsreimann.bettervok.super.monthly" }) });
t("Super-Abo bekommt 403", r.status === 403 && r.json.error.code === "not_max");
r = await req("GET", "/v1/usage", { token: jws(good, { ...base, expiresDate: NOW - 1000 }) });
t("abgelaufenes Abo bekommt 403", r.status === 403);
r = await req("GET", "/v1/usage", { token: tok });
t("Verbrauch: Anfangsstand 0", r.status === 200 && r.json.used.chatTokens === 0 && r.json.limits.chatTokens === 1500000, r.text);
r = await req("GET", "/v1/usage", { headers: { "x-api-key": tok } });
t("x-api-key wie von der Claude-Schicht der App", r.status === 200);

console.log("Chat");
r = await req("POST", "/v1/messages", { token: tok, body: { model: "max-claude", max_tokens: 99999, messages: [{ role: "user", content: "Hallo" }] } });
let up = calls.at(-1);
t("Claude: Antwort", r.status === 200 && r.json.content[0].text === "Hi", r.text);
t("Claude: echtes Modell + Server-Schlüssel, App-Schlüssel nie weitergereicht", JSON.parse(up.init.body).model === "claude-sonnet-4-5" && up.init.headers["x-api-key"] === "sk-ant-test" && JSON.parse(up.init.body).max_tokens === 4000);
r = await req("GET", "/v1/usage", { token: tok });
t("Claude: 70 Token berechnet", r.json.used.chatTokens === 70, r.text);
r = await req("POST", "/v1/messages", { token: tok, body: { model: "x", stream: true, max_tokens: 50, messages: [{ role: "user", content: "Hi" }] } });
t("Claude Stream: durchgereicht", r.status === 200 && r.text.includes("Hallo") && r.headers.get("content-type").includes("event-stream"));
r = await req("GET", "/v1/usage", { token: tok });
t("Claude Stream: 150 Token mehr (120+30)", r.json.used.chatTokens === 220, r.text);
r = await req("POST", "/v1/chat/completions", { token: tok, body: { model: "max-gpt", max_completion_tokens: 100000, messages: [{ role: "user", content: "Hallo" }] } });
up = calls.at(-1);
t("GPT: Antwort + echtes Modell + Server-Schlüssel", r.status === 200 && JSON.parse(up.init.body).model === "gpt-4.1-mini" && up.init.headers.authorization === "Bearer sk-test" && JSON.parse(up.init.body).max_completion_tokens === 4000, r.text);
r = await req("GET", "/v1/usage", { token: tok });
t("GPT: 77 Token mehr", r.json.used.chatTokens === 297, r.text);
r = await req("POST", "/v1/messages", { token: tok, body: "{kaputt" });
t("kaputtes JSON → 400", r.status === 400);

console.log("Stimme und Spracherkennung");
r = await req("GET", "/v1/voices", { token: tok });
t("Stimmenliste", r.status === 200 && r.json.voices.length === 2 && r.json.voices[0].name === "Anna");
r = await req("POST", "/v1/tts", { token: tok, body: { text: "Salve, mundus!", voice: "v2" } });
up = calls.at(-1);
t("TTS: MP3 + gewählte Stimme + Server-Schlüssel", r.status === 200 && r.headers.get("content-type") === "audio/mpeg" && r.text.length >= 1 && up.u.includes("/v1/text-to-speech/v2") && up.init.headers["xi-api-key"] === "xi-test");
r = await req("POST", "/v1/tts", { token: tok, body: { text: "Hallo" } });
t("TTS: ohne Stimme nimmt die erste", calls.at(-1).u.includes("/text-to-speech/v1"));
r = await req("POST", "/v1/tts", { token: tok, body: { text: "Hallo", voice: "fremd" } });
t("TTS: nicht freigegebene Stimme → 400", r.status === 400 && r.json.error.code === "bad_voice");
r = await req("POST", "/v1/tts", { token: tok, body: { text: "x".repeat(1600) } });
t("TTS: zu langer Text → 413", r.status === 413);
r = await req("GET", "/v1/usage", { token: tok });
t("TTS: 14 + 5 = 19 Zeichen berechnet", r.json.used.ttsChars === 19, r.text);
r = await req("POST", "/v1/stt?lang=de-DE", { token: tok, headers: { "content-type": "audio/wav" }, body: new Uint8Array(64000) });
up = calls.at(-1);
t("STT: Text zurück", r.status === 200 && r.json.text === "salve mundus", r.text);
t("STT: Sprache de gesendet, Modell scribe", up.init.body instanceof FormData && up.init.body.get("language_code") === "de" && up.init.body.get("model_id") === "scribe_v1");
r = await req("GET", "/v1/usage", { token: tok });
t("STT: 4 Sekunden berechnet (aufgerundet 3,4)", r.json.used.sttSeconds === 4, r.text);
r = await req("POST", "/v1/stt?lang=la", { token: tok, headers: { "content-type": "audio/m4a" }, body: new Uint8Array(1000) });
t("STT: Latein wird nicht erzwungen (Scribe kennt kein la → automatisch)", calls.at(-1).init.body.get("language_code") === null);
r = await req("POST", "/v1/stt", { token: tok, headers: { "content-type": "text/plain" }, body: "hi" });
t("STT: kein Audio → 415", r.status === 415);

console.log("Grenzen");
extra = { LIMIT_CHAT_TOKENS: "250" };
r = await req("POST", "/v1/messages", { token: tok, body: { messages: [{ role: "user", content: "Hi" }] } });
t("Chat-Guthaben leer → 429", r.status === 429 && r.json.error.code === "quota", r.text);
extra = { LIMIT_TTS_CHARS: "25" };
r = await req("POST", "/v1/tts", { token: tok, body: { text: "Das ist ein längerer Satz." } });
t("TTS reicht nicht mehr → 429", r.status === 429);
extra = {};
const tokLong = jws(good, { ...base, expiresDate: NOW + 400 * 86400000 });
r = await req("GET", "/v1/usage", { token: tokLong });
t("Verbrauch dieses Monats vorhanden", r.json.used.chatTokens === 297, r.text);
r = await req("GET", "/v1/usage", { token: tokLong, now: NOW + 40 * 86400000 });
t("neuer Monat beginnt bei 0", r.status === 200 && r.json.used.chatTokens === 0 && r.json.used.ttsChars === 0, r.text);
extra = { RATE_PER_MINUTE: "3" };
const t2 = jws(good, { ...base, originalTransactionId: "2000002" });
const codes = []; for (let i = 0; i < 5; i++) codes.push((await req("GET", "/v1/usage", { token: t2 })).status);
t("Tempo-Bremse nach 3 Anfragen", codes.join() === "200,200,200,429,429", codes.join());
extra = {};
r = await req("POST", "/v1/unbekannt", { token: tok, body: {} });
t("unbekannter Weg → 404", r.status === 404);
const tokB = jws(good, { ...base, originalTransactionId: "3000003" });
r = await req("GET", "/v1/usage", { token: tokB });
t("anderes Abo hat eigenes Guthaben", r.json.used.chatTokens === 0);

console.log(`\n${ok} bestanden, ${bad} fehlgeschlagen`);
fs.rmSync(dir, { recursive: true, force: true });
process.exit(bad ? 1 : 0);
