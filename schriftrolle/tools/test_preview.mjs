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

  // ---- kein Liniermuster auf dem Blatt
  assert.equal(await page.evaluate(() => [...document.querySelectorAll("#titel,#text")].map((e) => getComputedStyle(e).backgroundImage + " " + getComputedStyle(e).borderStyle + " " + getComputedStyle(e).textDecorationLine).join("|")), "none none none|none none none");
  ok("Keine Zeilenlinien: Eingabefelder ohne Hintergrundbild, Rahmen oder Unterstreichung");

  // ---- Zeigerhilfen (Finger über CDP, sonst Maus), Koordinaten in Rollen-Pixeln
  const cdp = touch ? await ctx.newCDPSession(page) : null;
  const punkt = (x, y) => page.evaluate(([x, y]) => { const r = document.querySelector("#rolle").getBoundingClientRect(), s = r.width / 207; return { x: r.left + x * s, y: r.top + y * s }; }, [x, y]);
  const mitte = async (s) => { const r = await page.locator(s).boundingBox(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; };
  const tippeAn = async (p) => (touch ? page.touchscreen.tap(p.x, p.y) : page.mouse.click(p.x, p.y));
  const ziehe = async (a, b) => {
    if (cdp) {
      const t = (type, p) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: p ? [{ x: p.x, y: p.y }] : [] });
      await t("touchStart", a);
      for (let i = 1; i <= 8; i++) await t("touchMove", { x: a.x + (b.x - a.x) * i / 8, y: a.y + (b.y - a.y) * i / 8 });
      await t("touchEnd");
    } else { await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(b.x, b.y, { steps: 8 }); await page.mouse.up(); }
    await page.waitForTimeout(80);
  };
  const faecher = () => page.evaluate(() => JSON.parse(localStorage.getItem("schriftrolle-vorschau-2")).faecher);
  const ueberlappung = (f) => f.some((a, i) => f.some((b, j) => i < j && Math.abs(a.x - b.x) < 18 && Math.abs(a.y - b.y) < 18));

  // ---- einzeln setzen
  await tippe("#b-setzen");
  for (const [x, y] of [[40, 190], [150, 205], [95, 250]]) await tippeAn(await punkt(x, y));
  let f = await faecher();
  assert.deepEqual(f.map((v) => [v.x, v.y]), [[31, 181], [141, 196], [86, 241]]);
  ok("Drei einzelne Fächer an frei gewählten Stellen gesetzt");

  await ziehe(await mitte('#faecher .fach[data-i="0"]'), await punkt(60, 225));
  f = await faecher();
  assert.ok(Math.abs(f[0].x - 51) <= 1 && Math.abs(f[0].y - 216) <= 1, JSON.stringify(f[0]));
  await tippeAn(await punkt(f[0].x + 22, f[0].y + 9));             // knapp daneben -> bündig angelegt
  f = await faecher();
  assert.equal(f.length, 4);
  assert.equal(f[3].x, f[0].x + 18); assert.equal(ueberlappung(f), false);
  ok("Fach verschoben; knapp danebengetippt legt bündig an, nichts überlappt");

  await tippeAn(await punkt(100, 72));                              // auf dem Text
  assert.equal((await faecher()).length, 4);
  assert.match(await page.textContent("#hinweis"), /kein Platz/);
  ok("Auf geschriebenem Text lässt sich kein Fach ablegen");

  await tippeAn(await mitte('#faecher .fach[data-i="1"]'));
  assert.equal((await faecher()).length, 3);
  ok("Fach antippen entfernt genau dieses Fach");

  await page.screenshot({ path: join(aus, `${name}-2-setzen.png`) });
  await tippe("#b-setzen");                                         // Fertig

  // ---- Gegenstände
  const q = (l, i) => `#${l} .fach[data-i="${i}"]`;
  const inhalt = (l, i) => page.evaluate(([s]) => { const e = document.querySelector(s); return e.querySelector("img") ? e.querySelector("img").alt + ":" + (e.querySelector(".zahl")?.textContent || "1") : ""; }, [q(l, i)]);
  await tippeAn(await mitte(q("beutel", 0))); await tippeAn(await mitte(q("faecher", 0)));
  assert.equal(await inhalt("faecher", 0), "edelstein:3"); assert.equal(await inhalt("beutel", 0), "");
  await ziehe(await mitte(q("beutel", 1)), await mitte(q("faecher", 1)));
  assert.equal(await inhalt("faecher", 1), "apfel:5"); assert.equal(await inhalt("beutel", 1), "");
  await tippeAn(await mitte(q("beutel", 2))); await tippeAn(await mitte(q("faecher", 0)));
  assert.equal(await inhalt("faecher", 0), "brot:7"); assert.equal(await inhalt("beutel", 2), "edelstein:3");
  await page.screenshot({ path: join(aus, `${name}-3-faecher.png`) });
  ok("Gegenstände per Antippen, Ziehen und Tauschen in die Fächer gelegt");

  // ---- Text läuft nicht unter ein Fach
  await tippe("#text"); await page.keyboard.press("Control+End");
  await page.locator("#text").pressSequentially(" voll".repeat(90));
  const t = await page.evaluate(() => ({ l: document.querySelector("#text").value.length }));
  const unter = await page.evaluate(() => {
    const s = document.querySelector("#rolle").getBoundingClientRect().width / 207, sp = document.querySelector("#spiegel");
    const knoten = sp.firstChild, o = sp.getBoundingClientRect(), r0 = document.querySelector("#text").getBoundingClientRect(), r = document.createRange();
    let n = 0;
    for (const w of document.querySelector("#text").value.matchAll(/\S+/g)) {
      r.setStart(knoten, w.index); r.setEnd(knoten, w.index + w[0].length);
      for (const c of r.getClientRects()) {
        const x = r0.left + c.left - o.left, y = r0.top + c.top - o.top + 2 * s;
        for (const e of document.querySelectorAll("#faecher .fach")) { const k = e.getBoundingClientRect(); if (x < k.right && x + c.width > k.left && y < k.bottom && y + 8 * s > k.top) n++; }
      }
    }
    return n;
  });
  assert.equal(unter, 0); assert.ok(t.l > 100, t.l);
  await page.screenshot({ path: join(aus, `${name}-3b-umfluss.png`) });
  ok(`Voll geschrieben (${t.l} Zeichen): kein Wort liegt unter einem Fach`);

  // ---- Zuklappen, neu laden
  await tippe("#x"); await page.waitForTimeout(1200);
  assert.equal(await page.getAttribute("#rolle", "data-bild"), "1");
  assert.equal(await page.locator("#beutel.leer").count(), 1);
  await page.screenshot({ path: join(aus, `${name}-4-zu.png`) });
  await tippe("#bild"); await offen();
  ok("Schließen rollt ein, Antippen rollt wieder aus");

  const vorher = await faecher();
  await page.reload(); await offen();
  assert.equal(await page.inputValue("#titel"), "Mein Testament");
  assert.deepEqual(await faecher(), vorher);
  assert.equal(await inhalt("faecher", 0), "brot:7");
  ok("Text, Fachpositionen und Inhalt bleiben nach Neuladen erhalten");

  // ---- entfernen gibt den Inhalt zurück, viele Fächer, Raster
  await tippe("#b-neu");
  await tippe("#b-setzen"); await tippe("#b-raster");
  await tippeAn(await punkt(31, 43)); await tippeAn(await punkt(49, 43));
  await tippe("#b-setzen");
  await tippeAn(await mitte(q("beutel", 0))); await tippeAn(await mitte(q("faecher", 0)));
  await tippe("#b-setzen"); await tippeAn(await mitte(q("faecher", 0))); await page.waitForTimeout(80);
  assert.equal((await faecher()).length, 1);
  assert.ok((await page.locator("#beutel img[alt=edelstein]").count()) === 1);
  ok("Entfernen eines belegten Fachs legt den Inhalt zurück ins Inventar");

  for (let r = 0; r < 8; r++) for (let c = 0; c < 9; c++) if (!(r === 0 && c === 1)) await tippeAn(await punkt(31 + c * 18, 43 + r * 18));
  f = await faecher();
  assert.equal(f.length, 72); assert.equal(ueberlappung(f), false);
  assert.ok(f.every((v) => (v.x - 22) % 18 === 0 && (v.y - 34) % 18 === 0));
  await page.screenshot({ path: join(aus, `${name}-5-viele.png`) });
  ok("Beliebig viele: 72 Fächer mit Einrasten gesetzt, alle im Raster");

  assert.deepEqual(fehler, []);
  assert.deepEqual(netz, []);
  ok("Keine Konsolenfehler, kein einziger Netzzugriff");
  await ctx.close();
}
await browser.close();
console.log(`\n${n} Prüfungen bestanden. Bilder: ${aus}`);
