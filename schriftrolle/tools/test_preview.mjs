// Browser-Test der Vorschau (Playwright/Chromium, ohne Netz). Aufruf: node tools/test_preview.mjs <bilderordner>
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import assert from "node:assert/strict";

const require = createRequire(import.meta.url);
const { chromium, devices } = require(require.resolve("playwright", { paths: [process.cwd(), "/opt/node22/lib/node_modules"] }));
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const url = pathToFileURL(join(root, "preview/index.html")).href;
const aus = process.argv[2] || "/tmp/rolle-bilder";
mkdirSync(aus, { recursive: true });

const geraete = {
  desktop: { viewport: { width: 1280, height: 860 } },
  "ipad-hoch": devices["iPad (gen 7)"],
  "ipad-quer": devices["iPad (gen 7) landscape"],
  handy: devices["iPhone 13"],
};
const browser = await chromium.launch();
let n = 0;
const ok = (t) => console.log(`  ✓ ${++n}. ${t}`);

for (const [name, opt] of Object.entries(geraete)) {
  console.log(name);
  const { defaultBrowserType, ...o } = opt;
  const ctx = await browser.newContext(o);
  const page = await ctx.newPage();
  const fehler = [], netz = [];
  page.on("pageerror", (e) => fehler.push(e.message));
  page.on("console", (m) => m.type() === "error" && fehler.push(m.text()));
  page.on("request", (r) => /^(file|data):/.test(r.url()) || netz.push(r.url()));
  await ctx.route(/^https?:/, (r) => r.abort());
  await page.goto(url);
  const touch = !!o.hasTouch;
  const tippe = async (sel) => (touch ? page.locator(sel).tap() : page.locator(sel).click());
  const offen = () => page.waitForSelector("#rolle.offen", { timeout: 5000 });
  const ruhe = () => page.waitForTimeout(350);

  await page.waitForTimeout(550);
  await page.screenshot({ path: join(aus, `${name}-0-rollt.png`) });
  await offen(); await ruhe();
  assert.equal(await page.getAttribute("#rolle", "data-bild"), "15");
  const passt = await page.evaluate(() => [...document.querySelectorAll("#rolle,#leiste button")].every((e) => {
    const r = e.getBoundingClientRect(); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth + .5 && r.bottom <= innerHeight + .5; }));
  assert.ok(passt, "Rolle und Knöpfe passen auf den Bildschirm");
  ok("Ausrollen läuft bis zum letzten Bild, alles passt auf den Bildschirm");

  await tippe("#titel");
  await page.keyboard.type("Mein Testament");
  await tippe("#text");
  await page.keyboard.type("Wer diese Rolle findet, bekommt meine Diamanten. Grüße aus dem Nether!\nÄpfel, Öl, Übung: äöüß 123 € „ok“");
  assert.equal(await page.inputValue("#titel"), "Mein Testament");
  assert.match(await page.inputValue("#text"), /Nether!\nÄpfel/);
  assert.equal(await page.evaluate(() => document.fonts.check('20px "Rolle"')), true);
  const farbe = await page.evaluate(() => getComputedStyle(document.querySelector("#text")).color);
  assert.equal(farbe, "rgb(58, 39, 15)");
  await page.screenshot({ path: join(aus, `${name}-1-text.png`) });
  ok("Text mit Umlauten eingegeben, Tintenfarbe statt Grau, eigene Pixelschrift geladen");

  await tippe("#b-slots"); await offen(); await ruhe();
  assert.equal(await page.locator("#truhe .fach").count(), 18);
  assert.equal(await page.locator("#inventar .fach").count(), 9);
  const q = (l, i) => `#${l} .fach[data-i="${i}"]`;
  const inhalt = (l, i) => page.evaluate(([s]) => { const f = document.querySelector(s); return f.querySelector("img") ? f.querySelector("img").alt + ":" + (f.querySelector(".zahl")?.textContent || "1") : ""; }, [q(l, i)]);
  // antippen, antippen
  await tippe(q("inventar", 0)); await tippe(q("truhe", 4));
  assert.equal(await inhalt("truhe", 4), "edelstein:3");
  assert.equal(await inhalt("inventar", 0), "");
  // ziehen (Zeigerereignisse wie beim Finger)
  const mitte = async (s) => { const r = await page.locator(s).boundingBox(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; };
  const a = await mitte(q("inventar", 1)), b = await mitte(q("truhe", 10));
  if (touch) {
    const cdp = await ctx.newCDPSession(page);
    const t = (type, p) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: p ? [{ x: p.x, y: p.y }] : [] });
    await t("touchStart", a);
    for (let i = 1; i <= 8; i++) await t("touchMove", { x: a.x + (b.x - a.x) * i / 8, y: a.y + (b.y - a.y) * i / 8 });
    await t("touchEnd");
  } else {
    await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(b.x, b.y, { steps: 8 }); await page.mouse.up();
  }
  assert.equal(await inhalt("truhe", 10), "apfel:5");
  assert.equal(await inhalt("inventar", 1), "");
  // tauschen
  await tippe(q("inventar", 2)); await tippe(q("truhe", 4));
  assert.equal(await inhalt("truhe", 4), "brot:7");
  assert.equal(await inhalt("inventar", 2), "edelstein:3");
  await page.screenshot({ path: join(aus, `${name}-2-faecher.png`) });
  ok("Fächer an: Gegenstände per Antippen, Ziehen und Tauschen bewegt");

  // Reihen 3 -> 1 -> 2, nichts geht verloren
  const anzahl = () => page.locator("#truhe img, #inventar img").count();
  const vorher = await anzahl();
  for (const soll of [27, 9, 18]) { await tippe("#b-reihen"); await ruhe(); assert.equal(await page.locator("#truhe .fach").count(), soll); assert.equal(await anzahl(), vorher); }
  ok("Reihen 1–3 umschaltbar, kein Gegenstand verschwindet");

  // Blatt voll: Eingabe wird abgewiesen
  await tippe("#text");
  await page.keyboard.press("Control+End");
  await page.locator("#text").pressSequentially(" voll".repeat(90));
  const voll = await page.evaluate(() => { const t = document.querySelector("#text"); return { h: t.scrollHeight, c: t.clientHeight, l: t.value.length }; });
  assert.ok(voll.h <= voll.c + 1 && voll.l < 400, JSON.stringify(voll));
  ok(`Blatt läuft nicht über (Stopp bei ${voll.l} Zeichen)`);

  await tippe("#x");
  await page.waitForTimeout(1200);
  assert.equal(await page.getAttribute("#rolle", "data-bild"), "1");
  await page.screenshot({ path: join(aus, `${name}-3-zu.png`) });
  await tippe("#bild"); await offen();
  ok("Schließen rollt ein, Antippen rollt wieder aus");

  await page.reload(); await offen();
  assert.equal(await page.inputValue("#titel"), "Mein Testament");
  assert.equal(await inhalt("truhe", 4), "brot:7");
  ok("Text und Fächer bleiben nach Neuladen erhalten");

  await tippe("#b-slots"); await offen();
  assert.equal(await page.locator("#faecherteil.aus").count(), 1);
  assert.deepEqual(fehler, []);
  assert.deepEqual(netz, []);
  ok("Fächer aus; keine Konsolenfehler, kein einziger Netzzugriff");
  await ctx.close();
}
await browser.close();
console.log(`\n${n} Prüfungen bestanden. Bilder: ${aus}`);
