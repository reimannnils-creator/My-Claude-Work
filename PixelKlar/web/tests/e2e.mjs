/* Ende-zu-Ende-Test der Offline-HTML-Datei in Chromium (Playwright).
 *
 *   npx playwright install chromium   # einmalig
 *   node web/tests/e2e.mjs web/dist/PixelKlar.html
 *
 * Prüft ohne Netzwerkzugriff: Öffnen, KI-Freistellung, Pinsel + Rückgängig, KI-Auswahl,
 * Objektentfernung, Export, Stapelverarbeitung (ZIP). Testbilder werden im Browser erzeugt.
 */
import { createRequire } from 'module';
import path from 'path';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = await import('/opt/node-tools/node_modules/playwright/index.mjs')); }

const html = path.resolve(process.argv[2] || 'web/dist/PixelKlar.html');
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1500, height: 900 }, acceptDownloads: true });
let network = 0;
await ctx.route('**/*', (r) => (/^(file|data|blob):/.test(r.request().url()) ? r.continue() : (network++, r.abort())));
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('dialog', async (d) => { errors.push('Dialog: ' + d.message()); await d.accept(); });
let failed = 0;
const check = (ok, name) => { console.log(ok ? 'ok  ' : 'FAIL', name); if (!ok) failed++; };
const idle = () => page.waitForFunction(() => !window.PixelKlar.busy.active, null, { timeout: 600000 });

await page.goto('file://' + html);
// Testbild: roter Kreis (Motiv) und blaues Quadrat (zu entfernen) auf Verlauf
await page.evaluate(async () => {
  const c = document.createElement('canvas'); c.width = 480; c.height = 360;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 480, 360); gr.addColorStop(0, '#d8d8d0'); gr.addColorStop(1, '#a0a8b0');
  g.fillStyle = gr; g.fillRect(0, 0, 480, 360);
  g.fillStyle = '#c83228'; g.beginPath(); g.arc(200, 180, 90, 0, 7); g.fill();
  g.fillStyle = '#2050c8'; g.fillRect(360, 60, 60, 60);
  const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
  window.__testFile = new File([blob], 'test.png', { type: 'image/png' });
  await window.PixelKlar.openFile(window.__testFile);
});
await page.waitForFunction(() => window.PixelKlar.cache);
check(true, 'Bild geöffnet');

await page.evaluate(() => { window.PixelKlar.P.seg.model = 'u2netp'; return window.PixelKlar.runSegmentation(); });
await idle();
await page.evaluate(() => window.PixelKlar.renderNow());
const alphaCenter = await page.evaluate(() => window.PixelKlar.cache.alphaU8[180 * 480 + 200]);
check(alphaCenter > 200, `KI-Freistellung (Deckkraft Motivmitte ${alphaCenter})`);

const view = await page.evaluate(() => ({ z: window.PixelKlar.view.zoom, ox: window.PixelKlar.view.ox, oy: window.PixelKlar.view.oy }));
const box = await page.locator('#view').boundingBox();
const at = (x, y) => [box.x + view.ox + x * view.z, box.y + view.oy + y * view.z];
await page.keyboard.press('e');
await page.mouse.move(...at(20, 20)); await page.mouse.down(); await page.mouse.move(...at(100, 30), { steps: 5 }); await page.mouse.up();
check(await page.evaluate(() => window.PixelKlar.doc.drop[25 * 480 + 60] === 255), 'Pinsel „Entfernen“');
await page.keyboard.press('Control+z');
check(await page.evaluate(() => window.PixelKlar.doc.drop[25 * 480 + 60] === 0), 'Rückgängig');

await page.keyboard.press('s');
await page.waitForTimeout(200); await idle();
await page.mouse.click(...at(390, 90));
await page.waitForFunction(() => window.PixelKlar.selection, null, { timeout: 120000 });
const selPx = await page.evaluate(() => window.PixelKlar.selection.reduce((n, v) => n + (v > 127), 0));
check(selPx > 2500 && selPx < 6000, `KI-Auswahl per Klick (${selPx} px, erwartet ≈ 3600)`);
await page.keyboard.press('Enter');
await page.keyboard.press('Control+e');
await page.waitForTimeout(200); await idle();
const px = await page.evaluate(() => { const d = window.PixelKlar.doc.work, i = (90 * 480 + 390) * 4; return [d[i], d[i + 1], d[i + 2]]; });
check(px[2] < px[0] + 40, `Objektentfernung (Pixel jetzt ${px})`);

const dl = page.waitForEvent('download');
await page.keyboard.press('Control+s');
check((await dl).suggestedFilename() === 'test_freigestellt.png', 'Export als PNG');

await page.evaluate(() => window.PixelKlar.openBatch());
await page.evaluate(() => {
  const dt = new DataTransfer(); dt.items.add(window.__testFile); dt.items.add(new File([window.__testFile], 'zwei.png', { type: 'image/png' }));
  const input = document.querySelector('#mcontent input[type=file]'); input.files = dt.files; input.dispatchEvent(new Event('change'));
});
const zip = page.waitForEvent('download', { timeout: 600000 });
await page.click('#mfoot .btn.primary');
check((await zip).suggestedFilename() === 'pixelklar_freigestellt.zip', 'Stapelverarbeitung (ZIP)');

check(network === 0, `keine Netzwerkzugriffe (${network})`);
check(errors.length === 0, 'keine Fehler' + (errors.length ? ': ' + errors.join(' | ') : ''));
await browser.close();
console.log(failed ? `\n${failed} Prüfung(en) fehlgeschlagen` : '\nAlle Prüfungen bestanden');
process.exit(failed ? 1 : 0);
