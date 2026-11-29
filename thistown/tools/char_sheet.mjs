// Renders a line-up of characters from several viewpoints, for checking character design.
// Usage: node tools/char_sheet.mjs <specs.json> <out.png> [view=front|three|side|back|head|face] [width] [height] [expr]
//   specs.json: array of character specs (see characters.js).  view: camera angle.
//   view=face renders the face sheet of all expressions (specs[0] used for skin/eyes/hair colour).
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { ({ chromium } = require('/opt/node-tools/node_modules/playwright')); }
const here = path.dirname(fileURLToPath(import.meta.url));
const [specPath, outPng, view = 'three', w = '1400', h = '700', expr] = process.argv.slice(2);
const specs = JSON.parse(fs.readFileSync(specPath, 'utf8'));
const browser = await chromium.launch({
  executablePath: fs.existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--allow-file-access-from-files'],
});
const page = await browser.newPage({ viewport: { width: +w, height: +h } });
page.on('console', (m) => { const t = m.text(); if (!/GL Driver|GPU stall/.test(t)) console.log('[page]', t); });
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
await page.goto('file://' + path.resolve(here, '../engine/player.html'));
const data = await page.evaluate(async ([chars, o]) => {
  await TT.loadAssets();
  const gl = document.getElementById('gl'); gl.width = o.w; gl.height = o.h;
  const R = new TT.Renderer(gl, { shadowSize: 2048, antialias: true });
  if (o.view === 'face') {
    const c = document.createElement('canvas'); const S = 256, cols = 7, ex = TT.FACE_EXPRESSIONS;
    c.width = S * cols; c.height = S * Math.ceil(ex.length * 2 / cols); const ctx = c.getContext('2d');
    const sp = chars[0], skin = TT.SKINS[sp.skin] || sp.skin || TT.SKINS.yellow;
    const hc = (sp.hair && (TT.HAIRS[sp.hair.color] || sp.hair.color)) || TT.HAIRS.brown;
    ex.forEach((e, i) => [false, true].forEach((bl, j) => {
      const k = i * 2 + j, cx = (k % cols) * S, cy = Math.floor(k / cols) * S;
      const t = R.texture('ft' + k + skin, 512, (cc, SS) => { cc.fillStyle = skin; cc.fillRect(0, 0, SS, SS); TT.drawFace(cc, SS, e, bl, { skin, brow: TT.shade(hc, -0.25), eyes: sp.eyes, lashes: !!sp.lashes }); });
      // draw via a temp canvas instead of GL: repaint directly
      const tc = document.createElement('canvas'); tc.width = tc.height = 512; const tx = tc.getContext('2d'); tx.fillStyle = skin; tx.fillRect(0, 0, 512, 512);
      TT.drawFace(tx, 512, e, bl, { skin, brow: TT.shade(hc, -0.25), eyes: sp.eyes, lashes: !!sp.lashes });
      ctx.drawImage(tc, cx, cy, S, S); ctx.fillStyle = '#000'; ctx.font = '14px sans-serif'; ctx.fillText(e + (bl ? ' (blink)' : ''), cx + 6, cy + 16);
    }));
    return c.toDataURL('image/png');
  }
  const root = new TT.Node('root');
  const floor = new TT.Node(); floor.mesh = R.rbox(60, 0.5, 60, 0.05); floor.mat = TT.mat({ color: '#d9dde2', spec: 0.04 }); floor.pos = [0, -0.5, 0]; root.add(floor);
  const n = chars.length, sp = o.spacing;
  chars.forEach((spec, i) => {
    const c = new TT.Character(R, spec);
    if (o.expr) c.setFace(o.expr, false);
    const pose = Object.assign({}, TT.Clips[spec.clip || 'idle'](0.4), { x: (i - (n - 1) / 2) * sp, yaw: o.yaw });
    c.setPose(pose); root.add(c.root);
  });
  const V = {
    front: { yaw: 0, d: 1, h: 1.0, ty: 3.2 }, three: { yaw: 0.6, d: 1, h: 1.0, ty: 3.2 }, side: { yaw: 1.5, d: 1, h: 1.0, ty: 3.2 }, back: { yaw: 3.1, d: 1, h: 1.0, ty: 3.2 }, head: { yaw: 0.35, d: 0.45, h: 0.16, ty: 4.5 },
  }[o.view] || { yaw: 0.6, d: 1, h: 1, ty: 3.2 };
  const asp = o.w / o.h, fov = o.view === 'head' ? 0.5 : 0.62;
  const halfW = (n * sp) / 2 + (o.view === 'head' ? 0.2 : 1.6);
  const dist = Math.max(8, halfW / (Math.tan(fov / 2) * asp));
  const ty = o.view === 'head' ? 4.35 : 2.55;
  const cam = { pos: [0, ty + (o.view === 'head' ? 0.2 : 0.6), dist], target: [0, ty, 0], fov };
  const env = TT.makeEnv('day', 'clear', false); env.pointLights = [];
  R.render(root, cam, env, 0);
  return gl.toDataURL('image/png');
}, [specs, { w: +w, h: +h, view, spacing: view === 'head' ? 2.4 : 3.6, yaw: ({ front: 0, three: 0.6, side: 1.5, back: 3.14, head: 0.3, face: 0 })[view] || 0, expr }]);
fs.writeFileSync(outPng, Buffer.from(data.split(',')[1], 'base64'));
console.log('wrote', outPng);
await browser.close();
