// Molang: compiles an expression to a closure. Unknown queries evaluate to 0 and are reported once.
const TOK = /\s*(?:(\d+\.?\d*(?:e[+-]?\d+)?f?|\.\d+f?)|'([^']*)'|([a-z_][a-z0-9_]*(?:\.[a-z0-9_]+)*)|(->|\?\?|&&|\|\||==|!=|<=|>=|[-+*/!<>?:()\[\]{},;=]))/iy;
const ALIAS = { q: 'query', v: 'variable', t: 'temp', c: 'context' };
const rad = Math.PI / 180;

function tokenize(src) {
  const out = []; TOK.lastIndex = 0;
  while (TOK.lastIndex < src.length) {
    if (!src.slice(TOK.lastIndex).trim()) break;
    const at = TOK.lastIndex, m = TOK.exec(src);
    if (!m) throw new Error(`Molang: unerwartetes Zeichen an Stelle ${at + 1}: "${src.slice(at, at + 12)}"`);
    if (m[1] !== undefined) out.push({ k: 'n', v: parseFloat(m[1]) });
    else if (m[2] !== undefined) out.push({ k: 's', v: m[2] });
    else if (m[3] !== undefined) {
      const p = m[3].toLowerCase().split('.'); if (p.length > 1 && ALIAS[p[0]]) p[0] = ALIAS[p[0]];
      out.push({ k: 'i', v: p.join('.') });
    } else out.push({ k: 'o', v: m[4] });
  }
  return out;
}

const ease = {
  quad: x => x * x, cubic: x => x ** 3, quart: x => x ** 4, quint: x => x ** 5,
  sine: x => 1 - Math.cos(x * Math.PI / 2), expo: x => x <= 0 ? 0 : 2 ** (10 * x - 10), circ: x => 1 - Math.sqrt(1 - x * x),
  back: x => 2.70158 * x ** 3 - 1.70158 * x * x,
  elastic: x => x <= 0 ? 0 : x >= 1 ? 1 : -(2 ** (10 * x - 10)) * Math.sin((x * 10 - 10.75) * 2 * Math.PI / 3),
  bounce: x => 1 - bounceOut(1 - x),
};
function bounceOut(x) {
  const n = 7.5625, d = 2.75;
  if (x < 1 / d) return n * x * x;
  if (x < 2 / d) return n * (x -= 1.5 / d) * x + .75;
  if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + .9375;
  return n * (x -= 2.625 / d) * x + .984375;
}
export function easing(name, x) {
  x = Math.min(1, Math.max(0, x));
  if (name === 'spring') name = 'out_elastic';
  const m = /^(in_out|in|out)_(\w+)$/.exec(name || ''); const f = m && ease[m[2]];
  if (!f) return x;
  if (m[1] === 'in') return f(x);
  if (m[1] === 'out') return 1 - f(1 - x);
  return x < .5 ? f(2 * x) / 2 : 1 - f(2 - 2 * x) / 2;
}

const dieRoll = (e, n, a, b) => { let s = 0; for (let i = 0; i < n; i++) s += a + (b - a) * e.random(); return s; };
const wrap = d => ((d + 180) % 360 + 360) % 360 - 180;
export const MATH = {
  abs: (e, x) => Math.abs(x), sin: (e, x) => Math.sin(x * rad), cos: (e, x) => Math.cos(x * rad),
  asin: (e, x) => Math.asin(x) / rad, acos: (e, x) => Math.acos(x) / rad, atan: (e, x) => Math.atan(x) / rad, atan2: (e, y, x) => Math.atan2(y, x) / rad,
  exp: (e, x) => Math.exp(x), ln: (e, x) => Math.log(x), pow: (e, a, b) => a ** b, sqrt: (e, x) => Math.sqrt(x),
  ceil: (e, x) => Math.ceil(x), floor: (e, x) => Math.floor(x), round: (e, x) => Math.round(x), trunc: (e, x) => Math.trunc(x),
  mod: (e, a, b) => a % b, min: (e, a, b) => Math.min(a, b), max: (e, a, b) => Math.max(a, b), clamp: (e, x, a, b) => Math.min(b, Math.max(a, x)),
  sign: (e, x) => x < 0 ? -1 : 1, copy_sign: (e, a, b) => Math.abs(a) * (b < 0 ? -1 : 1),
  lerp: (e, a, b, t) => a + (b - a) * t, inverse_lerp: (e, a, b, x) => (x - a) / (b - a), lerprotate: (e, a, b, t) => a + wrap(b - a) * t,
  hermite_blend: (e, t) => 3 * t * t - 2 * t ** 3, min_angle: (e, x) => wrap(x), pi: () => Math.PI,
  random: (e, a = 0, b = 1) => a + (b - a) * e.random(), random_integer: (e, a, b) => Math.floor(a + (b - a + 1) * e.random()),
  die_roll: dieRoll, die_roll_integer: (e, n, a, b) => { let s = 0; for (let i = 0; i < n; i++) s += MATH.random_integer(e, a, b); return s; },
};
for (const k of Object.keys(ease)) for (const d of ['in', 'out', 'in_out']) MATH[`ease_${d}_${k}`] = (e, a, b, t) => a + (b - a) * easing(`${d}_${k}`, t);

