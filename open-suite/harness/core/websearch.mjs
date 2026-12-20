// Websuche ohne Schlüssel (HTML-Suche) und Seitenabruf mit Schutz vor Zugriffen auf lokale/private Adressen.
import dns from 'node:dns/promises';
import net from 'node:net';

const UA = 'Mozilla/5.0 (compatible; OpenHarness)';
export const decodeEntities = s => String(s).replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&nbsp;/g, ' ').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n));
const strip = h => decodeEntities(String(h).replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

export function isPrivateIP(ip) {
  if (net.isIPv6(ip)) { const x = ip.toLowerCase(); if (x === '::1' || x === '::' || x.startsWith('fe8') || x.startsWith('fe9') || x.startsWith('fea') || x.startsWith('feb') || x.startsWith('fc') || x.startsWith('fd')) return true; const m = /::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(x); return m ? isPrivateIP(m[1]) : false; }
  const p = ip.split('.').map(Number); if (p.length !== 4 || p.some(n => isNaN(n))) return true;
  return p[0] === 10 || p[0] === 127 || p[0] === 0 || (p[0] === 169 && p[1] === 254) || (p[0] === 172 && p[1] >= 16 && p[1] <= 31) || (p[0] === 192 && p[1] === 168) || (p[0] === 100 && p[1] >= 64 && p[1] <= 127) || p[0] >= 224;
}
export async function assertPublicUrl(u, lookup = dns.lookup) {
  let url; try { url = new URL(u); } catch { throw new Error('Ungültige Adresse.'); }
  if (!/^https?:$/.test(url.protocol)) throw new Error('Nur http und https sind erlaubt.');
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (/^(localhost|.*\.local|.*\.internal|.*\.localhost)$/i.test(host)) throw new Error('Lokale Adressen sind gesperrt.');
  if (net.isIP(host)) { if (isPrivateIP(host)) throw new Error('Private oder lokale IP-Adressen sind gesperrt.'); return url; }
  const addrs = await lookup(host, { all: true }); if (!addrs.length || addrs.some(a => isPrivateIP(a.address))) throw new Error('Die Adresse führt in ein privates Netz und ist gesperrt.');
  return url;
}

export function parseDDG(html) {
  const out = []; const re = /<a[^>]*class="[^"]*result__a[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?(?:<a[^>]*class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/a>|<div[^>]*class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/div>)?/g;
  let m; while ((m = re.exec(html)) && out.length < 12) { let href = decodeEntities(m[1]); const u = /[?&]uddg=([^&]+)/.exec(href); if (u) href = decodeURIComponent(u[1]); if (href.startsWith('//')) href = 'https:' + href; if (!/^https?:/.test(href) || /duckduckgo\.com\/y\.js/.test(href)) continue; out.push({ title: strip(m[2]), url: href, snippet: strip(m[3] || m[4] || '') }); }
  return out;
}
export function parseBing(html) {
  const out = []; const re = /<li class="b_algo"[\s\S]*?<h2[^>]*><a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a><\/h2>([\s\S]*?)<\/li>/g; let m;
  while ((m = re.exec(html)) && out.length < 12) { const sn = /<p[^>]*>([\s\S]*?)<\/p>/.exec(m[3]); out.push({ title: strip(m[2]), url: decodeEntities(m[1]), snippet: strip(sn?.[1] || '') }); }
  return out;
}
export async function webSearch(query, { signal, fetchImpl = fetch, n = 8 } = {}) {
  const q = String(query || '').trim(); if (!q) throw new Error('Suchbegriff fehlt.');
  const tries = [[`https://html.duckduckgo.com/html/?q=${encodeURIComponent(q)}&kl=de-de`, parseDDG, 'DuckDuckGo'], [`https://www.bing.com/search?q=${encodeURIComponent(q)}&setlang=de`, parseBing, 'Bing']];
  const errs = [];
  for (const [url, parse, name] of tries) {
    try { const r = await fetchImpl(url, { headers: { 'user-agent': UA, 'accept-language': 'de,en;q=0.7' }, signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(15000)]) : AbortSignal.timeout(15000) }); if (!r.ok) { errs.push(`${name}: HTTP ${r.status}`); continue; } const res = parse(await r.text()).slice(0, n); if (res.length) return { engine: name, results: res }; errs.push(`${name}: keine Treffer lesbar`); } catch (e) { errs.push(`${name}: ${e.message}`); }
  }
  throw new Error('Websuche nicht möglich (' + errs.join('; ') + '). Netzwerk, Proxy oder Suchseite prüfen.');
}
export async function fetchPage(url, { signal, maxChars = 24000, fetchImpl = fetch, lookup } = {}) {
  let u = url; const hops = [];
  for (let i = 0; i < 5; i++) {
    const parsed = await assertPublicUrl(u, lookup); hops.push(parsed.href);
    const r = await fetchImpl(parsed.href, { redirect: 'manual', headers: { 'user-agent': UA, accept: 'text/html,text/plain,application/json;q=0.9,*/*;q=0.5' }, signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(20000)]) : AbortSignal.timeout(20000) });
    if (r.status >= 300 && r.status < 400 && r.headers.get('location')) { u = new URL(r.headers.get('location'), parsed).href; continue; }
    if (!r.ok) throw new Error(`HTTP ${r.status} von ${parsed.host}`);
    const ct = r.headers.get('content-type') || ''; if (/^(image|audio|video)\//.test(ct) || /zip|octet-stream|pdf/.test(ct)) throw new Error(`Inhaltstyp ${ct.split(';')[0]} wird nicht gelesen.`);
    const reader = r.body.getReader(); let buf = ''; let got = 0; const dec = new TextDecoder();
    while (got < 2_000_000) { const { done, value } = await reader.read(); if (done) break; got += value.length; buf += dec.decode(value, { stream: true }); if (buf.length > maxChars * 6) break; }
    try { await reader.cancel(); } catch {}
    let title = (/<title[^>]*>([\s\S]*?)<\/title>/i.exec(buf)?.[1]) || ''; let text = buf;
    if (/html|xml/.test(ct) || /^\s*</.test(buf)) text = buf.replace(/<(script|style|noscript|svg|template)[\s\S]*?<\/\1>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ').replace(/<(br|p|div|li|h[1-6]|tr|section|article)\b[^>]*>/gi, '\n').replace(/<[^>]+>/g, ' ');
    text = decodeEntities(text).replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n\n').trim();
    const cut = text.length > maxChars; return { url: parsed.href, title: strip(title), text: cut ? text.slice(0, maxChars) + `\n… [gekürzt, ${text.length} Zeichen gesamt]` : text, redirects: hops.length - 1 };
  }
  throw new Error('Zu viele Weiterleitungen.');
}
