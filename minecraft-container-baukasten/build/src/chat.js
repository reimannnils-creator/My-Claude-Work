/* Sprach- und Textchat mit der Claude-API. Claude ändert den Container über ein Werkzeug
   mit strukturierten Aktionen. Der API-Key steht nur im localStorage dieses Browsers. */
const API_URL = 'https://api.anthropic.com/v1/messages';
const CHAT_STORE = 'mc-bk-claude';
const MODELS = [
  ['claude-opus-5-6', 'Claude Opus 5.6 (beste Qualität)'],
  ['claude-sonnet-5-6', 'Claude Sonnet 5.6 (schneller, günstiger)'],
  ['claude-haiku-5-5', 'Claude Haiku 5.5 (am schnellsten)'],
];
const CHAT = { key: '', model: MODELS[0][0], speak: true, history: [], busy: false, queue: [], abort: null };
try {
  const saved = JSON.parse(localStorage.getItem(CHAT_STORE) || '{}');
  if (typeof saved.key === 'string') CHAT.key = saved.key;
  if (MODELS.some(m => m[0] === saved.model)) CHAT.model = saved.model;
  if (saved.speak === false) CHAT.speak = false;
} catch (err) { /* ohne Speicher gilt der Key nur bis zum Schließen */ }
function saveChat() {
  try { localStorage.setItem(CHAT_STORE, JSON.stringify({ key: CHAT.key, model: CHAT.model, speak: CHAT.speak })); }
  catch (err) { toast('Speicher gesperrt: Key gilt nur bis zum Schließen'); }
}

