// Access to the pack stack served by PackLab (own packs over Mojang's sample data).
export function parseJSON(text) {
  text = text.replace(/^\uFEFF/, '').replace(/"(?:\\.|[^"\\])*"|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, m => m[0] === '"' ? m : ' ');
  return JSON.parse(text.replace(/("(?:\\.|[^"\\])*")|,(?=\s*[}\]])/g, (m, s) => s || ' ').replace(/[\u0000-\u001f]/g, ' '));
}
export class Stack {
  constructor(base) { this.base = base; this.tex = new Map(); this.json = new Map(); this.warnings = new Set(); }
  warn(m) { this.warnings.add(m); }
  notes() { // all queries one entity lacks make one line
    const by = new Map(), out = []; for (const x of this.warnings) { const m = /^(\S+): (\S+) wird in der Vorschau als 0 gerechnet$/.exec(x); if (!m) out.push(x); else by.has(m[1]) ? by.get(m[1]).push(m[2]) : by.set(m[1], [m[2]]); }
    return out.concat([...by].map(([id, l]) => `${id}: ${l.length === 1 ? l[0] + ' wird' : l.length + ' Abfragen werden'} in der Vorschau als 0 gerechnet${l.length === 1 ? '' : ` (${l.slice(0, 4).join(', ')}${l.length > 4 ? ' …' : ''})`}`));
  }
  absent(what, name, entity) { if (!this.cat.inside?.[name]) this.warn(`${what} "${name}" fehlt (Entity "${entity}")`); } // names that Mojang's own files use too belong to the game
  async init() {
    this.index = await (await fetch(this.base + '/index')).json(); this.cat = this.index.catalog;
    const m = f => this.merged(f);
    const [terrain, items, blocks, flip] = await Promise.all(['textures/terrain_texture.json', 'textures/item_texture.json', 'blocks.json', 'textures/flipbook_textures.json'].map(m));
    const data = l => Object.assign({}, ...l.map(([n, j]) => Object.fromEntries(Object.entries(j.texture_data || {}).map(([k, v]) => [k, { ...v, layer: n }]))));
    this.terrain = data(terrain); this.items = data(items);
    this.blocksJson = {}; for (const [n, j] of blocks) for (const [k, v] of Object.entries(j)) if (v && typeof v === 'object') this.blocksJson[k.includes(':') ? k : 'minecraft:' + k] = { ...v, layer: n };
    this.flip = {}; for (const [, j] of flip) for (const f of Array.isArray(j) ? j : []) this.flip[f.atlas_tile] = f;
    return this;
  }
  async merged(f) { return (await fetch(`${this.base}/merged/${f}`)).json(); }
  own(key) { const l = key === 'block' || key === 'item' || key === 'structure' || key === 'bp_entity' || key === 'biome' ? 'bp' : 'rp'; return Object.entries(this.cat[key] || {}).filter(([, [n]]) => !this.index.layers[l][n].vanilla).map(([id]) => id); }
  async doc(key, id) {
    const e = this.cat[key]?.[id]; if (!e) return null;
    const kind = ['block', 'item', 'bp_entity', 'structure', 'biome'].includes(key) ? 'bp' : 'rp', u = `${this.base}/file/${kind}/${e[0]}/${e[1].split('/').map(encodeURIComponent).join('/')}`;
    if (!this.json.has(u)) this.json.set(u, fetch(u).then(async r => key === 'structure' ? new Uint8Array(await r.arrayBuffer()) : parseJSON(await r.text())));
    return this.json.get(u);
  }
  async rgba(path) { // {w,h,data} exact texels, or null
    if (!this.tex.has(path)) this.tex.set(path, fetch(`${this.base}/tex/${path.split('/').map(encodeURIComponent).join('/')}`).then(async r => {
      if (!r.ok) return null; const b = await r.arrayBuffer(), d = new DataView(b); return { w: d.getUint32(0, true), h: d.getUint32(4, true), data: new Uint8Array(b, 8) };
    }));
    return this.tex.get(path);
  }
  /** Material of a pack: the Mojang material it starts from and the switches that change how it is drawn. */
  async material(name) {
    const r = { base: name, set: new Set() }, chain = [];
    for (let n = name, i = 0; i < 16; i++) { const j = await this.doc('material', n), k = Object.keys(j?.materials || {}).find(x => x.split(':')[0] === n); if (!k) { r.base = n; break; } chain.unshift(j.materials[k]); r.own = true; n = k.split(':')[1]; if (!n) { r.base = ''; break; } }
    for (const m of chain) for (const k of ['states', 'defines']) { if (m[k]) for (const x of m[k]) r.set.add(x); for (const x of m['+' + k] || []) r.set.add(x); for (const x of m['-' + k] || []) { r.set.delete(x); r.set.add('-' + x); } }
    return r;
  }
  async textureSet(path) { // PBR layers of a colour texture
    path = path.replace(/^(layers|masked):|[|#].*$/g, '');
    const r = await fetch(`${this.base}/texset/${path.split('/').map(encodeURIComponent).join('/')}`); const j = r.ok ? await r.json() : {}; return Object.keys(j).length ? j : null;
  }
  terrainTexture(name, variant = 0) {
    const t = this.terrain[name]; if (!t) return null;
    let x = t.textures; if (Array.isArray(x)) x = x[Math.min(variant, x.length - 1)];
    if (x?.variations) x = x.variations[0];
    if (typeof x === 'string') x = { path: x };
    return x ? { path: x.path, tint: x.tint_color || null, overlay: x.overlay_color || null, flip: this.flip[name] } : null;
  }
  itemTexture(name, i = 0) { let x = this.items[name]?.textures; if (Array.isArray(x)) x = x[Math.min(i, x.length - 1)]; return typeof x === 'string' ? x : x?.path || x?.variations?.[0]?.path || null; }
}
export function hex(c) { if (Array.isArray(c)) return c.slice(0, 3).map(v => v / 255); const h = String(c).replace('#', ''); const s = h.length === 8 ? h.slice(2) : h; return [0, 2, 4].map(i => parseInt(s.slice(i, i + 2), 16) / 255); }
