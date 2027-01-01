/* Eigene Bibliothek: Texturen, Items mit Verzauberungen, Farbschemas, Asset-Import.
   Alles bleibt in diesem Browser (localStorage) bzw. in der gespeicherten JSON-Datei. */
const LIB_STORE = 'mc-bk-lib';
const LIB = { tex: {}, items: [], schemes: [] };

const ENCHANTS = [
  ['sharpness', 'Schärfe'], ['smite', 'Bann'], ['bane_of_arthropods', 'Nemesis der Gliederfüßer'], ['knockback', 'Rückstoß'],
  ['fire_aspect', 'Verbrennung'], ['looting', 'Plünderung'], ['density', 'Dichte'], ['breach', 'Bresche'], ['wind_burst', 'Windschuss'],
  ['lunge', 'Ausfall'], ['efficiency', 'Effizienz'], ['silk_touch', 'Behutsamkeit'], ['fortune', 'Glück'], ['unbreaking', 'Haltbarkeit'],
  ['mending', 'Reparatur'], ['power', 'Stärke'], ['punch', 'Schlag'], ['flame', 'Flamme'], ['infinity', 'Unendlichkeit'],
  ['protection', 'Schutz'], ['fire_protection', 'Feuerschutz'], ['blast_protection', 'Explosionsschutz'],
  ['projectile_protection', 'Schussschutz'], ['feather_falling', 'Federfall'], ['thorns', 'Dornen'], ['respiration', 'Atmung'],
  ['aqua_affinity', 'Wasseraffinität'], ['depth_strider', 'Wasserläufer'], ['frost_walker', 'Eisläufer'], ['soul_speed', 'Seelenläufer'],
  ['swift_sneak', 'Huschen'], ['curse_of_binding', 'Fluch der Bindung'], ['curse_of_vanishing', 'Fluch des Verschwindens'],
];
const enchantName = id => (ENCHANTS.find(x => x[0] === id) || [id, id])[1];
const roman = n => ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'][n] || String(n);

/* Platzhalter, bis die echten Dateien importiert sind: eingefärbte Amethystscherbe. */
const SHARDS = [
  ['custom:wuchtscherbe', 'Wuchtscherbe', '#c9b27a'],
  ['custom:durchbruchscherbe', 'Durchbruchscherbe', '#e0705f'],
  ['custom:windstossscherbe', 'Windstoßscherbe', '#9fd8ef'],
];

const slug = s => String(s).toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
  .replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 48) || 'textur';
const PNG_URI = /^data:image\/png;base64,[A-Za-z0-9+/=]+$/;

function registerTexture(key, uri, name, opt = {}) {
  return new Promise(done => {
    if (!/^custom:[a-z0-9_]+$/.test(key) || !PNG_URI.test(uri) || uri.length > 300000) return done(false);
    const im = new Image();
    im.onload = () => {
      IMAGES[key] = im;
      DATA.tex[key].size = [Math.min(64, im.width), Math.min(64, im.height)];
      CACHE.clear();
      done(true);
    };
    im.onerror = () => done(false);
    DATA.tex[key] = { u: uri, size: [16, 16] };
    LIB.tex[key] = { u: uri, name: String(name || key.slice(7)).slice(0, 60), ...(opt.placeholder ? { placeholder: true } : {}) };
    im.src = uri;
  });
}
function removeTexture(key) {
  delete LIB.tex[key]; delete DATA.tex[key]; delete IMAGES[key];
  CACHE.clear(); saveLib();
}

function saveLib() {
  const tex = {};
  for (const [k, v] of Object.entries(LIB.tex)) if (!v.placeholder) tex[k] = { u: v.u, name: v.name };
  try { localStorage.setItem(LIB_STORE, JSON.stringify({ tex, items: LIB.items, schemes: LIB.schemes })); return true; }
  catch (err) { toast('Browser-Speicher voll oder gesperrt: nur bis zum Schließen gemerkt'); return false; }
}

