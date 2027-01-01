/* Wechsel-Animation, Farbschemas, Scripte, Testmodus, eigene Items. */
Object.assign(S, { play: null, playCache: null, rec: null, showIds: false });
const now = () => performance.now();

/* ---------------------------------------------------------------- Farbschemas */
const SCHEME_FIELDS = [
  ['fenster', 'Fenster', '#c6c6c6'], ['slot', 'Slots', '#8b8b8b'], ['knopf', 'Knöpfe', '#c6c6c6'],
  ['anzeige', 'Pfeile & Icons', '#8b8b8b'], ['text', 'Titeltext', '#4c4c4c'], ['silhouette', 'Silhouetten', '#5a575a'],
  ['hintergrund', 'Bühne', '#4a4a50'], ['ui', 'Editor-Flächen', '#2b2b2e'], ['uitext', 'Editor-Schrift', '#eeeeee'], ['akzent', 'Editor-Akzent', '#52a535'],
];
const PRESETS = [
  { name: 'Vanilla' },
  { name: 'Nacht', fenster: '#34363f', slot: '#1f2027', knopf: '#454853', text: '#e8e8f0', silhouette: '#6b6e7c', anzeige: '#9aa0b4', hintergrund: '#17181d' },
  { name: 'Nether', fenster: '#5a2a2a', slot: '#3a1717', knopf: '#7a3a2a', text: '#ffd7a8', silhouette: '#a4553f', anzeige: '#d98a4a', hintergrund: '#220d0d', akzent: '#c2502a' },
  { name: 'Ozean', fenster: '#9cc7d6', slot: '#4f8598', knopf: '#a8d5e0', text: '#0d3442', silhouette: '#2a5566', hintergrund: '#1b4654', akzent: '#1f8aa8' },
  { name: 'Wald', fenster: '#a9b98c', slot: '#657349', knopf: '#b9c79a', text: '#24300f', silhouette: '#3c482a', hintergrund: '#2c3520' },
  { name: 'Ende', fenster: '#d9d6a8', slot: '#4b2f63', knopf: '#c9b7e0', text: '#3d1f57', silhouette: '#9a74bd', hintergrund: '#1c1029', akzent: '#8a4fc0' },
];
function cleanScheme(s) {
  if (!s || typeof s !== 'object') return null;
  const out = { name: String(s.name || 'Eigenes Schema').slice(0, 40) };
  let any = false;
  for (const [k] of SCHEME_FIELDS) if (typeof s[k] === 'string' && /^#[0-9a-f]{6}$/i.test(s[k])) { out[k] = s[k].toLowerCase(); any = true; }
  return any ? out : null;
}
const schemeByName = name => [...LIB.schemes, ...PRESETS].find(s => s.name.toLowerCase() === String(name).trim().toLowerCase());
function applyUiScheme() {
  const s = (S.doc && shownDoc().scheme) || {};
  const set = (v, val) => val ? document.documentElement.style.setProperty(v, val) : document.documentElement.style.removeProperty(v);
  set('--panel', s.ui); set('--text', s.uitext); set('--accent', s.akzent);
  $('#stage').style.background = s.hintergrund || '';
}
function setScheme(doc, scheme) {
  const clean = cleanScheme(scheme);
  if (clean) doc.scheme = clean; else delete doc.scheme;
}

function paletteColors(box) {
  const scheme = S.doc.scheme || {};
  box.append(h('h3', {}, 'Fertige Schemas'), h('div', { className: 'btns' }, [...PRESETS, ...LIB.schemes].map(p =>
    h('button', { className: (scheme.name || 'Vanilla') === p.name ? 'on' : '', onclick: () => edit(() => setScheme(S.doc, p)) }, p.name))));
  box.append(h('h3', {}, 'Alles einzeln'));
  for (const [key, label, dflt] of SCHEME_FIELDS) {
    const change = value => edit(() => {
      const next = { ...(S.doc.scheme || {}), name: 'Eigenes Schema' };
      if (value) next[key] = value; else delete next[key];
      setScheme(S.doc, next);
    });
    box.append(h('div', { className: 'row' }, h('label', {}, label),
      h('input', { type: 'color', name: 'farbe-' + key, value: scheme[key] || dflt, onchange: ev => { ev.target.blur(); change(ev.target.value); } }),
      scheme[key] ? h('button', { title: 'Zurück zum Original', onclick: () => change(null) }, '↺') : h('span', { className: 'note' }, 'Original')));
  }
  const name = h('input', { type: 'text', placeholder: 'Name', value: scheme.name && !PRESETS.some(p => p.name === scheme.name) ? scheme.name : '' });
  box.append(h('h3', {}, 'Als eigenes Schema merken'), h('div', { className: 'row' }, name,
    h('button', { onclick: () => {
      const n = name.value.trim().slice(0, 40);
      if (!S.doc.scheme || !n || PRESETS.some(p => p.name === n)) return toast('Erst Farben ändern und einen eigenen Namen eintragen');
      name.blur();
      edit(() => { S.doc.scheme.name = n; });
      LIB.schemes = LIB.schemes.filter(s => s.name !== n).concat([clone(S.doc.scheme)]);
      saveLib(); buildPalette();
    } }, 'Speichern')));
  for (const s of LIB.schemes)
    box.append(h('div', { className: 'row' }, h('span', { style: 'flex:1' }, s.name),
      h('button', { onclick: () => { LIB.schemes = LIB.schemes.filter(o => o !== s); saveLib(); buildPalette(); } }, '🗑')));
}

/* ---------------------------------------------------------------- Items in Slots */
function setSlotItem(slot, item) {
  if (!item) { delete slot.item; delete slot.def; delete slot.count; return; }
  slot.item = item.tex;
  if (item.def) slot.def = item.def; else delete slot.def;
}
const freeSlots = doc => {
  const all = doc.els.filter(e => e.t === 'slot' && !e.hidden);
  const own = all.filter(e => e.g !== 'inv');
  return own.length ? own : all;
};
function selectAllSlots() {
  S.sel = new Set(freeSlots(S.doc).map(e => e.id));
  refresh(); draw();
  toast(S.sel.size + ' Slots ausgewählt');
}

/* ---------------------------------------------------------------- Wechsel-Animation */
function showRotation(kind) {
  let slots = selected().filter(e => e.t === 'slot');
  const allOfThem = !slots.length;
  if (allOfThem) slots = freeSlots(S.doc);
  if (!slots.length) return toast('Dieses Fenster hat keine Slots');
  const ids = slots.map(e => e.id);
  const options = kind === 'sil' ? allSilhouetteRefs() : allItems().map(i => ({ ref: 'i:' + i.tex, name: i.name, group: i.group }))
    .filter((o, i, list) => list.findIndex(p => p.ref === o.ref) === i);
  const chosen = new Set((slots[0].rot || []).filter(r => options.some(o => o.ref === r)));
  const count = h('strong', {});
  const buttons = new Map();
  const update = () => {
    count.textContent = chosen.size + ' wechseln mit';
    for (const [ref, b] of buttons) b.classList.toggle('on', chosen.has(ref));
  };
  const parts = [];
  for (const group of [...new Set(options.map(o => o.group))]) {
    const inGroup = options.filter(o => o.group === group);
    parts.push(h('h3', {}, group), h('div', { className: 'btns' },
      h('button', { onclick: () => { inGroup.forEach(o => chosen.add(o.ref)); update(); } }, 'Gruppe auswählen')),
      h('div', { className: 'tiles' }, inGroup.map(o => {
        const ref = parseRef(o.ref);
        const el = ref.kind === 's' ? mkSlot(18, { sil: ref.key, frame: ref.frame }) : ref.kind === 'g' ? mkSlot(18, { ghost: ref.key }) : mkImage(ref.key, 16, 16);
        const b = tile(o.name, el, () => { chosen.has(o.ref) ? chosen.delete(o.ref) : chosen.add(o.ref); update(); });
        b.classList.add('pick'); b.dataset.ref = o.ref;
        buttons.set(o.ref, b);
        return b;
      })));
  }
  const speed = h('select', { id: 'rotspeed' }, [[500, 'schnell (0,5 s)'], [1000, 'normal (1 s)'], [2000, 'langsam (2 s)']]
    .map(([v, n]) => h('option', { value: v, selected: v === (slots[0].ms || 1000) }, n)));
  const everywhere = h('input', { type: 'checkbox', id: 'rotall', checked: allOfThem });
  openModal(kind === 'sil' ? 'Silhouetten wechseln' : 'Items wechseln',
    h('p', { className: 'note' }, 'Antippen, was mitwechselt. Ziel: ' + (allOfThem ? 'alle ' : '') + ids.length + ' Slot(s).'),
    h('div', { className: 'btns sticky' },
      h('button', { id: 'rotselectall', onclick: () => { options.forEach(o => chosen.add(o.ref)); update(); } }, 'Alle auswählen'),
      h('button', { onclick: () => { chosen.clear(); update(); } }, 'Keine'),
      h('button', { className: 'main', id: 'rotok', onclick: () => {
        const list = options.filter(o => chosen.has(o.ref)).map(o => o.ref);
        const target = everywhere.checked ? freeSlots(S.doc).map(e => e.id) : ids;
        closeModal();
        edit(() => {
          for (const e of S.doc.els) {
            if (!target.includes(e.id)) continue;
            if (list.length) { e.rot = list.slice(); e.ms = +speed.value; if (kind === 'sil') { delete e.item; delete e.def; } else { delete e.sil; delete e.ghost; } }
            else { delete e.rot; delete e.ms; }
          }
        });
      } }, 'Übernehmen')),
    field('Tempo', speed), field('Alle Slots', everywhere), count, ...parts);
  update();
}

/* ---------------------------------------------------------------- Scripte */
const SCRIPT_HELP = [
  'meldung Text', 'titel Neuer Titel', 'text #3 Inhalt', 'farbe #3 #ff0000', 'zeige #5   /   verstecke #5',
  'item #7 Streitkolben 3', 'leer #7', 'ergebnis Smaragd', 'silhouette #7 Diamant', 'wechsel #7 Diamant,Smaragd',
  'fuellstand #9 80', 'textur #4 arrow_active', 'pos #4 x y', 'groesse #4 b h', 'loesche #4', 'schema Nether',
  'neu text x y Inhalt', 'neu slot x y', 'neu flaeche x y b h #333333',
  'Ziele: #3, #3-#8, #1,#4, slots (alle Container-Slots), selbst (der ausgelöste Slot)',
];
function targetsOf(doc, token, self) {
  if (token === 'slots') return freeSlots(doc);
  if (token === 'selbst') return doc.els.filter(e => e.id === self);
  const ids = new Set();
  for (const part of String(token).split(',')) {
    const m = /^#?(\d+)(?:-#?(\d+))?$/.exec(part.trim());
    if (!m) return [];
    const a = +m[1], b = m[2] ? +m[2] : a;
    for (const e of doc.els) if (e.id >= Math.min(a, b) && e.id <= Math.max(a, b)) ids.add(e.id);
  }
  return doc.els.filter(e => ids.has(e.id));
}
const resultSlot = doc => { const s = freeSlots(doc); return s.find(e => e.w >= 22) || s[s.length - 1]; };
function addChecked(doc, raw) {
  const clean = sanitize({ w: doc.w, h: doc.h, els: [{ ...raw, id: 0 }] }).els[0];
  if (!clean) throw new Error('Element nicht möglich');
  if (doc.els.length >= 3000) throw new Error('zu viele Elemente');
  clean.id = 1 + doc.els.reduce((m, e) => Math.max(m, e.id), 0);
  delete clean.role;
  doc.els.push(clean);
  return clean;
}

/* Führt Script-Zeilen auf einem Dokument aus. Fehlerhafte Zeilen werden gemeldet und übersprungen. */
function runScript(doc, lines, ctx = {}) {
  const msgs = ctx.msgs || [], errors = ctx.errors || [];
  for (const raw of lines || []) {
    const line = String(raw).trim();
    if (!line || line.startsWith('//')) continue;
    try {
      const m = /^(\S+)\s*(.*)$/.exec(line);
      const cmd = m[1].toLowerCase().replace('ü', 'ue').replace('ö', 'oe').replace('ä', 'ae').replace('ß', 'ss');
      const rest = m[2];
      const head = /^(\S+)\s*(.*)$/.exec(rest) || ['', '', ''];
      const arg = head[2];
      const need = () => {
        const list = targetsOf(doc, head[1], ctx.self);
        if (!list.length) throw new Error('Ziel ' + (head[1] || 'fehlt') + ' nicht gefunden');
        return list;
      };
      const itemArg = text => {
        const c = /^(.*?)(?:\s+(\d{1,3}))?$/.exec(text.trim());
        const item = findItem(text) || findItem(c[1]);
        if (!item) throw new Error('Item „' + text + '“ unbekannt');
        return [item, findItem(text) ? 0 : +c[2] || 0];
      };
      const color = c => { if (!/^#[0-9a-f]{6}$/i.test(c)) throw new Error('Farbe bitte als #rrggbb'); return c.toLowerCase(); };
      const int = v => { if (!/^-?\d+$/.test(v)) throw new Error('Zahl erwartet: ' + v); return Math.max(-2048, Math.min(2048, +v)); };
      if (cmd === 'meldung') msgs.push(rest.slice(0, 160));
      else if (cmd === 'titel') {
        const t = doc.els.filter(e => e.t === 'text' && e.g !== 'inv').sort((a, b) => a.y - b.y)[0];
        if (!t) throw new Error('kein Titel vorhanden');
        t.text = rest.slice(0, 500);
      } else if (cmd === 'schema') {
        const s = /^(keins?|vanilla)$/i.test(rest) ? {} : schemeByName(rest);
        if (!s) throw new Error('Schema „' + rest + '“ unbekannt');
        setScheme(doc, s);
      } else if (cmd === 'ergebnis') {
        const slot = resultSlot(doc);
        if (!slot) throw new Error('kein Slot');
        const [item, n] = itemArg(rest);
        setSlotItem(slot, item); slot.count = n; delete slot.sil; delete slot.ghost; delete slot.rot;
      } else if (cmd === 'text') for (const e of need()) { if (e.t === 'button') e.label = arg.slice(0, 100); else if (e.t === 'text') e.text = arg.slice(0, 500); else throw new Error('#' + e.id + ' hat keinen Text'); }
      else if (cmd === 'farbe') for (const e of need()) e[e.t === 'button' ? 'labelColor' : e.t === 'image' || e.t === 'slot' ? 'tint' : 'color'] = color(arg.trim());
      else if (cmd === 'zeige') for (const e of need()) delete e.hidden;
      else if (cmd === 'verstecke') for (const e of need()) e.hidden = true;
      else if (cmd === 'item') {
        const [item, n] = itemArg(arg);
        for (const e of need()) if (e.t === 'slot') { setSlotItem(e, item); e.count = n; delete e.rot; }
      } else if (cmd === 'leer') for (const e of need()) setSlotItem(e, null);
      else if (cmd === 'silhouette') {
        const none = /^(keine?|-)?$/i.test(arg.trim());
        const ref = none ? null : findSilhouette(arg.trim());
        if (!none && !ref) throw new Error('Silhouette „' + arg + '“ unbekannt');
        const p = ref && parseRef(ref);
        for (const e of need()) if (e.t === 'slot') { delete e.sil; delete e.ghost; delete e.frame; delete e.rot; if (p) { if (p.kind === 's') { e.sil = p.key; e.frame = p.frame; } else e.ghost = p.key; } }
      } else if (cmd === 'wechsel') {
        const refs = /^alle$/i.test(arg.trim()) ? allSilhouetteRefs().map(o => o.ref)
          : arg.split(',').map(s => s.trim()).filter(Boolean).map(s => parseRef(s) ? s : findSilhouette(s));
        if (refs.some(r => !r)) throw new Error('Unbekanntes in der Liste: ' + arg);
        for (const e of need()) if (e.t === 'slot') { if (refs.length) { e.rot = refs.slice(0, 200); e.ms = e.ms || 1000; } else delete e.rot; }
      } else if (cmd === 'fuellstand') {
        const v = Math.max(0, Math.min(100, int(arg.trim().replace('%', '')))) / 100;
        for (const e of need()) { if (!e.clip) e.clip = 'left'; e.value = v; }
      } else if (cmd === 'textur') {
        const key = [arg.trim(), 'textures/ui/' + arg.trim(), 'textures/items/' + arg.trim()].find(k => DATA.tex[k]) || (findItem(arg) || {}).tex;
        if (!key) throw new Error('Textur „' + arg + '“ unbekannt');
        for (const e of need()) if (e.t === 'image' || e.t === 'slot' || e.t === 'button') { e.tex = key; delete e.frame; }
      } else if (cmd === 'pos') { const [x, y] = arg.split(/\s+/); for (const e of need()) { e.x = int(x); e.y = int(y); } }
      else if (cmd === 'groesse') { const [w, ht] = arg.split(/\s+/); for (const e of need()) if (e.t !== 'text') { e.w = Math.max(1, Math.min(1024, int(w))); e.h = Math.max(1, Math.min(1024, int(ht))); } }
      else if (cmd === 'loesche') { const ids = new Set(need().filter(e => e.role !== 'window').map(e => e.id)); doc.els = doc.els.filter(e => !ids.has(e.id)); }
      else if (cmd === 'neu') {
        if (rest.startsWith('{')) addChecked(doc, JSON.parse(rest));
        else {
          const p = rest.split(/\s+/), kind = p[0].toLowerCase();
          if (kind === 'text') addChecked(doc, mkText(p.slice(3).join(' '), { x: int(p[1]), y: int(p[2]) }));
          else if (kind === 'slot') addChecked(doc, mkSlot(18, { x: int(p[1]), y: int(p[2]) }));
          else if (kind === 'flaeche' || kind === 'fläche') addChecked(doc, { t: 'rect', x: int(p[1]), y: int(p[2]), w: int(p[3]), h: int(p[4]), color: color(p[5] || '#000000') });
          else throw new Error('neu: text, slot oder flaeche');
        }
      } else throw new Error('Befehl „' + m[1] + '“ unbekannt');
    } catch (err) { errors.push(line.slice(0, 60) + ' → ' + err.message); }
  }
  return { msgs, errors };
}

/* Unterschied zweier Stände als Script-Zeilen (für die Aufnahme). */
function diffScript(before, after) {
  const lines = [];
  const old = new Map(before.els.map(e => [e.id, e]));
  const ids = new Set(after.els.map(e => e.id));
  for (const e of before.els) if (!ids.has(e.id)) lines.push('loesche #' + e.id);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const itemName = e => e.def ? itemDef(e.def).name : e.item;
  for (const e of after.els) {
    const o = old.get(e.id), t = '#' + e.id;
    if (!o) { const c = clone(e); delete c.id; delete c.grp; lines.push('neu ' + JSON.stringify(c)); continue; }
    if (e.x !== o.x || e.y !== o.y) lines.push('pos ' + t + ' ' + e.x + ' ' + e.y);
    if (e.w !== o.w || e.h !== o.h) lines.push('groesse ' + t + ' ' + e.w + ' ' + e.h);
    if (e.text !== o.text) lines.push('text ' + t + ' ' + String(e.text).replace(/\n/g, ' '));
    if (e.label !== o.label) lines.push('text ' + t + ' ' + (e.label || ''));
    for (const k of ['color', 'labelColor', 'tint']) if (e[k] !== o[k]) lines.push('farbe ' + t + ' ' + (e[k] || (k === 'tint' ? '#ffffff' : '#4c4c4c')));
    if (!!e.hidden !== !!o.hidden) lines.push((e.hidden ? 'verstecke ' : 'zeige ') + t);
    if (e.tex !== o.tex) lines.push('textur ' + t + ' ' + e.tex);
    if (e.item !== o.item || e.def !== o.def || e.count !== o.count) lines.push(e.item ? 'item ' + t + ' ' + itemName(e) + (e.count ? ' ' + e.count : '') : 'leer ' + t);
    if (e.sil !== o.sil || e.ghost !== o.ghost) lines.push('silhouette ' + t + ' ' + (e.sil || e.ghost || 'keine'));
    if (!same(e.rot, o.rot)) lines.push('wechsel ' + t + ' ' + (e.rot || []).join(','));
    if (e.value !== o.value) lines.push('fuellstand ' + t + ' ' + Math.round((e.value || 0) * 100));
  }
  if (!same(before.scheme, after.scheme)) {
    const s = after.scheme;
    if (s && !PRESETS.some(p => p.name === s.name)) {
      let name = s.name, n = 2;
      while (name === 'Eigenes Schema' || (schemeByName(name) && !same(schemeByName(name), s))) name = 'Regel-Schema ' + n++;
      if (!schemeByName(name)) { LIB.schemes.push({ ...s, name }); saveLib(); }
      lines.push('schema ' + name);
    } else lines.push('schema ' + (s ? s.name : 'Vanilla'));
  }
  return lines;
}

/* ---------------------------------------------------------------- Regeln */
const itemLabel = ref => ref === '*' ? 'irgendein Item' : ((findItem(ref) || {}).name || '(fehlendes Item)');
function addRule(slot, item, script = []) {
  (S.doc.rules = S.doc.rules || []).push({ slot, item, script });
}
function paletteScripts(box) {
  box.append(h('p', { className: 'note' }, 'Regel: Wird ein Item in einen Slot gelegt, laufen die Befehle. Ausprobieren mit „▶ Testen“.'));
  box.append(field('Nummern', h('input', { type: 'checkbox', id: 'showids', checked: S.showIds, onchange: ev => { S.showIds = ev.target.checked; draw(); } })));
  const pick = selected().find(e => e.t === 'slot');
  const slotSel = h('select', { id: 'ruleslot' }, h('option', { value: 0 }, 'jeder Slot'),
    freeSlots(S.doc).concat(pick && pick.g === 'inv' ? [pick] : []).map(e => h('option', { value: e.id, selected: pick && pick.id === e.id }, 'Slot #' + e.id)));
  const itemSel = h('select', { id: 'ruleitem' }, h('option', { value: '*' }, 'irgendein Item'), allItems().map(i => h('option', { value: i.ref }, i.name)));
  box.append(field('Slot', slotSel), field('Item', itemSel),
    h('div', { className: 'btns' }, h('button', { className: 'main', id: 'addrule', onclick: () => { document.activeElement.blur(); edit(() => addRule(+slotSel.value, itemSel.value)); } }, '＋ Neue Regel')));
  (S.doc.rules || []).forEach((r, i) => {
    const errors = runScript(clone(S.doc), r.script, { self: r.slot || (freeSlots(S.doc)[0] || {}).id }).errors;
    const area = h('textarea', { rows: Math.min(8, Math.max(3, r.script.length + 1)), value: r.script.join('\n'), className: 'script', spellcheck: false,
      placeholder: 'z. B.\nmeldung Es summt!\nergebnis Smaragd',
      onchange: ev => { const v = ev.target.value.split('\n').slice(0, 80); ev.target.blur(); edit(() => { S.doc.rules[i].script = v.filter(l => l.trim()); }); } });
    box.append(h('div', { className: 'rule' }, h('strong', {}, 'Wenn ' + itemLabel(r.item) + ' in ' + (r.slot ? 'Slot #' + r.slot : 'irgendeinem Slot')), area,
      errors.length ? h('p', { className: 'note err' }, errors.join(' · ')) : null,
      h('div', { className: 'btns' }, h('button', { onclick: () => startRecord(i) }, '● Aufnehmen'),
        h('button', { onclick: () => edit(() => { S.doc.rules.splice(i, 1); if (!S.doc.rules.length) delete S.doc.rules; }) }, '🗑 Löschen'))));
  });
  box.append(h('details', {}, h('summary', {}, 'Befehle'), h('pre', { className: 'note' }, SCRIPT_HELP.join('\n'))));
}
function startRecord(i) {
  leavePlay();
  S.rec = { i, before: JSON.stringify(S.doc), undo: S.undo.length };
  $('#rectext').textContent = 'Aufnahme: ändere den Container so, wie er dann aussehen soll.';
  $('#recbar').hidden = false;
  S.sel.clear(); closeSheets(); refresh(); draw();
}
function finishRecord(ok) {
  if (!S.rec) return;
  const { i, before, undo } = S.rec;
  S.rec = null; $('#recbar').hidden = true;
  const after = clone(S.doc), base = JSON.parse(before);
  const lines = ok ? diffScript(base, after) : [];
  setDoc(base);
  S.undo.length = Math.min(S.undo.length, undo);
  if (lines.length && S.doc.rules && S.doc.rules[i]) {
    remember(before);
    S.doc.rules[i].script.push(...lines);
    toast(lines.length + ' Befehl(e) aufgenommen');
  } else if (ok) toast('Nichts geändert');
  changed(); refresh();
}
$('#recok').addEventListener('click', () => finishRecord(true));
$('#recno').addEventListener('click', () => finishRecord(false));

/* ---------------------------------------------------------------- Testmodus */
function playResult() {
  if (S.playCache) return S.playCache;
  const d = clone(S.doc), ctx = { msgs: [], errors: [] };
  for (const [id, item] of S.play.slots) {
    const e = d.els.find(x => x.id === id);
    if (!e) continue;
    setSlotItem(e, item); delete e.sil; delete e.ghost; delete e.rot; delete e.frame; delete e.count;
  }
  for (const [id, item] of S.play.slots) {
    const def = item.def && itemDef(item.def);
    if (def) runScript(d, def.script, { ...ctx, self: id });
    for (const r of d.rules || []) {
      const wanted = r.item === '*' ? null : findItem(r.item);
      if ((!r.slot || r.slot === id) && (r.item === '*' || (wanted && wanted.tex === item.tex && wanted.def === item.def))) runScript(d, r.script, { ...ctx, self: id });
    }
  }
  return (S.playCache = { doc: d, ...ctx });
}
function shownDoc() { return S.play ? playResult().doc : S.doc; }
function playChanged() { S.playCache = null; S.cache = null; applyUiScheme(); draw(); }

function togglePlay() {
  if (S.play) return leavePlay();
  finishRecord(false);
  S.play = { slots: new Map(), held: null, tip: null };
  S.sel.clear();
  $('#playbtn').classList.add('on'); $('#playbtn').textContent = '■ Beenden';
  $('#stage').classList.add('playing');
  buildTray(); closeSheets(); refresh(); playChanged();
}
function leavePlay() {
  if (S.rec) { S.rec = null; $('#recbar').hidden = true; }
  if (!S.play) return;
  S.play = null;
  $('#playbtn').classList.remove('on'); $('#playbtn').textContent = '▶ Testen';
  $('#tray').hidden = true;
  $('#stage').classList.remove('playing');
  playChanged();
}
function buildTray() {
  const tray = $('#tray');
  tray.textContent = '';
  const choose = (button, held) => {
    S.play.held = held;
    for (const b of tray.children) b.classList.toggle('on', b === button);
  };
  const hand = h('button', { className: 'on', title: 'Nur ansehen', onclick: () => choose(hand, null) }, '✋');
  const empty = h('button', { title: 'Slot leeren', onclick: () => choose(empty, 'leer') }, '✕ Leeren');
  tray.append(hand, empty, ...allItems().map(i => {
    const b = tile(i.name, mkImage(i.tex, 16, 16), () => choose(b, i));
    b.dataset.ref = i.ref;
    return b;
  }));
  tray.hidden = false;
}
/* Legt ein Item in einen Slot (oder leert ihn) und zeigt die Wirkung. */
function placeItem(id, item) {
  if (!S.play) togglePlay();
  S.play.slots.delete(id);
  if (item) S.play.slots.set(id, item);
  S.play.tip = item ? id : null;
  playChanged();
  const res = playResult();
  if (res.errors.length) toast(res.errors[0]);
}
function playTap(u) {
  const doc = shownDoc();
  const slot = [...doc.els].reverse().find(e => e.t === 'slot' && !e.hidden && u.x >= e.x && u.x < e.x + e.w && u.y >= e.y && u.y < e.y + e.h);
  if (!slot) { S.play.tip = null; return draw(); }
  if (S.play.held === 'leer') placeItem(slot.id, null);
  else if (S.play.held) placeItem(slot.id, S.play.held);
  else { S.play.tip = S.play.tip === slot.id ? null : slot.id; draw(); }
}

/* Minecraft-artiger Hinweistext zum Item im angetippten Slot. */
function tooltipCanvas(slot) {
  const def = slot.def && itemDef(slot.def);
  const name = def ? def.name : (allItems().find(i => i.tex === slot.item) || {}).name || '';
  const lines = [[name.replace(' (Platzhalter)', ''), def && def.ench.length ? '#55ffff' : '#ffffff']];
  if (def) {
    for (const e of def.ench) lines.push([enchantName(e.id) + ' ' + roman(e.lvl), '#aaaaaa']);
    for (const l of def.lore.split('\n')) if (l) lines.push([l, '#c77dff']);
  }
  const w = Math.max(...lines.map(l => textWidth(l[0]))) + 8, ht = lines.length * 10 + 6;
  const [c, x] = newCanvas(w, ht);
  x.fillStyle = 'rgba(16,0,16,.94)'; x.fillRect(0, 0, w, ht);
  x.fillStyle = '#28007f'; x.fillRect(1, 1, w - 2, 1); x.fillRect(1, ht - 2, w - 2, 1); x.fillRect(1, 1, 1, ht - 2); x.fillRect(w - 2, 1, 1, ht - 2);
  lines.forEach(([t, color], i) => drawText(x, t, 4, 4 + i * 10, color, true));
  return c;
}
function paintOverlay(k, d) {
  if (S.showIds && !S.play) {
    vctx.font = (11 * d) + 'px sans-serif'; vctx.textBaseline = 'top';
    for (const e of S.doc.els) {
      if (e.hidden || e.role === 'window') continue;
      const s = String(e.id), x = V.ox + e.x * k, y = V.oy + e.y * k;
      vctx.fillStyle = '#000'; vctx.fillRect(x, y, vctx.measureText(s).width + 4 * d, 13 * d);
      vctx.fillStyle = '#ff0'; vctx.fillText(s, x + 2 * d, y + d);
    }
  }
  if (!S.play) return;
  const res = playResult();
  const slot = res.doc.els.find(e => e.id === S.play.tip);
  if (slot && slot.item) {
    const c = tooltipCanvas(slot), z = Math.max(1, Math.min(k, Math.floor(view.width / c.width) || 1));
    let x = V.ox + (slot.x + slot.w) * k, y = V.oy + slot.y * k - 4 * z;
    x = Math.max(0, Math.min(x, view.width - c.width * z));
    y = Math.max(0, Math.min(y, view.height - c.height * z));
    vctx.drawImage(c, x, y, c.width * z, c.height * z);
  }
  requestAnimationFrame(() => { if (S.play) $('#info').textContent = res.msgs.length ? '💬 ' + res.msgs.join(' · ') : 'Testmodus: Item unten wählen, dann Slot antippen.'; });
}

/* ---------------------------------------------------------------- Eigene Items & Texturen */
function showItemEditor(existing) {
  const draft = existing ? clone(existing) : { id: '', name: '', tex: 'textures/items/mace', lore: '', ench: [], script: [] };
  const name = h('input', { type: 'text', id: 'itemname', value: draft.name, placeholder: 'Name des Items', maxLength: 60 });
  const lore = h('textarea', { rows: 2, value: draft.lore, placeholder: 'Beschreibung (optional)', style: 'width:100%' });
  const script = h('textarea', { rows: 4, id: 'itemscript', className: 'script', value: draft.script.join('\n'), spellcheck: false, style: 'width:100%',
    placeholder: 'Läuft, wenn das Item in einen Slot gelegt wird, z. B.\nmeldung Wumms!\nfarbe selbst #ff8800\nergebnis Smaragd' });
  const preview = h('span', {});
  const textures = h('div', { className: 'tiles', hidden: true }, [...Object.keys(LIB.tex), ...DATA.items.map(i => i[0])].map(k =>
    tile(k.split(/[/:]/).pop(), mkImage(k, 16, 16), () => { draft.tex = k; textures.hidden = true; showTex(); })));
  const showTex = () => { preview.textContent = ''; preview.append(thumb(mkImage(draft.tex, 16, 16))); };
  const enchBox = h('div', {});
  const showEnch = () => {
    enchBox.textContent = '';
    draft.ench.forEach((e, i) => {
      const known = ENCHANTS.some(x => x[0] === e.id);
      enchBox.append(h('div', { className: 'row' },
        known ? h('select', { onchange: ev => { e.id = ev.target.value; } }, ENCHANTS.map(([v, n]) => h('option', { value: v, selected: v === e.id }, n)))
          : h('input', { type: 'text', value: e.id, placeholder: 'Eigene Verzauberung', oninput: ev => { e.id = ev.target.value; } }),
        h('input', { type: 'number', min: 1, max: 255, value: e.lvl, style: 'max-width:74px', inputMode: 'numeric', onchange: ev => { e.lvl = +ev.target.value; } }),
        h('button', { onclick: () => { draft.ench.splice(i, 1); showEnch(); } }, '✕')));
    });
    enchBox.append(h('div', { className: 'btns' },
      h('button', { id: 'addench', onclick: () => { draft.ench.push({ id: 'density', lvl: 1 }); showEnch(); } }, '＋ Verzauberung'),
      h('button', { onclick: () => { draft.ench.push({ id: '', lvl: 1 }); showEnch(); } }, '＋ Eigene')));
  };
  openModal(existing ? 'Item bearbeiten' : 'Eigenes Item', field('Name', name),
    h('div', { className: 'row' }, h('label', {}, 'Textur'), preview, h('button', { onclick: () => { textures.hidden = !textures.hidden; } }, 'Ändern')), textures,
    h('h3', {}, 'Verzauberungen'), enchBox, h('h3', {}, 'Beschreibung'), lore,
    h('h3', {}, 'Simuliertes Script'), script,
    h('details', {}, h('summary', {}, 'Befehle'), h('pre', { className: 'note' }, SCRIPT_HELP.join('\n'))),
    h('div', { className: 'btns' }, h('button', { className: 'main', id: 'itemok', onclick: () => {
      if (!name.value.trim()) return toast('Bitte einen Namen eintragen');
      draft.name = name.value.trim(); draft.lore = lore.value;
      draft.script = script.value.split('\n').filter(l => l.trim());
      draft.ench = draft.ench.filter(e => String(e.id).trim());
      if (!draft.id) draft.id = newItemId(draft.name);
      if (!addItemDef(draft)) return toast('Item konnte nicht gespeichert werden');
      saveLib(); closeModal(); changed(); refresh(); buildPalette(); if (S.play) buildTray();
    } }, 'Speichern')));
  showTex(); showEnch();
}

let removeBg = false;
function paletteMine(box) {
  box.append(h('div', { className: 'btns' }, h('button', { className: 'main', id: 'newitem', onclick: () => showItemEditor(null) }, '＋ Eigenes Item')));
  for (const it of LIB.items)
    box.append(h('div', { className: 'row' },
      h('button', { style: 'flex:1;display:flex;gap:6px;align-items:center;overflow:hidden', title: 'In Slot legen', onclick: () => applyToSlots(s => setSlotItem(s, { tex: it.tex, def: it.id })) }, thumb(mkImage(it.tex, 16, 16)), it.name),
      h('button', { title: 'Bearbeiten', onclick: () => showItemEditor(it) }, '✎'),
      h('button', { title: 'Löschen', onclick: () => {
        LIB.items = LIB.items.filter(o => o !== it); saveLib();
        for (const e of S.doc.els) if (e.def === it.id) delete e.def;
        changed(); refresh(); buildPalette();
      } }, '🗑')));
  box.append(h('h3', {}, 'Texturen & Silhouetten'),
    h('div', { className: 'btns' }, h('button', { onclick: () => $('#texfile').click() }, 'Bild(er) hochladen'),
      h('button', { onclick: () => $('#packfile').click() }, 'Asset-Zip / .mcaddon laden')),
    field('Hintergrund weg', h('input', { type: 'checkbox', id: 'removebg', checked: removeBg, onchange: ev => { removeBg = ev.target.checked; } })),
    h('p', { className: 'note' }, 'Aus jedem Bild entsteht ein Item und eine Silhouette. Alles bleibt nur in diesem Browser.'));
  for (const [key, v] of Object.entries(LIB.tex))
    box.append(h('div', { className: 'row texrow' }, thumb(mkImage(key, 16, 16)), thumb(mkSlot(18, { ghost: key })),
      h('span', { style: 'flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis' }, v.name),
      h('button', { title: 'Als Item in Slot', onclick: () => applyToSlots(s => setSlotItem(s, { tex: key })) }, 'Item'),
      h('button', { title: 'Als Silhouette in Slot', onclick: () => applyToSlots(s => { s.ghost = key; delete s.sil; delete s.frame; delete s.rot; }) }, 'Silh.'),
      v.placeholder ? null : h('button', { title: 'Textur löschen', onclick: () => {
        removeTexture(key);
        for (const e of S.doc.els) for (const k of ['item', 'ghost', 'icon']) if (e[k] === key) delete e[k];
        for (const e of S.doc.els) if (e.rot) e.rot = e.rot.filter(parseRef);
        S.doc.els = S.doc.els.filter(e => e.tex !== key);
        LIB.items = LIB.items.filter(i => i.tex !== key); saveLib();
        changed(); refresh(); buildPalette();
      } }, '🗑')));
}
$('#texfile').addEventListener('change', async ev => {
  const files = [...ev.target.files];
  ev.target.value = '';
  let n = 0;
  for (const f of files.slice(0, 100)) {
    try { if (f.size < 8e6 && await importImage(f, removeBg)) n++; } catch (err) { toast(f.name + ': ' + err.message); }
  }
  saveLib(); changed(); buildPalette(); refresh(); if (S.play) buildTray();
  if (n) toast(n + ' Textur(en) übernommen');
});
$('#packfile').addEventListener('change', async ev => {
  const f = ev.target.files[0];
  ev.target.value = '';
  if (!f) return;
  toast('Lese ' + f.name + ' …');
  try {
    const done = await importPack(f);
    changed(); buildPalette(); refresh(); if (S.play) buildTray();
    toast(done.length ? done.length + ' Texturen importiert' : 'Keine passenden Bilder gefunden');
  } catch (err) { toast('Import fehlgeschlagen: ' + err.message); }
});

function usedLib(doc) {
  const tex = {};
  for (const [k, v] of Object.entries(LIB.tex)) if (!v.placeholder) tex[k] = { u: v.u, name: v.name };
  if (!Object.keys(tex).length && !LIB.items.length && !LIB.schemes.length) return null;
  return { tex, items: LIB.items, schemes: LIB.schemes };
}

/* ---------------------------------------------------------------- Takt der Animationen */
let lastSignature = '';
function tick() {
  if (document.hidden || !S.doc) return;
  const t = now();
  const parts = [];
  for (const e of shownDoc().els) {
    if (e.hidden || e.t !== 'slot') continue;
    if (e.rot && e.rot.length > 1) parts.push(Math.floor(t / (e.ms || 1000)) % e.rot.length);
    const def = e.def && itemDef(e.def);
    if (def && def.ench.length) parts.push('g' + Math.floor(t / 100) % 32);
  }
  const signature = parts.join();
  if (signature && signature !== lastSignature) { S.cache = null; draw(); }
  lastSignature = signature;
}
function startFeatures() {
  applyUiScheme();
  setInterval(tick, 100);
}