/* ---------------------------------------------------------------- Werkzeug und Anweisung */
const str = { type: 'string' }, int = { type: 'integer' };
const TOOL = {
  name: 'container_aktionen',
  description: 'Ändert das offene Container-Fenster. Alle Aktionen eines Wunsches in einem Aufruf bündeln; sie werden der Reihe nach ausgeführt und sind gemeinsam rückgängig machbar.',
  eager_input_streaming: true,
  input_schema: {
    type: 'object',
    properties: {
      antwort: { type: 'string', description: 'Ein kurzer deutscher Satz für Nils, wird vorgelesen.' },
      aktionen: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            art: { type: 'string', enum: ['vorlage', 'leeres_fenster', 'fenster', 'neu', 'slot_gitter', 'aendern', 'loeschen', 'item', 'silhouette', 'wechsel', 'farbschema', 'eigenes_item', 'regel', 'regel_loeschen', 'script', 'testen', 'einlegen', 'rueckgaengig'] },
            ziel: { type: 'string', description: 'Element-Nummern: "#3", "#3-#8", "#1,#4" oder "slots" (alle Container-Slots)' },
            typ: { type: 'string', enum: ['slot', 'grosser_slot', 'text', 'knopf', 'flaeche', 'bild', 'pfeil', 'flamme', 'inventar'] },
            x: int, y: int, w: int, h: int, spalten: int, zeilen: int,
            text: str, farbe: { type: 'string', description: '#rrggbb' }, textur: str,
            item: { type: 'string', description: 'Item-Name; leer lassen zum Entfernen' },
            anzahl: int, silhouette: { type: 'string', description: 'Silhouetten- oder Item-Name; "keine" entfernt' },
            liste: { type: 'array', items: str, description: 'wechsel: Namen, oder ["alle"]' },
            als: { type: 'string', enum: ['silhouette', 'item'] },
            ms: int, versteckt: { type: 'boolean' }, wert: { type: 'integer', description: 'Füllstand 0-100' },
            name: str, vorlage: str, inventar: { type: 'boolean' },
            farben: { type: 'object', properties: Object.fromEntries(SCHEME_FIELDS.map(([k, n]) => [k, { type: 'string', description: n + ', #rrggbb' }])) },
            speichern: { type: 'boolean' },
            verzauberungen: { type: 'array', items: { type: 'object', properties: { id: str, stufe: int }, required: ['id', 'stufe'] } },
            beschreibung: str,
            script: { type: 'array', items: str, description: 'Script-Zeilen' },
            slot: { type: 'integer', description: 'Regel: Slot-Nummer, 0 = jeder Slot' },
            index: int, an: { type: 'boolean' },
          },
          required: ['art'],
        },
      },
    },
    required: ['antwort', 'aktionen'],
  },
};
function systemPrompt() {
  return `Du bist die Sprachsteuerung eines Baukastens für Minecraft-Bedrock-Container-Fenster. Nils spricht oder tippt auf Deutsch, oft frei und mit Erkennungsfehlern. Setze sofort um, was gemeint ist, mit dem Werkzeug container_aktionen; triff bei Unklarheiten eine sinnvolle Annahme und nenne sie in "antwort". Nur bei reinen Fragen antwortest du ohne Werkzeug, kurz.

Koordinaten sind UI-Pixel ab der linken oberen Fensterecke, ein Slot ist 18×18, Slot-Raster 18 Pixel. Element-Nummern stehen im Stand. Slot-Zählungen ("der dritte Slot") meinen Container-Slots zeilenweise von links oben, nicht das Spielerinventar.

Aktionen:
- vorlage{vorlage}, leeres_fenster{inventar}, fenster{name,w,h}
- neu{typ,x,y,w,h,text,item,silhouette,farbe,textur}; slot_gitter{x,y,spalten,zeilen}
- aendern{ziel,x,y,w,h,text,farbe,textur,versteckt,wert,anzahl}; loeschen{ziel}
- item{ziel,item,anzahl}; silhouette{ziel,silhouette}; wechsel{ziel,liste,als,ms}
- farbschema{name} für ein vorhandenes, oder farbschema{farben,name,speichern}
- eigenes_item{name,textur,verzauberungen,beschreibung,script}: anlegen oder ändern; textur ist ein Item-Name
- regel{slot,item,script}: läuft, wenn das Item ("*" = irgendeins) in den Slot gelegt wird; regel_loeschen{index}
- script{script}: Befehle sofort ausführen
- testen{an}; einlegen{ziel,item}: im Testmodus ein Item einlegen; rueckgaengig

Script-Befehle (eine Zeile je Befehl):
${SCRIPT_HELP.join('\n')}

Verzauberungs-ids: ${ENCHANTS.map(e => e[0] + '=' + e[1]).join(', ')}. Andere ids sind als eigene Verzauberung erlaubt.
Vorlagen: ${DATA.templates.map(t => t.id + ' (' + t.name + ')').join(', ')}
Vanilla-Items: ${DATA.items.map(i => i[1]).join(', ')}
Silhouetten: ${DATA.silhouettes.map(s => s[1]).join(', ')}; außerdem jedes Item.
Fertige Farbschemas: ${PRESETS.map(p => p.name).join(', ')}`;
}
function stateText() {
  const d = S.doc, out = [`Fenster "${d.name}" ${d.w}×${d.h}. Testmodus ${S.play ? 'an' : 'aus'}. Farbschema: ${d.scheme ? JSON.stringify(d.scheme) : 'Vanilla'}.`];
  const ranges = ids => ids.sort((a, b) => a - b).reduce((r, id) => { const l = r[r.length - 1]; if (l && l[1] === id - 1) l[1] = id; else r.push([id, id]); return r; }, [])
    .map(([a, b]) => a === b ? '#' + a : '#' + a + '-#' + b).join(',');
  const inv = d.els.filter(e => e.g === 'inv' && e.t === 'slot').map(e => e.id);
  out.push('Elemente (#Nummer Art x,y B×H Angaben):');
  for (const e of d.els.filter(e => !(e.g === 'inv' && e.t === 'slot' && !e.item && !e.rot)).slice(0, 250)) {
    const b = bounds(e);
    const info = [e.role === 'window' ? 'Fensterhintergrund' : '', e.text != null ? JSON.stringify(e.text.slice(0, 60)) : '', e.label ? 'Aufschrift ' + JSON.stringify(e.label) : '',
      e.item ? 'item=' + (e.def ? itemDef(e.def).name : (allItems().find(i => i.tex === e.item) || {}).name) : '', e.count > 1 ? 'x' + e.count : '',
      e.sil || e.ghost ? 'silhouette=' + (e.sil || e.ghost).split(/[/:]/).pop() : '', e.rot ? 'wechsel(' + e.rot.length + ')' : '',
      e.t === 'image' ? e.tex.split('/').pop() : '', e.hidden ? 'versteckt' : ''].filter(Boolean).join(' ');
    out.push(`#${e.id} ${e.t} ${b.x},${b.y} ${b.w}×${b.h} ${info}`);
  }
  if (inv.length) out.push('Spielerinventar-Slots: ' + ranges(inv));
  if (S.sel.size) out.push('Gerade ausgewählt (gemeint bei "das/hier"): ' + ranges([...S.sel]));
  if (d.rules) out.push('Regeln:', ...d.rules.map((r, i) => `${i}: Slot ${r.slot || 'jeder'}, Item ${itemLabel(r.item)}: ${r.script.join(' | ').slice(0, 300)}`));
  if (LIB.items.length) out.push('Eigene Items: ' + LIB.items.map(i => i.name + (i.ench.length ? ' [' + i.ench.map(e => e.id + ' ' + e.lvl).join(', ') + ']' : '')).join('; '));
  const tex = Object.values(LIB.tex).map(v => v.name);
  if (tex.length) out.push('Eigene und importierte Texturen (als Item und Silhouette nutzbar): ' + tex.slice(0, 120).join('; '));
  if (LIB.schemes.length) out.push('Eigene Farbschemas: ' + LIB.schemes.map(s => s.name).join(', '));
  return out.join('\n');
}

