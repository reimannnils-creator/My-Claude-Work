// OpenSheets · Tabellenkalkulation: Formeln (deutsch und englisch), mehrere Blätter, Formate, Sortieren; Import CSV/TSV/XLSX/JSON; Export XLSX/CSV/JSON.
import { createApp, B, M, S, NUM, CL, T, MI, IC, ask, $, $$, esc, zip, unzip, xml, readText, readBuf, toast, dialog, mod } from '../../shared/core.js';

const COLS = 26, ROWS = 100;
let spill = new Map(), spillSrc = new Set();
let book, cur = 0, sel = { r: 0, c: 0, r2: 0, c2: 0 }, editing = null, api, grid, fbar, nameBox, tabs, cache = new Map();
const colName = c => { let s = ''; c++; while (c) { const m = (c - 1) % 26; s = String.fromCharCode(65 + m) + s; c = Math.floor((c - 1) / 26); } return s; };
const ref = (r, c) => colName(c) + (r + 1);
const parseRef = s => { const m = /^\$?([A-Z]+)\$?(\d+)$/.exec(s.toUpperCase()); if (!m) return null; let c = 0; for (const ch of m[1]) c = c * 26 + ch.charCodeAt(0) - 64; return { r: +m[2] - 1, c: c - 1 }; };
const sheet = () => book.sheets[cur];
const raw = (sh, r, c) => sh.cells[ref(r, c)]?.v ?? '';

