// Nimmt die Web-Oberflächen von Key Storage und TaskFlow in iPhone-Größe (WebKit) als Video auf.
// Aufruf: node videos/record.mjs <ausgabeordner>
import { webkit, devices } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const out = process.argv[2] || 'out';
fs.mkdirSync(out, { recursive: true });
const phone = devices['iPhone 14 Pro'] || devices['iPhone 13 Pro'];
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

async function record(name, url, steps) {
  const browser = await webkit.launch();
  const ctx = await browser.newContext({
    ...phone,
    locale: 'de-DE',
    recordVideo: { dir: path.join(out, name), size: { width: 393 * 2, height: 852 * 2 } },
  });
  const page = await ctx.newPage();
  page.on('dialog', (d) => d.accept());
  await page.goto(url, { waitUntil: 'networkidle' });
  await pause(2500);
  try { await steps(page); } catch (e) { console.log(name, 'Schritt-Fehler:', e.message); }
  await pause(1500);
  const video = page.video();
  await ctx.close();
  await browser.close();
  const file = await video.path();
  fs.renameSync(file, path.join(out, `${name}.webm`));
  console.log('fertig', name);
}

async function typeSlow(loc, text) { await loc.click(); await loc.pressSequentially(text, { delay: 90 }); await pause(500); }

await record('keystorage', 'https://vault-small-key-flow.base44.app', async (p) => {
  await p.getByRole('button', { name: 'Neu' }).first().click(); await pause(1200);
  await typeSlow(p.getByPlaceholder('Name'), 'OpenAI Test');
  await typeSlow(p.getByPlaceholder('API-Key'), 'demo-key-123');
  const swatches = p.locator('button.rounded-full.w-8');
  if (await swatches.count() > 2) { await swatches.nth(2).click(); await pause(700); }
  await p.getByRole('button', { name: 'Sichern' }).click(); await pause(1500);
  await p.getByRole('button', { name: 'Meine' }).first().click(); await pause(1500);
  // Karte: Anzeigen, Kopieren
  const cardButtons = p.locator('main button, div button').filter({ has: p.locator('svg') });
  const eye = p.locator('button:has(svg.lucide-eye)').first();
  if (await eye.count()) { await eye.click(); await pause(1500); }
  const copy = p.locator('button:has(svg.lucide-copy)').first();
  if (await copy.count()) { await copy.click(); await pause(1500); }
  // zweiten Key anlegen, damit die Liste etwas zeigt
  await p.getByRole('button', { name: 'Neu' }).first().click(); await pause(1000);
  await typeSlow(p.getByPlaceholder('Name'), 'Gemini');
  await typeSlow(p.getByPlaceholder('API-Key'), 'demo-key-456');
  await p.getByRole('button', { name: 'Sichern' }).click(); await pause(1200);
  await p.getByRole('button', { name: 'Meine' }).first().click(); await pause(1500);
  const trash = p.locator('button:has(svg.lucide-trash2), button:has(svg.lucide-trash-2)').first();
  if (await trash.count()) { await trash.click(); await pause(1500); }
  await p.getByRole('button', { name: 'Einstellungen' }).first().click(); await pause(2500);
  await p.mouse.wheel(0, 400); await pause(1500);
  void cardButtons;
});

await record('taskflow', 'https://task-flow-9215985d.base44.app', async (p) => {
  const input = p.getByPlaceholder('What needs doing?');
  await typeSlow(input, 'Buy groceries');
  await p.locator('form select').selectOption('high'); await pause(700);
  await p.locator('form button').last().click(); await pause(1200);
  await typeSlow(input, 'Call the dentist');
  await p.locator('form button').last().click(); await pause(1200);
  await typeSlow(input, 'Read 20 pages');
  await p.locator('form select').selectOption('low'); await pause(500);
  await p.locator('form button').last().click(); await pause(1500);
  // erste Aufgabe abhaken
  const firstItem = p.locator('ul li').first();
  await firstItem.locator('button').first().click(); await pause(1500);
  await p.getByRole('button', { name: 'Done' }).click(); await pause(1800);
  await p.getByRole('button', { name: 'All' }).click(); await pause(1800);
  await p.getByRole('button', { name: 'Open' }).click(); await pause(1500);
  // eine Aufgabe löschen
  const item = p.locator('ul li').first();
  await item.hover(); await pause(500);
  await item.locator('button').last().click(); await pause(1800);
});