/* ---------------------------------------------------------------- Aktionen ausführen */
function applyActions(list) {
  const errors = [];
  const before = JSON.stringify(S.doc);
  let doc = clone(S.doc), refit = false, count = 0;
  const later = [];
  const targets = a => {
    const t = targetsOf(doc, String(a.ziel == null ? '' : a.ziel).replace(/\s+/g, ''), 0);
    if (!t.length) throw new Error('Ziel ' + (a.ziel || 'fehlt') + ' nicht gefunden');
    return t;
  };
  const run = (lines, self) => { errors.push(...runScript(doc, lines, { self, msgs: [] }).errors); };
  const hex = c => { if (!/^#[0-9a-f]{6}$/i.test(c)) throw new Error('Farbe bitte als #rrggbb'); return c.toLowerCase(); };
  const item = name => { const i = findItem(name); if (!i) throw new Error('Item „' + name + '“ unbekannt'); return i; };
  const n = (v, dflt) => num(v, -2048, 2048, dflt);
  const place = (e, a) => {
    if (a.silhouette && e.t === 'slot') run(['silhouette #' + e.id + ' ' + a.silhouette]);
    if (a.item && e.t === 'slot') { setSlotItem(e, item(a.item)); if (a.anzahl) e.count = num(a.anzahl, 0, 999, 0); }
  };
  for (const a of (Array.isArray(list) ? list : []).slice(0, 200)) {
    try {
      if (!a || typeof a !== 'object') throw new Error('leere Aktion');
      switch (a.art) {
        case 'vorlage': {
          const q = slug(a.vorlage || a.name || '');
          const t = DATA.templates.find(t => t.id === a.vorlage) || DATA.templates.find(t => slug(t.name) === q) || DATA.templates.find(t => slug(t.name).includes(q) && q);
          if (!t) throw new Error('Vorlage unbekannt');
          const scheme = doc.scheme; doc = templateDoc(t); if (scheme) doc.scheme = scheme; refit = true; break;
        }
        case 'leeres_fenster': { const scheme = doc.scheme; doc = emptyDoc(!!a.inventar); if (scheme) doc.scheme = scheme; refit = true; break; }
        case 'fenster': {
          if (a.name) doc.name = String(a.name).slice(0, 80);
          if (a.w || a.h) { const keep = S.doc; S.doc = doc; try { setWindowSize(a.w || doc.w, a.h || doc.h); } finally { S.doc = keep; } refit = true; }
          break;
        }
        case 'neu': {
          const x = n(a.x, 8), y = n(a.y, 8), at = extra => ({ x, y, ...extra });
          const size = (w, ht) => ({ w: num(a.w, 1, 1024, w), h: num(a.h, 1, 1024, ht) });
          let made;
          if (a.typ === 'slot' || a.typ === 'grosser_slot') made = addChecked(doc, mkSlot(18, at(size(a.typ === 'slot' ? 18 : 26, a.typ === 'slot' ? 18 : 26))));
          else if (a.typ === 'text') made = addChecked(doc, mkText(String(a.text || 'Text'), at(a.farbe ? { color: hex(a.farbe) } : {})));
          else if (a.typ === 'knopf') made = addChecked(doc, mkButton('button_borderless_light', 60, 18, at({ ...size(60, 18), label: String(a.text || '') })));
          else if (a.typ === 'flaeche') made = addChecked(doc, { t: 'rect', ...at(size(40, 40)), color: a.farbe ? hex(a.farbe) : '#000000' });
          else if (a.typ === 'pfeil' || a.typ === 'flamme') {
            const [empty, full, w, ht, clip] = a.typ === 'pfeil' ? ['arrow_inactive', 'arrow_active', 22, 15, 'left'] : ['flame_empty_image', 'flame_full_image', 13, 13, 'down'];
            addChecked(doc, mkImage(T(empty), w, ht, at()));
            made = addChecked(doc, mkImage(T(full), w, ht, at({ clip, value: num(a.wert, 0, 100, 60) / 100 })));
          } else if (a.typ === 'inventar') { for (const e of inventoryBlock(n(a.x, 0), doc.h)) addChecked(doc, { ...e, g: 'inv' }); }
          else if (a.typ === 'bild') {
            const key = DATA.tex['textures/ui/' + a.textur] ? 'textures/ui/' + a.textur : DATA.tex[a.textur] ? a.textur : item(a.textur).tex;
            const m = DATA.tex[key];
            made = addChecked(doc, mkImage(key, num(a.w, 1, 1024, m.size[0]), num(a.h, 1, 1024, m.size[1]), at()));
          } else throw new Error('typ unbekannt');
          if (made) place(made, a);
          break;
        }
        case 'slot_gitter': {
          const cols = num(a.spalten, 1, 18, 9), rows = num(a.zeilen, 1, 12, 3), x = n(a.x, 7), y = n(a.y, 17);
          for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) place(addChecked(doc, mkSlot(18, { x: x + 18 * i, y: y + 18 * j })), a);
          break;
        }
        case 'aendern': {
          const t = targets(a);
          for (const e of t) {
            if (a.x != null) e.x = n(a.x, e.x);
            if (a.y != null) e.y = n(a.y, e.y);
            if (e.t !== 'text') { if (a.w != null) e.w = num(a.w, 1, 1024, e.w); if (a.h != null) e.h = num(a.h, 1, 1024, e.h); }
            if (a.text != null) { if (e.t === 'button') e.label = String(a.text).slice(0, 100); else if (e.t === 'text') e.text = String(a.text).slice(0, 500); }
            if (a.farbe) e[e.t === 'button' ? 'labelColor' : e.t === 'image' || e.t === 'slot' ? 'tint' : 'color'] = hex(a.farbe);
            if (a.versteckt != null) { if (a.versteckt) e.hidden = true; else delete e.hidden; }
            if (a.wert != null) { e.clip = e.clip || 'left'; e.value = num(a.wert, 0, 100, 0) / 100; }
            if (a.anzahl != null && e.t === 'slot') e.count = num(a.anzahl, 0, 999, 0);
          }
          if (a.textur) run(['textur ' + t.map(e => '#' + e.id).join(',') + ' ' + a.textur]);
          break;
        }
        case 'loeschen': { const ids = new Set(targets(a).filter(e => e.role !== 'window').map(e => e.id)); doc.els = doc.els.filter(e => !ids.has(e.id)); break; }
        case 'item': {
          const found = a.item ? item(a.item) : null;
          for (const e of targets(a)) if (e.t === 'slot') { setSlotItem(e, found); delete e.rot; if (found && a.anzahl != null) e.count = num(a.anzahl, 0, 999, 0); }
          break;
        }
        case 'silhouette': run(['silhouette ' + targets(a).map(e => '#' + e.id).join(',') + ' ' + (a.silhouette || 'keine')]); break;
        case 'wechsel': {
          const t = targets(a).filter(e => e.t === 'slot');
          const names = Array.isArray(a.liste) ? a.liste.map(String) : [];
          let refs = [];
          if (names.length === 1 && /^alle$/i.test(names[0])) refs = a.als === 'item' ? allItems().map(i => 'i:' + i.tex) : allSilhouetteRefs().map(o => o.ref);
          else for (const name of names) {
            if (a.als === 'item') refs.push('i:' + item(name).tex);
            else { const r = findSilhouette(name); if (!r) throw new Error('„' + name + '“ unbekannt'); refs.push(r); }
          }
          for (const e of t) {
            if (!refs.length) { delete e.rot; delete e.ms; continue; }
            e.rot = refs.slice(0, 200); e.ms = num(a.ms, 100, 10000, 1000);
            if (a.als === 'item') { delete e.sil; delete e.ghost; } else { delete e.item; delete e.def; }
          }
          break;
        }
        case 'farbschema': {
          if (a.farben && typeof a.farben === 'object') {
            const next = { ...(doc.scheme || {}), name: String(a.name || 'Eigenes Schema').slice(0, 40) };
            for (const [k] of SCHEME_FIELDS) if (a.farben[k] != null) next[k] = hex(a.farben[k]);
            setScheme(doc, next);
            if (a.speichern && doc.scheme && !PRESETS.some(p => p.name === doc.scheme.name)) {
              LIB.schemes = LIB.schemes.filter(s => s.name !== doc.scheme.name).concat([clone(doc.scheme)]); saveLib();
            }
          } else run(['schema ' + a.name]);
          break;
        }
        case 'eigenes_item': {
          const old = LIB.items.find(i => i.name.toLowerCase() === String(a.name).trim().toLowerCase());
          if (!String(a.name || '').trim()) throw new Error('Name fehlt');
          const ench = Array.isArray(a.verzauberungen) ? a.verzauberungen.map(v => ({ id: v.id, lvl: v.stufe })) : (old ? old.ench : []);
          addItemDef({
            id: old ? old.id : newItemId(a.name), name: String(a.name).trim(),
            tex: a.textur ? item(a.textur).tex : old ? old.tex : 'textures/items/mace',
            lore: a.beschreibung != null ? a.beschreibung : old ? old.lore : '', ench,
            script: Array.isArray(a.script) ? a.script : old ? old.script : [],
          });
          saveLib(); break;
        }
        case 'regel': {
          const ref = !a.item || a.item === '*' ? '*' : item(a.item).ref;
          const script = (Array.isArray(a.script) ? a.script : []).slice(0, 80).map(l => String(l).slice(0, 300));
          (doc.rules = doc.rules || []).push({ slot: num(a.slot, 0, 1e6, 0), item: ref, script });
          errors.push(...runScript(clone(doc), script, { self: a.slot || (freeSlots(doc)[0] || {}).id }).errors);
          break;
        }
        case 'regel_loeschen':
          if (!doc.rules || !doc.rules[a.index]) throw new Error('Regel ' + a.index + ' gibt es nicht');
          doc.rules.splice(a.index, 1); if (!doc.rules.length) delete doc.rules; break;
        case 'script': run(Array.isArray(a.script) ? a.script : []); break;
        case 'testen': case 'einlegen': case 'rueckgaengig': later.push(a); break;
        default: throw new Error('unbekannte Aktion');
      }
      count++;
    } catch (err) { errors.push((a && a.art) + ': ' + err.message); }
  }
  if (JSON.stringify(doc) !== before) {
    const selection = [...S.sel];
    remember(before);
    setDoc(doc);
    for (const id of selection) if (byId(id)) S.sel.add(id);
    changed(); refresh();
    if (refit) fit();
  } else { changed(); refresh(); }
  for (const a of later) {
    try {
      if (a.art === 'rueckgaengig') step(S.undo, S.redo);
      else if (a.art === 'testen') { if (a.an === false) leavePlay(); else if (!S.play) togglePlay(); }
      else {
        const found = a.item ? item(a.item) : null;
        for (const e of targets({ ziel: a.ziel })) if (e.t === 'slot') placeItem(e.id, found);
      }
    } catch (err) { errors.push(a.art + ': ' + err.message); }
  }
  if (S.play) buildTray();
  if (S.tab !== 'build') buildPalette();
  return { count, errors };
}

/* ---------------------------------------------------------------- API-Aufruf (Streaming) */
async function callClaude(messages, signal, onText) {
  const headers = {
    'content-type': 'application/json',
    'x-api-key': CHAT.key,
    'anthropic-version': '2026-10-21',
    'anthropic-dangerous-direct-browser-access': 'true',
  };
  const body = {
    model: CHAT.model, max_tokens: 16000, stream: true, output_config: { effort: 'low' },
    system: [{ type: 'text', text: systemPrompt(), cache_control: { type: 'ephemeral' } }],
    tools: [TOOL], messages,
  };
  if (CHAT.model !== 'claude-haiku-5-5') { // Ausweichmodell bei Ablehnung
    headers['anthropic-beta'] = 'server-side-fallback-2026-07-01';
    body.fallbacks = 'default';
  }
  const res = await fetch(API_URL, { method: 'POST', headers, body: JSON.stringify(body), signal });
  if (!res.ok) {
    let detail = '';
    try { detail = (await res.json()).error.message; } catch (err) { /* keine Fehlerbeschreibung */ }
    const known = { 401: 'Der API-Key wird nicht angenommen.', 429: 'Zu viele Anfragen oder Guthaben aufgebraucht.', 529: 'Die API ist gerade überlastet.' };
    throw new Error((known[res.status] || 'API-Fehler ' + res.status) + (detail ? ' ' + detail.slice(0, 200) : ''));
  }
  const reader = res.body.getReader(), dec = new TextDecoder();
  const out = { content: [], stop_reason: null, stop_details: null };
  const partial = [];
  let buffer = '', finished = false;
  const handle = ev => {
    const block = out.content[ev.index];
    if (ev.type === 'content_block_start') { out.content[ev.index] = { ...ev.content_block }; partial[ev.index] = ''; }
    else if (ev.type === 'content_block_delta' && block) {
      const d = ev.delta;
      if (d.type === 'text_delta') { block.text += d.text; onText(d.text); }
      else if (d.type === 'input_json_delta') partial[ev.index] += d.partial_json;
      else if (d.type === 'thinking_delta') block.thinking += d.thinking;
      else if (d.type === 'signature_delta') block.signature = d.signature;
    } else if (ev.type === 'content_block_stop' && block && block.type === 'tool_use') {
      try { block.input = partial[ev.index] ? JSON.parse(partial[ev.index]) : block.input; }
      catch (err) { block.input = {}; block.broken = true; }
    } else if (ev.type === 'message_delta') { out.stop_reason = ev.delta.stop_reason; out.stop_details = ev.delta.stop_details || null; }
    else if (ev.type === 'message_stop') finished = true;
    else if (ev.type === 'error') throw new Error('API: ' + ((ev.error && ev.error.message) || 'Fehler im Datenstrom'));
  };
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += dec.decode(value, { stream: true });
    const chunks = buffer.split(/\r?\n\r?\n/);
    buffer = chunks.pop();
    for (const chunk of chunks) {
      const data = chunk.split(/\r?\n/).filter(l => l.startsWith('data:')).map(l => l.slice(5).trim()).join('');
      if (data) handle(JSON.parse(data));
    }
  }
  if (!finished) throw new Error('Die Antwort wurde unterbrochen.');
  out.content = out.content.filter(Boolean);
  return out;
}