const cleanText = (s, n) => String(s == null ? '' : s).slice(0, n);
function cleanItem(r) {
  if (!r || typeof r !== 'object' || !/^it_[a-z0-9_]+$/.test(r.id) || typeof r.tex !== 'string' || !DATA.tex[r.tex]) return null;
  return {
    id: r.id, name: cleanText(r.name, 60) || 'Item', tex: r.tex, lore: cleanText(r.lore, 300),
    ench: (Array.isArray(r.ench) ? r.ench : []).slice(0, 12).filter(x => x && x.id)
      .map(x => ({ id: cleanText(x.id, 40), lvl: Math.min(255, Math.max(1, Math.round(+x.lvl) || 1)) })),
    script: (Array.isArray(r.script) ? r.script : []).slice(0, 60).map(l => cleanText(l, 300)),
  };
}
function addItemDef(raw) {
  const item = cleanItem(raw);
  if (!item) return null;
  const i = LIB.items.findIndex(x => x.id === item.id);
  if (i >= 0) LIB.items[i] = item; else LIB.items.push(item);
  return item;
}
const newItemId = name => {
  let id = 'it_' + slug(name), n = 2;
  while (LIB.items.some(i => i.id === id)) id = 'it_' + slug(name) + '_' + n++;
  return id;
};
const itemDef = id => LIB.items.find(i => i.id === id);

/* Nimmt Bibliotheksteile aus einer gespeicherten Datei auf (geprüft). */
async function loadLibData(data) {
  if (!data || typeof data !== 'object') return;
  const jobs = [];
  for (const [k, v] of Object.entries(data.tex || {}).slice(0, 400)) if (v) jobs.push(registerTexture(k, v.u, v.name));
  await Promise.all(jobs);
  for (const it of (Array.isArray(data.items) ? data.items : []).slice(0, 300)) addItemDef(it);
  for (const s of (Array.isArray(data.schemes) ? data.schemes : []).slice(0, 60)) {
    const clean = cleanScheme(s);
    if (clean && !LIB.schemes.some(x => x.name === clean.name)) LIB.schemes.push(clean);
  }
}

async function initLib() {
  const base = IMAGES['textures/items/amethyst_shard'];
  if (base) for (const [key, name, color] of SHARDS) {
    const [c, x] = newCanvas(16, 16);
    x.drawImage(base, 0, 0, 16, 16);
    await registerTexture(key, recolor(c, color, 150).toDataURL('image/png'), name + ' (Platzhalter)', { placeholder: true });
  }
  let stored = null;
  try { stored = JSON.parse(localStorage.getItem(LIB_STORE) || 'null'); } catch (err) { stored = null; }
  await loadLibData(stored);
}

