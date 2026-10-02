#!/usr/bin/env node
/* tools/recolor.js — one-off v2 conversion: the old single-orange highlight literals of the shots become the scene accent.
 *   #ff7a1a            -> var(--acc)           (CSS background: gradient acc -> acc2)
 *   rgba(255,122,26,a) -> color-mix(in srgb, var(--acc) a%, transparent)
 *   #ffc79a            -> color-mix(in srgb, var(--acc) 40%, #ffffff)
 *   #7a3c10 / #a85416 / #c4651b -> darker mixes of the accent
 * The robot and the live numbers are not affected (they come from lib/robot.css and lib/theme.css).
 * Usage: node tools/recolor.js [N-M]   (default: all shots). Idempotent. */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const arg = process.argv[2] || '1-100';
const [a, b] = arg.split('-').map(Number);
let total = 0;
for (let id = a; id <= (b || a); id++) {
  const f = path.join(ROOT, 'shots', String(id).padStart(3, '0') + '.html');
  if (!fs.existsSync(f)) continue;
  let s = fs.readFileSync(f, 'utf8');
  const before = s;
  const conv = (t, css) => {
    t = t.replace(/rgba\(\s*255\s*,\s*122\s*,\s*26\s*,\s*([\d.]+)\s*\)/g, (m, al) => `color-mix(in srgb, var(--acc) ${Math.round(parseFloat(al) * 100)}%, transparent)`);
    if (css) t = t.replace(/(background(?:-color)?\s*:\s*)#ff7a1a\b/gi, '$1linear-gradient(135deg, var(--acc), var(--acc2))');
    t = t.replace(/#ff7a1a\b/gi, 'var(--acc)');
    t = t.replace(/#ffc79a\b/gi, 'color-mix(in srgb, var(--acc) 40%, #ffffff)');
    t = t.replace(/#7a3c10\b/gi, 'color-mix(in srgb, var(--acc) 45%, #0d0d0d)').replace(/#a85416\b/gi, 'color-mix(in srgb, var(--acc) 65%, #0d0d0d)').replace(/#c4651b\b/gi, 'color-mix(in srgb, var(--acc) 78%, #0d0d0d)');
    return t;
  };
  // CSS blocks get the gradient rule, everything else (markup, scripts) only the colour swap
  s = s.replace(/(<style[^>]*>)([\s\S]*?)(<\/style>)/g, (m, o, body, c) => o + conv(body, true) + c);
  const parts = s.split(/(<style[^>]*>[\s\S]*?<\/style>)/g);
  s = parts.map((p) => (p.startsWith('<style') ? p : conv(p, false))).join('');
  if (s !== before) { fs.writeFileSync(f, s); total++; }
}
console.log('recoloured', total, 'shot file(s)');
