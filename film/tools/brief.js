#!/usr/bin/env node
/* tools/brief.js 1 2 3 — prints the plan for the given scenes from timeline.json */
'use strict';
const T = require('../timeline.json');
const ids = process.argv.slice(2).map(Number);
const out = [];
for (const id of ids) {
  const sc = T.scenes.find((s) => s.id === id);
  out.push(`## Scene ${id} — ${sc.name}  (F${sc.start}–F${sc.end}, ${sc.end - sc.start + 1} frames)\n${sc.content}\n`);
  const m = (T.music || []).find((x) => x.scene === id);
  if (m) out.push(`Music: ${m.desc}\n`);
  out.push('Shots:');
  for (const s of T.shots.filter((x) => x.scene === id)) {
    out.push(`- **${String(s.id).padStart(3, '0')}** F${s.start}–F${s.start + s.frames - 1} (${s.frames} frames, local 0–${s.frames - 1}) "${s.title}": ${s.idea}`);
  }
  out.push('\nNarration (subtitles appear automatically; start = film frame; dur = spoken length in frames):');
  for (const l of T.narration.filter((x) => x.scene === id)) {
    const shot = T.shots.find((s) => l.start >= s.start && l.start < s.start + s.frames);
    out.push(`- ${l.id} F${l.start}–F${l.start + l.dur - 1} (shot ${shot.id} local ${l.start - shot.start}–${l.start + l.dur - 1 - shot.start}) ${l.who === 'blink' ? 'BLINK' : 'narrator'}: "${l.text}"`);
  }
  const lcs = (T.livecode || []).filter((x) => x.scene === id);
  if (lcs.length) {
    out.push('\nLive code lines (timeline.json livecode):');
    for (const l of lcs) out.push(`- id \`${l.id}\` line \`${l.line}\` shots ${l.shots.join(',')}; types from F${l.type} (done F${l.type + 2 * (l.line.length - 1)}), fade ${l.fade ? 'F' + l.fade.join('–F') : '-'}; bind ${JSON.stringify(l.bind || {})}${l.readout ? ' readout ' + JSON.stringify(l.readout) : ''}${l.hl ? ' highlight ' + JSON.stringify(l.hl) : ''}${l.bindText ? ' bindText ' + JSON.stringify(l.bindText) : ''}${l.pulse ? ' pulse ' + l.pulse : ''}\n  keys: ${JSON.stringify(l.keys)}\n  plan: ${l.plan}`);
  }
  out.push('');
}
console.log(out.join('\n'));