/* Alle Items zur Auswahl: eigene Definitionen, importierte Texturen, Vanilla. */
function allItems() {
  return [
    ...LIB.items.map(i => ({ ref: 'def:' + i.id, name: i.name, tex: i.tex, def: i.id, group: 'Eigene Items' })),
    ...Object.entries(LIB.tex).map(([k, v]) => ({ ref: 'tex:' + k, name: v.name, tex: k, group: 'Maces, Scherben & eigene Texturen' })),
    ...DATA.items.map(([k, name]) => ({ ref: 'tex:' + k, name, tex: k, group: 'Vanilla' })),
  ];
}
/* Name, Kurzname oder Verweis → Item. */
function findItem(text) {
  const q = String(text || '').trim();
  if (!q) return null;
  const list = allItems();
  const low = q.toLowerCase(), s = slug(q);
  return list.find(i => i.ref === q) || list.find(i => i.tex === q)
    || list.find(i => i.name.toLowerCase() === low)
    || list.find(i => slug(i.name.replace(/\(Platzhalter\)/, '')) === s)
    || list.find(i => i.tex.split(/[/:]/).pop().toLowerCase() === s) || null;
}
function findSilhouette(text, frame) {
  const q = String(text || '').trim().toLowerCase();
  for (const [key, name] of DATA.silhouettes)
    if (key.toLowerCase() === q || name.toLowerCase() === q || key.split('/').pop().toLowerCase() === slug(q)) return 's:' + key + ':' + (frame || 0);
  const item = findItem(text);
  return item ? 'g:' + item.tex : null;
}
/* Bilder, die schon als Silhouette gezeichnet sind, werden unverändert angeboten. */
const isSilhouetteTexture = k => /silh|siluet|umriss|empty/i.test(k + ' ' + (LIB.tex[k] || {}).name);
/* Verweise der Wechsel-Animation: s:Textur:Bild, g:Textur (Silhouette), i:Textur (Item) */
function parseRef(ref) {
  const m = /^([sgi]):(.+?)(?::(\d+))?$/.exec(ref || '');
  if (!m) return null;
  if (m[1] === 's') return DATA.tex[m[2]] ? { kind: 's', key: m[2], frame: +m[3] || 0 } : null;
  const key = m[3] === undefined ? m[2] : m[2] + ':' + m[3];
  return DATA.tex[key] ? { kind: m[1], key, frame: 0 } : null;
}
function allSilhouetteRefs() {
  const out = [];
  for (const [key, name] of DATA.silhouettes) {
    const frames = DATA.tex[key].frames || 1;
    for (let f = 0; f < frames; f++) out.push({ ref: 's:' + key + ':' + f, name: name + (frames > 1 ? ' ' + (f + 1) : ''), group: 'Original-Silhouetten' });
  }
  for (const [k, v] of Object.entries(LIB.tex)) {
    if (isSilhouetteTexture(k)) out.push({ ref: 's:' + k + ':0', name: v.name + ' (wie gezeichnet)', group: 'Maces, Scherben & eigene' });
    out.push({ ref: 'g:' + k, name: v.name, group: 'Maces, Scherben & eigene' });
  }
  for (const [k, name] of DATA.items) out.push({ ref: 'g:' + k, name, group: 'Aus Items erzeugt' });
  return out;
}

/* ---------------------------------------------------------------- Bild-Import */
function decodeImage(blob) {
  return new Promise((ok, fail) => {
    const url = URL.createObjectURL(blob), im = new Image();
    im.onload = () => { URL.revokeObjectURL(url); ok(im); };
    im.onerror = () => { URL.revokeObjectURL(url); fail(new Error('Bild nicht lesbar')); };
    im.src = url;
  });
}
/* Auf höchstens 64 Pixel bringen; Filmstreifen: erstes Bild; Hintergrund auf Wunsch entfernen. */
function toTexture(im, removeBg) {
  let sw = im.naturalWidth || im.width, sh = im.naturalHeight || im.height;
  if (sh > sw && sh % sw === 0) sh = sw;
  const k = Math.min(1, 64 / Math.max(sw, sh));
  const side = Math.max(1, Math.round(Math.max(sw, sh) * k));
  const w = Math.max(1, Math.round(sw * k)), ht = Math.max(1, Math.round(sh * k));
  const [c, x] = newCanvas(side, side);
  x.drawImage(im, 0, 0, sw, sh, Math.floor((side - w) / 2), Math.floor((side - ht) / 2), w, ht);
  if (removeBg) {
    const d = x.getImageData(0, 0, side, side), p = d.data;
    const at = (i, j) => (j * side + i) * 4;
    const ox = Math.floor((side - w) / 2), oy = Math.floor((side - ht) / 2);
    const c0 = at(ox, oy), ref = [p[c0], p[c0 + 1], p[c0 + 2]];
    const seen = new Uint8Array(side * side);
    const stack = [];
    for (let i = ox; i < ox + w; i++) stack.push([i, oy], [i, oy + ht - 1]);
    for (let j = oy; j < oy + ht; j++) stack.push([ox, j], [ox + w - 1, j]);
    while (stack.length) {
      const [i, j] = stack.pop();
      if (i < 0 || j < 0 || i >= side || j >= side || seen[j * side + i]) continue;
      seen[j * side + i] = 1;
      const q = at(i, j);
      if (p[q + 3] && Math.abs(p[q] - ref[0]) + Math.abs(p[q + 1] - ref[1]) + Math.abs(p[q + 2] - ref[2]) > 60) continue;
      p[q + 3] = 0;
      stack.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]);
    }
    x.putImageData(d, 0, 0);
  }
  return c.toDataURL('image/png');
}
function freeKey(name) {
  let key = 'custom:' + slug(name), n = 2;
  while (LIB.tex[key] && !LIB.tex[key].placeholder) key = 'custom:' + slug(name) + '_' + n++;
  return key;
}
async function importImage(file, removeBg) {
  const im = await decodeImage(file);
  const name = file.name.replace(/\.[^.]+$/, '');
  const key = shardKey(name) || freeKey(name);
  return (await registerTexture(key, toTexture(im, removeBg), name)) ? key : null;
}
function shardKey(text) {
  const t = slug(text);
  if (!/scherbe|shard|sherd/.test(t)) return null;
  if (/wucht|density|dichte/.test(t)) return SHARDS[0][0];
  if (/durchbruch|breach|bresche/.test(t)) return SHARDS[1][0];
  if (/wind/.test(t) && !/pottery/.test(t)) return SHARDS[2][0];
  return null;
}