// ---------- Formel-Engine ----------
const FN = {
  SUM: a => flat(a).filter(isNum).reduce((s, x) => s + x, 0), AVERAGE: a => { const n = flat(a).filter(isNum); return n.length ? n.reduce((s, x) => s + x, 0) / n.length : err('#DIV/0!'); },
  MIN: a => Math.min(...flat(a).filter(isNum)), MAX: a => Math.max(...flat(a).filter(isNum)), COUNT: a => flat(a).filter(isNum).length, COUNTA: a => flat(a).filter(x => x !== '' && x != null).length,
  IF: ([c, a, b]) => truthy(c) ? a : (b ?? false), ROUND: ([x, d]) => { const p = 10 ** (d || 0); return Math.round(num(x) * p) / p; }, ABS: ([x]) => Math.abs(num(x)),
  AND: a => flat(a).every(truthy), OR: a => flat(a).some(truthy), NOT: ([x]) => !truthy(x), CONCAT: a => flat(a).join(''), LEN: ([s]) => String(s ?? '').length,
  UPPER: ([s]) => String(s).toUpperCase(), LOWER: ([s]) => String(s).toLowerCase(), TODAY: () => new Date().toLocaleDateString('de-DE'), SQRT: ([x]) => Math.sqrt(num(x)), POWER: ([a, b]) => num(a) ** num(b),
  SUMIF: ([rng, crit, sr]) => { const r = flat([rng]), s = sr ? flat([sr]) : r, t = critTest(crit); return r.reduce((acc, x, i) => t(x) && isNum(s[i]) ? acc + s[i] : acc, 0); },
  COUNTIF: ([rng, crit]) => { const t = critTest(crit); return flat([rng]).filter(t).length; },
  SUMIFS: ([sr, ...p]) => { const S = flat([sr]); const ok = S.map((_, i) => { for (let k = 0; k < p.length; k += 2) if (!critTest(p[k + 1])(flat([p[k]])[i])) return false; return true; }); return S.reduce((a, v, i) => ok[i] && isNum(v) ? a + v : a, 0); },
  COUNTIFS: p => { const n = flat([p[0]]).length; let c = 0; for (let i = 0; i < n; i++) { let ok = true; for (let k = 0; k < p.length; k += 2) if (!critTest(p[k + 1])(flat([p[k]])[i])) ok = false; if (ok) c++; } return c; },
  AVERAGEIF: ([rng, crit, sr]) => { const r = flat([rng]), s = sr ? flat([sr]) : r, t = critTest(crit); const v = r.map((x, i) => t(x) ? s[i] : null).filter(isNum); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : err('#DIV/0!'); },
  MEDIAN: a => { const v = flat(a).filter(isNum).sort((x, y) => x - y); if (!v.length) err('#ZAHL!'); const m = v.length >> 1; return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; },
  STDEV: a => { const v = flat(a).filter(isNum); if (v.length < 2) err('#DIV/0!'); const m = v.reduce((x, y) => x + y, 0) / v.length; return Math.sqrt(v.reduce((x, y) => x + (y - m) ** 2, 0) / (v.length - 1)); },
  PRODUCT: a => flat(a).filter(isNum).reduce((x, y) => x * y, 1), INT: ([x]) => Math.floor(num(x)), MOD: ([a, b]) => { if (!num(b)) err('#DIV/0!'); return num(a) - num(b) * Math.floor(num(a) / num(b)); },
  ROUNDUP: ([x, d]) => { const p = 10 ** (d || 0); return Math.sign(num(x)) * Math.ceil(Math.abs(num(x)) * p) / p; }, ROUNDDOWN: ([x, d]) => { const p = 10 ** (d || 0); return Math.sign(num(x)) * Math.floor(Math.abs(num(x)) * p) / p; },
  LARGE: ([r, k]) => { const v = flat([r]).filter(isNum).sort((a, b) => b - a); return v[num(k) - 1] ?? err('#ZAHL!'); }, SMALL: ([r, k]) => { const v = flat([r]).filter(isNum).sort((a, b) => a - b); return v[num(k) - 1] ?? err('#ZAHL!'); },
  RANK: ([x, r, ord]) => { const v = flat([r]).filter(isNum).sort((a, b) => truthy(ord) ? a - b : b - a); const i = v.indexOf(num(x)); return i < 0 ? err('#NV') : i + 1; },
  IFERROR: ([a, b]) => a instanceof FErr ? b : a, IFS: a => { for (let i = 0; i < a.length; i += 2) if (truthy(a[i])) return a[i + 1]; return err('#NV'); }, CHOOSE: ([i, ...o]) => o[num(i) - 1] ?? err('#WERT!'),
  LEFT: ([s, n]) => String(s ?? '').slice(0, n == null ? 1 : num(n)), RIGHT: ([s, n]) => { const t = String(s ?? ''); return t.slice(Math.max(0, t.length - (n == null ? 1 : num(n)))); }, MID: ([s, a, n]) => String(s ?? '').substr(num(a) - 1, num(n)),
  TRIM: ([s]) => String(s ?? '').trim().replace(/\s+/g, ' '), SUBSTITUTE: ([s, a, b]) => String(s ?? '').split(String(a)).join(String(b ?? '')), TEXTJOIN: ([d, skip, ...r]) => flat(r).filter(x => !truthy(skip) || (x !== '' && x != null)).join(String(d)),
  TEXT: ([v, f]) => { const n = num(v); const fm = String(f); const dec = (fm.split(/[.,]/)[1] || '').replace(/[^0#]/g, '').length; let out = n.toLocaleString('de-DE', { minimumFractionDigits: dec, maximumFractionDigits: dec, useGrouping: /#.##0|#,##0/.test(fm) }); if (fm.includes('%')) out = (n * 100).toLocaleString('de-DE', { minimumFractionDigits: dec, maximumFractionDigits: dec }) + ' %'; if (fm.includes('€')) out += ' €'; return out; },
  ISBLANK: ([x]) => x === '' || x == null, ISNUMBER: ([x]) => isNum(x), ISTEXT: ([x]) => typeof x === 'string' && x !== '', ISERROR: ([x]) => x instanceof FErr,
  NOW: () => new Date().toLocaleString('de-DE'), DATE: ([y, m, d]) => new Date(num(y), num(m) - 1, num(d)).toLocaleDateString('de-DE'),
  YEAR: ([d]) => parseDate(d).getFullYear(), MONTH: ([d]) => parseDate(d).getMonth() + 1, DAY: ([d]) => parseDate(d).getDate(), WEEKDAY: ([d]) => parseDate(d).getDay() + 1,
  PMT: ([r, n, pv, fv = 0]) => { r = num(r); n = num(n); pv = num(pv); fv = num(fv); return r ? -(r * (pv * (1 + r) ** n + fv)) / ((1 + r) ** n - 1) : -(pv + fv) / n; },
  // Nachschlagen
  VLOOKUP: ([x, tbl, col, approx]) => { const rows = Array.isArray(tbl) ? tbl : [[tbl]]; const ci = num(col) - 1; if (truthy(approx ?? false) && approx !== undefined) { let hit = null; for (const r of rows) { if (cmpV(r[0], x) <= 0) hit = r; else break; } return hit ? hit[ci] : err('#NV'); } const r = rows.find(r => eqV(r[0], x)); return r ? r[ci] ?? err('#BEZUG!') : err('#NV'); },
  HLOOKUP: ([x, tbl, row]) => { const ci = tbl[0].findIndex(v => eqV(v, x)); return ci < 0 ? err('#NV') : tbl[num(row) - 1]?.[ci] ?? err('#BEZUG!'); },
  XLOOKUP: ([x, look, ret, ifnf]) => { const L = flat([look]); const i = L.findIndex(v => eqV(v, x)); if (i < 0) return ifnf !== undefined ? ifnf : err('#NV'); const R = Array.isArray(ret) ? ret : [[ret]]; return R.length === L.length ? (R[i].length > 1 ? [R[i]] : R[i][0]) : R[0][i]; },
  MATCH: ([x, look, type = 0]) => { const L = flat([look]); if (num(type) === 0) { const i = L.findIndex(v => eqV(v, x)); return i < 0 ? err('#NV') : i + 1; } let k = -1; L.forEach((v, i) => { if (cmpV(v, x) <= 0) k = i; }); return k < 0 ? err('#NV') : k + 1; },
  INDEX: ([tbl, r, c]) => { const T = Array.isArray(tbl) ? tbl : [[tbl]]; const rr = num(r || 1) - 1, cc = num(c || 1) - 1; if (T.length === 1 && c === undefined) return T[0][rr] ?? err('#BEZUG!'); return T[rr]?.[cc] ?? err('#BEZUG!'); },
  // Dynamische Arrays (Überlauf)
  FILTER: ([arr, inc, empty]) => { const A = Array.isArray(arr) ? arr : [[arr]], I = flat([inc]); const out = A.filter((_, i) => truthy(I[i])); return out.length ? out : (empty !== undefined ? empty : err('#KALK!')); },
  SORT: ([arr, idx = 1, ord = 1]) => { const A = (Array.isArray(arr) ? arr : [[arr]]).map(r => r.slice()); const k = num(idx) - 1, o = num(ord) < 0 ? -1 : 1; return A.sort((a, b) => cmpV(a[k], b[k]) * o); },
  UNIQUE: ([arr]) => { const A = Array.isArray(arr) ? arr : [[arr]]; const seen = new Set(); return A.filter(r => { const key = JSON.stringify(r); if (seen.has(key)) return false; seen.add(key); return true; }); },
  SEQUENCE: ([r, c = 1, start = 1, step = 1]) => Array.from({ length: num(r) }, (_, i) => Array.from({ length: num(c) }, (_, j) => num(start) + (i * num(c) + j) * num(step))),
  TRANSPOSE: ([arr]) => { const A = Array.isArray(arr) ? arr : [[arr]]; return A[0].map((_, j) => A.map(r => r[j])); },
};
function parseDate(d) { if (typeof d === 'number') return new Date(1899, 11, 30 + d); const m = /^(\d{1,2})\.(\d{1,2})\.(\d{2,4})/.exec(String(d)); return m ? new Date(+m[3] < 100 ? 2000 + +m[3] : +m[3], m[2] - 1, m[1]) : new Date(d); }
const eqV = (a, b) => (isNum(a) || isNum(b)) ? num(a) === num(b) : String(a ?? '').toLowerCase() === String(b ?? '').toLowerCase();
const cmpV = (a, b) => (isNum(a) && isNum(b)) ? a - b : String(a ?? '').localeCompare(String(b ?? ''), 'de');
const ALIAS = { SUMMEWENNS: 'SUMIFS', ZÄHLENWENNS: 'COUNTIFS', MITTELWERTWENN: 'AVERAGEIF', STABW: 'STDEV', 'STABW.S': 'STDEV', PRODUKT: 'PRODUCT', GANZZAHL: 'INT', REST: 'MOD', AUFRUNDEN: 'ROUNDUP', ABRUNDEN: 'ROUNDDOWN', KGRÖSSTE: 'LARGE', KKLEINSTE: 'SMALL', RANG: 'RANK', 'RANG.GLEICH': 'RANK', WENNFEHLER: 'IFERROR', WENNS: 'IFS', WAHL: 'CHOOSE', LINKS: 'LEFT', RECHTS: 'RIGHT', TEIL: 'MID', GLÄTTEN: 'TRIM', WECHSELN: 'SUBSTITUTE', TEXTVERKETTEN: 'TEXTJOIN', ISTLEER: 'ISBLANK', ISTZAHL: 'ISNUMBER', ISTTEXT: 'ISTEXT', ISTFEHLER: 'ISERROR', JETZT: 'NOW', DATUM: 'DATE', JAHR: 'YEAR', MONAT: 'MONTH', TAG: 'DAY', WOCHENTAG: 'WEEKDAY', RMZ: 'PMT', SVERWEIS: 'VLOOKUP', WVERWEIS: 'HLOOKUP', XVERWEIS: 'XLOOKUP', VERGLEICH: 'MATCH', FILTER: 'FILTER', SORTIEREN: 'SORT', EINDEUTIG: 'UNIQUE', SEQUENZ: 'SEQUENCE', MTRANS: 'TRANSPOSE', SUMME: 'SUM', MITTELWERT: 'AVERAGE', ANZAHL: 'COUNT', ANZAHL2: 'COUNTA', WENN: 'IF', RUNDEN: 'ROUND', UND: 'AND', ODER: 'OR', NICHT: 'NOT', VERKETTEN: 'CONCAT', LÄNGE: 'LEN', GROSS: 'UPPER', KLEIN: 'LOWER', HEUTE: 'TODAY', WURZEL: 'SQRT', POTENZ: 'POWER', SUMMEWENN: 'SUMIF', ZÄHLENWENN: 'COUNTIF' };
class FErr { constructor(c) { this.code = c; } toString() { return this.code; } }
const err = c => { throw new FErr(c); };
const isNum = x => typeof x === 'number' && isFinite(x);
const num = x => { if (isNum(x)) return x; if (x === '' || x == null) return 0; if (typeof x === 'boolean') return +x; const n = toNum(x); return n == null ? err('#WERT!') : n; };
const truthy = x => typeof x === 'string' ? x !== '' && x.toUpperCase() !== 'FALSCH' && x.toUpperCase() !== 'FALSE' : !!x;
const flat = a => a.flat(Infinity);
function critTest(c) { const m = /^(<=|>=|<>|<|>|=)?(.*)$/.exec(String(c)); const op = m[1] || '=', v = toNum(m[2]) ?? m[2]; return x => { const xv = typeof v === 'number' ? (isNum(x) ? x : toNum(x)) : String(x); switch (op) { case '<': return xv < v; case '>': return xv > v; case '<=': return xv <= v; case '>=': return xv >= v; case '<>': return xv != v; default: return xv == v; } }; }
export function toNum(s) { if (typeof s === 'number') return s; s = String(s).trim(); if (!s) return null; if (/^-?\d{1,3}(\.\d{3})*(,\d+)?%?$|^-?\d+(,\d+)?%?$/.test(s)) { const pct = s.endsWith('%'); let n = parseFloat(s.replace('%', '').replace(/\./g, '').replace(',', '.')); return pct ? n / 100 : n; } if (/^-?\d*\.?\d+(e[+-]?\d+)?%?$/i.test(s)) { const pct = s.endsWith('%'); const n = parseFloat(s); return pct ? n / 100 : n; } return null; }
function tokenize(s) {
  const t = []; let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) { i++; continue; }
    if (ch === '"') { let j = i + 1, v = ''; while (j < s.length) { if (s[j] === '"' && s[j + 1] === '"') { v += '"'; j += 2; } else if (s[j] === '"') break; else v += s[j++]; } t.push({ t: 'str', v }); i = j + 1; continue; }
    let m = /^(\d+(?:[.,]\d+)?(?:e[+-]?\d+)?)%?/i.exec(s.slice(i)); if (m && !/[A-Z]/i.test(s[i - 1] || '')) { t.push({ t: 'num', v: parseFloat(m[1].replace(',', '.')) * (m[0].endsWith('%') ? .01 : 1) }); i += m[0].length; continue; }
    m = /^(?:'([^']+)'|([A-Za-zÄÖÜäöü_][\wÄÖÜäöü]*))!/.exec(s.slice(i)); if (m) { t.push({ t: 'sheet', v: m[1] || m[2] }); i += m[0].length; continue; }
    m = /^\$?[A-Z]{1,3}\$?\d+(?::\$?[A-Z]{1,3}\$?\d+)?(?![\w(])/i.exec(s.slice(i)); if (m) { t.push({ t: 'ref', v: m[0].toUpperCase().replace(/\$/g, '') }); i += m[0].length; continue; }
    m = /^[A-Za-zÄÖÜäöü][\wÄÖÜäöü.]*/.exec(s.slice(i)); if (m) { const up = m[0].toUpperCase(); if (up === 'WAHR' || up === 'TRUE') t.push({ t: 'bool', v: true }); else if (up === 'FALSCH' || up === 'FALSE') t.push({ t: 'bool', v: false }); else t.push({ t: 'fn', v: up }); i += m[0].length; continue; }
    m = /^(<=|>=|<>|[-+*/^&=<>(),;:])/.exec(s.slice(i)); if (m) { t.push({ t: 'op', v: m[0] }); i += m[0].length; continue; }
    err('#NAME?');
  }
  return t;
}
function evaluate(src, sh, stack) {
  const t = tokenize(src); let p = 0; const env = {};
  const peek = () => t[p], next = () => t[p++], is = v => t[p]?.t === 'op' && t[p].v === v;
  const getCell = (shName, r, c) => { const s = shName ? book.sheets.find(x => x.name.toUpperCase() === shName.toUpperCase()) : sh; if (!s) err('#BEZUG!'); return value(s, r, c, stack); };
  const rangeVals = (shName, a, b) => { const A = parseRef(a), B = parseRef(b); const out = []; for (let r = Math.min(A.r, B.r); r <= Math.max(A.r, B.r); r++) { const row = []; for (let c = Math.min(A.c, B.c); c <= Math.max(A.c, B.c); c++) row.push(getCell(shName, r, c)); out.push(row); } return out; };
  const bc = (a, b, f) => { if (!Array.isArray(a) && !Array.isArray(b)) return f(a, b); const A = Array.isArray(a) ? a : null, B = Array.isArray(b) ? b : null; const rows = (A || B).length, cols = (A || B)[0].length; return Array.from({ length: rows }, (_, i) => Array.from({ length: cols }, (_, j) => f(A ? A[i]?.[j] : a, B ? B[i]?.[j] : b))); };
  const cmp1 = (op, a, b) => { const x = isNum(a) && isNum(b) ? [a, b] : [String(a ?? '').toLowerCase(), String(b ?? '').toLowerCase()]; return { '=': x[0] == x[1], '<>': x[0] != x[1], '<': x[0] < x[1], '>': x[0] > x[1], '<=': x[0] <= x[1], '>=': x[0] >= x[1] }[op]; };
  const cmp = () => { let a = cat(); while (['=', '<>', '<', '>', '<=', '>='].some(is)) { const op = next().v, b = cat(); a = bc(a, b, (x, y) => cmp1(op, x, y)); } return a; };
  const cat = () => { let a = add(); while (is('&')) { next(); a = String(a ?? '') + String(add() ?? ''); } return a; };
  const add = () => { let a = mul(); while (is('+') || is('-')) { const op = next().v, b = mul(); a = bc(a, b, (x, y) => op === '+' ? num(x) + num(y) : num(x) - num(y)); } return a; };
  const mul = () => { let a = pow(); while (is('*') || is('/')) { const op = next().v, b = pow(); a = bc(a, b, (x, y) => { if (op === '/' && num(y) === 0) err('#DIV/0!'); return op === '*' ? num(x) * num(y) : num(x) / num(y); }); } return a; };
  const pow = () => { let a = un(); while (is('^')) { next(); a = num(a) ** num(un()); } return a; };
  const un = () => { if (is('-')) { next(); return -num(un()); } if (is('+')) { next(); return num(un()); } return atom(); };
  const atom = () => {
    const k = next(); if (!k) err('#WERT!');
    if (k.t === 'num' || k.t === 'str' || k.t === 'bool') return k.v;
    if (k.t === 'op' && k.v === '(') { const v = cmp(); if (!is(')')) err('#WERT!'); next(); return v; }
    let shName = null, tk = k; if (k.t === 'sheet') { shName = k.v; tk = next(); }
    if (tk?.t === 'ref') { const [a, b] = tk.v.split(':'); if (b) return rangeVals(shName, a, b); const R = parseRef(a); return getCell(shName, R.r, R.c); }
    if (tk?.t === 'fn') {
      if (!is('(')) { if (tk.v in env) return env[tk.v]; err('#NAME?'); }
      if (tk.v === 'LET') { next(); let res; while (true) { if (t[p]?.t === 'fn' && t[p + 1]?.t === 'op' && (t[p + 1].v === ';' || t[p + 1].v === ',')) { const nm = next().v; next(); env[nm] = cmp(); if (is(';') || is(',')) next(); } else { res = cmp(); break; } } if (!is(')')) err('#WERT!'); next(); return res; }
      const name = ALIAS[tk.v] || tk.v; const f = FN[name]; if (!f) err('#NAME?'); next(); const args = [];
      if (name === 'IFERROR' || name === 'ISERROR') { let d = 0, e = p; for (; e < t.length; e++) { const x = t[e]; if (x.t === 'op' && x.v === '(') d++; else if (x.t === 'op' && x.v === ')') { if (!d) break; d--; } else if (x.t === 'op' && (x.v === ';' || x.v === ',') && !d) break; } let first; try { first = cmp(); } catch (ex) { if (!(ex instanceof FErr)) throw ex; first = ex; p = e; } args.push(first); while (is(';') || is(',')) { next(); args.push(cmp()); } if (!is(')')) err('#WERT!'); next(); return f(args); }
      if (!is(')')) { do { if (is(';') || is(',')) next(); args.push(cmp()); } while (is(';') || is(',')); }
      if (!is(')')) err('#WERT!'); next(); return f(args);
    }
    err('#WERT!');
  };
  const v = cmp(); if (p < t.length) err('#WERT!'); return v;
}
function value(sh, r, c, stack = new Set()) {
  const key = sh.name + '!' + ref(r, c); if (cache.has(key)) return cache.get(key);
  const v = raw(sh, r, c); let out;
  if (v === '' && spill.has(key)) { const sv = spill.get(key); cache.set(key, sv); return sv; }
  if (typeof v === 'string' && v.startsWith('=')) {
    if (stack.has(key)) return new FErr('#ZIRKEL!');
    stack.add(key);
    try { out = evaluate(v.slice(1), sh, stack); } catch (e) { out = e instanceof FErr ? e : new FErr('#FEHLER!'); }
    stack.delete(key);
    if (out instanceof FErr && stack.size) throw out;
    if (Array.isArray(out)) { const arr = out; out = arr[0]?.[0] ?? ''; if (!stack.size || true) { let blocked = false; arr.forEach((row, i) => row.forEach((x, j) => { if (!i && !j) return; const k2 = ref(r + i, c + j); if (sh.cells[k2]?.v) blocked = true; })); if (blocked) out = new FErr('#ÜBERLAUF!'); else arr.forEach((row, i) => row.forEach((x, j) => { if (i || j) { spill.set(sh.name + '!' + ref(r + i, c + j), x instanceof FErr ? x : x); spillSrc.add(sh.name + '!' + ref(r + i, c + j)); } })); } }
  } else { const n = toNum(v); out = n ?? v; }
  cache.set(key, out); return out;
}
function display(sh, r, c) {
  const v = value(sh, r, c); const f = sh.cells[ref(r, c)]?.f || {}; if (showF && String(sh.cells[ref(r, c)]?.v || '').startsWith('=')) return String(sh.cells[ref(r, c)].v);
  if (v instanceof FErr) return v.code; if (typeof v === 'boolean') return v ? 'WAHR' : 'FALSCH';
  if (isNum(v)) { const nf = numFmt(v, f); if (nf != null) return nf; if (f.fmt === 'eur') return v.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' }); if (f.fmt === 'pct') return (v * 100).toLocaleString('de-DE', { maximumFractionDigits: 2 }) + ' %'; if (f.fmt === 'd2') return v.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); return v.toLocaleString('de-DE', { maximumFractionDigits: 10 }); }
  return String(v ?? '');
}

// ---------- Oberfläche ----------
function mount(work, a) {
  api = a;
  work.innerHTML = `<div class="os-tools">
    <input class="inp" id="namebox" style="width:80px;font-family:var(--mono)" aria-label="Zellbezug">
    <span class="fx">fx</span><input class="inp" id="fbar" style="flex:1;min-width:200px;font-family:var(--mono)" aria-label="Formelleiste" placeholder="Wert oder =Formel, z. B. =SUMME(B2:B5)">
    <span class="sep"></span>
    <button class="tb" data-f="b" title="Fett (Strg+B)"><b>F</b></button><button class="tb" data-f="i" title="Kursiv (Strg+I)"><i>K</i></button>
    <select class="inp" id="fmt" style="width:118px" aria-label="Zahlenformat"><option value="">Standard</option><option value="d2">Zahl 0,00</option><option value="eur">Währung €</option><option value="pct">Prozent</option></select>
    <select class="inp" id="align" style="width:96px" aria-label="Ausrichtung"><option value="">Auto</option><option value="left">Links</option><option value="center">Mitte</option><option value="right">Rechts</option></select>
    <input type="color" id="bg" title="Füllfarbe" value="#ffffff" style="width:30px;height:28px;border:0;background:none">
    <span class="sep"></span>
    <button class="tb" id="sum" title="AutoSumme (Alt+=)">Σ</button><button class="tb" id="sortA" title="Aufsteigend sortieren">A→Z</button><button class="tb" id="sortZ" title="Absteigend sortieren">Z→A</button>
    <button class="tb" id="addrow" title="Zeile einfügen">+ Zeile</button><button class="tb" id="delrow" title="Zeile löschen">− Zeile</button>
    <span class="sep"></span><button class="tb" id="bcf" title="Bedingte Formatierung">Bedingt</button><button class="tb" id="bdv" title="Datenüberprüfung">Gültigkeit</button><button class="tb" id="bfz" title="Bis zur Auswahl fixieren">Fixieren</button><button class="tb" id="bfind" title="Suchen und Ersetzen (Strg+H)">${'⌕'}</button><button class="tb" id="bfn" title="Funktion einfügen (Umschalt+F3)">ƒ</button>
  </div>
  <div class="canvas" id="gridwrap"><table id="grid" class="grid"></table></div>
  <div class="status"><div id="tabs" class="tabs"></div><span class="os-sp" style="flex:1"></span><span id="agg"></span></div>`;
  grid = $('#grid'); fbar = $('#fbar'); nameBox = $('#namebox'); tabs = $('#tabs');
  grid.addEventListener('mousedown', e => { const td = e.target.closest('td[data-r]'); if (!td || editing) return; e.preventDefault(); const r = +td.dataset.r, c = +td.dataset.c;
    if (e.shiftKey) { sel.r2 = r; sel.c2 = c; } else sel = { r, c, r2: r, c2: c }; paintSel();
    const move = ev => { const t = ev.target.closest?.('td[data-r]'); if (t) { sel.r2 = +t.dataset.r; sel.c2 = +t.dataset.c; paintSel(); } };
    const up = () => { removeEventListener('mouseover', move); removeEventListener('mouseup', up); }; addEventListener('mouseover', move); addEventListener('mouseup', up); });
  grid.addEventListener('dblclick', e => { const td = e.target.closest('td[data-r]'); if (td) startEdit(); });
  grid.addEventListener('click', e => { const td = e.target.closest('td[data-link]'); if (td && (e.ctrlKey || e.metaKey)) window.open(td.dataset.link, '_blank', 'noopener'); });
  grid.addEventListener('click', e => { if (!e.target.classList.contains('dd')) return; const td = e.target.closest('td'); const r = +td.dataset.r, c = +td.dataset.c; const dv = validFor(sheet(), r, c); const s2 = document.createElement('select'); s2.className = 'celled'; s2.innerHTML = '<option value=""></option>' + dv.list.split(';').map(x => `<option>${esc(x.trim())}</option>`).join(''); s2.value = raw(sheet(), r, c); td.textContent = ''; td.appendChild(s2); s2.focus(); s2.onchange = () => setCell(r, c, s2.value); s2.onblur = () => render(); });
  grid.addEventListener('mousedown', e => { const th = e.target.closest('th[data-col]'); if (th) { const c = +th.dataset.col; sel = { r: 0, c, r2: ROWS - 1, c2: c }; paintSel(); } const rh = e.target.closest('th[data-row]'); if (rh) { const r = +rh.dataset.row; sel = { r, c: 0, r2: r, c2: COLS - 1 }; paintSel(); } });
  document.addEventListener('keydown', onKey);
  fbar.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); setCell(sel.r, sel.c, fbar.value); move(1, 0); grid.focus(); } if (e.key === 'Escape') { fbar.value = raw(sheet(), sel.r, sel.c); } });
  nameBox.addEventListener('keydown', e => { if (e.key === 'Enter') { const [a, b] = nameBox.value.split(':'); const A = parseRef(a), B = b ? parseRef(b) : A; if (A && B) { sel = { r: A.r, c: A.c, r2: B.r, c2: B.c }; paintSel(); } } });
  $$('.tb[data-f]').forEach(b => b.onclick = () => toggleFmt(b.dataset.f));
  $('#fmt').onchange = e => applyFmt({ fmt: e.target.value || undefined }); $('#align').onchange = e => applyFmt({ al: e.target.value || undefined }); $('#bg').onchange = e => applyFmt({ bg: e.target.value === '#ffffff' ? undefined : e.target.value });
  $('#sum').onclick = autoSum; $('#sortA').onclick = () => sortSel(1); $('#sortZ').onclick = () => sortSel(-1); $('#addrow').onclick = () => shiftRows(sel.r, 1); $('#delrow').onclick = () => shiftRows(sel.r, -1);
  $('#bcf').onclick = cfDialog; $('#bdv').onclick = dvDialog; $('#bfz').onclick = () => { const sh = sheet(); sh.freeze = sh.freeze?.r || sh.freeze?.c ? { r: 0, c: 0 } : { r: sel.r, c: sel.c }; api.commit('Fixieren'); render(); toast(sh.freeze.r || sh.freeze.c ? `Fixiert: ${sh.freeze.r} Zeile(n), ${sh.freeze.c} Spalte(n)` : 'Fixierung aufgehoben'); };
  $('#bfind').onclick = findReplace; $('#bfn').onclick = fnDialog;
  grid.addEventListener('mousedown', e => { const rz = e.target.dataset?.rz; if (rz == null) return; e.stopPropagation(); e.preventDefault(); const c = +rz, x0 = e.clientX, w0 = sheet().w?.[c] || 96; const mv = ev => { (sheet().w ||= {})[c] = Math.max(30, w0 + ev.clientX - x0); grid.querySelectorAll('col')[c + 1].style.width = sheet().w[c] + 'px'; }; const up = () => { removeEventListener('mousemove', mv); removeEventListener('mouseup', up); api.commit('Spaltenbreite'); render(); }; addEventListener('mousemove', mv); addEventListener('mouseup', up); }, true);
  grid.addEventListener('dblclick', e => { const rz = e.target.dataset?.rz; if (rz == null) return; e.stopPropagation(); const c = +rz; let mx = 40; for (let r = 0; r < ROWS; r++) { const d = display(sheet(), r, c); mx = Math.max(mx, d.length * 7.4 + 14); } (sheet().w ||= {})[c] = Math.min(480, mx); api.commit('Spaltenbreite'); render(); }, true);
  grid.addEventListener('mousedown', e => { if (!e.target.classList.contains('fill')) return; e.stopPropagation(); e.preventDefault(); const src = { r0: R0(), r1: R1(), c0: C0(), c1: C1() }; let to = null; const mv = ev => { const t = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('td[data-r]'); if (!t) return; to = { r: +t.dataset.r, c: +t.dataset.c }; $$('td.fillto', grid).forEach(x => x.classList.remove('fillto')); const R = to.r > src.r1 ? [src.r1 + 1, to.r] : null, C = !R && to.c > src.c1 ? [src.c1 + 1, to.c] : null; if (R) for (let r = R[0]; r <= R[1]; r++) for (let c = src.c0; c <= src.c1; c++) grid.rows[r + 1].cells[c + 1].classList.add('fillto'); if (C) for (let c = C[0]; c <= C[1]; c++) for (let r = src.r0; r <= src.r1; r++) grid.rows[r + 1].cells[c + 1].classList.add('fillto'); }; const up = () => { removeEventListener('mousemove', mv); removeEventListener('mouseup', up); if (to) autoFill(src, to); }; addEventListener('mousemove', mv); addEventListener('mouseup', up); }, true);
  grid.tabIndex = 0;
  document.addEventListener('copy', e => { if (editing || document.activeElement !== grid && !grid.contains(document.activeElement) && document.activeElement !== document.body) return; e.preventDefault(); e.clipboardData.setData('text/plain', selRows().map(r => r.map(([rr, cc]) => display(sheet(), rr, cc)).join('\t')).join('\n')); });
  document.addEventListener('paste', e => { if (editing || /INPUT|TEXTAREA/.test(document.activeElement.tagName)) return; e.preventDefault(); const txt = e.clipboardData.getData('text/plain'); pasteTSV(txt); });
}
const R0 = () => Math.min(sel.r, sel.r2), R1 = () => Math.max(sel.r, sel.r2), C0 = () => Math.min(sel.c, sel.c2), C1 = () => Math.max(sel.c, sel.c2);
const selRows = () => { const o = []; for (let r = R0(); r <= R1(); r++) { const row = []; for (let c = C0(); c <= C1(); c++) row.push([r, c]); o.push(row); } return o; };
function recalc(sh) { spill.clear(); for (let pass = 0; pass < 2; pass++) { cache.clear(); for (const k of Object.keys(sh.cells)) { const p = parseRef(k); if (String(sh.cells[k].v).startsWith('=')) value(sh, p.r, p.c); } } }
function cfStyle(sh, r, c, v) { // bedingte Formatierung
  let st = ''; for (const rule of sh.cf || []) { const [a, b] = rule.range.split(':'); const A = parseRef(a), B = parseRef(b || a); if (!A || !B || r < Math.min(A.r, B.r) || r > Math.max(A.r, B.r) || c < Math.min(A.c, B.c) || c > Math.max(A.c, B.c)) continue;
    const vals = []; for (let rr = Math.min(A.r, B.r); rr <= Math.max(A.r, B.r); rr++) for (let cc = Math.min(A.c, B.c); cc <= Math.max(A.c, B.c); cc++) vals.push(value(sh, rr, cc)); const nums = vals.filter(isNum); const mn = Math.min(...nums), mx = Math.max(...nums);
    const n = isNum(v) ? v : null; let hit = false;
    if (rule.type === 'gt') hit = n != null && n > toNum(rule.v1); else if (rule.type === 'lt') hit = n != null && n < toNum(rule.v1); else if (rule.type === 'between') hit = n != null && n >= toNum(rule.v1) && n <= toNum(rule.v2); else if (rule.type === 'eq') hit = String(v) === String(rule.v1) || n === toNum(rule.v1); else if (rule.type === 'text') hit = String(v).toLowerCase().includes(String(rule.v1).toLowerCase()); else if (rule.type === 'dup') hit = v !== '' && vals.filter(x => String(x) === String(v)).length > 1; else if (rule.type === 'top') hit = n != null && [...nums].sort((x, y) => y - x).slice(0, toNum(rule.v1) || 3).includes(n);
    if (hit) st += `background:${rule.color || '#ffd8a8'};`;
    if (rule.type === 'scale' && n != null) { const t = (n - mn) / ((mx - mn) || 1); st += `background:color-mix(in srgb,#40c057 ${Math.round(t * 70)}%,color-mix(in srgb,#fa5252 ${Math.round((1 - t) * 60)}%,transparent));`; }
    if (rule.type === 'bar' && n != null) { const t = Math.max(0, (n - Math.min(0, mn)) / ((mx - Math.min(0, mn)) || 1)); st += `background:linear-gradient(90deg,color-mix(in srgb,${rule.color || '#4c8dff'} 55%,transparent) ${Math.round(t * 100)}%,transparent ${Math.round(t * 100)}%);`; } }
  return st; }