const BRK = Symbol('break'), CNT = Symbol('continue');
class Ret { constructor(v) { this.v = v; } }
const num = v => typeof v === 'number' ? (Number.isFinite(v) ? v : 0) : v === true ? 1 : typeof v === 'string' ? v : v ? v : 0;
const truthy = v => typeof v === 'string' ? v !== '' : !!v;

class Parser {
  constructor(src) { this.t = tokenize(src); this.i = 0; }
  is(v) { const t = this.t[this.i]; return t && t.k === 'o' && t.v === v; }
  eat(v) { if (this.is(v)) { this.i++; return true; } return false; }
  need(v) { if (!this.eat(v)) throw new Error(`Molang: "${v}" erwartet, gefunden: ${this.t[this.i] ? `"${this.t[this.i].v}"` : 'Ende'}`); }
  program(end) {
    const list = []; let multi = false;
    while (this.i < this.t.length && !(end && this.is(end))) { list.push(this.expr()); if (this.eat(';')) multi = true; else break; }
    if (end) this.need(end); else if (this.i < this.t.length) throw new Error(`Molang: unerwartet "${this.t[this.i].v}"`);
    if (!multi && !end) return list[0] || (() => 0);
    return e => { for (const f of list) { const r = f(e); if (r instanceof Ret || r === BRK || r === CNT) return r; } return 0; };
  }
  expr() {
    const l = this.cond();
    if (this.is('=')) { if (!l.set) throw new Error('Molang: Zuweisung nur an variable.* oder temp.*'); this.i++; const r = this.expr(); return e => { l.set(e, num(r(e))); return 0; }; }
    return l;
  }
  cond() {
    const c = this.bin(0);
    if (!this.eat('?')) return c;
    const a = this.expr(); if (!this.eat(':')) return e => truthy(c(e)) ? a(e) : 0;
    const b = this.expr(); return e => truthy(c(e)) ? a(e) : b(e);
  }
  bin(p) {
    const L = [['??'], ['||'], ['&&'], ['==', '!='], ['<', '<=', '>', '>='], ['+', '-'], ['*', '/']];
    if (p === L.length) return this.unary();
    let l = this.bin(p + 1);
    for (;;) {
      const t = this.t[this.i]; if (!t || t.k !== 'o' || !L[p].includes(t.v)) return l;
      this.i++; const a = l, b = this.bin(p + 1);
      l = { '??': e => { const v = a.raw ? a.raw(e) : a(e); return v === undefined ? b(e) : v; },
        '||': e => +(truthy(a(e)) || truthy(b(e))), '&&': e => +(truthy(a(e)) && truthy(b(e))),
        '==': e => +(num(a(e)) === num(b(e))), '!=': e => +(num(a(e)) !== num(b(e))),
        '<': e => +(a(e) < b(e)), '<=': e => +(a(e) <= b(e)), '>': e => +(a(e) > b(e)), '>=': e => +(a(e) >= b(e)),
        '+': e => a(e) + b(e), '-': e => a(e) - b(e), '*': e => a(e) * b(e), '/': e => { const d = b(e); return d ? a(e) / d : 0; } }[t.v];
    }
  }
  unary() {
    if (this.eat('-')) { const a = this.unary(); return e => -a(e); }
    if (this.eat('!')) { const a = this.unary(); return e => +!truthy(a(e)); }
    if (this.eat('+')) return this.unary();
    let a = this.atom();
    while (this.eat('->')) { const o = a, m = this.atom(); a = e => { const c = o(e); return c && c.env ? m(c.env) : 0; }; }
    return a;
  }
  args() { const a = []; if (this.eat('(')) { while (!this.is(')')) { a.push(this.expr()); if (!this.eat(',')) break; } this.need(')'); } return a; }
  atom() {
    const t = this.t[this.i++]; if (!t) throw new Error('Molang: Ausdruck endet zu früh');
    if (t.k === 'n') return () => t.v;
    if (t.k === 's') return () => t.v;
    if (t.k === 'o') {
      if (t.v === '(') { const a = this.expr(); this.need(')'); return a; }
      if (t.v === '{') return this.program('}');
      throw new Error(`Molang: unerwartet "${t.v}"`);
    }
    const n = t.v, dot = n.indexOf('.'), ns = dot < 0 ? n : n.slice(0, dot), key = dot < 0 ? '' : n.slice(dot + 1);
    if (n === 'return') { const a = this.expr(); return e => new Ret(a(e)); }
    if (n === 'break') return () => BRK; if (n === 'continue') return () => CNT;
    if (n === 'true') return () => 1; if (n === 'false') return () => 0; if (n === 'this') return e => e.self ?? 0;
    if (n === 'loop') { const [c, b] = this.args(); return e => { for (let i = Math.min(1024, c(e)); i > 0; i--) { const r = b(e); if (r === BRK) break; if (r instanceof Ret) return r; } return 0; }; }
    if (n === 'for_each') { const [v, l, b] = this.args(); return e => { for (const x of l(e) || []) { v.set(e, x); const r = b(e); if (r === BRK) break; if (r instanceof Ret) return r; } return 0; }; }
    if (ns === 'math') {
      const f = MATH[key], a = this.args(); if (!f) throw new Error(`Molang: unbekannte Funktion math.${key}`);
      return e => f(e, ...a.map(x => x(e)));
    }
    if (ns === 'variable' || ns === 'temp') {
      const f = e => num(e[ns][key]); f.set = (e, v) => { e[ns][key] = v; }; f.raw = e => e[ns][key]; return f;
    }
    if (ns === 'query' || ns === 'context') {
      const a = this.args();
      return e => { const q = e[ns][key]; if (q === undefined) { e.missing?.add(`${ns}.${key}`); return 0; } return typeof q === 'function' ? q(...a.map(x => x(e))) : q; };
    }
    if (['array', 'geometry', 'texture', 'material'].includes(ns)) {
      if (this.eat('[')) { const ix = this.expr(); this.need(']'); return e => { const l = e.arrays?.[n] || []; return l.length ? e.ref(l[((Math.floor(Math.max(0, ix(e)))) % l.length)]) : 0; }; }
      return () => n;
    }
    throw new Error(`Molang: unbekannter Name "${n}"`);
  }
}

const cache = new Map();
export function compile(src) {
  if (typeof src === 'number') return () => src;
  if (typeof src === 'boolean') return () => +src;
  const s = String(src); let f = cache.get(s);
  if (!f) { const p = new Parser(s).program(); f = e => { const r = p(e); return r instanceof Ret ? num(r.v) : typeof r === 'symbol' ? 0 : num(r); }; cache.set(s, f); }
  return f;
}
export function makeEnv(query = {}, seed = 1) {
  let s = seed >>> 0;
  const e = { query, context: {}, variable: {}, temp: {}, arrays: {}, missing: new Set(), errors: new Set(),
    random() { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; } };
  e.ref = v => { try { return compile(v)(e); } catch (x) { e.errors.add(`${x.message} in: ${v}`); return 0; } };
  return e;
}
export const evaluate = (src, env) => env.ref(src);
