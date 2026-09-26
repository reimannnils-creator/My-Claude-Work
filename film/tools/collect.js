#!/usr/bin/env node
/* tools/collect.js — gathers the sound cues every shot declares
 * (Shot.init({ id, sfx: [...] })) into timeline.json "sfx", so the audio
 * (audio/sfx.js) is placed on exactly the frames the pictures use.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..');
const file = path.join(ROOT, 'timeline.json');
const T = JSON.parse(fs.readFileSync(file, 'utf8'));
(async () => {
  const browser = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
  const all = [];
  for (const s of T.shots) {
    const f = path.join(ROOT, 'shots', String(s.id).padStart(3, '0') + '.html');
    if (!fs.existsSync(f)) continue;
    await page.goto('file://' + f + '?f=0');
    await page.waitForFunction(() => window.Shot && window.Shot.info, null, { timeout: 15000 }).catch(() => {});
    const cues = await page.evaluate(() => (window.Shot && window.Shot.sfx) || []);
    for (const c of cues) {
      if (c.F < s.start || c.F > s.start + s.frames - 1) console.warn(`shot ${s.id}: cue at F${c.F} is outside the shot`);
      all.push(c);
    }
  }
  await browser.close();
  T.sfx = all.sort((a, b) => a.F - b.F);
  fs.writeFileSync(file, JSON.stringify(T, null, 1));
  require('child_process').execFileSync('node', [path.join(__dirname, 'timeline.js'), '--force'], { stdio: 'inherit' });
  console.log(`collected ${all.length} sound cues from the shots`);
})();