function validFor(sh, r, c) { return (sh.dv || []).find(d => { const [a, b] = d.range.split(':'); const A = parseRef(a), B = parseRef(b || a); return A && B && r >= Math.min(A.r, B.r) && r <= Math.max(A.r, B.r) && c >= Math.min(A.c, B.c) && c <= Math.max(A.c, B.c); }); }
function render() {
  const sh = sheet(); recalc(sh); const fr = sh.freeze || { r: 0, c: 0 }; const wOf = c => sh.w?.[c] || 96; let lefts = [46]; for (let c = 0; c < COLS; c++) lefts.push(lefts[c] + wOf(c));
  let h = `<colgroup><col style="width:46px">${Array.from({ length: COLS }, (_, c) => `<col style="width:${wOf(c)}px">`).join('')}</colgroup><thead><tr><th class="corner"></th>${Array.from({ length: COLS }, (_, c) => `<th data-col="${c}"${sh.hcols?.[c] ? ' data-hid' : ''}${c < fr.c ? ` class="fz" style="left:${lefts[c]}px;z-index:4"` : ''}>${colName(c)}<i class="rz" data-rz="${c}"></i></th>`).join('')}</tr></thead><tbody>`;
  for (let r = 0; r < ROWS; r++) {
    h += `<tr${r < fr.r ? ' class="fzr"' : ''}${sh.hrows?.[r] ? ' data-hid' : ''}><th data-row="${r}"${r < fr.r ? ` style="top:${24 + r * 25}px;z-index:3"` : ''}>${r + 1}</th>`;
    for (let c = 0; c < COLS; c++) { const key = sh.name + '!' + ref(r, c); const cell = sh.cells[ref(r, c)]; const sp = !cell && spill.has(key); const f = cell?.f || {}; const v = cell || sp ? value(sh, r, c) : ''; const d = cell ? display(sh, r, c) : sp ? (v instanceof FErr ? v.code : isNum(v) ? v.toLocaleString('de-DE', { maximumFractionDigits: 10 }) : String(v ?? '')) : '';
      const al = f.al || (isNum(v) ? 'right' : v instanceof FErr ? 'center' : 'left'); const dv = validFor(sh, r, c);
      const pos = (r < fr.r ? `position:sticky;top:${24 + r * 25}px;z-index:2;` : '') + (c < fr.c ? `position:sticky;left:${lefts[c]}px;z-index:${r < fr.r ? 3 : 1};` : '');
      const bad = dv && cell && cell.v !== '' && !checkValid(dv, v);
      h += `<td data-r="${r}" data-c="${c}"${sh.hcols?.[c] ? ' data-hid' : ''}${sh.notes?.[ref(r, c)] ? ` data-note title="${esc(sh.notes[ref(r, c)])}"` : ''}${f.link ? ` data-link="${esc(f.link)}" title="${esc(f.link)} (Strg+Klick öffnet)"` : ''} style="${pos}text-align:${al};${f.b ? 'font-weight:700;' : ''}${f.i ? 'font-style:italic;' : ''}${(f.u || f.s) ? `text-decoration:${[f.u && 'underline', f.s && 'line-through'].filter(Boolean).join(' ')};` : ''}${f.sz ? `font-size:${f.sz}px;` : ''}${f.ff ? `font-family:${f.ff};` : ''}${f.va ? `vertical-align:${f.va};` : ''}${f.wrap ? 'white-space:normal;word-break:break-word;height:auto;' : ''}${bdCss(f.bd)}${f.color ? `color:${f.color};` : ''}${f.link ? 'color:#4c8dff;text-decoration:underline;' : ''}${f.bg ? `background:${f.bg};` : ''}${cfStyle(sh, r, c, v)}"${v instanceof FErr || bad ? ' class="err"' : sp ? ' class="spill"' : ''}${bad ? ' title="Ungültig laut Datenüberprüfung"' : ''}>${esc(d)}${dv?.type === 'list' ? '<b class="dd">▾</b>' : ''}</td>`; }
    h += '</tr>';
  }
  grid.innerHTML = h + '</tbody>'; grid.classList.toggle('nogrid', !!sh.nogrid); paintSel(); renderTabs(); renderCharts();
}
function checkValid(dv, v) { if (dv.type === 'list') return dv.list.split(';').map(x => x.trim()).includes(String(v)); if (dv.type === 'number') return isNum(v) && (dv.min === '' || v >= toNum(dv.min)) && (dv.max === '' || v <= toNum(dv.max)); if (dv.type === 'int') return isNum(v) && Number.isInteger(v) && (dv.min === '' || v >= toNum(dv.min)) && (dv.max === '' || v <= toNum(dv.max)); if (dv.type === 'len') return String(v).length <= toNum(dv.max); return true; }
function paintSel() {
  $$('td.sel,td.anchor', grid).forEach(t => t.classList.remove('sel', 'anchor'));
  for (let r = R0(); r <= R1(); r++) for (let c = C0(); c <= C1(); c++) grid.rows[r + 1]?.cells[c + 1]?.classList.add('sel');
  $$('.fill', grid).forEach(x => x.remove()); const br = grid.rows[R1() + 1]?.cells[C1() + 1]; if (br) { const f = document.createElement('i'); f.className = 'fill'; f.title = 'Ausfüllen: ziehen'; br.appendChild(f); }
  const a = grid.rows[sel.r + 1]?.cells[sel.c + 1]; a?.classList.add('anchor'); a?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  nameBox.value = R0() === R1() && C0() === C1() ? ref(sel.r, sel.c) : `${ref(R0(), C0())}:${ref(R1(), C1())}`;
  fbar.value = raw(sheet(), sel.r, sel.c);
  const f = sheet().cells[ref(sel.r, sel.c)]?.f || {}; $('#fmt').value = f.fmt || ''; $('#align').value = f.al || '';
  const nums = selRows().flat().map(([r, c]) => value(sheet(), r, c)).filter(isNum);
  $('#agg').textContent = nums.length > 1 ? `Summe: ${nums.reduce((s, x) => s + x, 0).toLocaleString('de-DE')} · Mittelwert: ${(nums.reduce((s, x) => s + x, 0) / nums.length).toLocaleString('de-DE', { maximumFractionDigits: 4 })} · Anzahl: ${nums.length}` : '';
}
function renderTabs() {
  tabs.innerHTML = book.sheets.map((s, i) => `<button class="tab${i === cur ? ' on' : ''}" data-i="${i}">${esc(s.name)}</button>`).join('') + '<button class="tab add" title="Blatt hinzufügen">+</button>';
  $$('.tab[data-i]', tabs).forEach(b => { b.onclick = () => { cur = +b.dataset.i; sel = { r: 0, c: 0, r2: 0, c2: 0 }; render(); }; b.ondblclick = async () => { const n = await (await import('../../shared/core.js')).ask('Blatt umbenennen', 'Name', book.sheets[+b.dataset.i].name); if (n) { book.sheets[+b.dataset.i].name = n; api.commit('Blatt'); renderTabs(); } }; });
  $('.tab.add', tabs).onclick = () => { book.sheets.push({ name: `Blatt${book.sheets.length + 1}`, cells: {} }); cur = book.sheets.length - 1; api.commit('Blatt'); render(); };
}
function setCell(r, c, v, f) {
  const sh = sheet(), k = ref(r, c); if (sh.locked) return toast('Blatt ist geschützt'); const old = sh.cells[k];
  if ((old?.v ?? '') === v && !f) return;
  if (v === '' && !old?.f) delete sh.cells[k]; else sh.cells[k] = { ...old, v };
  api.commit('Zelle'); render();
}
function startEdit(initial) {
  const td = grid.rows[sel.r + 1].cells[sel.c + 1]; editing = { r: sel.r, c: sel.c };
  const inp = document.createElement('input'); inp.className = 'celled'; inp.value = initial ?? raw(sheet(), sel.r, sel.c);
  td.textContent = ''; td.appendChild(inp); inp.focus(); if (initial == null) inp.select();
  inp.oninput = () => fbar.value = inp.value;
  inp.onkeydown = e => {
    if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); finish(true); move(e.key === 'Tab' ? 0 : (e.shiftKey ? -1 : 1), e.key === 'Tab' ? (e.shiftKey ? -1 : 1) : 0); }
    else if (e.key === 'Escape') { e.stopPropagation(); finish(false); }
    else if (e.key === 'F4') { e.preventDefault(); inp.value = inp.value.replace(/(\$?)([A-Z]+)(\$?)(\d+)(?!.*[A-Z]+\d)/, (m, a, b, c, d) => a && c ? `${b}${d}` : `$${b}$${d}`); }
  };
  inp.onblur = () => editing && finish(true);
  const finish = save => { const v = inp.value; editing = null; if (save) setCell(sel.r, sel.c, v); else render(); grid.focus(); };
}
function move(dr, dc) { sel.r = Math.max(0, Math.min(ROWS - 1, sel.r + dr)); sel.c = Math.max(0, Math.min(COLS - 1, sel.c + dc)); sel.r2 = sel.r; sel.c2 = sel.c; paintSel(); }
function onKey(e) {
  if (!document.body.dataset.doc || editing || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || document.querySelector('.os-dlg')) return;
  const k = e.key;
  if (k === 'F2') { e.preventDefault(); return startEdit(); }
  if (k === 'Enter') { e.preventDefault(); return move(e.shiftKey ? -1 : 1, 0); }
  if (k === 'Tab') { e.preventDefault(); return move(0, e.shiftKey ? -1 : 1); }
  if (k.startsWith('Arrow')) { e.preventDefault(); const d = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[k];
    if (e.shiftKey) { sel.r2 = Math.max(0, Math.min(ROWS - 1, sel.r2 + d[0])); sel.c2 = Math.max(0, Math.min(COLS - 1, sel.c2 + d[1])); paintSel(); } else move(...d); return; }
  if (k === 'Delete' || k === 'Backspace') { e.preventDefault(); selRows().flat().forEach(([r, c]) => { const x = sheet().cells[ref(r, c)]; if (x) { if (x.f) x.v = ''; else delete sheet().cells[ref(r, c)]; } }); api.commit('Löschen'); return render(); }
  if (e.altKey && (k === '=' || k === '0' && e.shiftKey)) { e.preventDefault(); return autoSum(); }
  if (mod(e) && k.toLowerCase() === 'b') { e.preventDefault(); return toggleFmt('b'); }
  if (mod(e) && k.toLowerCase() === 'i') { e.preventDefault(); return toggleFmt('i'); }
  if (mod(e) && k.toLowerCase() === 'a') { e.preventDefault(); sel = { r: 0, c: 0, r2: ROWS - 1, c2: COLS - 1 }; return paintSel(); }
  if (mod(e) && k.toLowerCase() === 'u') { e.preventDefault(); return toggleFmt('u'); }
  if (mod(e) && (k.toLowerCase() === 'h' || k.toLowerCase() === 'f')) { e.preventDefault(); return findReplace(); }
  if (mod(e) && k === ';') { e.preventDefault(); return setCell(sel.r, sel.c, new Date().toLocaleDateString('de-DE')); }
  if (mod(e) && k.toLowerCase() === 'd') { e.preventDefault(); if (R1() > R0()) return autoFill({ r0: R0(), r1: R0(), c0: C0(), c1: C1() }, { r: R1(), c: C0() }); return; }
  if (e.shiftKey && k === 'F3') { e.preventDefault(); return fnDialog(); }
  if (mod(e) && e.shiftKey && k === '$') { e.preventDefault(); return applyFmt({ fmt: 'eur' }); }
  if (mod(e) && e.shiftKey && k === '%') { e.preventDefault(); return applyFmt({ fmt: 'pct' }); }
  if (k.length === 1 && !mod(e) && !e.altKey) { e.preventDefault(); startEdit(k); }
}
function applyFmt(p) { for (const [r, c] of selRows().flat()) { const k = ref(r, c); const x = sheet().cells[k] || (sheet().cells[k] = { v: '' }); x.f = { ...x.f, ...p }; for (const q in x.f) if (x.f[q] === undefined) delete x.f[q]; } api.commit('Format'); render(); }
function toggleFmt(key) { const on = sheet().cells[ref(sel.r, sel.c)]?.f?.[key]; applyFmt({ [key]: on ? undefined : true }); }
function autoSum() {
  let r = sel.r - 1; while (r >= 0 && isNum(value(sheet(), r, sel.c))) r--;
  if (r === sel.r - 1) { let c = sel.c - 1; while (c >= 0 && isNum(value(sheet(), sel.r, c))) c--; if (c === sel.c - 1) return toast('Keine Zahlen oberhalb oder links'); setCell(sel.r, sel.c, `=SUMME(${ref(sel.r, c + 1)}:${ref(sel.r, sel.c - 1)})`); return; }
  setCell(sel.r, sel.c, `=SUMME(${ref(r + 1, sel.c)}:${ref(sel.r - 1, sel.c)})`);
}
function sortSel(dir) {
  const sh = sheet(); let r0 = R0(), r1 = R1(); if (r0 === r1) { r0 = 1; r1 = ROWS - 1; while (r1 > 0 && ![...Array(COLS).keys()].some(c => sh.cells[ref(r1, c)])) r1--; }
  const rows = []; for (let r = r0; r <= r1; r++) rows.push(Array.from({ length: COLS }, (_, c) => sh.cells[ref(r, c)]));
  const key = row => { const v = row[sel.c]?.v ?? ''; const n = toNum(v); return n ?? String(v).toLowerCase(); };
  rows.sort((a, b) => { const x = key(a), y = key(b); if (x === '' && y !== '') return 1; if (y === '' && x !== '') return -1; return (x > y ? 1 : x < y ? -1 : 0) * dir; });
  rows.forEach((row, i) => row.forEach((cell, c) => { const k = ref(r0 + i, c); if (cell) sh.cells[k] = cell; else delete sh.cells[k]; }));
  api.commit('Sortieren'); render(); toast(`Zeilen ${r0 + 1}–${r1 + 1} nach Spalte ${colName(sel.c)} sortiert`);
}
function shiftRows(at, d) {
  const sh = sheet(); const next = {};
  for (const [k, v] of Object.entries(sh.cells)) { const p = parseRef(k); if (d < 0 && p.r === at) continue; const nr = p.r >= at + (d < 0 ? 1 : 0) ? p.r + d : p.r; if (nr >= 0 && nr < ROWS) next[ref(nr, p.c)] = v; }
  sh.cells = next; api.commit(d > 0 ? 'Zeile einfügen' : 'Zeile löschen'); render();
}
function pasteTSV(txt) { const rows = txt.replace(/\r/g, '').replace(/\n$/, '').split('\n').map(l => l.split('\t')); rows.forEach((row, i) => row.forEach((v, j) => { const r = sel.r + i, c = sel.c + j; if (r < ROWS && c < COLS) { if (v === '') delete sheet().cells[ref(r, c)]; else sheet().cells[ref(r, c)] = { ...sheet().cells[ref(r, c)], v }; } })); api.commit('Einfügen'); render(); }