/* ---------------------------------------------------------------- Gespräch */
function logLine(who, text) {
  const line = h('div', { className: 'msg ' + who }, text);
  const log = $('#chatlog');
  log.append(line);
  while (log.children.length > 60) log.firstChild.remove();
  log.scrollTop = log.scrollHeight;
  return line;
}
const chatState = text => { $('#chatstate').textContent = text; $('#chatform .main').textContent = CHAT.busy ? 'Stopp' : 'Senden'; };

async function ask(text) {
  text = String(text).trim().slice(0, 2000);
  if (!text) return;
  if (!CHAT.key) { logLine('info', 'Bitte zuerst deinen API-Key eintragen (⚙).'); return showChatSettings(); }
  if (CHAT.busy) { CHAT.queue.push(text); logLine('you', text + ' (wartet)'); return; }
  CHAT.busy = true;
  CHAT.abort = new AbortController();
  logLine('you', text);
  chatState('denkt …');
  const recent = CHAT.history.slice(-6).map(t => 'Nils: ' + t.you + '\nDu: ' + t.claude).join('\n');
  const messages = [{ role: 'user', content: (recent ? 'Bisheriges Gespräch:\n' + recent + '\n\n' : '') + 'Aktueller Stand:\n' + stateText() + '\n\nNils sagt: ' + text }];
  let reply = '';
  const line = logLine('claude', '…');
  try {
    for (let round = 0; round < 3; round++) {
      let shown = '';
      const res = await callClaude(messages, CHAT.abort.signal, t => { shown += t; line.textContent = shown; });
      const said = res.content.filter(b => b.type === 'text').map(b => b.text).join(' ').trim();
      if (res.stop_reason === 'refusal') { reply = 'Das wurde abgelehnt' + (res.stop_details && res.stop_details.explanation ? ': ' + res.stop_details.explanation : '.'); break; }
      if (res.stop_reason === 'end_turn') { reply = said || 'Fertig.'; break; }
      if (res.stop_reason !== 'tool_use') { reply = 'Die Antwort wurde abgebrochen (' + res.stop_reason + '). Nichts geändert.'; break; }
      const fallback = res.content.map(b => b.type).lastIndexOf('fallback');
      const calls = res.content.slice(fallback + 1).filter(b => b.type === 'tool_use');
      const errors = [];
      let done = 0;
      const results = calls.map(call => {
        let result;
        if (call.broken || call.name !== TOOL.name || !call.input || !Array.isArray(call.input.aktionen)) result = { count: 0, errors: ['Eingabe war kein gültiger Werkzeugaufruf'] };
        else result = applyActions(call.input.aktionen);
        done += result.count; errors.push(...result.errors);
        return { type: 'tool_result', tool_use_id: call.id, is_error: result.errors.length > 0,
          content: `Ausgeführt: ${result.count}. ${result.errors.length ? 'Fehler: ' + result.errors.join('; ') : ''}\nNeuer Stand:\n${stateText()}` };
      });
      reply = calls.map(c => c.input && c.input.antwort).filter(Boolean).join(' ') || said || done + ' Änderung(en).';
      if (!errors.length) break;
      // Nur bei Fehlern eine zweite Runde, sonst bleibt es bei einer Anfrage je Satz
      if (fallback >= 0 || round === 2) { reply += ' Nicht geklappt: ' + errors.slice(0, 3).join('; '); break; }
      messages.push({ role: 'assistant', content: res.content.map(({ broken, ...b }) => b) }, { role: 'user', content: results });
      chatState('korrigiert …');
    }
    CHAT.history.push({ you: text, claude: reply });
    if (CHAT.history.length > 12) CHAT.history.shift();
    line.textContent = reply;
    speak(reply);
  } catch (err) {
    line.className = 'msg info';
    line.textContent = err.name === 'AbortError' ? 'Gestoppt.'
      : err instanceof TypeError ? 'Keine Verbindung zur API. Internet prüfen (alles andere geht offline).' : err.message;
  } finally {
    CHAT.busy = false; CHAT.abort = null;
    chatState(VOICE.on ? 'hört zu' : '');
    $('#chatlog').scrollTop = $('#chatlog').scrollHeight;
    if (CHAT.queue.length) ask(CHAT.queue.splice(0).join('. '));
  }
}

