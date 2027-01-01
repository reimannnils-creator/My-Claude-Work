/* Animation, Scripte, Testmodus, eigene Items, Import, Farben und Claude-Chat (nachgestellte API).
   node tests/erweiterungen.js index.html <ausgabeordner>   — braucht keinen API-Key und kein Internet. */
const path = require('path');
const fs = require('fs');
const zlib = require('zlib');
const { chromium } = require('playwright');

const file = 'file://' + path.resolve(process.argv[2] || 'index.html');
const out = path.resolve(process.argv[3] || 'test-ausgabe');
fs.mkdirSync(out, { recursive: true });
let ok = 0, bad = 0;
const check = (name, cond, extra) => { if (cond) ok++; else { bad++; console.log('FEHLER:', name, extra === undefined ? '' : JSON.stringify(extra)); } };
const FAKE_KEY = 'nur-ein-testwert';

/* ---- kleines Zip-Paket mit eigenen Testdaten (kein fremdes Material) ---- */
const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = b => { let c = 0xffffffff; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function png(rgb, size = 16) {
  const chunk = (t, d) => { const len = Buffer.alloc(4); len.writeUInt32BE(d.length); const body = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(body)); return Buffer.concat([len, body, c]); };
  const head = Buffer.alloc(13); head.writeUInt32BE(size, 0); head.writeUInt32BE(size, 4); head[8] = 8; head[9] = 6;
  const rows = [];
  for (let y = 0; y < size; y++) {
    const row = Buffer.alloc(1 + size * 4);
    for (let x = 0; x < size; x++) if (Math.abs(x - y) < 3 || (x > 9 && y < 6)) row.set([...rgb, 255], 1 + x * 4);
    rows.push(row);
  }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(Buffer.concat(rows))), chunk('IEND', Buffer.alloc(0))]);
}
function zip(files) {
  const parts = [], central = [];
  let off = 0;
  for (const [name, data] of files) {
    const comp = zlib.deflateRawSync(data), n = Buffer.from(name);
    const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(8, 8); local.writeUInt32LE(crc(data), 14); local.writeUInt32LE(comp.length, 18); local.writeUInt32LE(data.length, 22); local.writeUInt16LE(n.length, 26);
    const cen = Buffer.alloc(46); cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(8, 10); cen.writeUInt32LE(crc(data), 16); cen.writeUInt32LE(comp.length, 20); cen.writeUInt32LE(data.length, 24); cen.writeUInt16LE(n.length, 28); cen.writeUInt32LE(off, 42);
    parts.push(local, n, comp); central.push(cen, n); off += 30 + n.length + comp.length;
  }
  const cd = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([...parts, cd, end]);
}
const fixture = path.join(out, 'testpaket.mcaddon');
const inner = zip([
  ['textures/item_texture.json', Buffer.from('{ // Kommentar\n "texture_data": { "t_mace": { "textures": "textures/items/test_mace" }, } }')],
  ['textures/items/test_mace.png', png([200, 60, 60])],
  ['textures/items/wucht_scherbe.png', png([60, 200, 60])],
  ['texts/de_DE.lang', Buffer.from('item.test:mace.name=Testkolben\n')],
  ['pack_icon.png', png([1, 2, 3])],
]);
const behaviour = zip([['items/mace.json', Buffer.from('{"minecraft:item":{"description":{"identifier":"test:mace"},"components":{"minecraft:icon":"t_mace"}}}')]]);
fs.writeFileSync(fixture, zip([['rp.mcpack', inner], ['bp.mcpack', behaviour]]));