/* ---------------------------------------------------------------- Zip / mcaddon */
async function readZip(buf) {
  const v = new DataView(buf), n = buf.byteLength;
  let end = -1;
  for (let i = n - 22; i >= 0 && i > n - 66000; i--) if (v.getUint32(i, true) === 0x06054b50) { end = i; break; }
  if (end < 0) throw new Error('Keine Zip-Datei');
  const count = v.getUint16(end + 10, true);
  let p = v.getUint32(end + 16, true);
  const out = [];
  const dec = new TextDecoder();
  for (let i = 0; i < Math.min(count, 6000); i++) {
    if (p + 46 > n || v.getUint32(p, true) !== 0x02014b50) break;
    const method = v.getUint16(p + 10, true), csize = v.getUint32(p + 20, true), usize = v.getUint32(p + 24, true);
    const nl = v.getUint16(p + 28, true), el = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true);
    const off = v.getUint32(p + 42, true);
    const name = dec.decode(new Uint8Array(buf, p + 46, nl)).replace(/\\/g, '/');
    p += 46 + nl + el + cl;
    if (name.endsWith('/') || usize > 8e6 || (method !== 0 && method !== 8)) continue;
    out.push({ name, usize, read: async () => {
      const start = off + 30 + v.getUint16(off + 26, true) + v.getUint16(off + 28, true);
      const raw = new Uint8Array(buf, start, csize);
      if (method === 0) return raw.slice();
      const stream = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      // begrenzt mitlesen, damit falsche Größenangaben nicht den Speicher füllen
      const reader = stream.getReader(), parts = [];
      let size = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > 8e6) { reader.cancel(); throw new Error('Datei im Zip zu groß'); }
        parts.push(value);
      }
      return new Uint8Array(await new Blob(parts).arrayBuffer());
    } });
  }
  return out;
}
/* JSON mit Kommentaren und Schlusskommas (wie in Bedrock-Packs üblich). */
function looseJSON(text) {
  const t = text.replace(/^\uFEFF/, '').replace(/("(?:\\.|[^"\\])*")|\/\*[\s\S]*?\*\/|\/\/.*$/gm, (m, str) => str || '')
    .replace(/,(\s*[}\]])/g, '$1');
  return JSON.parse(t);
}