function shiftFormula(f, dr, dc) { return f.replace(/(\$?)([A-Z]{1,3})(\$?)(\d+)(?![\w(])/g, (m, a, col, b, row) => { let c = 0; for (const ch of col) c = c * 26 + ch.charCodeAt(0) - 64; return `${a}${a ? col : colName(c - 1 + dc)}${b}${b ? row : +row + dr}`; }); }
const SERIES = [['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'], ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'], ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'], ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']];
function autoFill(src, to) { const sh = sheet(); const down = to.r > src.r1; const n = down ? to.r - src.r1 : to.c - src.c1; if (n <= 0) return;
  const lines = down ? Array.from({ length: src.c1 - src.c0 + 1 }, (_, i) => Array.from({ length: src.r1 - src.r0 + 1 }, (_, k) => [src.r0 + k, src.c0 + i])) : Array.from({ length: src.r1 - src.r0 + 1 }, (_, i) => Array.from({ length: src.c1 - src.c0 + 1 }, (_, k) => [src.r0 + i, src.c0 + k]));
  for (const line of lines) { const vals = line.map(([r, c]) => sh.cells[ref(r, c)]); const nums = vals.map(x => toNum(x?.v ?? '')); const allNum = vals.length && vals.every((x, i) => x && nums[i] != null && !String(x.v).startsWith('='));
    const step = allNum && vals.length > 1 ? nums[1] - nums[0] : 1; const ser = SERIES.find(S => vals[0] && S.includes(String(vals[0].v)));
    for (let k = 1; k <= n; k++) { const [r, c] = down ? [src.r1 + k, line[0][1]] : [line[0][0], src.c1 + k]; if (r >= ROWS || c >= COLS) continue; const srcCell = vals[(k - 1) % vals.length]; const [sr, scc] = line[(k - 1) % vals.length];
      let v; if (srcCell && String(srcCell.v).startsWith('=')) v = '=' + shiftFormula(String(srcCell.v).slice(1), r - sr, c - scc); else if (allNum) v = String(+(nums.at(-1) + step * k).toFixed(10)).replace('.', ','); else if (ser) v = ser[(ser.indexOf(String(vals[0].v)) + (vals.length - 1) + k) % ser.length]; else v = srcCell?.v ?? '';
      sh.cells[ref(r, c)] = { ...(srcCell ? { f: srcCell.f } : {}), v }; } }
  api.commit('Ausfüllen'); render(); }
async function cfDialog() { const sh = sheet(); const rng = `${ref(R0(), C0())}:${ref(R1(), C1())}`; const v = await dialog({ title: 'Bedingte Formatierung', body: `<div class="field"><label>Bereich</label><input id="cr" value="${rng}"></div><div class="field"><label>Regel</label><select id="ct"><option value="gt">Größer als</option><option value="lt">Kleiner als</option><option value="between">Zwischen</option><option value="eq">Gleich</option><option value="text">Text enthält</option><option value="dup">Doppelte Werte</option><option value="top">Obere N Werte</option><option value="scale">Farbskala (Rot–Grün)</option><option value="bar">Datenbalken</option></select></div><div class="field"><label>Wert</label><input id="c1"></div><div class="field"><label>bis</label><input id="c2"></div><div class="field"><label>Farbe</label><input type="color" id="cc" value="#ffd8a8"></div>${(sh.cf || []).length ? `<h3 style="font-size:12px;color:var(--mute)">Vorhandene Regeln</h3>${sh.cf.map((r, i) => `<div class="field"><label>${esc(r.range)}</label><span>${esc(r.type)} ${esc(r.v1 || '')} <button class="tb" data-delcf="${i}">entfernen</button></span></div>`).join('')}` : ''}`, actions: [{ label: 'Schließen', value: null }, { label: 'Regel hinzufügen', pri: true, value: d => ({ range: $('#cr', d).value.toUpperCase(), type: $('#ct', d).value, v1: $('#c1', d).value, v2: $('#c2', d).value, color: $('#cc', d).value }) }] }); if (v) { (sh.cf ||= []).push(v); api.commit('Bedingte Formatierung'); render(); } }
document.addEventListener('click', e => { const b = e.target.closest?.('[data-delcf]'); if (!b) return; sheet().cf.splice(+b.dataset.delcf, 1); b.closest('.field').remove(); api.commit('Regel entfernen'); render(); });
async function dvDialog() { const sh = sheet(); const rng = `${ref(R0(), C0())}:${ref(R1(), C1())}`; const v = await dialog({ title: 'Datenüberprüfung', body: `<div class="field"><label>Bereich</label><input id="dr" value="${rng}"></div><div class="field"><label>Zulassen</label><select id="dt"><option value="list">Liste</option><option value="number">Dezimalzahl</option><option value="int">Ganze Zahl</option><option value="len">Textlänge bis</option><option value="none">Alle Werte (entfernen)</option></select></div><div class="field"><label>Liste (;)</label><input id="dl" placeholder="offen; in Arbeit; erledigt"></div><div class="field"><label>Minimum</label><input id="dmin"></div><div class="field"><label>Maximum</label><input id="dmax"></div>`, actions: [{ label: 'Abbrechen', value: null }, { label: 'OK', pri: true, value: d => ({ range: $('#dr', d).value.toUpperCase(), type: $('#dt', d).value, list: $('#dl', d).value, min: $('#dmin', d).value, max: $('#dmax', d).value }) }] }); if (!v) return; sh.dv = (sh.dv || []).filter(x => x.range !== v.range); if (v.type !== 'none') sh.dv.push(v); api.commit('Datenüberprüfung'); render(); }
async function findReplace() { const v = await dialog({ title: 'Suchen und Ersetzen', body: '<div class="field"><label>Suchen</label><input id="f"></div><div class="field"><label>Ersetzen</label><input id="r"></div><label class="mute"><input type="checkbox" id="all"> In allen Blättern</label>', actions: [{ label: 'Abbrechen', value: null }, { label: 'Suchen', value: d => ({ f: $('#f', d).value, mode: 'find' }) }, { label: 'Alle ersetzen', pri: true, value: d => ({ f: $('#f', d).value, r: $('#r', d).value, all: $('#all', d).checked, mode: 'replace' }) }] }); if (!v?.f) return;
  if (v.mode === 'find') { const keys = Object.keys(sheet().cells).filter(k => String(sheet().cells[k].v).toLowerCase().includes(v.f.toLowerCase())).map(parseRef).sort((a, b) => a.r - b.r || a.c - b.c); const nx = keys.find(k => k.r > sel.r || (k.r === sel.r && k.c > sel.c)) || keys[0]; if (!nx) return toast('Nicht gefunden'); sel = { r: nx.r, c: nx.c, r2: nx.r, c2: nx.c }; paintSel(); return toast(`${keys.length} Treffer`); }
  let n = 0; for (const sh of v.all ? book.sheets : [sheet()]) for (const c of Object.values(sh.cells)) { const s2 = String(c.v); if (s2.includes(v.f)) { c.v = s2.split(v.f).join(v.r); n++; } } api.commit('Ersetzen'); render(); toast(`${n} Zellen geändert`); }
const FN_HELP = [['SUMME(Bereich)', 'Summe'], ['MITTELWERT(Bereich)', 'Durchschnitt'], ['WENN(Bedingung; dann; sonst)', 'Logik'], ['XVERWEIS(Suchwert; Suchbereich; Rückgabebereich; [nicht gefunden])', 'Nachschlagen'], ['SVERWEIS(Suchwert; Tabelle; Spalte; [FALSCH])', 'Nachschlagen'], ['FILTER(Bereich; Bedingung)', 'Dynamisches Array'], ['SORTIEREN(Bereich; [Spalte]; [1/-1])', 'Dynamisches Array'], ['EINDEUTIG(Bereich)', 'Dynamisches Array'], ['SEQUENZ(Zeilen; [Spalten]; [Start]; [Schritt])', 'Dynamisches Array'], ['LET(Name; Wert; Berechnung)', 'Namen'], ['SUMMEWENNS(Summe; Bereich1; Kriterium1; …)', 'Bedingt'], ['ZÄHLENWENN(Bereich; Kriterium)', 'Bedingt'], ['WENNFEHLER(Wert; Ersatz)', 'Fehler'], ['TEXT(Zahl; "0,00 €")', 'Text'], ['TEXTVERKETTEN(Trenner; Leere überspringen; …)', 'Text'], ['RMZ(Zins; Perioden; Barwert)', 'Finanzen'], ['DATUM(Jahr; Monat; Tag)', 'Datum'], ['RUNDEN(Zahl; Stellen)', 'Mathematik'], ['KGRÖSSTE(Bereich; k)', 'Statistik'], ['MEDIAN(Bereich)', 'Statistik']];
async function fnDialog() { const v = await dialog({ title: 'Funktion einfügen', body: `<div class="os-list">${FN_HELP.map(([f, c]) => `<button data-fn="${esc(f)}"><span style="font-family:var(--mono);font-size:12px">${esc(f)}</span><small class="mute">${c}</small></button>`).join('')}</div><p class="mute">${Object.keys(FN).length} Funktionen, deutsche und englische Namen. Argumente mit ; trennen.</p>`, actions: [{ label: 'Schließen', value: null }] }); void v; }
document.addEventListener('click', e => { const b = e.target.closest?.('[data-fn]'); if (!b) return; $('.os-dlg')?.remove(); const f = b.dataset.fn; setTimeout(() => startEdit('=' + f.slice(0, f.indexOf('(') + 1)), 0); });
// ---------- Dateiformate ----------
export function parseCSV(text, delim) {
  text = text.replace(/^\uFEFF/, ''); if (!delim) { const first = text.split('\n')[0]; delim = [';', '\t', ','].sort((a, b) => first.split(b).length - first.split(a).length)[0]; }
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) { const ch = text[i];
    if (q) { if (ch === '"' && text[i + 1] === '"') { f += '"'; i++; } else if (ch === '"') q = false; else f += ch; }
    else if (ch === '"') q = true; else if (ch === delim) { row.push(f); f = ''; } else if (ch === '\n') { row.push(f.replace(/\r$/, '')); rows.push(row); row = []; f = ''; } else f += ch; }
  if (f || row.length) { row.push(f); rows.push(row); } return rows;
}
const gridToCells = rows => { const cells = {}; rows.forEach((row, r) => row.forEach((v, c) => { if (v !== '' && r < 10000 && c < COLS) cells[ref(r, c)] = { v }; })); return cells; };
function usedRange(sh) { let mr = -1, mc = -1; for (const k of Object.keys(sh.cells)) { const p = parseRef(k); mr = Math.max(mr, p.r); mc = Math.max(mc, p.c); } return { mr, mc }; }
function toCSV(sh, delim = ';') { cache.clear(); const { mr, mc } = usedRange(sh); const lines = []; for (let r = 0; r <= mr; r++) { const row = []; for (let c = 0; c <= mc; c++) { const v = value(sh, r, c); let s = v instanceof FErr ? v.code : isNum(v) ? String(v).replace('.', delim === ';' ? ',' : '.') : String(v ?? ''); if (/[";\n,\t]/.test(s)) s = `"${s.replace(/"/g, '""')}"`; row.push(s); } lines.push(row.join(delim)); } return '\uFEFF' + lines.join('\r\n'); }
// Formeln für OOXML: deutsche Namen → englisch, Semikolon → Komma, neue Funktionen mit _xlfn.-Präfix (wie Excel sie speichert)
const XLFN = { FILTER: '_xlfn._xlws.FILTER', SORT: '_xlfn._xlws.SORT', UNIQUE: '_xlfn.UNIQUE', SEQUENCE: '_xlfn.SEQUENCE', XLOOKUP: '_xlfn.XLOOKUP', LET: '_xlfn.LET', IFS: '_xlfn.IFS', TEXTJOIN: '_xlfn.TEXTJOIN', CONCAT: '_xlfn.CONCAT', STDEV: 'STDEV' };
function toOOXML(f) { if (f.includes(';')) f = f.split(/("(?:[^"]|"")*")/).map(x => x.startsWith('"') ? x : x.replace(/(\d),(\d)/g, '$1.$2')).join(''); let out = '', inStr = false; for (const part of f.split(/("(?:[^"]|"")*")/)) { if (part.startsWith('"')) { out += part; continue; } out += part.replace(/([A-Za-zÄÖÜäöü][\wÄÖÜäöü.]*)\s*\(/g, (m, n) => { const up = n.toUpperCase(); const en = ALIAS[up] || up; return (XLFN[en] || en) + '('; }).replace(/;/g, ','); } void inStr; return out; }
const fromOOXML = f => f.replace(/_xlfn\.(_xlws\.)?/g, '');
function toXlsx(bk) {
  cache.clear(); const ss = [], ssi = new Map(); const si = s => { if (!ssi.has(s)) { ssi.set(s, ss.length); ss.push(s); } return ssi.get(s); };
  const styles = [{}]; const styleIdx = f => { const key = JSON.stringify({ b: f?.b, i: f?.i, fmt: f?.fmt }); let i = styles.findIndex(s => JSON.stringify({ b: s.b, i: s.i, fmt: s.fmt }) === key); if (i < 0) { styles.push(f); i = styles.length - 1; } return i; };
  const sheetsXml = bk.sheets.map(sh => { const { mr } = usedRange(sh); let rows = ''; for (let r = 0; r <= mr; r++) { let cs = ''; for (let c = 0; c < COLS; c++) { const cell = sh.cells[ref(r, c)]; if (!cell) continue; const v = value(sh, r, c); const s = cell.f ? ` s="${styleIdx(cell.f)}"` : ''; const fx = typeof cell.v === 'string' && cell.v.startsWith('=') ? `<f>${xml(toOOXML(cell.v.slice(1)))}</f>` : '';
        if (isNum(v)) cs += `<c r="${ref(r, c)}"${s}>${fx}<v>${v}</v></c>`; else if (typeof v === 'boolean') cs += `<c r="${ref(r, c)}"${s} t="b">${fx}<v>${+v}</v></c>`; else if (v instanceof FErr) cs += `<c r="${ref(r, c)}"${s} t="e">${fx}<v>#VALUE!</v></c>`; else if (fx) cs += `<c r="${ref(r, c)}"${s} t="str">${fx}<v>${xml(v)}</v></c>`; else if (v !== '') cs += `<c r="${ref(r, c)}"${s} t="s"><v>${si(String(v))}</v></c>`; }
        if (cs) rows += `<row r="${r + 1}">${cs}</row>`; }
      return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rows}</sheetData></worksheet>`; });
  const numFmt = f => f?.fmt === 'eur' ? 164 : f?.fmt === 'pct' ? 10 : f?.fmt === 'd2' ? 4 : 0;
  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00\\ &quot;€&quot;"/></numFmts><fonts count="4"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><i/><sz val="11"/><name val="Calibri"/></font><font><b/><i/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="${styles.length}">${styles.map(s => `<xf numFmtId="${numFmt(s)}" fontId="${(s?.b ? 1 : 0) + (s?.i ? 2 : 0)}" fillId="0" borderId="0" applyFont="1" applyNumberFormat="1"/>`).join('')}</cellXfs></styleSheet>`;
  const files = [
    { name: '[Content_Types].xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>${bk.sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>` },
    { name: '_rels/.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
    { name: 'xl/workbook.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${bk.sheets.map((s, i) => `<sheet name="${xml(s.name.slice(0, 31))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets><calcPr fullCalcOnLoad="1"/></workbook>` },
    { name: 'xl/_rels/workbook.xml.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${bk.sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${bk.sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId${bk.sheets.length + 2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/></Relationships>` },
    ...sheetsXml.map((d, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, data: d })),
  ];
  files.push({ name: 'xl/styles.xml', data: stylesXml }, { name: 'xl/sharedStrings.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${ss.length}" uniqueCount="${ss.length}">${ss.map(s => `<si><t xml:space="preserve">${xml(s)}</t></si>`).join('')}</sst>` });
  return zip(files);
}
async function fromXlsx(buf) {
  const z = await unzip(buf); const dec = async n => z[n] ? new TextDecoder().decode(await z[n]()) : null; const P = s => new DOMParser().parseFromString(s, 'application/xml');
  const ssx = await dec('xl/sharedStrings.xml'); const ss = ssx ? [...P(ssx).getElementsByTagName('si')].map(si => [...si.getElementsByTagName('t')].map(t => t.textContent).join('')) : [];
  const wb = P(await dec('xl/workbook.xml')); const rels = P(await dec('xl/_rels/workbook.xml.rels'));
  const target = id => [...rels.getElementsByTagName('Relationship')].find(r => r.getAttribute('Id') === id)?.getAttribute('Target');
  const sheets = [];
  for (const s of wb.getElementsByTagName('sheet')) {
    const rid = s.getAttribute('r:id') || s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id'); let t = target(rid) || ''; t = t.replace(/^\/?xl\//, ''); const x = await dec('xl/' + t); if (!x) continue;
    const cells = {};
    for (const c of P(x).getElementsByTagName('c')) {
      const r = c.getAttribute('r'), ty = c.getAttribute('t'); const f = c.getElementsByTagName('f')[0]?.textContent; const v = c.getElementsByTagName('v')[0]?.textContent; const is = c.getElementsByTagName('is')[0];
      let val = f ? '=' + fromOOXML(f).replace(/,/g, ';') : ty === 's' ? ss[+v] : ty === 'inlineStr' ? is?.textContent : ty === 'b' ? (v === '1' ? 'WAHR' : 'FALSCH') : v != null ? String(v).replace('.', ',') : '';
      if (val !== '' && val != null && parseRef(r).c < COLS) cells[r] = { v: val };
    }
    sheets.push({ name: s.getAttribute('name'), cells });
  }
  return { sheets: sheets.length ? sheets : [{ name: 'Blatt1', cells: {} }] };
}
const SAMPLE = () => { const rows = [['Monat', 'Umsatz', 'Kosten', 'Gewinn', 'Marge'], ['Januar', '12400', '8100'], ['Februar', '13900', '8600'], ['März', '15100', '9050'], ['April', '14300', '8800'], ['Mai', '16850', '9900'], ['Juni', '18200', '10400']];
  const cells = gridToCells(rows); for (let r = 2; r <= 7; r++) { cells['D' + r] = { v: `=B${r}-C${r}`, f: { fmt: 'eur' } }; cells['E' + r] = { v: `=WENN(B${r}>0;D${r}/B${r};0)`, f: { fmt: 'pct' } }; cells['B' + r].f = { fmt: 'eur' }; cells['C' + r].f = { fmt: 'eur' }; }
  cells.A9 = { v: 'Summe', f: { b: true } }; cells.B9 = { v: '=SUMME(B2:B7)', f: { b: true, fmt: 'eur' } }; cells.C9 = { v: '=SUMME(C2:C7)', f: { b: true, fmt: 'eur' } }; cells.D9 = { v: '=SUMME(D2:D7)', f: { b: true, fmt: 'eur' } }; cells.E9 = { v: '=D9/B9', f: { b: true, fmt: 'pct' } };
  cells.A10 = { v: 'Mittelwert' }; cells.B10 = { v: '=MITTELWERT(B2:B7)', f: { fmt: 'eur' } }; cells.A11 = { v: 'Bester Monat' }; cells.B11 = { v: '=MAX(D2:D7)', f: { fmt: 'eur' } };
  ['A1', 'B1', 'C1', 'D1', 'E1'].forEach(k => cells[k].f = { b: true, bg: '#e6f4ea' });
  cells.G1 = { v: 'Monate über 15.000 €', f: { b: true } }; cells.G2 = { v: '=FILTER(A2:B7;B2:B7>15000)' }; cells.G6 = { v: 'Status', f: { b: true } }; cells.G7 = { v: 'erledigt' }; cells.H6 = { v: 'Rang', f: { b: true } }; cells.H7 = { v: '=XVERWEIS(MAX(D2:D7);D2:D7;A2:A7)' };
  return { sheets: [{ name: 'Halbjahr', cells, freeze: { r: 1, c: 0 }, cf: [{ range: 'E2:E7', type: 'bar', color: '#4c8dff' }, { range: 'D2:D7', type: 'top', v1: '2', color: '#d3f9d8' }], dv: [{ range: 'G7:G10', type: 'list', list: 'offen; in Arbeit; erledigt' }] }, { name: 'Notizen', cells: { A1: { v: 'Quelle: Beispielzahlen' }, A2: { v: 'Gesamtgewinn' }, B2: { v: '=Halbjahr!D9', f: { fmt: 'eur' } } } }] }; };

IC.sum = '<path d="M18 5H7l6 7-6 7h11"/>';
// ---------- Menüband-Funktionen ----------
let showF = false;
const bdCss = bd => { if (!bd) return ''; const l = '1px solid #7a7f87'; return bd === 'all' ? `border:${l};` : bd === 'out' ? `box-shadow:inset 0 0 0 1px #7a7f87;` : bd === 'bottom' ? `border-bottom:${l};` : bd === 'top' ? `border-top:${l};` : bd === 'left' ? `border-left:${l};` : bd === 'right' ? `border-right:${l};` : bd === 'thick' ? `box-shadow:inset 0 0 0 2px #7a7f87;` : bd === 'dbl' ? 'border-bottom:3px double #7a7f87;' : ''; };
function numFmt(v, f) {
  const k = f.fmt || ''; const dec = f.dec;
  const nf = (d, o = {}) => v.toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: !!f.ts || o.g, ...o });
  if (!k && dec == null && !f.ts) return null;
  if (k === 'txt') return String(v);
  if (k === 'eur') return v.toLocaleString('de-DE', { style: 'currency', currency: 'EUR', minimumFractionDigits: dec ?? 2, maximumFractionDigits: dec ?? 2 });
  if (k === 'usd') return v.toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: dec ?? 2, maximumFractionDigits: dec ?? 2 });
  if (k === 'chf') return v.toLocaleString('de-CH', { style: 'currency', currency: 'CHF', minimumFractionDigits: dec ?? 2, maximumFractionDigits: dec ?? 2 });
  if (k === 'pct') return (v * 100).toLocaleString('de-DE', { minimumFractionDigits: dec ?? 0, maximumFractionDigits: dec ?? 2 }) + ' %';
  if (k === 'sci') return v.toExponential(dec ?? 2).replace('.', ',');
  if (k === 'date') return new Date(1899, 11, 30 + Math.floor(v)).toLocaleDateString('de-DE');
  if (k === 'datel') return new Date(1899, 11, 30 + Math.floor(v)).toLocaleDateString('de-DE', { dateStyle: 'long' });
  if (k === 'time') { const m = Math.round((v % 1) * 1440); return String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }
  if (k === 'd0') return nf(dec ?? 0);
  if (k === 'd1') return nf(dec ?? 1);
  if (k === 'd2') return nf(dec ?? 2);
  if (k === 'd3') return nf(dec ?? 3);
  if (k === 'thou') return nf(dec ?? 0, { g: true });
  return nf(dec ?? Math.min(10, (String(v).split('.')[1] || '').length));
}
const CHCOL = ['#4c8dff', '#ff8a3d', '#34c759', '#af52de', '#ff3b30', '#5ac8fa', '#ffcc00', '#8e8e93'];
function chartSVG(ch, W = 520, H = 320) {
  const sh = sheet(); const [a, b] = ch.range.split(':'); const A = parseRef(a), Bn = parseRef(b || a); if (!A || !Bn) return '';
  const hdr = []; for (let c = A.c + 1; c <= Bn.c; c++) hdr.push(String(display(sh, A.r, c) || 'Reihe ' + (c - A.c)));
  const cats = [], ser = hdr.map(() => []); for (let r = A.r + 1; r <= Bn.r; r++) { cats.push(display(sh, r, A.c)); for (let c = A.c + 1; c <= Bn.c; c++) { const v = value(sh, r, c); ser[c - A.c - 1].push(isNum(v) ? v : 0); } }
  const ml = 46, mr = 14, mt = ch.title ? 34 : 14, mb = 40, w = W - ml - mr, h = H - mt - mb; const all = ser.flat(); const mx = Math.max(0, ...all), mn = Math.min(0, ...all); const rng = (mx - mn) || 1;
  const y = v => mt + h - (v - mn) / rng * h; const n = cats.length || 1; const t = ch.type;
  let g = `<rect width="${W}" height="${H}" fill="${ch.bg || '#ffffff'}"/>`; if (ch.title) g += `<text x="${W / 2}" y="20" text-anchor="middle" font-size="14" font-weight="600" fill="#222">${esc(ch.title)}</text>`;
  if (t === 'pie' || t === 'ring') {
    const s0 = ser[0] || [], tot = s0.reduce((p, q) => p + Math.max(0, q), 0) || 1; const cx = W / 2, cy = mt + h / 2, R = Math.min(w, h) / 2; let ang = -Math.PI / 2;
    s0.forEach((v, i) => { const da = Math.max(0, v) / tot * Math.PI * 2; const x1 = cx + R * Math.cos(ang), y1 = cy + R * Math.sin(ang), x2 = cx + R * Math.cos(ang + da), y2 = cy + R * Math.sin(ang + da); g += `<path d="M${cx} ${cy}L${x1} ${y1}A${R} ${R} 0 ${da > Math.PI ? 1 : 0} 1 ${x2} ${y2}Z" fill="${CHCOL[i % 8]}" stroke="#fff"/>`; const mid = ang + da / 2; if (da > .25) g += `<text x="${cx + R * .62 * Math.cos(mid)}" y="${cy + R * .62 * Math.sin(mid)}" text-anchor="middle" font-size="11" fill="#fff">${Math.round(v / tot * 100)} %</text>`; ang += da; });
    if (t === 'ring') g += `<circle cx="${cx}" cy="${cy}" r="${R * .5}" fill="${ch.bg || '#fff'}"/>`;
    g += cats.map((c, i) => `<g transform="translate(${10},${mt + i * 15})"><rect width="9" height="9" fill="${CHCOL[i % 8]}"/><text x="13" y="9" font-size="10" fill="#444">${esc(String(c))}</text></g>`).join(''); return g;
  }
  for (let i = 0; i <= 4; i++) { const v = mn + rng * i / 4, yy = y(v); g += `<line x1="${ml}" x2="${W - mr}" y1="${yy}" y2="${yy}" stroke="#e3e5e8"/><text x="${ml - 6}" y="${yy + 3}" text-anchor="end" font-size="10" fill="#666">${Math.round(v * 100) / 100}</text>`; }
  if (t === 'bar') { const bh = h / n; ser.forEach((s, si) => s.forEach((v, i) => { const bw = bh * .7 / ser.length; g += `<rect x="${ml}" y="${mt + i * bh + bh * .15 + si * bw}" width="${Math.max(0, (v - mn) / rng * w)}" height="${bw}" fill="${CHCOL[si % 8]}"/>`; })); cats.forEach((c, i) => g += `<text x="${ml - 6}" y="${mt + i * bh + bh / 2 + 3}" text-anchor="end" font-size="10" fill="#555">${esc(String(c).slice(0, 8))}</text>`); }
  else if (t === 'scatter') { const xs = ser[0] || []; const xr = Math.max(...xs, 1); ser.slice(1).forEach((s, si) => s.forEach((v, i) => g += `<circle cx="${ml + xs[i] / xr * w}" cy="${y(v)}" r="4" fill="${CHCOL[si % 8]}"/>`)); if (ser.length === 1) ser[0].forEach((v, i) => g += `<circle cx="${ml + (i + .5) / n * w}" cy="${y(v)}" r="4" fill="${CHCOL[0]}"/>`); }
  else {
    const bw = w / n;
    ser.forEach((s, si) => {
      if (t === 'line' || t === 'area') { const pts = s.map((v, i) => `${ml + (i + .5) * bw},${y(v)}`); if (t === 'area') g += `<polygon points="${ml + .5 * bw},${y(0)} ${pts.join(' ')} ${ml + (n - .5) * bw},${y(0)}" fill="${CHCOL[si % 8]}" opacity=".35"/>`; g += `<polyline points="${pts.join(' ')}" fill="none" stroke="${CHCOL[si % 8]}" stroke-width="2.5"/>` + s.map((v, i) => `<circle cx="${ml + (i + .5) * bw}" cy="${y(v)}" r="3" fill="${CHCOL[si % 8]}"/>`).join(''); }
      else s.forEach((v, i) => { const sw = bw * .72 / ser.length; g += `<rect x="${ml + i * bw + bw * .14 + si * sw}" y="${Math.min(y(v), y(0))}" width="${sw}" height="${Math.abs(y(v) - y(0))}" fill="${CHCOL[si % 8]}"/>`; });
    });
    cats.forEach((c, i) => g += `<text x="${ml + (i + .5) * bw}" y="${H - mb + 14}" text-anchor="middle" font-size="10" fill="#555">${esc(String(c).slice(0, 10))}</text>`);
  }
  if (ser.length > 1 || hdr.length === 1) g += hdr.map((hh, i) => `<g transform="translate(${ml + i * 90},${H - 12})"><rect width="9" height="9" y="-9" fill="${CHCOL[i % 8]}"/><text x="13" font-size="10" fill="#444">${esc(hh.slice(0, 12))}</text></g>`).join('');
  return g;
}
function renderCharts() {
  const wrap = $('#gridwrap'); if (!wrap) return; $$('.xchart', wrap).forEach(x => x.remove());
  (sheet().charts || []).forEach((ch, i) => {
    const d = document.createElement('div'); d.className = 'xchart'; d.dataset.i = i; d.style.cssText = `left:${ch.x}px;top:${ch.y}px;width:${ch.w}px;height:${ch.h}px`;
    d.innerHTML = `<div class="xh"><span>${esc(ch.title || 'Diagramm')}</span><button title="Als SVG speichern" data-a="svg">SVG</button><button title="Löschen" data-a="del">×</button></div><svg viewBox="0 0 ${ch.w} ${ch.h - 24}" width="100%" height="${ch.h - 24}">${chartSVG(ch, ch.w, ch.h - 24)}</svg><i class="xr"></i>`;
    wrap.appendChild(d);
    d.querySelector('.xh').onpointerdown = e => { if (e.target.tagName === 'BUTTON') return; e.preventDefault(); const x0 = e.clientX - ch.x, y0 = e.clientY - ch.y; const mv = ev => { ch.x = Math.max(0, ev.clientX - x0); ch.y = Math.max(0, ev.clientY - y0); d.style.left = ch.x + 'px'; d.style.top = ch.y + 'px'; }; const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); api.commit('Diagramm verschoben'); }; addEventListener('pointermove', mv); addEventListener('pointerup', up); };
    d.querySelector('.xr').onpointerdown = e => { e.preventDefault(); e.stopPropagation(); const x0 = e.clientX - ch.w, y0 = e.clientY - ch.h; const mv = ev => { ch.w = Math.max(220, ev.clientX - x0); ch.h = Math.max(160, ev.clientY - y0); d.style.width = ch.w + 'px'; d.style.height = ch.h + 'px'; }; const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); api.commit('Diagrammgröße'); renderCharts(); }; addEventListener('pointermove', mv); addEventListener('pointerup', up); };
    d.querySelector('[data-a=del]').onclick = () => { sheet().charts.splice(i, 1); api.commit('Diagramm gelöscht'); renderCharts(); };
    d.querySelector('[data-a=svg]').onclick = () => import('../../shared/core.js').then(m => m.download('diagramm.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${ch.w} ${ch.h - 24}" width="${ch.w}" height="${ch.h - 24}">${chartSVG(ch, ch.w, ch.h - 24)}</svg>`, 'image/svg+xml'));
  });
}
function addChart(type) {
  const sh = sheet(); let r0 = R0(), r1 = R1(), c0 = C0(), c1 = C1();
  if (r0 === r1 && c0 === c1) { const u = usedRange(sh); if (u.mr < 0) return toast('Erst Daten eintragen'); r0 = 0; c0 = 0; r1 = u.mr; c1 = u.mc; }
  const wrap = $('#gridwrap'); (sh.charts ||= []).push({ type, range: `${ref(r0, c0)}:${ref(r1, c1)}`, x: wrap.scrollLeft + 80 + sh.charts.length * 24, y: wrap.scrollTop + 120 + sh.charts.length * 24, w: 520, h: 344, title: '' });
  api.commit('Diagramm'); renderCharts();
}
function cellsIn(fn) { selRows().flat().forEach(([r, c]) => fn(r, c, sheet().cells[ref(r, c)])); }
function clearSel(mode) { const sh = sheet(); cellsIn((r, c, x) => { const k = ref(r, c); if (!x) return; if (mode === 'all') delete sh.cells[k]; else if (mode === 'content') { if (x.f && Object.keys(x.f).length) sh.cells[k] = { v: '', f: x.f }; else delete sh.cells[k]; } else if (mode === 'format') { delete x.f; if (x.v === '' || x.v == null) delete sh.cells[k]; } }); api.commit('Löschen'); render(); }
function shiftCols(at, d) { const sh = sheet(); const next = {}; for (const [k, v] of Object.entries(sh.cells)) { const p = parseRef(k); if (d < 0 && p.c === at) continue; const nc = p.c >= at + (d < 0 ? 1 : 0) ? p.c + d : p.c; if (nc >= 0 && nc < COLS) next[ref(p.r, nc)] = v; } sh.cells = next; api.commit(d > 0 ? 'Spalte einfügen' : 'Spalte löschen'); render(); }
function fillDir(dir) {
  const sh = sheet(); const r0 = R0(), r1 = R1(), c0 = C0(), c1 = C1();
  const put = (sr, sc, r, c) => { const s = sh.cells[ref(sr, sc)]; const k = ref(r, c); if (!s) { delete sh.cells[k]; return; } const v = typeof s.v === 'string' && s.v.startsWith('=') ? shiftFormula(s.v, r - sr, c - sc) : s.v; sh.cells[k] = { ...s, v }; };
  if (dir === 'down') for (let c = c0; c <= c1; c++) for (let r = r0 + 1; r <= r1; r++) put(r0, c, r, c);
  if (dir === 'up') for (let c = c0; c <= c1; c++) for (let r = r1 - 1; r >= r0; r--) put(r1, c, r, c);
  if (dir === 'right') for (let r = r0; r <= r1; r++) for (let c = c0 + 1; c <= c1; c++) put(r, c0, r, c);
  if (dir === 'left') for (let r = r0; r <= r1; r++) for (let c = c1 - 1; c >= c0; c--) put(r, c1, r, c);
  api.commit('Ausfüllen'); render();
}
function autoFn(name) {
  let r = sel.r - 1; while (r >= 0 && isNum(value(sheet(), r, sel.c))) r--;
  if (r === sel.r - 1) { let c = sel.c - 1; while (c >= 0 && isNum(value(sheet(), sel.r, c))) c--; if (c === sel.c - 1) return toast('Keine Zahlen oberhalb oder links'); return setCell(sel.r, sel.c, `=${name}(${ref(sel.r, c + 1)}:${ref(sel.r, sel.c - 1)})`); }
  setCell(sel.r, sel.c, `=${name}(${ref(r + 1, sel.c)}:${ref(sel.r - 1, sel.c)})`);
}
function dedupe() { const sh = sheet(); const r0 = R0(), r1 = R1(), c0 = C0(), c1 = C1(); const seen = new Set(), keep = []; for (let r = r0; r <= r1; r++) { const key = Array.from({ length: c1 - c0 + 1 }, (_, i) => raw(sh, r, c0 + i)).join('\u0001'); if (seen.has(key)) continue; seen.add(key); keep.push(r); } const rows = keep.map(r => Array.from({ length: c1 - c0 + 1 }, (_, i) => sh.cells[ref(r, c0 + i)])); for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) delete sh.cells[ref(r, c)]; rows.forEach((row, i) => row.forEach((x, j) => { if (x) sh.cells[ref(r0 + i, c0 + j)] = x; })); api.commit('Duplikate entfernt'); render(); toast(`${r1 - r0 + 1 - keep.length} Duplikat(e) entfernt`); }
async function textToCols() { const d = await dialog({ title: 'Text in Spalten', body: '<div class="field"><label>Trennzeichen</label><select id="dl"><option value=";">Semikolon</option><option value=",">Komma</option><option value="\t">Tabulator</option><option value=" ">Leerzeichen</option><option value="|">Senkrechter Strich</option></select></div>', actions: [{ label: 'Abbrechen', value: null }, { label: 'Teilen', pri: true, value: dd => $('#dl', dd).value }] }); if (d == null) return; const sh = sheet(); const c = C0(); let m = 0; for (let r = R0(); r <= R1(); r++) { const t = String(raw(sh, r, c)); const parts = t.split(d); m = Math.max(m, parts.length); parts.forEach((p, i) => { if (c + i < COLS) sh.cells[ref(r, c + i)] = { ...(sh.cells[ref(r, c + i)] || {}), v: p.trim() }; }); } api.commit('Text in Spalten'); render(); toast(`In ${m} Spalten geteilt`); }
function transposeSel() { const sh = sheet(); const r0 = R0(), c0 = C0(), h = R1() - r0 + 1, w = C1() - c0 + 1; const cp = []; for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) { cp.push([r, c, sh.cells[ref(r0 + r, c0 + c)]]); delete sh.cells[ref(r0 + r, c0 + c)]; } cp.forEach(([r, c, x]) => { if (x && c0 + r < COLS && r0 + c < ROWS) sh.cells[ref(r0 + c, c0 + r)] = x; }); sel = { r: r0, c: c0, r2: r0 + w - 1, c2: c0 + h - 1 }; api.commit('Transponieren'); render(); }
function mapSel(fn, label) { cellsIn((r, c, x) => { if (x && typeof x.v === 'string' && !x.v.startsWith('=')) x.v = fn(x.v); }); api.commit(label); render(); }
async function filterDlg() {
  const sh = sheet(); const hr = R0(); const lab = Array.from({ length: COLS }, (_, c) => [c, String(raw(sh, hr, c) || colName(c))]).filter(([c]) => c >= C0() && c <= C1());
  const d = await dialog({ title: 'Filter', body: `<div class="field"><label>Spalte</label><select id="fc">${lab.map(([c, l]) => `<option value="${c}">${esc(l)}</option>`).join('')}</select></div><div class="field"><label>Bedingung</label><select id="fo"><option value="eq">ist gleich</option><option value="ct">enthält</option><option value="gt">größer als</option><option value="lt">kleiner als</option><option value="ne">ist nicht gleich</option><option value="blank">ist leer</option></select></div><div class="field"><label>Wert</label><input class="inp" id="fv"></div><p class="mute">Die erste markierte Zeile gilt als Kopfzeile.</p>`, actions: [{ label: 'Abbrechen', value: null }, { label: 'Filtern', pri: true, value: dd => ({ c: +$('#fc', dd).value, o: $('#fo', dd).value, v: $('#fv', dd).value }) }] });
  if (!d) return; sh.hrows = sh.hrows || {}; let last = hr; for (let r = hr + 1; r < ROWS; r++) if (Object.keys(sh.cells).some(k => parseRef(k).r === r)) last = r;
  const test = (v) => { const x = String(v ?? ''); const n = toNum(x), m = toNum(d.v); switch (d.o) { case 'eq': return x.toLowerCase() === d.v.toLowerCase(); case 'ne': return x.toLowerCase() !== d.v.toLowerCase(); case 'ct': return x.toLowerCase().includes(d.v.toLowerCase()); case 'gt': return n != null && m != null && n > m; case 'lt': return n != null && m != null && n < m; case 'blank': return x === ''; } return true; };
  let hidden = 0; for (let r = hr + 1; r <= last; r++) { const ok = test(value(sh, r, d.c)); if (ok) delete sh.hrows[r]; else { sh.hrows[r] = 1; hidden++; } } api.commit('Filter'); render(); toast(`${hidden} Zeile(n) ausgeblendet`);
}
function clearFilter() { sheet().hrows = {}; api.commit('Filter aufgehoben'); render(); }
function hideSel(what, on) { const sh = sheet(); if (what === 'rows') { sh.hrows = sh.hrows || {}; for (let r = R0(); r <= R1(); r++) on ? sh.hrows[r] = 1 : delete sh.hrows[r]; } else { sh.hcols = sh.hcols || {}; for (let c = C0(); c <= C1(); c++) on ? sh.hcols[c] = 1 : delete sh.hcols[c]; } api.commit(on ? 'Ausblenden' : 'Einblenden'); render(); }
function showAllHidden() { const sh = sheet(); sh.hrows = {}; sh.hcols = {}; api.commit('Alles einblenden'); render(); }
async function noteDlg() { const sh = sheet(); const k = ref(sel.r, sel.c); const t = await (await import('../../shared/core.js')).ask('Notiz zu ' + k, 'Text (leer = löschen)', sh.notes?.[k] || ''); if (t == null) return; sh.notes = sh.notes || {}; if (t) sh.notes[k] = t; else delete sh.notes[k]; api.commit('Notiz'); render(); }
async function linkDlg() { const k = ref(sel.r, sel.c); const x = sheet().cells[k]; const u = await (await import('../../shared/core.js')).ask('Link', 'Adresse (https://…, leer = entfernen)', x?.f?.link || ''); if (u == null) return; const safe = /^(https?:|mailto:)/i.test(u) ? u : u ? 'https://' + u : ''; applyFmt({ link: safe || undefined }); }
async function setColW(auto) { const sh = sheet(); if (auto) { for (let c = C0(); c <= C1(); c++) { let mx = 40; for (let r = 0; r < ROWS; r++) mx = Math.max(mx, display(sh, r, c).length * 7.4 + 14); (sh.w ||= {})[c] = Math.min(480, mx); } api.commit('Spaltenbreite'); render(); return; } const v = await (await import('../../shared/core.js')).ask('Spaltenbreite', 'Pixel (30–480)', String(sh.w?.[C0()] || 96)); if (v == null) return; for (let c = C0(); c <= C1(); c++) (sh.w ||= {})[c] = Math.max(30, Math.min(480, +v || 96)); api.commit('Spaltenbreite'); render(); }
function blatt(act) { const sh = sheet(); if (act === 'new') { book.sheets.push({ name: `Blatt${book.sheets.length + 1}`, cells: {} }); cur = book.sheets.length - 1; } if (act === 'dup') { const c = JSON.parse(JSON.stringify(sh)); c.name += ' (2)'; book.sheets.splice(cur + 1, 0, c); cur++; } if (act === 'del') { if (book.sheets.length < 2) return toast('Mindestens ein Blatt bleibt'); book.sheets.splice(cur, 1); cur = Math.max(0, cur - 1); } if (act === 'left' && cur > 0) { [book.sheets[cur - 1], book.sheets[cur]] = [book.sheets[cur], book.sheets[cur - 1]]; cur--; } if (act === 'right' && cur < book.sheets.length - 1) { [book.sheets[cur + 1], book.sheets[cur]] = [book.sheets[cur], book.sheets[cur + 1]]; cur++; } sel = { r: 0, c: 0, r2: 0, c2: 0 }; api.commit('Blatt'); render(); }
async function blattName() { const n = await (await import('../../shared/core.js')).ask('Blatt umbenennen', 'Name', sheet().name); if (n) { sheet().name = n.slice(0, 31); api.commit('Blatt'); renderTabs(); } }
function insertText(t) { setCell(sel.r, sel.c, t); }
function styleRange(kind) {
  const hd = { b: true, bg: '#2f6fec', color: '#ffffff' };
  if (kind === 'table') { const r0 = R0(); cellsIn((r, c) => { const k = ref(r, c); const x = sheet().cells[k] || (sheet().cells[k] = { v: '' }); x.f = { ...x.f, ...(r === r0 ? hd : r % 2 ? { bg: '#eef3fd' } : {}), bd: 'bottom' }; }); }
  else { const S = { gut: { bg: '#d3f9d8', color: '#17642c' }, schlecht: { bg: '#ffd8d6', color: '#9c1a14' }, neutral: { bg: '#fff3bf', color: '#7a5b00' }, titel: { b: true, sz: 18 }, ueberschrift: { b: true, bd: 'bottom' }, hinweis: { i: true, color: '#6c6c72' }, summe: { b: true, bd: 'top' } }[kind]; applyFmt(S); return; }
  api.commit('Formatvorlage'); render();
}
const FNCAT = {
  'Mathematik': ['SUMME', 'RUNDEN', 'AUFRUNDEN', 'ABRUNDEN', 'GANZZAHL', 'REST', 'POTENZ', 'WURZEL', 'ABS', 'PRODUKT', 'SUMMEWENN', 'SUMMEWENNS'],
  'Statistik': ['MITTELWERT', 'MEDIAN', 'MIN', 'MAX', 'ANZAHL', 'ANZAHL2', 'ZÄHLENWENN', 'ZÄHLENWENNS', 'MITTELWERTWENN', 'STABW', 'KGRÖSSTE', 'KKLEINSTE', 'RANG'],
  'Logik': ['WENN', 'WENNFEHLER', 'UND', 'ODER', 'NICHT', 'IFS', 'WAHL'],
  'Text': ['LINKS', 'RECHTS', 'TEIL', 'LÄNGE', 'GROSS', 'KLEIN', 'GLÄTTEN', 'WECHSELN', 'TEXTVERKETTEN', 'TEXT', 'VERKETTEN'],
  'Datum und Zeit': ['HEUTE', 'JETZT', 'DATUM', 'JAHR', 'MONAT', 'TAG', 'WOCHENTAG'],
  'Nachschlagen': ['XVERWEIS', 'SVERWEIS', 'WVERWEIS', 'VERGLEICH', 'INDEX', 'FILTER', 'SORTIEREN', 'EINDEUTIG', 'SEQUENZ'],
  'Finanzen': ['RMZ'], 'Information': ['ISTLEER', 'ISTZAHL', 'ISTTEXT', 'ISTFEHLER'],
};
function insFn(n) { startEdit('=' + n + '('); }
function precedents() { const x = sheet().cells[ref(sel.r, sel.c)]; $$('td.prec', grid).forEach(t => t.classList.remove('prec')); const f = String(x?.v || ''); if (!f.startsWith('=')) return toast('Aktive Zelle enthält keine Formel'); let n = 0; for (const m of f.matchAll(/\$?([A-Z]{1,3})\$?(\d+)(?::\$?([A-Z]{1,3})\$?(\d+))?/g)) { const a = parseRef(m[1] + m[2]), b = m[3] ? parseRef(m[3] + m[4]) : a; if (!a || !b) continue; for (let r = Math.min(a.r, b.r); r <= Math.max(a.r, b.r); r++) for (let c = Math.min(a.c, b.c); c <= Math.max(a.c, b.c); c++) { grid.rows[r + 1]?.cells[c + 1]?.classList.add('prec'); n++; } } toast(`${n} Vorgängerzelle(n) markiert`); }
function quickAnalysis() { const nums = selRows().flat().map(([r, c]) => value(sheet(), r, c)).filter(isNum); if (!nums.length) return toast('Zahlen markieren'); const s = nums.reduce((a, b) => a + b, 0); const sorted = [...nums].sort((a, b) => a - b); const med = sorted.length % 2 ? sorted[sorted.length >> 1] : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2; const m = s / nums.length; const sd = nums.length > 1 ? Math.sqrt(nums.reduce((a, b) => a + (b - m) ** 2, 0) / (nums.length - 1)) : 0; const f = x => x.toLocaleString('de-DE', { maximumFractionDigits: 4 }); dialog({ title: 'Schnellanalyse', body: `<table style="width:100%">${[['Anzahl', nums.length], ['Summe', f(s)], ['Mittelwert', f(m)], ['Median', f(med)], ['Minimum', f(sorted[0])], ['Maximum', f(sorted.at(-1))], ['Standardabweichung', f(sd)]].map(([a, b]) => `<tr><td style="padding:4px 0">${a}</td><td style="text-align:right">${b}</td></tr>`).join('')}</table>` }); }
const clip = { v: null };
function copySel(cut) { const rows = selRows().map(r => r.map(([rr, cc]) => sheet().cells[ref(rr, cc)] ? JSON.parse(JSON.stringify(sheet().cells[ref(rr, cc)])) : null)); clip.v = { rows, r0: R0(), c0: C0() }; navigator.clipboard?.writeText(selRows().map(r => r.map(([rr, cc]) => display(sheet(), rr, cc)).join('\t')).join('\n')).catch(() => {}); if (cut) clearSel('all'); else toast('Kopiert'); }
function pasteSel(mode) { if (!clip.v) return toast('Zwischenablage leer'); const sh = sheet(); clip.v.rows.forEach((row, i) => row.forEach((x, j) => { const r = sel.r + i, c = sel.c + j; if (r >= ROWS || c >= COLS) return; const k = ref(r, c); if (!x) { if (mode === 'all') delete sh.cells[k]; return; } const v = typeof x.v === 'string' && x.v.startsWith('=') ? shiftFormula(x.v, r - (clip.v.r0 + i), c - (clip.v.c0 + j)) : x.v; const old = sh.cells[k]; if (mode === 'values') sh.cells[k] = { ...old, v: isNum(value(sh, clip.v.r0 + i, clip.v.c0 + j)) && typeof x.v === 'string' && x.v.startsWith('=') ? String(value(sh, clip.v.r0 + i, clip.v.c0 + j)) : x.v }; else if (mode === 'format') sh.cells[k] = { v: old?.v ?? '', f: x.f }; else sh.cells[k] = { ...x, v }; })); api.commit('Einfügen'); render(); }
function pageCfg(o) { const sh = sheet(); sh.page = { ...(sh.page || {}), ...o }; let st = $('#printcss'); if (!st) { st = document.createElement('style'); st.id = 'printcss'; document.head.appendChild(st); } st.textContent = `@media print{@page{size:A4 ${sh.page.orient === 'l' ? 'landscape' : 'portrait'};margin:${sh.page.margin ?? 15}mm}${sh.page.nogridp ? '.grid td{border-color:transparent!important}' : ''}}`; api.commit('Seitenlayout'); }
const SZS = ['8', '9', '10', '11', '12', '14', '16', '18', '20', '24', '28', '36'].map(x => [x, x]);
const sheetsRibbon = (api2, G, pick) => {
  const nb = pick('#namebox', '.fx', '#fbar');
  const F = k => sheet().cells[ref(sel.r, sel.c)]?.f?.[k];
  const tog = k => ({ on: () => !!F(k) });
  const rb = [
  { id: 'Start', groups: [
    { label: 'Zwischenablage', items: [M('copy', 'Einfügen', [{ label: 'Einfügen', run: () => pasteSel('all') }, { label: 'Nur Werte', run: () => pasteSel('values') }, { label: 'Nur Formate', run: () => pasteSel('format') }]), B('cut', 'Ausschneiden', () => copySel(true), { s: 1 }), B('copy', 'Kopieren', () => copySel(false), { s: 1 })] },
    { label: 'Schriftart', rows: 2, items: [S('Schrift', [['', 'Standard'], ['Georgia', 'Georgia'], ['Arial', 'Arial'], ['Times New Roman', 'Times'], ['Courier New', 'Courier'], ['Verdana', 'Verdana']], () => F('ff') || '', v => applyFmt({ ff: v || undefined }), { w: 100 }), S('Größe', [['', 'Größe'], ...SZS], () => String(F('sz') || ''), v => applyFmt({ sz: v ? +v : undefined }), { w: 66 }), B('bold', '', () => toggleFmt('b'), { s: 1, title: 'Fett (Strg+B)', ...tog('b') }), B('italic', '', () => toggleFmt('i'), { s: 1, title: 'Kursiv (Strg+I)', ...tog('i') }), B('under', '', () => toggleFmt('u'), { s: 1, title: 'Unterstrichen', ...tog('u') }), B('strike', '', () => toggleFmt('s'), { s: 1, title: 'Durchgestrichen', ...tog('s') }), M('rect', 'Rahmen', [{ label: 'Alle Rahmenlinien', run: () => applyFmt({ bd: 'all' }) }, { label: 'Außenrahmen', run: () => applyFmt({ bd: 'out' }) }, { label: 'Dicker Außenrahmen', run: () => applyFmt({ bd: 'thick' }) }, { label: 'Unten', run: () => applyFmt({ bd: 'bottom' }) }, { label: 'Oben', run: () => applyFmt({ bd: 'top' }) }, { label: 'Links', run: () => applyFmt({ bd: 'left' }) }, { label: 'Rechts', run: () => applyFmt({ bd: 'right' }) }, { label: 'Unten doppelt', run: () => applyFmt({ bd: 'dbl' }) }, '-', { label: 'Keine Rahmenlinien', run: () => applyFmt({ bd: undefined }) }], { s: 1 }), CL('Füllfarbe', () => F('bg') || '#ffffff', v => applyFmt({ bg: v === '#ffffff' ? undefined : v })), CL('Schriftfarbe', () => F('color') || '#000000', v => applyFmt({ color: v === '#000000' ? undefined : v }))] },
    { label: 'Ausrichtung', rows: 2, items: [B('align', '', () => applyFmt({ al: 'left' }), { s: 1, title: 'Linksbündig' }), B('alignc', '', () => applyFmt({ al: 'center' }), { s: 1, title: 'Zentriert' }), B('alignr', '', () => applyFmt({ al: 'right' }), { s: 1, title: 'Rechtsbündig' }), S('Vertikal', [['', 'Vertikal'], ['top', 'Oben'], ['middle', 'Mitte'], ['bottom', 'Unten']], () => F('va') || '', v => applyFmt({ va: v || undefined }), { w: 80 }), B('text', 'Textumbruch', () => { const on = !F('wrap'); applyFmt({ wrap: on || undefined }); }, { s: 1, ...tog('wrap') })] },
    { label: 'Zahl', rows: 2, items: [S('Format', [['', 'Standard'], ['d0', '0'], ['d2', '0,00'], ['thou', '1.234'], ['eur', 'Währung €'], ['usd', 'Währung $'], ['chf', 'Währung CHF'], ['pct', 'Prozent'], ['sci', 'Wissenschaftlich'], ['date', 'Datum kurz'], ['datel', 'Datum lang'], ['time', 'Uhrzeit'], ['txt', 'Text']], () => F('fmt') || '', v => applyFmt({ fmt: v || undefined }), { w: 118 }), B('plus', '.0+', () => applyFmt({ dec: Math.min(10, (F('dec') ?? 2) + 1) }), { s: 1, title: 'Dezimalstelle hinzufügen' }), B('plus', '.0−', () => applyFmt({ dec: Math.max(0, (F('dec') ?? 2) - 1) }), { s: 1, title: 'Dezimalstelle löschen' }), B('text', '%', () => applyFmt({ fmt: 'pct' }), { s: 1, title: 'Prozent' }), B('text', '1.000', () => applyFmt({ ts: F('ts') ? undefined : true }), { s: 1, title: 'Tausendertrennzeichen', ...tog('ts') })] },
    { label: 'Formatvorlagen', rows: 3, items: [B('sliders', 'Bedingte Formatierung', cfDialog, { s: 1 }), B('table', 'Als Tabelle formatieren', () => styleRange('table'), { s: 1 }), M('fill', 'Zellenformatvorlagen', [{ label: 'Gut', run: () => styleRange('gut') }, { label: 'Schlecht', run: () => styleRange('schlecht') }, { label: 'Neutral', run: () => styleRange('neutral') }, { label: 'Titel', run: () => styleRange('titel') }, { label: 'Überschrift', run: () => styleRange('ueberschrift') }, { label: 'Hinweis', run: () => styleRange('hinweis') }, { label: 'Summe', run: () => styleRange('summe') }], { s: 1 })] },
    { label: 'Zellen', rows: 3, items: [M('plus', 'Einfügen', [{ label: 'Zeile oberhalb', run: () => shiftRows(sel.r, 1) }, { label: 'Spalte links', run: () => shiftCols(sel.c, 1) }, { label: 'Neues Blatt', run: () => blatt('new') }], { s: 1 }), M('trash', 'Löschen', [{ label: 'Zeile löschen', run: () => shiftRows(sel.r, -1) }, { label: 'Spalte löschen', run: () => shiftCols(sel.c, -1) }, { label: 'Blatt löschen', run: () => blatt('del') }], { s: 1 }), M('gear', 'Format', [{ label: 'Spaltenbreite …', run: () => setColW(false) }, { label: 'Spaltenbreite automatisch', run: () => setColW(true) }, '-', { label: 'Blatt umbenennen …', run: blattName }, { label: 'Blatt duplizieren', run: () => blatt('dup') }, { label: 'Blatt nach links', run: () => blatt('left') }, { label: 'Blatt nach rechts', run: () => blatt('right') }, '-', { label: 'Zeilen ausblenden', run: () => hideSel('rows', true) }, { label: 'Spalten ausblenden', run: () => hideSel('cols', true) }, { label: 'Alles einblenden', run: showAllHidden }], { s: 1 })] },
    { label: 'Bearbeiten', rows: 3, items: [M('sum', 'AutoSumme', [{ label: 'Summe', run: () => autoFn('SUMME') }, { label: 'Mittelwert', run: () => autoFn('MITTELWERT') }, { label: 'Anzahl', run: () => autoFn('ANZAHL') }, { label: 'Minimum', run: () => autoFn('MIN') }, { label: 'Maximum', run: () => autoFn('MAX') }], { s: 1 }), M('down', 'Ausfüllen', [{ label: 'Nach unten', run: () => fillDir('down') }, { label: 'Nach rechts', run: () => fillDir('right') }, { label: 'Nach oben', run: () => fillDir('up') }, { label: 'Nach links', run: () => fillDir('left') }], { s: 1 }), M('eraser', 'Löschen', [{ label: 'Alles löschen', run: () => clearSel('all') }, { label: 'Inhalte löschen', run: () => clearSel('content') }, { label: 'Formate löschen', run: () => clearSel('format') }], { s: 1 }), M('list', 'Sortieren und Filtern', [{ label: 'Aufsteigend', run: () => sortSel(1) }, { label: 'Absteigend', run: () => sortSel(-1) }, '-', { label: 'Filter …', run: filterDlg }, { label: 'Filter aufheben', run: clearFilter }], { s: 1 }), B('search', 'Suchen und Ersetzen', findReplace, { s: 1 })] },
  ] },
  { id: 'Einfügen', groups: [
    { label: 'Tabellen', items: [B('table', 'Als Tabelle', () => styleRange('table'))] },
    { label: 'Diagramme', items: [M('chart', 'Säule', [{ label: 'Säulen', run: () => addChart('column') }]), B('chart', 'Balken', () => addChart('bar')), B('wave', 'Linie', () => addChart('line')), B('chart', 'Fläche', () => addChart('area')), B('ellipse', 'Kreis', () => addChart('pie')), B('ellipse', 'Ring', () => addChart('ring')), B('grid', 'Punkte (XY)', () => addChart('scatter'))] },
    { label: 'Links', items: [B('link', 'Link', linkDlg)] },
    { label: 'Kommentare', items: [B('comment', 'Notiz', noteDlg)] },
    { label: 'Funktionen', items: [B('code', 'Funktion einfügen', fnDialog), B('sum', 'AutoSumme', () => autoFn('SUMME'))] },
    { label: 'Text', items: [M('clock', 'Datum und Zeit', [{ label: 'Heute (Formel)', run: () => insertText('=HEUTE()') }, { label: 'Jetzt (Formel)', run: () => insertText('=JETZT()') }, { label: 'Datum (fest)', run: () => insertText(new Date().toLocaleDateString('de-DE')) }, { label: 'Uhrzeit (fest)', run: () => insertText(new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })) }]), M('sparkle', 'Symbol', ['€', '£', '$', '©', '®', '°', '±', '×', '÷', '≈', '≠', '≤', '≥', '→', '✓'].map(s => ({ label: s, run: () => insertText((raw(sheet(), sel.r, sel.c) || '') + s) })))] },
  ] },
  { id: 'Seitenlayout', groups: [
    { label: 'Seite einrichten', items: [M('page', 'Ausrichtung', [{ label: 'Hochformat', run: () => pageCfg({ orient: 'p' }) }, { label: 'Querformat', run: () => pageCfg({ orient: 'l' }) }]), M('page', 'Seitenränder', [{ label: 'Schmal (8 mm)', run: () => pageCfg({ margin: 8 }) }, { label: 'Normal (15 mm)', run: () => pageCfg({ margin: 15 }) }, { label: 'Breit (25 mm)', run: () => pageCfg({ margin: 25 }) }]), B('print', 'Drucken', () => print())] },
    { label: 'Blattoptionen', items: [B('grid', 'Gitternetz drucken', () => pageCfg({ nogridp: !sheet().page?.nogridp }), { on: () => !sheet().page?.nogridp }), B('grid', 'Gitternetz anzeigen', () => { grid.classList.toggle('nogrid'); sheet().nogrid = grid.classList.contains('nogrid'); api.commit('Gitternetz'); }, { on: () => !grid.classList.contains('nogrid') })] },
  ] },
  { id: 'Formeln', groups: [
    { label: 'Funktionsbibliothek', items: [B('code', 'Funktion einfügen', fnDialog), M('sum', 'AutoSumme', [{ label: 'Summe', run: () => autoFn('SUMME') }, { label: 'Mittelwert', run: () => autoFn('MITTELWERT') }, { label: 'Anzahl', run: () => autoFn('ANZAHL') }, { label: 'Minimum', run: () => autoFn('MIN') }, { label: 'Maximum', run: () => autoFn('MAX') }]), ...Object.entries(FNCAT).map(([cat, fns]) => M('code', cat, fns.map(n => ({ label: n, run: () => insFn(n) }))))] },
    { label: 'Formelüberwachung', items: [B('eye', 'Formeln anzeigen', () => { showF = !showF; render(); }, { on: () => showF }), B('arrow', 'Vorgänger markieren', precedents), B('eraser', 'Markierung löschen', () => $$('td.prec', grid).forEach(t => t.classList.remove('prec')))] },
    { label: 'Berechnung', items: [B('clock', 'Neu berechnen', () => { render(); toast('Neu berechnet'); })] },
  ] },
  { id: 'Daten', groups: [
    { label: 'Sortieren und Filtern', rows: 3, items: [B('list', 'Aufsteigend sortieren', () => sortSel(1), { s: 1 }), B('list', 'Absteigend sortieren', () => sortSel(-1), { s: 1 }), B('list', 'Filter …', filterDlg, { s: 1 }), B('eraser', 'Filter aufheben', clearFilter, { s: 1 })] },
    { label: 'Datentools', items: [B('table', 'Text in Spalten', textToCols), B('copy', 'Duplikate entfernen', dedupe), B('check', 'Datenüberprüfung', dvDialog), B('table', 'Transponieren', transposeSel), B('chart', 'Schnellanalyse', quickAnalysis)] },
    { label: 'Bereinigen', rows: 3, items: [B('text', 'Leerzeichen entfernen', () => mapSel(s => s.trim().replace(/\s+/g, ' '), 'Leerzeichen entfernt'), { s: 1 }), M('text', 'Groß/klein', [{ label: 'GROSS', run: () => mapSel(s => s.toUpperCase(), 'Großbuchstaben') }, { label: 'klein', run: () => mapSel(s => s.toLowerCase(), 'Kleinbuchstaben') }, { label: 'Jedes Wort Groß', run: () => mapSel(s => s.toLowerCase().replace(/(^|\s)(\p{L})/gu, (m, a, b) => a + b.toUpperCase()), 'Wortanfänge') }], { s: 1 }), B('plus', 'Text → Zahl', () => mapSel(s => { const n = toNum(s); return n == null ? s : String(n); }, 'Text in Zahl'), { s: 1 })] },
    { label: 'Gliederung', rows: 3, items: [B('eye', 'Zeilen ausblenden', () => hideSel('rows', true), { s: 1 }), B('eye', 'Spalten ausblenden', () => hideSel('cols', true), { s: 1 }), B('eye', 'Alles einblenden', showAllHidden, { s: 1 })] },
  ] },
  { id: 'Überprüfen', groups: [
    { label: 'Notizen', items: [B('comment', 'Neue Notiz', noteDlg), B('trash', 'Notiz löschen', () => { const sh = sheet(); const k = ref(sel.r, sel.c); if (sh.notes?.[k]) { delete sh.notes[k]; api.commit('Notiz gelöscht'); render(); } }), B('eye', 'Alle Notizen zeigen', () => dialog({ title: 'Notizen', body: Object.entries(sheet().notes || {}).map(([k, v]) => `<p><b>${esc(k)}</b>: ${esc(v)}</p>`).join('') || '<p class="mute">Keine Notizen</p>' }))] },
    { label: 'Schutz', items: [B('lock', 'Blatt schützen', () => { const sh = sheet(); sh.locked = !sh.locked; api.commit('Schutz'); toast(sh.locked ? 'Blatt geschützt: Eingaben gesperrt' : 'Schutz aufgehoben'); }, { on: () => !!sheet().locked })] },
    { label: 'Statistik', items: [B('info', 'Arbeitsmappe', () => { const n = book.sheets.reduce((a, s) => a + Object.keys(s.cells).length, 0); dialog({ title: 'Arbeitsmappenstatistik', body: `<p>${book.sheets.length} Blatt/Blätter, ${n} belegte Zellen, ${book.sheets.reduce((a, s) => a + (s.charts?.length || 0), 0)} Diagramme.</p>` }); }), B('chart', 'Schnellanalyse', quickAnalysis)] },
  ] },
  { id: 'Ansicht', groups: [
    { label: 'Fenster fixieren', items: [M('grid', 'Fenster fixieren', [{ label: 'Bis zur Auswahl', run: () => { const sh = sheet(); sh.freeze = { r: sel.r, c: sel.c }; api.commit('Fixieren'); render(); } }, { label: 'Oberste Zeile', run: () => { sheet().freeze = { r: 1, c: 0 }; api.commit('Fixieren'); render(); } }, { label: 'Erste Spalte', run: () => { sheet().freeze = { r: 0, c: 1 }; api.commit('Fixieren'); render(); } }, { label: 'Fixierung aufheben', run: () => { sheet().freeze = { r: 0, c: 0 }; api.commit('Fixieren'); render(); } }])] },
    { label: 'Anzeigen', rows: 3, items: [B('grid', 'Gitternetzlinien', () => { grid.classList.toggle('nogrid'); sheet().nogrid = grid.classList.contains('nogrid'); api.commit('Gitternetz'); }, { s: 1, on: () => !grid.classList.contains('nogrid') }), B('table', 'Überschriften', () => { grid.classList.toggle('nohead'); }, { s: 1, on: () => !grid.classList.contains('nohead') }), B('code', 'Bearbeitungsleiste', () => { $('.os-below')?.classList.toggle('gone'); document.documentElement.style.setProperty('--below-h', $('.os-below')?.classList.contains('gone') ? '0px' : '42px'); }, { s: 1 })] },
    { label: 'Zoom', items: [B('zoomin', 'Zoomen', () => { z = Math.min(2, z + .1); grid.style.zoom = z; }), S('Zoom', [['.5', '50 %'], ['.75', '75 %'], ['1', '100 %'], ['1.25', '125 %'], ['1.5', '150 %'], ['2', '200 %']], () => String(z), v => { z = +v; grid.style.zoom = z; }, { w: 84 }), B('zoomout', 'Verkleinern', () => { z = Math.max(.4, z - .1); grid.style.zoom = z; }, { s: 1 })] },
    { label: 'Blatt', rows: 3, items: [B('plus', 'Neues Blatt', () => blatt('new'), { s: 1 }), B('copy', 'Blatt duplizieren', () => blatt('dup'), { s: 1 }), B('text', 'Blatt umbenennen', blattName, { s: 1 })] },
  ] },
  ];
  rb.below = nb; return rb;
};
let z = 1;

