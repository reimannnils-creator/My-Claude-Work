/* Übersicht aller Vorlagen als PNG, gezeichnet mit dem Renderer der index.html.
 * Aufruf: node uebersicht.js /pfad/index.html /pfad/uebersicht.png
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

(async () => {
  const [html = 'index.html', out = 'uebersicht.png'] = process.argv.slice(2);
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto('file://' + path.resolve(html));
  await page.waitForFunction(() => window.__BK__ && window.__BK__.ready);
  const url = await page.evaluate(() => {
    const K = 2, WIDTH = 2400, GAP = 28, PAD = 32;
    const groups = [...new Set(DATA.templates.map(t => t.group))];
    const boxes = [];
    let y = 96;
    for (const g of groups) {
      boxes.push({ head: g, y });
      y += 46;
      let row = [], w = 0;
      const flush = () => {
        if (!row.length) return;
        const height = Math.max(...row.map(c => c.h));
        let x = PAD;
        for (const c of row) { boxes.push({ ...c, x, y }); x += c.w + GAP; }
        y += height + 56; row = []; w = 0;
      };
      for (const t of DATA.templates.filter(t => t.group === g)) {
        const canvas = __BK__.renderDoc(__BK__.templateDoc(t)).canvas;
        const c = { t, canvas, w: canvas.width * K, h: canvas.height * K };
        if (row.length && w + c.w > WIDTH - 2 * PAD) flush();
        row.push(c); w += c.w + GAP;
      }
      flush();
    }
    const out = document.createElement('canvas');
    out.width = WIDTH; out.height = y;
    const x = out.getContext('2d');
    x.imageSmoothingEnabled = false;
    x.fillStyle = '#2f3136'; x.fillRect(0, 0, out.width, out.height);
    x.fillStyle = '#fff'; x.font = 'bold 34px sans-serif';
    x.fillText('Container-Baukasten: ' + DATA.templates.length + ' Vorlagen (2×)', PAD, 54);
    x.fillStyle = '#b8bac0'; x.font = '18px sans-serif';
    x.fillText('Aus den originalen Vanilla-Dateien (bedrock-samples ' + DATA.version + ') berechnet. Texturen © Mojang.', PAD, 82);
    for (const b of boxes) {
      if (b.head) {
        x.fillStyle = '#7fd35a'; x.font = 'bold 24px sans-serif'; x.fillText(b.head, PAD, b.y + 26);
        x.fillStyle = '#4a4d55'; x.fillRect(PAD, b.y + 36, WIDTH - 2 * PAD, 2);
        continue;
      }
      x.drawImage(b.canvas, b.x, b.y, b.w, b.h);
      x.fillStyle = '#fff'; x.font = '18px sans-serif';
      x.fillText(b.t.name + '  ' + b.t.w + '×' + b.t.h, b.x, b.y + b.h + 24);
    }
    return out.toDataURL('image/png');
  });
  fs.writeFileSync(out, Buffer.from(url.split(',')[1], 'base64'));
  await browser.close();
})();