async function importPack(file) {
  if (file.size > 60e6) throw new Error('Datei zu groß (höchstens 60 MB)');
  const entries = [];
  let budget = 80e6;
  const walk = async (buf, prefix, depth) => {
    for (const e of await readZip(buf)) {
      const name = prefix + e.name;
      if (/\.(zip|mcpack|mcaddon)$/i.test(e.name) && depth < 2) {
        const data = await e.read();
        await walk(data.buffer, name + '/', depth + 1);
      } else if (/\.(png|json|lang)$/i.test(name) && (budget -= e.usize) > 0) entries.push({ ...e, name });
    }
  };
  await walk(await file.arrayBuffer(), '', 0);
  const text = async e => new TextDecoder().decode(await e.read());
  const lang = {}, short = {}, defs = [];
  const langFiles = entries.filter(e => /\.lang$/i.test(e.name)).sort((a, b) => /de_DE/i.test(a.name) - /de_DE/i.test(b.name));
  for (const e of langFiles) for (const line of (await text(e)).split('\n')) {
    const i = line.indexOf('=');
    if (i > 0 && !line.startsWith('#')) lang[line.slice(0, i).trim()] = line.slice(i + 1).split('\t')[0].replace(/#.*$/, '').replace(/§./g, '').trim();
  }
  for (const e of entries.filter(e => /\.json$/i.test(e.name))) {
    try {
      if (/item_texture\.json$/i.test(e.name)) {
        const j = looseJSON(await text(e));
        for (const [k, v] of Object.entries(j.texture_data || {})) {
          let t = v && v.textures;
          if (Array.isArray(t)) t = t[0];
          if (t && typeof t === 'object') t = t.path;
          if (typeof t === 'string') short[k] = t.toLowerCase();
        }
      } else if (/(^|\/)items\/[^]*\.json$/i.test(e.name)) {
        const item = looseJSON(await text(e))['minecraft:item'];
        if (!item) continue;
        const comp = item.components || {};
        let icon = comp['minecraft:icon'];
        if (icon && typeof icon === 'object') icon = icon.texture || (icon.textures && icon.textures.default);
        const dn = comp['minecraft:display_name'];
        defs.push({ id: String(item.description.identifier), icon: String(icon || ''), display: dn && String(dn.value || '') });
      }
    } catch (err) { /* einzelne kaputte Datei überspringen */ }
  }
  const pngs = entries.filter(e => /\.png$/i.test(e.name) && !/pack_icon/i.test(e.name));
  const stem = e => e.name.toLowerCase().replace(/\.png$/, '');
  const referenced = e => Object.values(short).some(p => stem(e).endsWith(p));
  // Aus ganzen Packs nur Item-Bilder, aus einer losen Bildersammlung alles
  const isPack = entries.some(e => /(^|\/)(manifest|item_texture)\.json$/i.test(e.name));
  let wanted = !isPack ? pngs : pngs.filter(e => referenced(e) || /\/items?\//i.test(e.name) || /mace|kolben|keule|scherbe|shard|sherd|silh|siluet/i.test(e.name.split('/').pop()));
  if (!wanted.length) wanted = pngs;
  const done = [];
  for (const e of wanted.slice(0, 200)) {
    try {
      const im = await decodeImage(new Blob([await e.read()], { type: 'image/png' }));
      if (im.width > 512) continue;
      const base = e.name.split('/').pop().replace(/\.png$/i, '');
      const shortName = Object.keys(short).find(k => stem(e).endsWith(short[k]));
      const def = defs.find(d => d.icon && (d.icon === shortName || d.icon === base));
      const id = def ? def.id : base;
      const nameFrom = k => k && lang[k];
      const name = nameFrom(def && def.display) || nameFrom('item.' + id + '.name') || nameFrom('item.' + id)
        || (def && def.display) || base.replace(/[_-]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
      const shard = shardKey(name) || shardKey(base);
      const existing = Object.keys(LIB.tex).find(k => !LIB.tex[k].placeholder && LIB.tex[k].name === name.slice(0, 60));
      const path = /silh|siluet|umriss/i.test(e.name) && !/silh|siluet|umriss/i.test(base) ? base + '_silhouette' : base;
      const key = /silh|siluet|umriss/i.test(path) ? existing || freeKey(path) : shard || existing || freeKey(path);
      if (await registerTexture(key, toTexture(im, false), name)) done.push(key);
    } catch (err) { /* einzelnes Bild überspringen */ }
  }
  saveLib();
  return done;
}