/* ---------------------------------------------------------------- Sprache */
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
const VOICE = { on: false, rec: null, speaking: false, timer: 0 };
function listen() {
  if (!VOICE.on || VOICE.speaking || VOICE.rec) return;
  const rec = new Recognition();
  rec.lang = 'de-DE'; rec.continuous = true; rec.interimResults = true;
  rec.onresult = ev => {
    let interim = '';
    for (let i = ev.resultIndex; i < ev.results.length; i++) {
      const r = ev.results[i];
      if (r.isFinal) ask(r[0].transcript); else interim += r[0].transcript;
    }
    $('#chatinput').value = interim;
  };
  rec.onerror = ev => {
    if (ev.error === 'no-speech' || ev.error === 'aborted') return;
    VOICE.on = false; $('#mic').classList.remove('on');
    logLine('info', 'Spracherkennung nicht möglich (' + ev.error + '). Bitte tippen.');
    chatState('');
  };
  rec.onend = () => { if (VOICE.rec === rec) { VOICE.rec = null; setTimeout(listen, 250); } };
  VOICE.rec = rec;
  try { rec.start(); } catch (err) { VOICE.rec = null; }
}
function stopListening() {
  const rec = VOICE.rec;
  VOICE.rec = null;
  if (rec) try { rec.abort(); } catch (err) { /* schon beendet */ }
}
function toggleMic() {
  if (!Recognition) return logLine('info', 'Dieser Browser hat keine Spracherkennung. Bitte tippen (auf dem iPad geht auch das Mikrofon der Tastatur).');
  if (!CHAT.key) return showChatSettings();
  VOICE.on = !VOICE.on;
  $('#mic').classList.toggle('on', VOICE.on);
  if (window.speechSynthesis) speechSynthesis.speak(new SpeechSynthesisUtterance(' ')); // iOS: nach Fingertipp freischalten
  if (VOICE.on) listen(); else stopListening();
  chatState(VOICE.on ? 'hört zu' : '');
}
/* Während des Vorlesens nicht zuhören, sonst hört sich die Seite selbst. */
function speak(text) {
  if (!CHAT.speak || !window.speechSynthesis || !text) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text.slice(0, 400));
  u.lang = 'de-DE'; u.rate = 1.1;
  const done = () => { if (VOICE.utterance !== u) return; clearTimeout(VOICE.timer); VOICE.speaking = false; listen(); };
  VOICE.utterance = u; VOICE.speaking = true;
  stopListening();
  u.onend = done; u.onerror = done;
  VOICE.timer = setTimeout(done, 2500 + text.length * 90); // manche Browser melden das Ende nicht
  speechSynthesis.speak(u);
}