/* ---- nachgestellte API-Antwort als Datenstrom ---- */
function sse(blocks, stop) {
  const ev = [{ type: 'message_start', message: { id: 'msg_test', role: 'assistant', content: [] } }];
  blocks.forEach((b, i) => {
    if (b.type === 'tool_use') {
      ev.push({ type: 'content_block_start', index: i, content_block: { type: 'tool_use', id: 'toolu_' + i, name: 'container_aktionen', input: {} } });
      const json = b.raw || JSON.stringify(b.input);
      for (let p = 0; p < json.length; p += 17) ev.push({ type: 'content_block_delta', index: i, delta: { type: 'input_json_delta', partial_json: json.slice(p, p + 17) } });
    } else if (b.type === 'thinking') {
      ev.push({ type: 'content_block_start', index: i, content_block: { type: 'thinking', thinking: '', signature: '' } });
      ev.push({ type: 'content_block_delta', index: i, delta: { type: 'signature_delta', signature: 'sig-test' } });
    } else {
      ev.push({ type: 'content_block_start', index: i, content_block: { type: 'text', text: '' } });
      ev.push({ type: 'content_block_delta', index: i, delta: { type: 'text_delta', text: b.text } });
    }
    ev.push({ type: 'content_block_stop', index: i });
  });
  ev.push({ type: 'message_delta', delta: { stop_reason: stop, stop_sequence: null } }, { type: 'message_stop' });
  return ev.map(e => 'event: ' + e.type + '\ndata: ' + JSON.stringify(e) + '\n\n').join('');
}

/* Spracherkennung und -ausgabe nachstellen (Headless hat beides nicht nutzbar) */
const speechStub = () => {
  window.__spoken = [];
  window.SpeechRecognition = window.webkitSpeechRecognition = class {
    constructor() { window.__rec = this; }
    start() { window.__recStarted = (window.__recStarted || 0) + 1; }
    abort() { setTimeout(() => this.onend && this.onend(), 0); }
    say(text) { const r = [{ transcript: text }]; r.isFinal = true; this.onresult({ resultIndex: 0, results: [r] }); }
  };
  window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
  Object.defineProperty(window, 'speechSynthesis', { value: { cancel() {}, speak(u) { window.__spoken.push(u.text); setTimeout(() => u.onend && u.onend(), 20); } } });
};

async function open(browser, viewport, touch) {
  const ctx = await browser.newContext({ viewport, hasTouch: !!touch, isMobile: !!touch, deviceScaleFactor: touch ? 2 : 1 });
  const page = await ctx.newPage();
  const errors = [], net = [], calls = [], answers = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('request', r => { if (!/^(file|data|blob):/.test(r.url())) net.push(r.url()); });
  await ctx.route('https://api.anthropic.com/**', async route => {
    const req = route.request();
    calls.push({ headers: req.headers(), body: req.postDataJSON() });
    const a = answers.shift() || { body: sse([{ type: 'text', text: 'Okay.' }], 'end_turn') };
    await route.fulfill({ status: a.status || 200, headers: { 'access-control-allow-origin': '*', 'content-type': a.status ? 'application/json' : 'text/event-stream' }, body: a.body });
  });
  await page.addInitScript(speechStub);
  await page.goto(file);
  await page.waitForFunction(() => window.__BK__ && window.__BK__.ready);
  return { ctx, page, errors, net, calls, answers };
}
const tab = (page, name) => page.click(`#tabs [data-tab=${name}]`);
const els = page => page.evaluate(() => window.__BK__.S.doc.els);
const slotIds = page => page.evaluate(() => window.__BK__.S.doc.els.filter(e => e.t === 'slot' && e.g !== 'inv').map(e => e.id));
const pixels = page => page.evaluate(() => document.querySelector('#view').toDataURL());
async function tapSlot(page, id, touch) {
  const p = await page.evaluate(id => {
    const { S, V } = window.__BK__, e = S.doc.els.find(x => x.id === id), r = document.querySelector('#view').getBoundingClientRect();
    return { x: r.left + (V.ox + (e.x + e.w / 2) * V.k) / V.dpr, y: r.top + (V.oy + (e.y + e.h / 2) * V.k) / V.dpr };
  }, id);
  if (touch) await page.touchscreen.tap(p.x, p.y); else await page.mouse.click(p.x, p.y);
  await page.waitForTimeout(150);
}