createApp({
  id: 'opensheets', ribbon: sheetsRibbon, name: 'OpenSheets', icon: '../../shared/icons/OpenSheets.svg', accent: '#0f9d58', sampleName: 'Halbjahresbilanz',
  tagline: 'Rechnen, sortieren und auswerten. Formeln wie =SUMME(B2:B7) funktionieren auf Deutsch und Englisch.',
  empty: () => ({ sheets: [{ name: 'Blatt1', cells: {} }] }), sample: SAMPLE,
  mount, load(d) { book = d; cur = Math.min(cur, book.sheets.length - 1); render(); }, get: () => book,
  imports: [
    { label: 'CSV oder TSV (.csv, .tsv, .txt)', accept: '.csv,.tsv,.txt', run: async f => ({ sheets: [{ name: f.name.replace(/\.[^.]+$/, '').slice(0, 31), cells: gridToCells(parseCSV(await readText(f), f.name.endsWith('.tsv') ? '\t' : undefined)) }] }) },
    { label: 'Excel-Arbeitsmappe (.xlsx)', accept: '.xlsx', run: async f => fromXlsx(await readBuf(f)) },
    { label: 'JSON-Liste (.json)', accept: '.json', run: async f => { const j = JSON.parse(await readText(f)); const arr = Array.isArray(j) ? j : Object.values(j).find(Array.isArray) || []; const keys = [...new Set(arr.flatMap(o => Object.keys(o || {})))]; return { sheets: [{ name: 'JSON', cells: gridToCells([keys, ...arr.map(o => keys.map(k => o?.[k] == null ? '' : typeof o[k] === 'object' ? JSON.stringify(o[k]) : String(o[k])))]) }] }; } },
  ],
  exports: [
    { label: 'Excel (.xlsx)', ext: 'xlsx', mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', run: d => toXlsx(d) },
    { label: 'CSV, Semikolon (.csv)', ext: 'csv', mime: 'text/csv', run: () => toCSV(sheet(), ';') },
    { label: 'JSON-Liste (.json)', ext: 'json', mime: 'application/json', run: () => { cache.clear(); const sh = sheet(); const { mr, mc } = usedRange(sh); const keys = Array.from({ length: mc + 1 }, (_, c) => String(display(sh, 0, c) || colName(c))); const out = []; for (let r = 1; r <= mr; r++) { const o = {}; keys.forEach((k, c) => { const v = value(sh, r, c); o[k] = v instanceof FErr ? v.code : v; }); out.push(o); } return JSON.stringify(out, null, 2); } },
  ],
});
