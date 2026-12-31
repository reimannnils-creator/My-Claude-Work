/* Funktionstest im Headless-Chromium, Netz gesperrt.
 * Aufruf: node funktionstest.js /pfad/index.html /pfad/ausgabeordner
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const file = path.resolve(process.argv[2] || 'index.html');
const out = path.resolve(process.argv[3] || 'test-ausgabe');
fs.mkdirSync(out, { recursive: true });

let passed = 0;
const failed = [];
function ok(name, cond, extra) {
  if (cond) passed++;
  else failed.push(name + (extra === undefined ? '' : '  -> ' + JSON.stringify(extra)));
}

async function open(browser, opts) {
  const context = await browser.newContext({ acceptDownloads: true, ...opts });
  const page = await context.newPage();
  const errors = [], requests = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('request', r => { if (!/^(file|data|blob):/.test(r.url())) requests.push(r.url()); });
  await context.setOffline(true);
  await page.goto('file://' + file);
  await page.waitForFunction(() => window.__BK__ && window.__BK__.ready);
  return { context, page, errors, requests };
}

const state = page => page.evaluate(() => ({
  w: __BK__.S.doc.w, h: __BK__.S.doc.h, n: __BK__.S.doc.els.length,
  sel: [...__BK__.S.sel], undo: __BK__.S.undo.length, redo: __BK__.S.redo.length,
}));
const element = (page, id) => page.evaluate(i => __BK__.S.doc.els.find(e => e.id === i), id);
const selectedOne = page => page.evaluate(() => __BK__.S.doc.els.find(e => __BK__.S.sel.has(e.id)));
/* Bildschirmkoordinaten (CSS-Pixel) eines Punktes im Fenster */
const screen = (page, x, y) => page.evaluate(([x, y]) => {
  const r = document.querySelector('#view').getBoundingClientRect(), V = __BK__.V;
  return { x: r.left + (V.ox + x * V.k) / V.dpr, y: r.top + (V.oy + y * V.k) / V.dpr, k: V.k / V.dpr };
}, [x, y]);
const frame = page => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));

async function drag(page, from, to) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 4 });
  await page.mouse.move(to.x, to.y, { steps: 4 });
  await page.mouse.up();
  await frame(page);
}