/* ---------------------------------------------------------------- Oberfläche */
function showChatSettings() {
  const key = h('input', { type: 'password', id: 'apikey', value: CHAT.key, placeholder: 'API-Key aus der Claude Console', autocomplete: 'off', spellcheck: false });
  const model = h('select', { id: 'model' }, MODELS.map(([v, n]) => h('option', { value: v, selected: v === CHAT.model }, n)));
  const voice = h('input', { type: 'checkbox', id: 'voiceout', checked: CHAT.speak });
  openModal('Claude einrichten', field('API-Key', key), field('Modell', model), field('Vorlesen', voice),
    h('div', { className: 'btns' },
      h('button', { className: 'main', id: 'keysave', onclick: () => {
        CHAT.key = key.value.trim(); CHAT.model = model.value; CHAT.speak = voice.checked;
        saveChat(); closeModal(); toast(CHAT.key ? 'Gespeichert' : 'Ohne Key gespeichert');
      } }, 'Speichern'),
      h('button', { className: 'danger', id: 'keydelete', onclick: () => { CHAT.key = ''; key.value = ''; saveChat(); toast('Key gelöscht'); } }, 'Key löschen')),
    h('p', { className: 'note' }, 'Der Key bleibt nur in diesem Browser gespeichert und geht ausschließlich an api.anthropic.com. Er steht nie in gespeicherten JSON-Dateien. Achtung: Auf geteilten Geräten oder neben fremden lokalen HTML-Dateien lieber wieder löschen.'),
    h('p', { className: 'note' }, 'Jede Anfrage kostet Guthaben deines API-Kontos. Beim Senden gehen dein Satz und eine Beschreibung des Fensters (Elemente, Regeln, Item-Namen) an Anthropic, keine Bilder. Die Spracherkennung macht der Browser; je nach Gerät läuft sie über dessen Hersteller.'));
}
function toggleChat() {
  const box = $('#chat');
  box.hidden = !box.hidden;
  $('#chatbtn').classList.toggle('on', !box.hidden);
  if (box.hidden) { VOICE.on = false; $('#mic').classList.remove('on'); stopListening(); if (window.speechSynthesis) speechSynthesis.cancel(); chatState(''); }
  else {
    closeSheets();
    if (!$('#chatlog').children.length) logLine('info', 'Sag oder schreib, was sich ändern soll. Zum Beispiel: „Mach drei Slots mit Scherben, die Farbe dunkel.“');
    if (!CHAT.key) logLine('info', 'Dafür braucht es deinen API-Key (⚙).');
  }
  fit();
}
$('#chatform').addEventListener('submit', ev => {
  ev.preventDefault();
  if (CHAT.busy) { CHAT.queue.length = 0; if (CHAT.abort) CHAT.abort.abort(); return; }
  const input = $('#chatinput'), text = input.value;
  input.value = '';
  ask(text);
});
$('#chatclose').addEventListener('click', toggleChat);
$('#chatset').addEventListener('click', showChatSettings);
$('#mic').addEventListener('click', toggleMic);
