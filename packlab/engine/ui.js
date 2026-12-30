// JSON UI: merges the ui files of all packs, resolves inheritance, variables and bindings, and lays the controls out.
// No drawing here, so it also runs in Node.
const NS = '~ns', LAYER = '~layer', DEPTH = '~depth';
const isObj = o => o && typeof o === 'object' && !Array.isArray(o);
const entry = c => { const k = Object.keys(c)[0] || ''; return [k, c[k]]; };

// --- files -> definitions ---------------------------------------------------------------------
export class Defs {
  constructor(files, globals = {}) { // files: [[layer, path, json], …] lowest pack first
    this.ns = {}; this.globals = globals; this.notes = []; const space = {};
    for (const [, path, j] of files) if (j.namespace) space[path] ??= j.namespace;
    for (const [layer, path, j] of files) {
      const ns = j.namespace || space[path]; if (!ns) { this.notes.push(`${path}: kein "namespace"`); continue; }
      const m = this.ns[ns] ??= {}; for (const [k, v] of Object.entries(j)) if (k !== 'namespace' && isObj(v)) this.add(m, k, v, layer, ns, path);
    }
  }
  add(m, key, val, layer, ns, path) {
    const slash = key.indexOf('/'), at = key.indexOf('@'); let head = key, rest = null;
    if (slash > 0 && (at < 0 || slash < at)) { head = key.slice(0, slash); rest = key.slice(slash + 1); }
    const i = head.indexOf('@'), name = i < 0 ? head : head.slice(0, i), base = i < 0 ? null : head.slice(i + 1), v = own(val, ns, layer);
    const d = m[name] ??= { name, ns, base: null, props: { [NS]: ns }, paths: [], layer, file: path }; d.layer = Math.max(d.layer, layer); d.file = path;
    if (rest) { const j = rest.lastIndexOf('@'); d.paths.push([(j > 0 ? rest.slice(0, j) : rest).split('/'), v, `${ns}.${key}`, j > 0 ? rest.slice(j + 1) : null, layer]); return; }
    if (base) d.base = base.includes('.') || base.startsWith('$') ? base : `${ns}.${base}`;
    merge(d.props, v, `${ns}.${name}`, this.notes);
  }
  get(ref) { const i = ref.indexOf('.'); return this.ns[ref.slice(0, i)]?.[ref.slice(i + 1)]; }
}
function own(v, ns, layer) { // controls remember in which namespace and pack they were written
  if (Array.isArray(v)) return v.map(x => own(x, ns, layer)); if (!isObj(v)) return v;
  const o = {}; for (const [k, x] of Object.entries(v)) { o[k] = own(x, ns, layer); if (k === 'controls' && Array.isArray(o[k])) o[k] = o[k].map(c => { const [n, p] = isObj(c) ? entry(c) : [c, {}]; return { [n]: { ...(isObj(p) ? p : {}), [NS]: ns, [LAYER]: layer } }; }); }
  return o;
}
function merge(to, from, where, notes) { for (const [k, v] of Object.entries(from)) if (k === 'modifications') modify(to, v, where, notes); else if (k !== NS && k !== LAYER) { if (k.endsWith('|default')) delete to[k.slice(0, -8)]; to[k] = v; } return to; }
function modify(p, mods, where, notes) {
  for (const m of Array.isArray(mods) ? mods : [mods]) {
    const an = m.array_name || (m.control_name || m.target_control ? 'controls' : 'bindings'), op = m.operation, list = p[an], bad = t => notes.push(`${where}: modifications ${op} auf "${an}": ${t}`);
    if (!Array.isArray(list)) { if (/^insert_(back|front)$/.test(op)) { bad('Liste gibt es dort nicht selbst, sie wird neu angelegt und ersetzt eine geerbte'); p[an] = [].concat(m.value || []); } else bad('Liste gibt es dort nicht'); continue; }
    const a = p[an] = [...list], hit = (x, n, w) => an === 'controls' ? isObj(x) && (entry(x)[0] === n || entry(x)[0].split('@')[0] === n) : w && Object.entries(w).every(([k, v]) => x[k] === v);
    const find = (n, w) => a.findIndex(x => hit(x, n, w)), val = m.value === undefined ? [] : [].concat(m.value), i = find(m.control_name, m.where), second = m.target ? find(null, m.target) : find(m.target_control || (val[0] && entry(val[0])[0].split('@')[0]));
    if (op === 'insert_back') a.push(...val); else if (op === 'insert_front') a.unshift(...val); else if (i < 0) bad(`Ziel "${m.control_name || JSON.stringify(m.where)}" nicht gefunden`);
    else if (op === 'insert_after') a.splice(i + 1, 0, ...val); else if (op === 'insert_before') a.splice(i, 0, ...val); else if (op === 'remove') a.splice(i, 1); else if (op === 'replace') a.splice(i, 1, ...val);
    else if (op === 'move_back') a.push(...a.splice(i, 1)); else if (op === 'move_front') a.unshift(...a.splice(i, 1));
    else if (second < 0) bad('zweites Ziel nicht gefunden'); else if (op === 'swap') [a[i], a[second]] = [a[second], a[i]];
    else if (op === 'move_after' || op === 'move_before') { const ref = a[i], [x] = a.splice(second, 1); a.splice(a.indexOf(ref) + (op === 'move_after' ? 1 : 0), 0, x); } else bad('unbekannte Operation');
  }
}