async function desktop(browser) {
  const { context, page, errors, requests } = await open(browser, { viewport: { width: 1366, height: 860 } });

  /* 1. jede Vorlage laden, rendern und per JSON verlustfrei zurücklesen */
  const all = await page.evaluate(() => DATA.templates.map(t => {
    __BK__.loadTemplate(t.id);
    const before = __BK__.exportJSON();
    const bounds = __BK__.renderDoc(__BK__.S.doc).bounds;
    const loaded = __BK__.importJSON(before);
    return { id: t.id, w: __BK__.S.doc.w, h: __BK__.S.doc.h, loaded, same: __BK__.exportJSON() === before,
      dropped: t.els.length - __BK__.S.doc.els.length, ok: bounds.w > 0 && bounds.h > 0 };
  }));
  ok('36 Vorlagen', all.length === 36, all.length);
  for (const r of all) ok('Vorlage ' + r.id + ' lädt/speichert', r.loaded && r.same && r.ok && r.dropped === 0, r);

  /* 1b. Renderer: Textur in Originalgröße ist pixelgleich mit der Datei */
  const pixel = await page.evaluate(async () => {
    const bad = [];
    let n = 0;
    for (const [key, m] of Object.entries(DATA.tex)) {
      const img = new Image(); img.src = m.u; await img.decode();
      if (m.frames || (m.base && (m.base[0] !== img.width || m.base[1] !== img.height))) continue;
      const ref = document.createElement('canvas'); ref.width = img.width; ref.height = img.height;
      ref.getContext('2d').drawImage(img, 0, 0);
      const got = __BK__.renderDoc({ w: img.width, h: img.height, els: [{ id: 1, t: 'image', tex: key, x: 0, y: 0, w: img.width, h: img.height }] }).canvas;
      const a = ref.getContext('2d').getImageData(0, 0, img.width, img.height).data;
      const b = got.getContext('2d').getImageData(0, 0, img.width, img.height).data;
      n++;
      if (got.width !== img.width || got.height !== img.height || a.some((v, i) => v !== b[i])) bad.push(key);
    }
    return { n, bad };
  });
  ok('Renderer pixelgleich (' + pixel.n + ' Texturen)', pixel.n > 100 && pixel.bad.length === 0, pixel);
  console.log('pixelgleich geprüfte Texturen: ' + pixel.n);

  /* 2. Vorlagen-Dialog per Klick */
  await page.click('[data-act=templates]');
  ok('Dialog zeigt 36 Karten', await page.locator('[data-template]').count() === 36);
  await page.screenshot({ path: path.join(out, 'desktop-vorlagen.png') });
  await page.click('[data-template=ofen]');
  ok('Ofen geladen', await page.evaluate(() => __BK__.S.doc.name === 'Ofen'));
  await frame(page);
  await page.screenshot({ path: path.join(out, 'desktop-ofen.png') });

  /* 3. leer anfangen, Slot einfügen, ziehen, rückgängig */
  await page.click('[data-act=empty]');
  await page.click('#modalbody button:has-text("Leeres Fenster (176")');
  let s = await state(page);
  ok('leeres Fenster', s.n === 1 && s.w === 176 && s.h === 166, s);
  await page.click('#palette button:text-is("Slot")');
  s = await state(page);
  ok('Slot eingefügt und ausgewählt', s.n === 2 && s.sel.length === 1, s);
  const id = s.sel[0];
  const a = await element(page, id);
  await page.click('#magnetbtn');
  let p = await screen(page, a.x + 9, a.y + 9);
  await drag(page, p, { x: p.x + 20 * p.k, y: p.y + 10 * p.k });
  let b = await element(page, id);
  ok('Ziehen mit Maus (pixelgenau)', b.x === a.x + 20 && b.y === a.y + 10, { a, b });
  await page.click('[data-act=undo]');
  b = await element(page, id);
  ok('Rückgängig', b.x === a.x && b.y === a.y, b);
  await page.click('[data-act=redo]');
  b = await element(page, id);
  ok('Wiederholen', b.x === a.x + 20 && b.y === a.y + 10, b);

  /* 4. Einrasten 9 px */
  await page.selectOption('#snap', '9');
  p = await screen(page, b.x + 9, b.y + 9);
  await drag(page, p, { x: p.x + 13 * p.k, y: p.y + 4 * p.k });
  const c = await element(page, id);
  ok('Raster 9 px', (c.x - b.x) === 9 && (c.y - b.y) === 0, { b, c });
  await page.selectOption('#snap', '1');

  /* 5. Größe am Anfasser ändern */
  p = await screen(page, c.x + c.w, c.y + c.h);
  if (Math.min(c.w, c.h) * p.k < 56) p = { x: p.x + 12, y: p.y + 12, k: p.k };
  await drag(page, p, { x: p.x + 8 * p.k, y: p.y + 8 * p.k });
  const d = await element(page, id);
  ok('Größe ändern', d.w === 26 && d.h === 26, d);

  /* 6. Pfeiltasten, Kopieren, Einfügen, Doppeln, Löschen */
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Shift+ArrowDown');
  const e = await element(page, id);
  ok('Pfeiltasten', e.x === d.x + 1 && e.y === d.y + 9, e);
  await page.click('[data-act=copy]');
  await page.click('[data-act=paste]');
  s = await state(page);
  ok('Kopieren/Einfügen', s.n === 3, s);
  await page.click('[data-act=duplicate]');
  s = await state(page);
  ok('Doppeln', s.n === 4, s);
  await page.click('[data-act=delete]');
  s = await state(page);
  ok('Löschen', s.n === 3 && s.sel.length === 0, s);

  /* 7. Icons, Silhouetten, Items, Text */
  await page.click('#tabs [data-tab=icons]');
  const icons = await page.locator('#palette .tiles button').count();
  ok('Icon-Galerie', icons > 60, icons);
  await page.click('#palette .tiles button >> nth=0');
  ok('Icon eingefügt', (await state(page)).n === 4);
  await page.click('#tabs [data-tab=sil]');
  await page.evaluate(i => { __BK__.S.sel = new Set([i]); }, id);
  const sils = await page.locator('#palette .tiles button').count();
  ok('Silhouetten vorhanden', sils > 80, sils);
  await page.click('#palette .tiles button >> nth=0');
  ok('Original-Silhouette im Slot', !!(await element(page, id)).sil);
  for (const name of ['Eisenbarren', 'Buch', 'Lapislazuli']) {
    const tile = page.locator('#palette .tiles button[title="' + name + '"]').last();
    if (await tile.count()) {
      await tile.click();
      ok('Silhouette ' + name, !!((await element(page, id)).ghost || (await element(page, id)).sil));
    } else ok('Silhouette ' + name + ' angeboten', false);
  }
  await page.click('#tabs [data-tab=items]');
  await page.click('#palette .tiles button >> nth=3');
  ok('Item im Slot', !!(await element(page, id)).item);
  await page.click('#tabs [data-tab=build]');
  await page.click('#palette button:text-is("Text")');
  let t = await selectedOne(page);
  ok('Text eingefügt', t && t.t === 'text', t);
  await page.fill('#props textarea', 'Äpfel & Öl: 5 Stück ÜSS');
  await page.locator('#props textarea').blur();
  t = await selectedOne(page);
  ok('Text geändert', t && t.text === 'Äpfel & Öl: 5 Stück ÜSS', t);
  await page.click('#palette button:text-is("Ofenpfeil")');
  await page.click('#palette button:text-is("Flamme")');
  await page.click('#palette button:text-is("Knopf hell")');
  await page.click('#palette button:text-is("Spielerinventar")');
  s = await state(page);
  ok('Bausteine eingefügt', s.n === 5 + 2 + 2 + 1 + 37, s);

  /* 8. Gitter */
  const before = s.n;
  await page.fill('#palette input >> nth=0', '5');
  await page.fill('#palette input >> nth=1', '2');
  await page.click('#addgrid');
  ok('Slot-Gitter 5×2', (await state(page)).n === before + 10);

  /* 9. Fenstergröße: Inventar bleibt unten mittig */
  await page.evaluate(() => __BK__.loadTemplate('truhe'));
  const inv = () => page.evaluate(() => {
    const d = __BK__.S.doc, slots = d.els.filter(e => e.t === 'slot' && e.g === 'inv');
    return { n: slots.length, left: Math.min(...slots.map(e => e.x)), bottom: d.h - Math.max(...slots.map(e => e.y + e.h)),
      win: d.els.find(e => e.role === 'window') };
  });
  const i1 = await inv();
  await page.keyboard.press('Escape');
  await page.fill('#props input[name=Breite]', '230');
  await page.locator('#props input[name=Breite]').press('Enter');
  await page.locator('#props input[name=Breite]').blur();
  await page.fill('#props input[name=Höhe]', '200');
  await page.locator('#props input[name=Höhe]').press('Enter');
  const i2 = await inv();
  ok('Fenstergröße geändert', (await state(page)).w === 230 && (await state(page)).h === 200, await state(page));
  ok('Fensterhintergrund wächst', i2.win.w === 230 && i2.win.h === 200, i2.win);
  ok('Inventar bleibt unten/mittig', i2.n === 36 && i1.n === 36 && i2.bottom === i1.bottom && i2.left === i1.left + 27, { i1, i2 });

  /* 10. Aufziehen wählt mehrere, Ausrichten */
  await page.evaluate(() => __BK__.loadTemplate('trichter'));
  await frame(page);
  const q1 = await screen(page, -6, 14), q2 = await screen(page, 182, 42);
  await drag(page, q1, q2);
  s = await state(page);
  ok('Rahmenauswahl', s.sel.length >= 5, s.sel.length);
  await page.click('#props button:text-is("Gruppieren")');
  ok('Gruppieren', await page.evaluate(() => new Set(__BK__.S.doc.els.filter(e => __BK__.S.sel.has(e.id)).map(e => e.grp)).size === 1));

  /* 11. Speichern / Laden über die Dialoge und Dateien */
  const saved = await page.evaluate(() => __BK__.exportJSON());
  await page.click('[data-act=save]');
  ok('JSON im Dialog', await page.inputValue('#jsonout') === saved);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#modalbody a.dl')]);
  const jsonFile = path.join(out, 'speicherstand.json');
  await dl.saveAs(jsonFile);
  ok('JSON-Download', fs.readFileSync(jsonFile, 'utf8') === saved);
  await page.click('#modal [data-act=close]');
  await page.evaluate(() => __BK__.loadTemplate('ofen'));
  await page.click('[data-act=load]');
  await page.setInputFiles('#file', jsonFile);
  await page.waitForFunction(x => __BK__.exportJSON() === x, saved, { timeout: 4000 }).catch(() => {});
  ok('JSON-Datei laden', await page.evaluate(() => __BK__.exportJSON()) === saved);
  await page.click('[data-act=load]');
  await page.fill('#jsonin', '{kaputt');
  await page.click('#modalbody button.main');
  ok('kaputtes JSON abgewiesen', (await page.textContent('#toast')).includes('fehlgeschlagen')
    && await page.evaluate(() => __BK__.exportJSON()) === saved);
  await page.fill('#jsonin', JSON.stringify({ name: 'x', w: 100, h: 100, els: [{ t: 'image', tex: '__proto__', x: 0, y: 0 }, { t: 'script' }, { t: 'text', text: '<img src=x>', x: 1, y: 1 }] }));
  await page.click('#modalbody button.main');
  ok('fremde Inhalte verworfen', (await state(page)).n === 1);

  /* 12. PNG-Export: Originalgröße und vergrößert, pixelgleich skaliert */
  await page.evaluate(() => __BK__.loadTemplate('truhe'));
  await page.click('[data-act=export]');
  for (const k of [1, 4]) {
    await page.selectOption('#scale', String(k));
    await page.waitForSelector('#modalbody a.dl');
    await page.waitForTimeout(150);
    const [png] = await Promise.all([page.waitForEvent('download'), page.click('#modalbody a.dl')]);
    const target = path.join(out, 'export_truhe_' + k + 'x.png');
    await png.saveAs(target);
    const head = fs.readFileSync(target);
    const w = head.readUInt32BE(16), h = head.readUInt32BE(20);
    ok('PNG ' + k + '× Größe', w === 176 * k && h === 166 * k, { w, h });
  }
  const scaledSame = await page.evaluate(() => {
    const one = __BK__.exportCanvas(1, '').canvas, four = __BK__.exportCanvas(4, '').canvas;
    const a = one.getContext('2d').getImageData(0, 0, one.width, one.height).data;
    const b = four.getContext('2d').getImageData(0, 0, four.width, four.height).data;
    for (let y = 0; y < four.height; y++) for (let x = 0; x < four.width; x++) for (let c = 0; c < 4; c++)
      if (b[(y * four.width + x) * 4 + c] !== a[((y >> 2) * one.width + (x >> 2)) * 4 + c]) return false;
    return true;
  });
  ok('4× = exakte Pixelvergrößerung von 1×', scaledSame);
  await page.click('#modal [data-act=close]');

  /* 13. Zoom, Raster, Ebenen, Autospeicher */
  const k0 = await page.evaluate(() => __BK__.V.k);
  await page.click('[data-act=zoomin]');
  ok('Zoom +', await page.evaluate(() => __BK__.V.k) === k0 + 1);
  await page.click('#gridbtn');
  await frame(page);
  await page.screenshot({ path: path.join(out, 'desktop-raster.png') });
  await page.click('#tabs [data-tab=layers]');
  const layers = await page.locator('#palette .list .row').count();
  ok('Ebenenliste', layers === (await state(page)).n, layers);
  await page.evaluate(() => { __BK__.loadTemplate('braustand'); });
  await page.waitForTimeout(500);
  await page.reload();
  await page.waitForFunction(() => window.__BK__ && window.__BK__.ready);
  ok('Autospeicher nach Neuladen', await page.evaluate(() => __BK__.S.doc.name) === 'Braustand');

  ok('Desktop: keine Fehler', errors.length === 0, errors);
  ok('Desktop: keine Netzanfragen', requests.length === 0, requests);
  await context.close();
}

