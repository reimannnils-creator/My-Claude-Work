// Rendert die App-Symbole (SVG) für die nativen Pakete: native/icons/<id>/{win-256,mac-1024,ios-1024}.png
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const S = path.join(__dirname, '..'); const apps = JSON.parse(fs.readFileSync(path.join(S, 'tools/apps.json'), 'utf8')).map(a => ({ id: a.id, src: 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(S, 'shared/icons', a.icon + '.svg')).toString('base64') }));
apps.push({ id: 'openharness', src: 'data:image/png;base64,' + fs.readFileSync(path.join(S, 'shared/brand/openharness-logo-chat.png')).toString('base64') });
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  const shot = async (html, n, f) => { await p.setViewportSize({ width: n, height: n }); await p.setContent(`<style>*{margin:0;box-sizing:border-box}body{width:${n}px;height:${n}px;display:grid;place-items:center;background:transparent}img{object-fit:contain}</style>${html}`); await p.waitForFunction(() => [...document.images].every(i => i.complete)); await p.screenshot({ path: f, omitBackground: true }); };
  for (const a of apps) {
    const d = path.join(S, 'native/icons', a.id); fs.mkdirSync(d, { recursive: true });
    const bg = 'linear-gradient(#ffffff,#eceef2)';
    await shot(`<img src="${a.src}" style="width:248px;height:248px">`, 256, path.join(d, 'win-256.png'));
    await shot(`<div style="width:824px;height:824px;border-radius:186px;background:${bg};display:grid;place-items:center;box-shadow:0 10px 24px rgba(0,0,0,.28)"><img src="${a.src}" style="width:600px;height:600px"></div>`, 1024, path.join(d, 'mac-1024.png'));
    await shot(`<div style="width:1024px;height:1024px;background:${bg};display:grid;place-items:center"><img src="${a.src}" style="width:720px;height:720px"></div>`, 1024, path.join(d, 'ios-1024.png'));
  }
  await b.close(); console.log(apps.length, 'Symbole');
})();