(async () => {
  const browser = await chromium.launch();
  const t = await open(browser, { width: 1366, height: 900 });
  const { page } = t;
  const ids = await slotIds(page);

  /* Wechsel-Animation */
  await tab(page, 'sil');
  await page.click('#rotbtn');
  await page.click('button.pick[data-ref="g:textures/items/mace"]');
  await page.click('button.pick[data-ref="g:custom:wuchtscherbe"]');
  await page.selectOption('#rotspeed', '500');
  await page.click('#rotok');
  let list = await els(page);
  check('Wechsel auf alle Container-Slots', list.filter(e => e.rot && e.rot.length === 2).length === ids.length, list.filter(e => e.rot).length);
  const a = await pixels(page); await page.waitForTimeout(620); const b = await pixels(page);
  check('Silhouetten wechseln sichtbar', a !== b);
  await page.click('#rotbtn'); await page.click('#rotselectall');
  const picks = await page.locator('button.pick').count(), on = await page.locator('button.pick.on').count();
  check('Alle auswählen', picks > 60 && on === picks, [on, picks]);
  await page.click('#modal [data-act=close]');
  await page.click('[data-act=undo]');
  check('Wechsel rückgängig', !(await els(page)).some(e => e.rot));

  /* eigene Items */
  await tab(page, 'mine');
  await page.click('#newitem');
  await page.fill('#itemname', 'Sturmkolben');
  await page.click('#addench');
  await page.fill('#itemscript', 'meldung Wumms!\nergebnis Smaragd 2');
  await page.click('#itemok');
  check('Item angelegt', await page.evaluate(() => window.__BK__.LIB.items.length === 1 && window.__BK__.LIB.items[0].ench[0].id === 'density'));

  /* Slot-Regel per Text und per Aufnahme */
  await tab(page, 'scripts');
  await page.selectOption('#ruleslot', String(ids[0]));
  await page.selectOption('#ruleitem', 'tex:textures/items/diamond');
  await page.click('#addrule');
  await page.fill('.rule textarea', `titel Diamantmodus\nfarbe #${ids[1]} #ff0000\nsilhouette #${ids[2]} Smaragd\nschema Nether\nmeldung Regel aktiv\nquatsch 1`);
  await page.locator('.rule textarea').blur();
  check('fehlerhafte Zeile wird gemeldet', (await page.textContent('.rule .err')).includes('quatsch'));
  await page.click('.rule button:has-text("Aufnehmen")');
  await page.evaluate(id => { const { S } = window.__BK__; S.sel = new Set([id]); }, ids[3]);
  await page.keyboard.press('Delete');
  await page.click('#recok');
  const rule = await page.evaluate(() => window.__BK__.S.doc.rules[0]);
  check('Aufnahme ergibt Befehl', rule.script.includes('loesche #' + ids[3]), rule.script);
  check('Aufnahme lässt Container unverändert', (await els(page)).some(e => e.id === ids[3]));

  /* Testmodus */
  await page.click('#playbtn');
  const base = await pixels(page);
  await page.click('#tray button[data-ref="tex:textures/items/diamond"]');
  await tapSlot(page, ids[0]);
  check('Meldung der Regel', (await page.textContent('#info')).includes('Regel aktiv'), await page.textContent('#info'));
  check('Container zeigt anderes', (await pixels(page)) !== base);
  check('Entwurf bleibt unverändert', !(await els(page)).some(e => e.item) && !(await page.evaluate(() => window.__BK__.S.doc.scheme)));
  await page.screenshot({ path: path.join(out, 'testmodus.png') });
  const defRef = await page.evaluate(() => 'def:' + window.__BK__.LIB.items[0].id);
  await page.click(`#tray button[data-ref="${defRef}"]`);
  await tapSlot(page, ids[0]);
  check('Item-Script läuft', (await page.textContent('#info')).includes('Wumms'));
  const g1 = await pixels(page); await page.waitForTimeout(350);
  check('Verzauberung schimmert', (await pixels(page)) !== g1);
  await page.click('#tray button[title="Nur ansehen"]');
  await tapSlot(page, ids[0]); await tapSlot(page, ids[0]);
  await page.screenshot({ path: path.join(out, 'item-tooltip.png') });
  await page.click('#playbtn');
  check('Testmodus beendet', await page.evaluate(() => !window.__BK__.S.play) && await page.isHidden('#tray'));

  /* Farbschema */
  await tab(page, 'colors');
  const plain = await pixels(page);
  await page.click('#palette button:has-text("Nacht")');
  await page.waitForTimeout(100);
  check('Schema ändert das Bild', (await pixels(page)) !== plain);
  await page.$eval('input[name=farbe-slot]', el => { el.value = '#123456'; el.dispatchEvent(new Event('change')); });
  check('Einzelfarbe', await page.evaluate(() => window.__BK__.S.doc.scheme.slot === '#123456'));
  await page.screenshot({ path: path.join(out, 'farben.png') });

  /* Import */
  await tab(page, 'mine');
  await page.setInputFiles('#packfile', fixture);
  await page.waitForFunction(() => document.querySelector('#toast').textContent.includes('importiert'));
  const tex = await page.evaluate(() => Object.entries(window.__BK__.LIB.tex).map(([k, v]) => [k, v.name, !!v.placeholder]));
  check('Mace aus Paket mit Namen', tex.some(x => x[1] === 'Testkolben'), tex);
  check('Wuchtscherbe ersetzt Platzhalter', tex.some(x => x[0] === 'custom:wuchtscherbe' && !x[2]), tex);
  check('pack_icon ausgelassen', !tex.some(x => x[0].includes('pack_icon')), tex);
  const upload = path.join(out, 'eigene.png');
  fs.writeFileSync(upload, png([20, 40, 220], 32));
  await page.setInputFiles('#texfile', upload);
  await page.waitForFunction(() => window.__BK__.LIB.tex['custom:eigene']);
  await page.locator('.texrow', { hasText: 'eigene' }).locator('button:has-text("Silh.")').click();
  check('Silhouette aus eigener Textur', (await els(page)).some(e => e.ghost === 'custom:eigene'));
  await page.screenshot({ path: path.join(out, 'eigene.png.screenshot.png') });

  /* JSON: enthält Bibliothek, aber nie den Key; Neuladen behält alles */
  const json = await page.evaluate(() => window.__BK__.exportJSON());
  check('JSON mit Regeln und Texturen', json.includes('"rules"') && json.includes('custom:eigene'));
  await page.waitForTimeout(450);
  await page.reload();
  await page.waitForFunction(() => window.__BK__ && window.__BK__.ready);
  check('nach Neuladen erhalten', await page.evaluate(() => !!(window.__BK__.S.doc.rules && window.__BK__.LIB.tex['custom:eigene'] && window.__BK__.LIB.items.length && window.__BK__.S.doc.els.some(e => e.ghost === 'custom:eigene'))));

  /* ---- Claude-Chat ---- */
  await page.click('#chatbtn');
  await page.fill('#chatinput', 'Hallo'); await page.press('#chatinput', 'Enter');
  check('ohne Key keine Anfrage, Einstellungen offen', t.calls.length === 0 && await page.isVisible('#apikey'));
  await page.fill('#apikey', FAKE_KEY);
  await page.click('#keysave');
  const s2 = await slotIds(page);
  t.answers.push({ body: sse([{ type: 'thinking' }, { type: 'tool_use', input: { antwort: 'Alles erledigt.', aktionen: [
    { art: 'vorlage', vorlage: 'truhe' },
    { art: 'item', ziel: '#' + s2[0], item: 'Streitkolben' },
    { art: 'silhouette', ziel: '#' + s2[1], silhouette: 'Durchbruchscherbe' },
    { art: 'wechsel', ziel: '#' + s2[2], liste: ['Diamant', 'Smaragd'], als: 'silhouette', ms: 500 },
    { art: 'farbschema', name: 'Ozean' },
    { art: 'eigenes_item', name: 'Bebenkolben', textur: 'Streitkolben', verzauberungen: [{ id: 'breach', stufe: 3 }], script: ['meldung Beben'] },
    { art: 'regel', slot: s2[0], item: 'Bebenkolben', script: ['titel Beben!'] },
    { art: 'neu', typ: 'text', x: 8, y: 60, text: 'Von Claude' },
  ] } }], 'tool_use') });
  await page.fill('#chatinput', 'Bau mir das um'); await page.press('#chatinput', 'Enter');
  await page.waitForSelector('.msg.claude:has-text("Alles erledigt.")');
  list = await els(page);
  const doc = await page.evaluate(() => window.__BK__.S.doc);
  check('Chat: Item, Silhouette, Wechsel, Text', list.find(e => e.id === s2[0]).item === 'textures/items/mace' && list.find(e => e.id === s2[1]).ghost === 'custom:durchbruchscherbe'
    && list.find(e => e.id === s2[2]).rot.length === 2 && list.some(e => e.text === 'Von Claude'), list.slice(0, 6));
  check('Chat: Schema und Regel', doc.scheme.name === 'Ozean' && doc.rules.some(r => r.script[0] === 'titel Beben!'));
  check('Chat: eigenes Item', await page.evaluate(() => window.__BK__.LIB.items.some(i => i.name === 'Bebenkolben' && i.ench[0].lvl === 3)));
  check('eine Anfrage je Satz', t.calls.length === 1, t.calls.length);
  const req = t.calls[0];
  check('Header', req.headers['x-api-key'] === FAKE_KEY && req.headers['anthropic-version'] === '2026-10-21' && req.headers['anthropic-dangerous-direct-browser-access'] === 'true' && req.headers['anthropic-beta'] === 'server-side-fallback-2026-07-01');
  check('Anfrageform', req.body.model === 'claude-opus-5-6' && req.body.stream === true && req.body.fallbacks === 'default' && req.body.output_config.effort === 'low'
    && !('temperature' in req.body) && !('thinking' in req.body) && !('tool_choice' in req.body) && req.body.tools[0].eager_input_streaming === true);
  check('Key nicht im Inhalt der Anfrage', !JSON.stringify(req.body).includes(FAKE_KEY));
  check('Vorlesen', (await page.evaluate(() => window.__spoken)).includes('Alles erledigt.'));
  await page.screenshot({ path: path.join(out, 'chat.png') });
  await page.click('[data-act=undo]');
  check('Chat-Änderung in einem Schritt rückgängig', !(await els(page)).some(e => e.text === 'Von Claude'));

  /* Fehler → zweite Runde mit unverändertem Denkblock */
  t.answers.push({ body: sse([{ type: 'thinking' }, { type: 'tool_use', input: { antwort: 'Mach ich.', aktionen: [{ art: 'item', ziel: '#9999', item: 'Apfel' }] } }], 'tool_use') });
  t.answers.push({ body: sse([{ type: 'text', text: 'Den Slot gibt es nicht.' }], 'end_turn') });
  await page.fill('#chatinput', 'Slot 9999 Apfel'); await page.press('#chatinput', 'Enter');
  await page.waitForSelector('.msg.claude:has-text("Den Slot gibt es nicht.")');
  const second = t.calls[t.calls.length - 1].body.messages;
  check('Werkzeugergebnis mit Fehler zurück', second.length === 3 && second[1].content[0].type === 'thinking' && second[1].content[0].signature === 'sig-test'
    && second[2].content[0].type === 'tool_result' && second[2].content[0].is_error === true, second.slice(1));

  /* Ablehnung, Abbruch, kaputte Eingabe, Fehlercode */
  const before = await page.evaluate(() => JSON.stringify(window.__BK__.S.doc));
  t.answers.push({ body: sse([{ type: 'tool_use', input: { antwort: 'x', aktionen: [{ art: 'leeres_fenster' }] } }], 'max_tokens') });
  await page.fill('#chatinput', 'a'); await page.press('#chatinput', 'Enter');
  await page.waitForSelector('.msg.claude:has-text("abgebrochen")');
  t.answers.push({ body: sse([], 'refusal') });
  await page.fill('#chatinput', 'b'); await page.press('#chatinput', 'Enter');
  await page.waitForSelector('.msg.claude:has-text("abgelehnt")');
  t.answers.push({ status: 401, body: JSON.stringify({ type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } }) });
  await page.fill('#chatinput', 'c'); await page.press('#chatinput', 'Enter');
  await page.waitForSelector('.msg.info:has-text("nicht angenommen")');
  check('bei Abbruch/Ablehnung/401 nichts geändert', before === await page.evaluate(() => JSON.stringify(window.__BK__.S.doc)));

  /* Freisprechen */
  await page.click('#mic');
  await page.waitForFunction(() => window.__rec && window.__recStarted);
  const n = t.calls.length;
  t.answers.push({ body: sse([{ type: 'tool_use', input: { antwort: 'Titel gesetzt.', aktionen: [{ art: 'script', script: ['titel Gesprochen'] }] } }], 'tool_use') });
  await page.evaluate(() => window.__rec.say('nenn das gesprochen'));
  await page.waitForSelector('.msg.claude:has-text("Titel gesetzt.")');
  check('Freisprechen ändert den Container', t.calls.length === n + 1 && (await els(page)).some(e => e.text === 'Gesprochen'));
  await page.waitForTimeout(700);
  check('hört nach dem Vorlesen weiter zu', await page.evaluate(() => window.__recStarted >= 2), await page.evaluate(() => window.__recStarted));
  await page.click('#mic');

  await page.selectOption('#snap', '1');
  await page.click('#chatset'); await page.selectOption('#model', 'claude-haiku-5-5'); await page.click('#keysave');
  await page.fill('#chatinput', 'd'); await page.press('#chatinput', 'Enter');
  await page.waitForSelector('.msg.claude:has-text("Okay.")');
  const h = t.calls[t.calls.length - 1];
  check('Haiku ohne Ausweichmodell', h.body.model === 'claude-haiku-5-5' && !h.body.fallbacks && !h.headers['anthropic-beta']);
  await page.click('#chatset'); await page.click('#keydelete');
  check('Key gelöscht', await page.evaluate(k => !Object.values(localStorage).some(v => v.includes(k)), FAKE_KEY));
  check('Key nie in JSON', !(await page.evaluate(() => window.__BK__.exportJSON())).includes(FAKE_KEY));
  const errs = t.errors.filter(e => !/401|Failed to load resource/.test(e));
  check('keine Fehler (Desktop)', !errs.length, errs);
  check('Netz nur zur API', t.net.every(u => u.startsWith('https://api.anthropic.com/')), t.net);
  await t.ctx.close();

  /* ---- iPad und iPhone ---- */
  for (const [label, vp] of [['iphone', { width: 390, height: 844 }], ['ipad-hoch', { width: 820, height: 1180 }], ['ipad-quer', { width: 1180, height: 820 }]]) {
    const m = await open(browser, vp, true);
    const p = m.page;
    const s = await slotIds(p);
    await p.tap('#playbtn');
    await p.tap('#tray button[data-ref="tex:textures/items/mace"]');
    await tapSlot(p, s[0], true);
    check(label + ': Item per Finger einlegen', await p.evaluate(id => window.__BK__.S.play.slots.has(id), s[0]));
    await p.screenshot({ path: path.join(out, label + '-test.png') });
    await p.tap('#playbtn');
    await p.tap('#chatbtn');
    const size = await p.evaluate(() => {
      const r = s => document.querySelector(s).getBoundingClientRect();
      return { chat: r('#chat'), mic: r('#mic'), input: r('#chatinput'), w: innerWidth, h: innerHeight, overflow: document.documentElement.scrollWidth > innerWidth };
    });
    check(label + ': Chat passt', size.chat.right <= size.w + 1 && size.chat.bottom <= size.h && size.mic.width >= 34 && size.input.width >= 120 && !size.overflow, size);
    await p.screenshot({ path: path.join(out, label + '-chat.png') });
    // Das Fenster darf weder winzig werden noch unter dem Chat liegen
    const fitted = await p.evaluate(() => {
      const { S, V } = window.__BK__, v = document.querySelector('#view').getBoundingClientRect(), c = document.querySelector('#chat').getBoundingClientRect();
      const box = { l: v.left + V.ox / V.dpr, t: v.top + V.oy / V.dpr, w: S.doc.w * V.k / V.dpr, h: S.doc.h * V.k / V.dpr };
      const covered = Math.max(0, Math.min(box.l + box.w, c.right) - Math.max(box.l, c.left)) * Math.max(0, Math.min(box.t + box.h, c.bottom) - Math.max(box.t, c.top));
      return { ...box, covered };
    });
    check(label + ': Fenster sichtbar neben dem Chat', fitted.w >= 170 && fitted.covered === 0, fitted);
    check(label + ': keine Fehler', !m.errors.length, m.errors);
    check(label + ': offline', !m.net.length, m.net);
    await m.ctx.close();
  }
  await browser.close();
  console.log(`bestanden: ${ok}   fehlgeschlagen: ${bad}`);
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
