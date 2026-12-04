// Bildschirmfotos der Web-Version (Lauf 3) (live, /demo) in Safari-Technik (WebKit) mit Apple-Systemschrift.
import { webkit, devices } from "playwright";
import { mkdirSync } from "node:fs";

const BASE = process.env.BASE || "https://straw-mind-core-59f7a383.base44.app";
const OUT = "/tmp/webshots";
mkdirSync(OUT, { recursive: true });

const phone = { ...devices["iPhone 15 Pro"] };
const ipad = { ...devices["iPad Pro 11 landscape"] };
const laptop = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 };
const pc = { viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 };

const SHOTS = [
  ["01-Handy-Chat-leer", phone, "/demo#/chat"],
  ["02-Handy-Chat", phone, "/demo#/chat/c1"],
  ["03-Handy-Sprachmodus", phone, "/demo?voice=speaking#/chat/ad"],
  ["04-Handy-Apps", phone, "/demo#/apps"],
  ["05-Handy-Abo-Empfohlen", phone, "/demo?paywall=1#/chat"],
  ["06-Handy-Einstellungen", phone, "/demo#/settings"],
  ["07-iPad-Chat", ipad, "/demo#/chat/c2"],
  ["08-iPad-WidgetGen", ipad, "/demo#/apps/widgetgen"],
  ["09-iPad-Agent", ipad, "/demo#/agent"],
  ["10-iPad-Sprachmodus", ipad, "/demo?voice=speaking#/chat/ad"],
  ["11-Laptop-Chat", laptop, "/demo#/chat/c1"],
  ["12-Laptop-Agent-Detail", laptop, "/demo#/agent/t1"],
  ["13-Laptop-Apps", laptop, "/demo#/apps"],
  ["14-Laptop-Anmeldung", laptop, "/login?returnTo=%2Fapp"],
  ["15-PC-Chat", pc, "/demo#/chat/c2"],
  ["16-PC-Abo-Empfohlen", pc, "/demo?paywall=1#/chat"],
  ["17-PC-Einstellungen", pc, "/demo#/settings"],
];

const browser = await webkit.launch();
for (const [name, dev, path] of SHOTS) {
  const ctx = await browser.newContext({ ...dev, locale: "de-DE", timezoneId: "Europe/Berlin" });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  try {
    await page.goto(BASE + path, { waitUntil: "networkidle", timeout: 60000 });
  } catch (e) { errors.push("goto: " + e.message); }
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${OUT}/${name}.png` });
  console.log(name, errors.length ? "FEHLER " + errors.join(" | ") : "ok");
  await ctx.close();
}
await browser.close();
