// Gemeinsame Hilfen für den StrawMind-Server.

export class ApiError extends Error {
  constructor(status, message, code = "error", extra = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

export const nowIso = () => new Date().toISOString();
export const dayKey = (d = new Date()) => d.toISOString().slice(0, 10);
export const monthKey = (d = new Date()) => d.toISOString().slice(0, 7);
export const addMinutes = (mins, d = new Date()) => new Date(d.getTime() + mins * 60000).toISOString();

export const clip = (s, n) => {
  const t = String(s ?? "");
  return t.length > n ? t.slice(0, n) + "…" : t;
};

export const str = (v, max = 4000) => (v == null ? "" : String(v).slice(0, max));
export const int = (v, def = 0, min = -1e12, max = 1e12) => {
  const n = Number.parseInt(v, 10);
  if (Number.isNaN(n)) return def;
  return Math.min(max, Math.max(min, n));
};
export const bool = (v) => v === true || v === "true" || v === 1;

export function randomCode(len = 6) {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = new Uint8Array(len);
  crypto.getRandomValues(bytes);
  let out = "";
  for (const b of bytes) out += chars[b % chars.length];
  return out;
}

export function randomId(prefix = "") {
  return prefix + crypto.randomUUID().replace(/-/g, "").slice(0, 16);
}

export function slugify(s) {
  return String(s || "")
    .toLowerCase()
    .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48) || "app";
}

export function safeJson(text, fallback = null) {
  if (text == null) return fallback;
  if (typeof text === "object") return text;
  try {
    return JSON.parse(text);
  } catch {
    const m = String(text).match(/\{[\s\S]*\}/);
    if (m) {
      try { return JSON.parse(m[0]); } catch { /* weiter */ }
    }
    return fallback;
  }
}

export function htmlToText(html) {
  return String(html || "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<(br|p|div|li|h[1-6]|tr)[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n\n")
    .trim();
}

export function escapeHtml(s) {
  return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function errorResponse(err) {
  const status = err?.status && Number.isInteger(err.status) ? err.status : 500;
  const message = status >= 500 && !(err instanceof ApiError) ? "Interner Fehler: " + (err?.message || "unbekannt") : err?.message || "Fehler";
  return Response.json({ error: message, code: err?.code || "error", ...(err?.extra || {}) }, { status });
}

// Liest alle Seiten eines Entity-Filters (bis max Einträge).
export async function listAll(entity, query = {}, sort = "-created_date", max = 500) {
  const out = [];
  let cursor;
  while (out.length < max) {
    const page = await entity.filter(query, { sort, limit: Math.min(100, max - out.length), ...(cursor ? { cursor } : {}) });
    const items = Array.isArray(page) ? page : page?.items || [];
    out.push(...items);
    if (Array.isArray(page) || !page?.has_more || !page?.next_cursor) break;
    cursor = page.next_cursor;
  }
  return out;
}

export async function firstWhere(entity, query) {
  const page = await entity.filter(query, { limit: 1 });
  const items = Array.isArray(page) ? page : page?.items || [];
  return items[0] || null;
}

export function pageItems(page) {
  return Array.isArray(page) ? page : page?.items || [];
}

// Sicherer Rechner ohne eval (Cloudflare Workers erlauben kein eval).
export function calculate(expr) {
  const src = String(expr || "").replace(/(\d),(\d)/g, "$1.$2").replace(/×/g, "*").replace(/÷/g, "/").replace(/\^/g, "**");
  let i = 0;
  const fns = {
    sqrt: Math.sqrt, abs: Math.abs, sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos,
    atan: Math.atan, ln: Math.log, log: Math.log10, log2: Math.log2, exp: Math.exp, floor: Math.floor, ceil: Math.ceil,
    round: Math.round, min: Math.min, max: Math.max, pow: Math.pow,
  };
  const consts = { pi: Math.PI, e: Math.E };
  const peek = () => src[i];
  const skip = () => { while (i < src.length && /\s/.test(src[i])) i++; };
  function parseExpr() {
    let v = parseTerm();
    for (;;) {
      skip();
      if (peek() === "+") { i++; v += parseTerm(); }
      else if (peek() === "-") { i++; v -= parseTerm(); }
      else return v;
    }
  }
  function parseTerm() {
    let v = parseUnary();
    for (;;) {
      skip();
      if (src.startsWith("**", i)) return v;
      if (peek() === "*") { i++; v *= parseUnary(); }
      else if (peek() === "/") { i++; v /= parseUnary(); }
      else if (peek() === "%") { i++; v %= parseUnary(); }
      else return v;
    }
  }
  function parseUnary() {
    skip();
    if (peek() === "-") { i++; return -parseUnary(); }
    if (peek() === "+") { i++; return parseUnary(); }
    return parsePow();
  }
  function parsePow() {
    const base = parseAtom();
    skip();
    if (src.startsWith("**", i)) { i += 2; return Math.pow(base, parseUnary()); }
    return base;
  }
  function parseAtom() {
    skip();
    if (peek() === "(") {
      i++;
      const v = parseExpr();
      skip();
      if (peek() !== ")") throw new Error("Klammer fehlt");
      i++;
      return postfix(v);
    }
    const num = src.slice(i).match(/^\d+(\.\d+)?(e[+-]?\d+)?/i);
    if (num) { i += num[0].length; return postfix(parseFloat(num[0])); }
    const id = src.slice(i).match(/^[a-z_][a-z0-9_]*/i);
    if (id) {
      const name = id[0].toLowerCase();
      i += id[0].length;
      skip();
      if (peek() === "(") {
        i++;
        const args = [];
        skip();
        if (peek() !== ")") {
          for (;;) {
            args.push(parseExpr());
            skip();
            if (peek() === ";" || peek() === ",") { i++; continue; }
            break;
          }
        }
        skip();
        if (peek() !== ")") throw new Error("Klammer fehlt");
        i++;
        const fn = fns[name];
        if (!fn) throw new Error("Unbekannte Funktion " + name);
        return postfix(fn(...args));
      }
      if (name in consts) return postfix(consts[name]);
      throw new Error("Unbekannt: " + name);
    }
    throw new Error("Unerwartetes Zeichen an Stelle " + (i + 1));
  }
  function postfix(v) {
    skip();
    if (peek() === "!") {
      i++;
      let r = 1;
      for (let k = 2; k <= Math.round(v); k++) r *= k;
      return r;
    }
    return v;
  }
  const result = parseExpr();
  skip();
  if (i < src.length) throw new Error("Unerwartetes Zeichen an Stelle " + (i + 1));
  return result;
}