async function touchDevice(browser, name, opts) {
  const { context, page, errors, requests } = await open(browser, { ...opts, hasTouch: true, isMobile: true });
  const cdp = await context.newCDPSession(page);
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, i) => ({ x: p.x, y: p.y, id: i })) });
  const swipe = async (from, to) => {
    await touch('touchStart', from);
    for (let i = 1; i <= 8; i++) await touch('touchMove', from.map((f, j) => ({ x: f.x + (to[j].x - f.x) * i / 8, y: f.y + (to[j].y - f.y) * i / 8 })));
    await touch('touchEnd', []);
    await frame(page);
    /* Ohne Pause wird in Chromium das Tippen direkt nach der künstlichen Wischgeste nicht ausgewertet */
    await page.waitForTimeout(450);
  };
  const shot = n => page.screenshot({ path: path.join(out, name + '-' + n + '.png') });
  const narrow = opts.viewport.width < 860;
  await page.evaluate(() => { __BK__.loadTemplate('verzauberungstisch'); });
  await frame(page);
  await shot('start');

  const overflow = await page.evaluate(() => ({ w: document.documentElement.scrollWidth - innerWidth, h: document.documentElement.scrollHeight - innerHeight }));
  ok(name + ': kein Seiten-Scrollen', overflow.w <= 0 && overflow.h <= 0, overflow);
  const small = await page.evaluate(() => [...document.querySelectorAll('button, select')].filter(b => {
    const r = b.getBoundingClientRect();
    return r.width && r.height && r.right > 0 && r.left < innerWidth && r.bottom > 0 && r.top < innerHeight && (r.width < 34 || r.height < 34);
  }).map(b => b.textContent.trim() + ' ' + Math.round(b.getBoundingClientRect().width) + 'x' + Math.round(b.getBoundingClientRect().height)));
  ok(name + ': Tippflächen ≥ 34 px', small.length === 0, small);
  const offscreen = await page.evaluate(() => [...document.querySelectorAll('#top button, #viewbar button, #viewbar select, #bottom button')].filter(b => {
    const r = b.getBoundingClientRect();
    return r.width && (r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5 || r.left < -0.5);
  }).map(b => b.textContent.trim()));
  const scrollable = await page.evaluate(() => getComputedStyle(document.querySelector('#top')).overflowX);
  ok(name + ': Knöpfe erreichbar', offscreen.length === 0 || scrollable === 'auto' || scrollable === 'scroll', offscreen);

  /* Baustein über Tippen einfügen */
  const n0 = (await state(page)).n;
  if (narrow) await page.tap('[data-act=sheet-left]');
  if (narrow) await shot('blatt-links');
  await page.tap('#palette button:text-is("Slot")');
  await frame(page);
  let s = await state(page);
  ok(name + ': Slot per Tippen', s.n === n0 + 1 && s.sel.length === 1, s);
  const id = s.sel[0];

  /* ziehen mit einem Finger */
  await page.tap('#magnetbtn');
  await page.evaluate(() => __BK__.fit());
  await frame(page);
  const a = await element(page, id);
  const p = await screen(page, a.x + 9, a.y + 9);
  await swipe([p], [{ x: p.x + 24 * p.k, y: p.y }]);
  const b = await element(page, id);
  ok(name + ': Ziehen mit Finger', b.x === a.x + 24 && b.y === a.y, { a, b });
  await shot('gezogen');

  /* Eigenschaften-Blatt */
  if (narrow) await page.tap('[data-act=sheet-right]');
  await page.tap('#props .row:has(input[name=X]) button:text-is("+")');
  ok(name + ': X + per Tippen', (await element(page, id)).x === b.x + 1);
  if (narrow) await shot('blatt-rechts');
  if (narrow) await page.tap('[data-act=sheet-right]');

  /* Zwei-Finger-Zoom, ohne das Element zu verschieben */
  await page.evaluate(() => __BK__.fit());
  await frame(page);
  const k0 = await page.evaluate(() => __BK__.V.k);
  const before = await page.evaluate(() => __BK__.exportJSON());
  const mid = await screen(page, 88, 83);
  await swipe([{ x: mid.x - 30, y: mid.y }, { x: mid.x + 30, y: mid.y }], [{ x: mid.x - 110, y: mid.y }, { x: mid.x + 110, y: mid.y }]);
  const k1 = await page.evaluate(() => __BK__.V.k);
  ok(name + ': Zwei-Finger-Zoom', k1 > k0 && Number.isInteger(k1), { k0, k1 });
  ok(name + ': Zoom ändert nichts am Fenster', await page.evaluate(() => __BK__.exportJSON()) === before);

  /* Export-Dialog */
  await page.tap('[data-act=export]');
  await page.waitForSelector('#preview');
  await shot('export');
  const box = await page.locator('#modal .box').boundingBox();
  ok(name + ': Dialog passt', box.x >= 0 && box.x + box.width <= opts.viewport.width + 0.5 && box.y >= 0 && box.y + box.height <= opts.viewport.height + 0.5, box);
  await page.tap('#modal [data-act=close]');
  await page.tap('[data-act=templates]');
  await shot('vorlagen');
  await page.tap('[data-template=amboss]');
  ok(name + ': Vorlage per Tippen', await page.evaluate(() => __BK__.S.doc.name) === 'Amboss');
  await frame(page);
  await shot('amboss');

  ok(name + ': keine Fehler', errors.length === 0, errors);
  ok(name + ': keine Netzanfragen', requests.length === 0, requests);
  await context.close();
}

(async () => {
  const browser = await chromium.launch();
  const run = async (name, fn) => {
    try { await fn(); }
    catch (err) { failed.push(name + ' abgebrochen: ' + err.message.split('\n').slice(0, 6).join(' | ')); }
  };
  await run('desktop', () => desktop(browser));
  await run('handy390', () => touchDevice(browser, 'handy390', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 }));
  await run('ipad-hoch', () => touchDevice(browser, 'ipad-hoch', { viewport: { width: 820, height: 1180 }, deviceScaleFactor: 2 }));
  await run('ipad-quer', () => touchDevice(browser, 'ipad-quer', { viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2 }));
  await browser.close();
  console.log('bestanden: ' + passed + '   fehlgeschlagen: ' + failed.length);
  for (const f of failed) console.log('FEHLER  ' + f);
  process.exit(failed.length ? 1 : 0);
})();