// --- expressions ------------------------------------------------------------------------------
const TOKEN = /\s*(?:('(?:\\'|[^'])*')|(\d+\.?\d*|\.\d+)|([#$][\w:.|]+)|([A-Za-z_][\w.]*)|(>=|<=|!=|==|[()+\-*\/=<>]))/y, cache = new Map();
export function parse(src) {
  if (cache.has(src)) return cache.get(src); const t = []; TOKEN.lastIndex = 0; let m, at = 0;
  while (at < src.length && (m = TOKEN.exec(src))) { at = TOKEN.lastIndex; t.push(m[1] !== undefined ? ['s', m[1].slice(1, -1).replace(/\\'/g, "'").replace(/\\n/g, '\n')] : m[2] ? ['n', +m[2]] : m[3] ? ['v', m[3]] : m[4] ? ['w', m[4]] : ['o', m[5]]); }
  let i = 0, ast = null; const op = (...o) => t[i] && (t[i][0] === 'o' || t[i][0] === 'w') && o.includes(t[i][1]) ? t[i++][1] : null;
  const or = () => { let a = and(), o; while (o = op('or')) a = ['or', a, and()]; return a; }, and = () => { let a = not(), o; while (o = op('and')) a = ['and', a, not()]; return a; };
  const not = () => op('not') ? ['not', not()] : cmp(), cmp = () => { let a = add(), o; while (o = op('=', '==', '!=', '<', '>', '<=', '>=')) a = [o === '==' ? '=' : o, a, add()]; return a; };
  const add = () => { let a = mul(), o; while (o = op('+', '-')) a = [o, a, mul()]; return a; }, mul = () => { let a = un(), o; while (o = op('*', '/')) a = [o, a, un()]; return a; };
  const un = () => { if (op('-')) return ['-', ['c', 0], un()]; if (op('not')) return ['not', un()]; if (op('(')) { const a = or(); if (!op(')')) throw 0; return a; } const x = t[i++]; if (!x || x[0] === 'o') throw 0; return x[0] === 'v' ? ['v', x[1]] : x[0] === 'w' ? ['c', x[1] === 'true' ? true : x[1] === 'false' ? false : x[1]] : ['c', x[1]]; };
  try { ast = or(); if (i < t.length || src.slice(at).trim()) ast = null; } catch { ast = null; }
  cache.set(src, ast); return ast;
}
const text = v => v === undefined || v === null ? '' : typeof v === 'number' ? String(Math.round(v * 1e4) / 1e4) : String(v), num = v => typeof v === 'boolean' ? +v : typeof v === 'number' ? v : v === undefined || v === '' ? 0 : isNaN(+v) ? 0 : +v;
export const truthy = v => typeof v === 'string' ? v !== '' && v !== 'false' && v !== '0' : !!v;
export function run(a, get) {
  switch (a[0]) {
    case 'c': return a[1]; case 'v': return get(a[1]); case 'not': return !truthy(run(a[1], get)); case 'and': return truthy(run(a[1], get)) && truthy(run(a[2], get)); case 'or': return truthy(run(a[1], get)) || truthy(run(a[2], get));
  }
  const x = run(a[1], get), y = run(a[2], get), s = typeof x === 'string' || typeof y === 'string';
  switch (a[0]) {
    case '=': return s ? text(x) === text(y) : num(x) === num(y); case '!=': return s ? text(x) !== text(y) : num(x) !== num(y);
    case '<': return num(x) < num(y); case '>': return num(x) > num(y); case '<=': return num(x) <= num(y); case '>=': return num(x) >= num(y);
    case '+': return s ? text(x) + text(y) : num(x) + num(y); case '-': return !s || typeof y !== 'string' && /^-?\d+(\.\d+)?$/.test(x) ? num(x) - num(y) : text(y) === '' ? text(x) : first(text(x).split(text(y)).join(''));
    case '/': { const a = num(x), b = num(y); return !b ? 0 : Number.isInteger(a) && Number.isInteger(b) ? Math.trunc(a / b) : a / b; } // whole numbers divide like in C++: packs build remainders with (n - n / 8 * 8)
    case '*': { const f = typeof x === 'string' && /^%\.(\d+)s$/.exec(x); return f ? cut(text(y), +f[1]) : num(x) * num(y); }
  }
}
// "120,71,-340" counts as its first number; packs that read the position text rely on it
const first = s => /^-?\d+(,-?\d+)+$/.test(s) ? parseInt(s, 10) : s;
const cut = (s, n) => { const b = new TextEncoder().encode(s); return b.length <= n ? s : new TextDecoder().decode(b.slice(0, n)).replace(/\uFFFD$/, ''); }; // %.4s counts bytes

// --- variables --------------------------------------------------------------------------------
class Env {
  constructor(parent) { this.parent = parent; this.vars = {}; this.busy = new Set(); }
  has(n) { for (let e = this; e; e = e.parent) if (n in e.vars) return true; return false; }
  fixed(n) { for (let e = this; e; e = e.parent) if (n in e.vars) return !e.weak?.has(n); return false; } // given outright, not only as "|default"
  soft(n, v) { this.vars[n] = v; (this.weak ||= new Set()).add(n); }
  get(n, miss) { for (let e = this; e; e = e.parent) if (n in e.vars && !e.busy.has(n)) { e.busy.add(n); try { return e.value(e.vars[n], miss); } finally { e.busy.delete(n); } } miss?.(n); return undefined; }
  value(v, miss) {
    if (typeof v === 'string') {
      if (!v.includes('$')) return v; if (/^\$[\w:|]+$/.test(v)) return this.get(v, miss); if (v.includes('#')) return v.replace(/\$[\w:]+/g, n => { const x = this.get(n, miss); return typeof x === 'string' ? x.startsWith('#') || x.startsWith('(') ? x : `'${x}'` : x === undefined ? "''" : text(x); });
      const names = v.match(/\$[\w:]+/g) || [], vals = names.map(n => this.get(n)); if (v[0] === '(' && vals.some(x => typeof x === 'string' && /^\(?#/.test(x))) { let i = 0; return v.replace(/\$[\w:]+/g, () => { const x = vals[i++]; return typeof x === 'string' ? /^\(?#/.test(x) ? x : `'${x}'` : x === undefined ? "''" : text(x); }); }
      const a = parse(v); if (a) return run(a, n => this.get(n, miss)); return v.replace(/\$[\w:]+/g, n => text(this.get(n, miss)));
    }
    if (Array.isArray(v)) return v.map(x => this.value(x, miss)); if (isObj(v)) { const o = {}; for (const k in v) o[k] = this.value(v[k], miss); return o; } return v;
  }
}

// --- controls ---------------------------------------------------------------------------------
const STATIC = new Set(['controls', 'variables', 'modifications', 'type', 'ignored', NS, LAYER, DEPTH]);
export class Control {
  constructor(name, props, env, parent) { this.name = name; this.p = props; this.env = env; this.parent = parent; this.kids = []; this.bag = {}; this.type = props.type; this.memo = {}; this.on = true; }
  get path() { return (this.parent ? this.parent.path + '/' : '') + this.name; }
  get(k) { let v = this.bag['#' + k]; if (v !== undefined) return v; v = this.p[k]; return typeof v === 'string' && v[0] === '#' && k !== 'text' ? this.bag[v] : v; }
  all(out = []) { out.push(this); for (const k of this.kids) k.all(out); return out; }
  find(name) { if (this.name === name) return this; for (const k of this.kids) { const x = k.find(name); if (x) return x; } return null; }
}
const ANCHOR = { top_left: [0, 0], top_middle: [.5, 0], top_right: [1, 0], left_middle: [0, .5], center: [.5, .5], right_middle: [1, .5], bottom_left: [0, 1], bottom_middle: [.5, 1], bottom_right: [1, 1] };

export class Screen {
  // data: {vars, globals, collections, factories, states, toggles}; font: {measure(text, control, wrap) -> [w, h]}
  constructor(defs, ref, data, font, [w, h]) {
    Object.assign(this, { defs, data, font, w, h }); this.missing = new Map(); this.unknownVars = new Map(); this.problems = new Set(defs.notes); this.used = new Set(); this.count = 0;
    const top = new Env(null); top.vars = { ...defs.globals, ...data.vars }; this.time = data.time ?? 1e9; this.still = data.time === undefined;
    this.root = this.make(ref.split('.').pop() + '@' + ref, {}, top, null, []); if (this.root) { this.settle(); }
  }
  problem(t) { this.problems.add(t); }
  chain(ref, env, seen = []) { // merged properties of a definition and all its ancestors
    const d = this.defs.get(ref); if (!d || seen.includes(ref)) return null; this.used.add(ref); let out = { props: {}, paths: [], own: d.layer };
    if (d.base) { const r = this.ref(d.base, env, d.ns), b = r && this.chain(r, env, [...seen, ref]); if (b) out = { ...b, props: { ...b.props }, own: Math.max(d.layer, b.own) }; else if (d.layer) this.problem(`${ref}: Vorlage "${d.base}" gibt es nicht`); }
    out.props = layer(out.props, d.props); out.paths = [...out.paths, ...d.paths]; return out;
  }
  ref(r, env, ns) { if (r.startsWith('$')) r = env.get(r); if (typeof r !== 'string' || !r) return null; r = r.replace(/^@/, ''); return r.includes('.') ? r : `${ns}.${r}`; }
  make(key, props, env, parent, paths) {
    if (++this.count > 60000) throw new Error('UI hat mehr als 60000 Elemente (endlose Vererbung?)');
    const at = key.indexOf('@'); let name = at < 0 ? key : key.slice(0, at), base = at < 0 ? null : key.slice(at + 1); if (name.startsWith('$')) { name = text(env.get(name)); const i = name.indexOf('@'); if (i >= 0) { base ??= name.slice(i + 1); name = name.slice(0, i); } }
    let all = { props: {}, paths: [], own: 0 }; const ns = props[NS] || parent?.ns || 'common', where = (parent ? parent.path + '/' : '') + name;
    if (base) { // variables written next to the reference may name the base themselves
      let e = env; if (base.startsWith('$') && !env.has(base)) { e = new Env(env); for (const k in props) if (k[0] === '$') e.vars[k.split('|')[0]] = props[k]; }
      const r = this.ref(base, e, ns), b = r && this.chain(r, env); if (b) all = b; else if (!truthy(this.quiet(props.ignored, env))) this.problem(`${where}: Vorlage "${r || base}" gibt es nicht`);
    }
    let p = layer(all.props, props); const deep = []; let from = Math.max(all.own, props[LAYER] || 0); for (const [path, v, label, b2, lay] of [...all.paths, ...paths]) if (!path.length) { from = Math.max(from, lay || 0); if (b2) { const c = this.chain(this.ref(b2, env, v[NS] || ns), env); if (c) p = layer(p, c.props); } p = { ...p }; merge(p, v, label, this.defs.notes); (v.used ||= new Set()); this.used.add(label); } else deep.push([path, v, label, b2, lay]);
    const e = new Env(env); define(e, p, env, (n) => this.unknown(n, where));
    if (truthy(this.quiet(p.ignored, e, where))) return null;
    const c = new Control(name, {}, e, parent); c.ns = p[NS] || ns; c.own = from; const miss = n => this.unknown(n, where);
    for (const k in p) if (k[0] !== '$' && !STATIC.has(k)) c.p[k] = k === 'bindings' && typeof p[k] === 'string' ? e.get(p[k], miss) || [] : e.value(p[k], miss);
    c.type = e.value(p.type); if (!c.type) { this.problem(`${where}: Typ fehlt (oder Vorlage hinter @ nicht gefunden)`); c.type = 'panel'; }
    Object.assign(c.bag, isObj(c.p.property_bag) ? c.p.property_bag : {}); this.scope(c); c.raw = p; c.paths = deep; this.bind(c, 0);
    let list = typeof p.controls === 'string' ? e.get(p.controls) : p.controls; if (!Array.isArray(list)) list = []; for (const x of list) { const [k, v] = isObj(x) ? entry(x) : [x, {}]; this.child(c, k, v || {}); }
    this.expand(c); return c;
  }
  child(c, key, props, extra) {
    let name = key.split('@')[0]; if (name.startsWith('$')) name = text(c.env.get(name));
    const sub = c.paths.filter(([path]) => path[0] === name).map(([path, ...x]) => [path.slice(1), ...x]); let env = c.env; if (extra) { env = new Env(c.env); Object.assign(env.vars, extra.vars || {}); }
    const save = this.next; this.next = extra?.coll; const k = this.make(key, props, env, c, sub); this.next = save; if (k) { if (extra?.bag) Object.assign(k.bag, extra.bag); c.kids.push(k); } return k;
  }
  quiet(v, env, where) { if (v === undefined || typeof v === 'boolean') return v; return env.value(v, where && (n => this.unknown(n, where))); }
  unknown(n, where) { if (!this.unknownVars.has(n)) this.unknownVars.set(n, where); }
  scope(c) { // which collection entry a control belongs to
    const g = c.p.grid_position, G = c.parent; if (this.next) { c.coll = this.next; this.next = null; } else if (Array.isArray(g) && G?.type === 'grid' && G.p.collection_name && typeof c.p.collection_index !== 'number') { const w = (Array.isArray(G.p.grid_dimensions) ? G.p.grid_dimensions[0] : 1) || 1; c.coll = { name: G.p.collection_name, index: g[1] * w + g[0], up: G.coll }; } else { const i = c.p.collection_index, up = c.parent; if (typeof i === 'number') { const holder = up?.p.collection_name || up?.coll?.name || c.p.collection_name; c.coll = { name: holder, index: i, up: up?.coll }; } else c.coll = up?.coll; }
  }
  row(c, name) { for (let k = c.coll; k; k = k.up) if (k.name === name) return k; return c.coll || (name ? { name, index: 0 } : null); } // single slots have no row of their own: first entry
  expand(c) { // grids and factories create their children from data
    this.version = (this.version || 0) + 1;
    if (c.type === 'grid') {
      const t = c.p.grid_item_template, d = c.p.grid_dimension_binding ? c.bag[c.p.grid_dimension_binding] ?? this.data.globals?.[c.p.grid_dimension_binding] ?? c.bag['#grid_dimensions'] : c.fit || c.p.grid_dimensions; c.dims = Array.isArray(d) ? d.map(Number) : [0, 0]; if (!t) { c.dims = c.fit || c.p.grid_dimensions || c.dims; return; }
      const col = c.p.collection_name, len = c.bag['#collection_length'] ?? (this.data.collections?.[col]?.length), max = c.bag['#maximum_grid_items'] ?? c.p.maximum_grid_items; let n = c.dims[0] * c.dims[1]; if (typeof max === 'number' && max > 0) n = Math.min(n, max); if (c.p.grid_rescaling_type && c.p.grid_rescaling_type !== 'none' && len !== undefined) n = Math.min(Math.max(n, len), len, max || 1e9);
      c.items = n; c.kids = c.kids.filter(k => !k.cell); for (let i = 0; i < Math.min(n, 3000); i++) { const k = this.child(c, `${t.split('.').pop()}@${this.ref(t, c.env, c.ns)}`, { [NS]: c.ns }, { coll: { name: col, index: i, up: c.coll } }); if (k) { k.cell = true; k.i = i; } }
    }
    const f = c.p.factory || (c.type === 'factory' ? { name: c.name, control_name: c.p.control_name, control_ids: c.p.control_ids } : null); if (!isObj(f)) return;
    const len = c.bag['#collection_length'], given = this.data.factories?.[f.name], make = (ref, x, i) => { const r = this.ref(ref.includes('@') ? ref.split('@').pop() : ref, c.env, c.ns), n = ref.includes('@') && ref.split('@')[0] || r?.split('.').pop(); const k = r && this.child(c, `${n}@${r}`, { [NS]: c.ns }, { vars: x.vars, bag: x.bag, coll: { name: c.p.collection_name || c.coll?.name, index: i, up: c.coll } }); if (k) k.made = true; };
    c.kids = c.kids.filter(k => !k.made); c.length = len;
    if (typeof len === 'number' && f.control_name) for (let i = 0; i < Math.min(len, 500); i++) make(f.control_name, {}, i);
    else (given || []).slice(-(f.max_children_size || 1e9)).forEach((x, i) => { const ref = f.control_ids?.[x.id] || f.control_name; if (ref) make(ref, x, i); });
  }
  // --- bindings
  bind(c, pass) {
    if (!Array.isArray(c.p.bindings)) return false; let changed = false; const set = (k, v) => { if (typeof k !== 'string') return; const w = c.bag[k]; if (v !== undefined && w !== v && !(typeof v === 'object' && JSON.stringify(w) === JSON.stringify(v))) { c.bag[k] = v; changed = true; } };
    for (const b of c.p.bindings) { if (pass > 1 && b.binding_type !== 'view' && b.binding_condition !== 'visibility_changed') continue;
      if (!isObj(b) || truthy(b.ignored) || b.binding_type === 'none') continue;
      if (b.binding_condition === 'visibility_changed' && !(pass && c.on !== c.was)) continue;
      if (b.binding_type === 'view') {
        if (!pass) continue; const src = b.source_control_name ? this.link(c, b) : c, a = typeof b.source_property_name === 'string' && parse(b.source_property_name); if (!src || !a) { if (!a) this.problem(`${c.path}: Ausdruck nicht lesbar: ${b.source_property_name}`); continue; }
        let v = run(a, n => this.prop(src, n)); if (typeof v === 'string' && a[0] === '+' && /^#\w+$/.test(v) && this.prop(src, v) !== undefined) v = this.prop(src, v); // a name put together at run time: lookup table in a property bag
        set(b.target_property_name || b.source_property_name, v); continue;
      }
      if (b.binding_type === 'collection_details') { const r = this.row(c, b.binding_collection_name); if (r) { set('#collection_name', r.name); set('#collection_index', r.index); } continue; }
      if (pass > 1 && b.binding_condition !== 'visibility_changed' || typeof b.binding_name !== 'string') continue;
      const r = b.binding_type === 'collection' ? this.row(c, b.binding_collection_name) : null, near = !r && b.binding_type === undefined && c.coll ? this.near(c) : null, from = r ? this.entry(b.binding_collection_name || r.name, r) : near ? { ...this.data.globals, ...near } : this.data.globals, a = parse(b.binding_name); if (!a) continue;
      const own = c.type === 'toggle' && (b.binding_name_override || b.binding_name) === '#toggle_state'; let real = false;
      let v = run(a, n => { const x = from?.[n] ?? (r ? n === '#collection_index' ? r.index : this.data.defaults?.[n] : undefined); if (x !== undefined) real = true; if (x === undefined && n === '#toggle_state') return !!c.checked; if (x === undefined && n[0] === '#') { const k = (r ? (b.binding_collection_name || r.name) + ' ' : '') + n; if (!this.missing.has(k)) this.missing.set(k, c.path); return resting(n); } return x; }); if (own) real ? c.given = true : v = c.checked; // no state from the game: the toggle keeps its own
      set(b.binding_name_override || b.binding_name, v);
    }
    return changed;
  }
  entry(name, row) { const C = this.data.collections?.[name]; return typeof C === 'function' ? C(row) : C?.[row.index]; }
  near(c) { let r = this.entry(c.coll.name, c.coll); for (let k = c.parent; k && k.coll === c.coll; k = k.parent) if (typeof k.p.collection_name === 'string') { const x = this.entry(k.p.collection_name, c.coll); if (x) r = { ...r, ...x }; break; } return r; } // bindings without a type read the row they stand in
  link(c, b) { if (c.linked !== this.version) { c.linked = this.version; c.links = new Map(); } if (!c.links.has(b)) c.links.set(b, this.source(c, b)); return c.links.get(b); } // looked up again once the tree has changed
  source(c, b) { const n = b.source_control_name; if (c.name === n && !b.resolve_sibling_scope) return c; for (let p = c.parent; p; p = p.parent) { const k = p.kids.find(k => k.name === n && k !== c); if (k) return k; if (b.resolve_sibling_scope) break; if (p.name === n) return p; const d = p.find(n); if (d && d !== c) return d; } return c.find(n) || this.root?.find(n); }
  prop(c, n) { if (c.bag[n] !== undefined) return c.bag[n]; if (n === '#visible') return c.on; const v = c.p[n.slice(1)]; if (v !== undefined && !(typeof v === 'string' && v[0] === '#')) return v; return n === '#toggle_state' ? !!c.checked : undefined; }
  settle() { // earlier states first: panels with visibility_changed keep what they saw then
    this.toggles(); const now = this.data.globals, keeps = this.root.all().some(c => Array.isArray(c.p.bindings) && c.p.bindings.some(b => b?.binding_condition === 'visibility_changed')); for (const g of keeps && this.data.before || []) { this.data.globals = { ...now, ...g }; this.passes(); } this.data.globals = now; this.passes();
    this.visible(this.root, true); this.layout(); for (let i = 0; i < 3 && this.rescale(); i++) { for (let q = 1; q < 6; q++) { this.visible(this.root, true); for (const c of this.root.all()) this.bind(c, q); } this.visible(this.root, true); this.layout(); }
  }
  passes() {
    let list = []; for (let pass = 1; pass < 240; pass++) {
      let ch = this.visible(this.root, true); if (list.version !== this.version || pass < 3) { list = this.root.all(); if (pass > 1) list = list.filter(c => c.length !== undefined || c.type === 'grid' && c.p.grid_dimension_binding || Array.isArray(c.p.bindings) && c.p.bindings.some(b => isObj(b) && (b.binding_type === 'view' || b.binding_condition === 'visibility_changed'))); list.version = this.version; }
      for (const c of list) { if (this.bind(c, pass)) ch = true; if (c.type === 'grid' && c.p.grid_dimension_binding) { const d = c.bag[c.p.grid_dimension_binding]; if (Array.isArray(d) && String(d) !== String(c.dims)) { this.expand(c); ch = true; } } if (c.length !== undefined && c.length !== c.bag['#collection_length']) { this.expand(c); ch = true; } }
      if (!ch && pass > 2) break;
    }
  }
  toggles() { // radio groups start with their default or first entry
    const groups = {}; for (const c of this.root.all()) if (c.type === 'toggle' || c.type === 'dropdown') { const want = this.data.toggles?.[c.name] ?? this.data.toggles?.[c.path]; c.checked = want ?? (c.type === 'toggle' && truthy(c.given ? c.bag['#toggle_state'] : c.p.toggle_default_state ?? c.bag['#toggle_state'])); if (truthy(c.p.radio_toggle_group)) (groups[c.p.toggle_name] ||= []).push(c); c.bag['#toggle_state'] = c.checked; }
    for (const [n, g] of Object.entries(groups)) { const pick = this.data.toggles?.[n], i = c => c.p.toggle_group_forced_index; let one = pick !== undefined ? g.find(c => i(c) === pick) : g.find(c => (this.data.toggles?.[c.name] ?? this.data.toggles?.[c.path]) === true) || g.find(c => c.checked); if (one) for (const c of g) { c.checked = c === one || (i(c) !== undefined && i(c) === i(one)); c.bag['#toggle_state'] = c.checked; } }
  }
  visible(c, up, state = true) {
    const v = c.get('visible'); let on = up && state && (v === undefined ? true : truthy(v)), ch = c.on !== on; c.was = c.on; c.on = on;
    const en = c.get('enabled'); c.enabled = (c.parent ? c.parent.enabled : true) && (en === undefined ? true : truthy(en)); let show = null;
    if (c.kids.length) { const shut = new Set(); for (const k of c.kids) { const P = k.p; if (k.type === 'dropdown' && !k.checked) shut.add(P.dropdown_content_control); if (k.type === 'tooltip_trigger' && this.state(k) !== 'hover') { shut.add(P.tooltip_top_content_control); shut.add(P.tooltip_bottom_content_control); } } if (shut.size) show = k => !shut.has(k.name); }
    if (c.type === 'button' || c.type === 'toggle' || c.type === 'edit_box' || c.type === 'slider_box' || c.type === 'dropdown') {
      const st = this.state(c), P = c.p, names = ['default_control', 'hover_control', 'pressed_control', 'locked_control', 'checked_control', 'unchecked_control', 'checked_hover_control', 'unchecked_hover_control', 'checked_locked_control', 'unchecked_locked_control', 'checked_locked_hover_control', 'unchecked_locked_hover_control'].map(k => P[k]).filter(Boolean);
      const T = c.checked ? 'checked' : 'unchecked', want = c.type === 'toggle' || c.type === 'dropdown' ? (st === 'locked' ? P[T + '_locked_control'] : st === 'hover' ? P[T + '_hover_control'] : null) || P[T + '_control'] : P[st + '_control'] || (st === 'pressed' && P.hover_control) || P.default_control; show = k => !names.includes(k.name) || k.name === want;
    }
    for (const k of c.kids) if (this.visible(k, on, show ? show(k) : true)) ch = true; return ch;
  }
  state(c) { if (!c.enabled) return 'locked'; const s = this.data.states || {}; for (const [k, v] of Object.entries(s)) { const m = /^(\w+)\[(\d+)\]$/.exec(k); if (m ? c.coll?.name === m[1] && c.coll.index === +m[2] : c.name === k || c.path === k || c.path.endsWith('/' + k)) return v; } return 'default'; }
  // --- layout, in gui pixels
  layout() { const run = () => { for (const c of this.root.all()) c.memo = {}; this.place(this.root, { x: 0, y: 0, w: this.w, h: this.h }, 0); }; run(); if (this.scrolls()) run(); }
  scrolls() { // handle size and position follow the content; the bar disappears when everything fits
    let ch = false; for (const v of this.root.all()) {
      if (v.type === 'scroll_view' && v.on) { const f = n => typeof n === 'string' && n ? v.find(n) : null, port = f(v.p.scroll_view_port), text = f(v.p.scroll_content), box = f(v.p.scrollbar_box), bar = f(v.p.scroll_box_and_track_panel), track = f(v.p.scrollbar_track); if (!port?.on || !text?.on || !port.rect || !text.rect) continue; const over = text.rect.h - port.rect.h, want = this.data.scroll?.[v.name] ?? this.data.scroll?.['*'], at = Math.max(0, Math.min(1, want ?? (truthy(v.p.jump_to_bottom_on_update) || truthy(v.bag['#force_scroll_to_end']) ? 1 : 0))); v.over = over;
        if (over > .5) { text.shift = [0, -over * at]; ch = true; if (box?.on && track?.on && track.rect) { const h = Math.max(8, track.rect.h * port.rect.h / text.rect.h); box.force = [undefined, h]; box.shift = [0, (track.rect.h - h) * at]; } } else if (bar?.on && !truthy(v.p.scrollbar_always_visible)) { bar.on = false; bar.hidden = true; ch = true; } } // its space goes to the content
      if (v.type === 'slider' && v.on) { const box = v.find(v.p.slider_box_control || 'slider_box'), x = Number(v.bag['#slider_value'] ?? v.bag[v.p.slider_value]); if (box?.on && box.rect && !Number.isNaN(x)) { const hor = v.p.slider_direction !== 'vertical'; box.shift = hor ? [(v.rect.w - box.rect.w) * Math.max(0, Math.min(1, x)) - (box.rect.x - (box.shift?.[0] || 0) - v.rect.x), 0] : [0, (v.rect.h - box.rect.h) * (1 - x) - (box.rect.y - (box.shift?.[1] || 0) - v.rect.y)]; ch = true; } }
    } return ch;
  }
  parentSize(c, a, cell) { const G = c.parent; if (!G) return a ? this.h : this.w; const s = this.size(G, a); return cell && G.type === 'grid' && Array.isArray(c.p.grid_position) ? s / Math.max(1, G.dims?.[a] || 1) : s; } // percentages mean the whole grid, a missing size means the cell
  size(c, a) {
    const m = c.memo; if (c.force?.[a] !== undefined) return c.force[a]; if (m[a] !== undefined) return m[a]; if (m['b' + a]) { this.cycle = true; return 0; } m['b' + a] = true; const outer = this.cycle; this.cycle = false;
    const pair = k => { const v = c.p[k]; const x = Array.isArray(v) ? v[a] : v; return typeof x === 'string' && x[0] === '#' ? c.bag[x] : x; }; let v = c.bag[a ? '#size_binding_y' : '#size_binding_x'] !== undefined && /binding/.test(String(pair('size'))) ? c.bag[a ? '#size_binding_y' : '#size_binding_x'] : pair('size');
    if (Array.isArray(c.bag['#size'])) v = c.bag['#size'][a]; let r = this.measure(c, a, v ?? 'default'); const hi = pair('max_size'), lo = pair('min_size');
    if (hi !== undefined && hi !== 'default') r = Math.min(r, this.measure(c, a, hi)); if (lo !== undefined && lo !== 'default') r = Math.max(r, this.measure(c, a, lo)); r = Math.max(0, r);
    if (c.p[a ? 'inherit_max_sibling_height' : 'inherit_max_sibling_width']) r = Math.max(r, ...this.sibs(c).filter(k => !k.memo['b' + a]).map(k => this.size(k, a)));
    m['b' + a] = false; if (!this.cycle) m[a] = r; this.cycle = outer || (this.cycle && !!Object.keys(m).length && this.open(c)); return r;
  }
  open(c) { for (let p = c.parent; p; p = p.parent) if (p.memo.b0 || p.memo.b1) return true; return false; }
  sibs(c) { return c.parent ? c.parent.kids.filter(k => k !== c && k.on) : []; }
  measure(c, a, v) {
    if (typeof v === 'number') return v; if (typeof v !== 'string') return this.parentSize(c, a, true); const s = v.trim().replace(/c%/, '%c'), main = c.parent?.type === 'stack_panel' && (c.parent.p.orientation === 'horizontal') === !a;
    if (/^fill/.test(s)) { if (!main) return c.parent?.type === 'stack_panel' ? this.parentSize(c, a) : 0; const o = c.parent.kids.filter(k => k.on), f = k => /^fill/.test(String([].concat(k.p.size)[a] ?? '')), rest = this.size(c.parent, a) - o.filter(k => !f(k)).reduce((n, k) => n + this.size(k, a), 0); return Math.max(0, rest / o.filter(f).length); }
    let n = 0; for (const [, sign, w, x, u] of s.matchAll(/([+-]?)\s*(?:(default)|(\d*\.?\d+)\s*(%cm|%sm|%c|%x|%y|%|px)?)/g)) {
      let t; if (w) t = this.natural(c, a); else { const q = +x / 100, on = () => c.kids.filter(k => k.on); t = u === '%' ? q * this.parentSize(c, a) : u === '%c' ? q * this.content(c, a) : u === '%cm' ? q * Math.max(0, ...on().map(k => this.size(k, a))) : u === '%sm' ? q * Math.max(0, ...this.sibs(c).map(k => this.size(k, a))) : u === '%x' ? q * this.size(c, 0) : u === '%y' ? q * this.size(c, 1) : +x; } n += sign === '-' ? -t : t;
    } return n;
  }
  content(c, a) { if (c.type === 'label') return this.font.measure(this.text(c), c, Infinity)[a]; const k = c.kids.filter(k => k.on); if (c.type === 'grid' && c.dims) { const one = k.find(x => x.cell || x.p.grid_position) || k[0]; return one ? this.size(one, a) * (a && c.items !== undefined && c.fit ? Math.ceil(c.items / c.dims[0]) : c.dims[a]) : 0; } return k.reduce((n, x) => n + this.size(x, a), 0); }
  natural(c, a) {
    if (c.type === 'label') { const s = c.p.size, w = Array.isArray(s) ? s[0] : 'default', mx = [].concat(c.p.max_size ?? 'default')[0]; let wrap = w !== 'default' && w !== undefined ? this.size(c, 0) : mx !== 'default' ? this.measure(c, 0, mx) : Infinity; return this.font.measure(this.text(c), c, wrap)[a]; }
    if (c.type === 'grid' && c.dims && c.p.grid_item_template) return this.content(c, a); if (c.type === 'stack_panel' && (c.p.orientation === 'horizontal') === !a) return this.content(c, a); return this.parentSize(c, a, true);
  }
  rescale() { // grids that adapt their number of columns to the space
    let ch = false; for (const c of this.root.all()) if (c.on && c.type === 'grid' && c.p.grid_rescaling_type && c.p.grid_rescaling_type !== 'none' && c.p.grid_item_template) {
      const k = c.kids.find(k => k.cell), n = c.bag['#collection_length'] ?? this.data.collections?.[c.p.collection_name]?.length ?? c.items; if (!k || !n) continue; const v = c.p.grid_rescaling_type === 'vertical', a = v ? 1 : 0, per = Math.max(1, Math.floor(this.size(c, a) / Math.max(1, this.size(k, a)) + 1e-6)), d = v ? [Math.ceil(n / per), per] : [per, Math.ceil(n / per)];
      if (String(d) !== String(c.fit)) { c.fit = d; this.expand(c); ch = true; } } return ch;
  }
  place(c, P, z) {
    const w = this.size(c, 0), h = this.size(c, 1), s = P.slot, rest = s && !c.p.anchor_from && !c.p.anchor_to ? [0, 0] : ANCHOR.center, from = ANCHOR[c.p.anchor_from] || rest, to = ANCHOR[c.p.anchor_to] || rest, off = this.offset(c, P); // stack panels line their children up at the top left
    const x = s && s.x !== undefined ? s.x : P.x + P.w * from[0] - w * to[0], y = s && s.y !== undefined ? s.y : P.y + P.h * from[1] - h * to[1]; const r = c.rect = { x: x + off[0] + (c.shift?.[0] || 0), y: y + off[1] + (c.shift?.[1] || 0), w, h };
    if (c.p.contained) { r.x = Math.max(0, Math.min(this.w - w, r.x)); r.y = Math.max(0, Math.min(this.h - h, r.y)); }
    c.z = z + (Number(c.get('layer')) || 0); const on = c.kids.filter(k => k.on);
    if (c.type === 'stack_panel') { const hor = c.p.orientation === 'horizontal'; let at = hor ? r.x : r.y; for (const k of on) { this.place(k, { ...r, slot: hor ? { x: at } : { y: at } }, c.z); at += this.size(k, hor ? 0 : 1); } }
    else if (c.type === 'grid') { const [cols, rows] = c.dims || [1, 1]; for (const k of on) { if (Array.isArray(k.p.grid_position)) { const cw = r.w / Math.max(1, cols), ch = r.h / Math.max(1, rows); this.place(k, { x: r.x + k.p.grid_position[0] * cw, y: r.y + k.p.grid_position[1] * ch, w: Math.max(cw, this.size(k, 0)), h: Math.max(ch, this.size(k, 1)) }, c.z); continue; } const g = k.p.grid_position, down = c.p.grid_fill_direction === 'vertical', i = k.i ?? on.indexOf(k), col = Array.isArray(g) ? g[0] : down ? Math.floor(i / Math.max(1, rows)) : i % Math.max(1, cols), row = Array.isArray(g) ? g[1] : down ? i % Math.max(1, rows) : Math.floor(i / Math.max(1, cols)); this.place(k, { ...r, slot: k.cell || k.i === undefined ? { x: r.x + col * this.size(k, 0), y: r.y + row * this.size(k, 1) } : null }, c.z); } }
    else for (const k of on) this.place(k, r, c.z);
  }
  offset(c, P) {
    let o = c.bag['#offset'] ?? c.p.offset; if (typeof o === 'string') o = o[0] === '@' ? this.anim(c, 'offset', o) : [0, 0]; if (!Array.isArray(o)) o = [0, 0]; const save = c.memo, own = truthy(c.p.use_anchored_offset); return [0, 1].map(a => { const n = own ? c.bag['#anchored_offset_value_' + 'xy'[a]] : undefined; if (n !== undefined) return num(n); const v = typeof o[a] === 'string' && o[a][0] === '#' ? c.bag[o[a]] ?? 0 : o[a]; return typeof v === 'number' ? v : v === undefined ? 0 : this.measure(c, a, String(v).replace(/default/g, '0px')); });
  }
  up(c, n) { for (let k = c; k; k = k.parent) if (k.bag[n] !== undefined) return k.bag[n]; return this.data.globals?.[n]; } // screens made by a factory pass their values down
  text(c) { let t = c.bag['#text'] ?? c.p.text; if (typeof t === 'string' && t[0] === '#' && c.bag['#text'] === undefined) t = /^#\w+$/.test(t) ? this.up(c, t) ?? '' : t; t = text(t); return c.p.localize === false || c.p.localize === undefined && !this.data.lang?.[t] ? t : this.translate(t); }
  translate(t) { const l = this.data.lang || {}; return t in l ? l[t] : t; }
  // --- what is drawn, back to front
  list() { const out = [], walk = (c, clip, alpha) => { if (!c.on || c.hidden) return; const own = this.anim(c, 'alpha', c.get('alpha')), a = (typeof own === 'number' ? own : 1), prop = truthy(c.bag['#propagateAlpha'] ?? c.p.propagate_alpha); c.alpha = alpha * a; c.clip = clip; out.push(c); const cl = truthy(c.p.clips_children) && c.p.allow_clipping !== false ? cross(clip, c.rect) : clip; for (const k of c.kids) walk(k, cl, prop ? alpha * a : alpha); }; walk(this.root, null, 1); return out.map((c, i) => [c, i]).sort((a, b) => a[0].z - b[0].z || a[1] - b[1]).map(x => x[0]); }
  anim(c, key, v) { // value of an animated property at this.time; animations waiting for an event keep their resting value
    if (typeof v !== 'string' || v[0] !== '@') return v; let t = this.time, ref = v.slice(1), last; for (let n = 0; n < 2000; n++) {
      const d = this.chain(ref.includes('.') ? ref : `${c.ns}.${ref}`, c.env); if (!d) { this.problem(`${c.path}: Animation "${ref}" gibt es nicht`); return last; } const e = new Env(c.env); define(e, d.props, c.env); const q = e.value(d.props), dur = Number(q.duration) || 0;
      if (q.play_event) return q.to ?? last; if (t < dur && !this.still) this.moving = true; if (this.still && q.to === 0 && (q.destroy_at_end || this.born(c))) return q.from ?? last; if (q.anim_type === 'wait') { if (t < dur) return last ?? (q.next && this.first(q.next, e, c)); } else if (t < dur) { const k = ease(q.easing || 'linear', t / dur), mix = (a, b) => Array.isArray(a) ? a.map((x, i) => mix(x, b[i])) : typeof a === 'number' ? a + (b - a) * k : b; return mix(q.from, q.to); } last = q.to ?? last; t -= dur; if (!q.next || t < 0) return last; ref = String(q.next).replace(/^@/, ''); if (dur === 0 && n > 40) return last;
    } return last;
  }
  born(c) { for (let k = c; k; k = k.parent) if (k.made) return true; return false; }
  first(next, env, c) { const d = this.chain(String(next).replace(/^@/, ''), env); return d ? env.value(d.props.from) : 1; }
}
// the engine's value is unknown: assume the quiet case, so optional parts (hints, dialogs, badges) stay hidden
const resting = n => /_text$|_name$|description|hover_text|tts/.test(n) ? '' : /enabled$/.test(n) ? true : /visible|visibility|_selected$|^#(is|has|show|showing|needs|can|using|hint|reset)_|_lock(_|$)/.test(n) ? false : undefined;
const cross = (a, b) => { if (!a) return b; const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y); return { x, y, w: Math.max(0, Math.min(a.x + a.w, b.x + b.w) - x), h: Math.max(0, Math.min(a.y + a.h, b.y + b.h) - y) }; };
function layer(base, over) { // the more derived definition wins; a "|default" never beats a value already given
  const o = { ...base }, d = o[DEPTH] = { ...(base[DEPTH] || {}) }, n = (base[DEPTH]?.n || 0) + 1; d.n = n;
  for (const k in over) { if (k === DEPTH) continue; if (k[0] === '$') { const name = k.split('|')[0]; if (k.endsWith('|default') && name in o) continue; if (!k.endsWith('|default')) delete o[name + '|default']; d[name] = n; } if (k === 'variables') d.variables = n; o[k] = over[k]; } return o;
}
function define(e, p, up, miss) {
  const d = p[DEPTH] || {}; for (const k in p) if (k[0] === '$') { const n = k.split('|')[0]; if (!k.endsWith('|default')) { e.vars[n] = p[k]; e.weak?.delete(n); } else if (!(n in p) && !up?.fixed(n)) e.soft(n, p[k]); } // an inner |default replaces an outer |default (vanilla relies on it for pressed buttons)
  let v = p.variables; if (typeof v === 'string') v = e.get(v, miss); if (v) for (const x of [].concat(v)) if (isObj(x) && (x.requires === undefined || truthy(e.value(x.requires, miss)))) for (const k in x) if (k[0] === '$') { const n = k.split('|')[0]; if (k.endsWith('|default') && e.fixed(n)) continue; if ((d[n] || 0) > (d.variables || 0)) continue; e.vars[n] = x[k]; e.weak?.delete(n); }
}
export function ease(n, t) {
  const { sin, cos, PI, pow, sqrt } = Math, io = f => x => x < .5 ? f(2 * x) / 2 : 1 - f(2 - 2 * x) / 2, B = 1.70158, b = x => { const o = x => x < 1 / 2.75 ? 7.5625 * x * x : x < 2 / 2.75 ? 7.5625 * (x -= 1.5 / 2.75) * x + .75 : x < 2.5 / 2.75 ? 7.5625 * (x -= 2.25 / 2.75) * x + .9375 : 7.5625 * (x -= 2.625 / 2.75) * x + .984375; return 1 - o(1 - x); };
  const F = { quad: x => x * x, cubic: x => x ** 3, quart: x => x ** 4, quint: x => x ** 5, sine: x => 1 - cos(x * PI / 2), expo: x => x ? pow(2, 10 * x - 10) : 0, circ: x => 1 - sqrt(1 - x * x), back: x => (B + 1) * x ** 3 - B * x * x, bounce: b, elastic: x => x === 0 || x === 1 ? x : -pow(2, 10 * x - 10) * sin((x * 10 - 10.75) * 2 * PI / 3) };
  if (n === 'spring') return 1 + (-Math.exp(-6.9 * t) * cos(-20 * t)); const m = /^(in_out|in|out)_(\w+)$/.exec(n), f = m && F[m[2]]; return !f ? t : m[1] === 'in' ? f(t) : m[1] === 'out' ? 1 - f(1 - t) : io(f)(t);
}
