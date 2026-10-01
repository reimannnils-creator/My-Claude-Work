#!/usr/bin/env node
/* tools/timeline.js — validate timeline.json and publish it to the shots.
 *
 * timeline.json is the single source of truth. Shots are plain files that
 * must also work from file://, where fetch() of JSON is not allowed, so this
 * tool writes the same data to lib/timeline.js (window.TIMELINE = {...}).
 *
 * Checks: exactly 100 shots, gap-free, each a multiple of 20 frames (1 beat) and at
 * least 80, every scene's shots add up to the scene, 24000 frames in total,
 * narration lines inside their scenes and not overlapping.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const file = path.join(ROOT, 'timeline.json');
const T = JSON.parse(fs.readFileSync(file, 'utf8'));

const errors = [];
const err = (m) => errors.push(m);

// shots
if (T.shots.length !== 100) err(`expected 100 shots, found ${T.shots.length}`);
let F = 1;
T.shots.forEach((s, i) => {
  if (s.id !== i + 1) err(`shot index ${i} has id ${s.id}`);
  if (s.start !== F) err(`shot ${s.id} starts at ${s.start}, expected ${F} (gap or overlap)`);
  if (s.frames % 20) err(`shot ${s.id}: ${s.frames} frames is not a multiple of 20`);
  if (s.frames < 80) err(`shot ${s.id}: ${s.frames} frames is shorter than 80`);
  s.end = s.start + s.frames - 1;
  F = s.start + s.frames;
});
if (F - 1 !== T.frames) err(`shots end at ${F - 1}, expected ${T.frames}`);
if (T.frames !== 24000 || T.fps !== 40) err('the film must be 24000 frames at 40 fps');
if (T.silenceFrom !== T.frames - 79) err('silence must start at F' + (T.frames - 79));

// scenes
T.scenes.forEach((sc) => {
  const shots = T.shots.filter((s) => s.scene === sc.id);
  const sum = shots.reduce((a, s) => a + s.frames, 0);
  if (sum !== sc.end - sc.start + 1) err(`scene ${sc.id}: shots add up to ${sum}, scene has ${sc.end - sc.start + 1}`);
  if (shots.length && shots[0].start !== sc.start) err(`scene ${sc.id}: first shot does not start at the scene start`);
  if (shots.length && (shots[0].id !== sc.shots[0] || shots[shots.length - 1].id !== sc.shots[1])) err(`scene ${sc.id}: shot range mismatch`);
  if ((sc.start - 1) % 20) err(`scene ${sc.id} does not start on a beat`);
});

// narration
const lines = T.narration.slice().sort((a, b) => a.start - b.start);
lines.forEach((l, i) => {
  const sc = T.scenes.find((s) => s.id === l.scene);
  if (!sc) return err(`line ${l.id}: unknown scene`);
  if (l.start < sc.start || l.start > sc.end) err(`line ${l.id} starts at ${l.start}, outside scene ${sc.id}`);
  if (l.dur) {
    const end = l.start + l.dur - 1;
    if (end > sc.end) err(`line ${l.id} ends at ${end}, after scene ${sc.id} ends (${sc.end})`);
    const next = lines[i + 1];
    if (next && end >= next.start - 4) err(`line ${l.id} (ends ${end}) runs into ${next.id} (starts ${next.start})`);
    if (end >= T.silenceFrom - 4) err(`line ${l.id} ends in the final silence`);
  }
  const words = l.text.split(/\s+/).length;
  if (words > 12) err(`line ${l.id} has ${words} words (max ~12)`);
});

// live code
(T.livecode || []).forEach((lc) => {
  if (lc.line.length < 10 || lc.line.length > 20) err(`livecode ${lc.id}: ${lc.line.length} chars (10-20)`);
  const typedEnd = lc.type + (lc.framesPerChar || 2) * (lc.line.length - 1);
  const stayUntil = lc.fade ? lc.fade[1] : Infinity;
  if (stayUntil - typedEnd < 60) /* the line must stay at least 60 frames after typing */ err(`livecode ${lc.id} stays only ${stayUntil - typedEnd} frames after typing`);
  const shot = T.shots.find((x) => x.id === lc.shots[0]);
  if (lc.fade && lc.fade[1] > shot.start + shot.frames - 1) err(`livecode ${lc.id} fades after its shot ends`);
  if (lc.type < shot.start) err(`livecode ${lc.id} types before its shot starts`);
  lc.typedEnd = typedEnd;
});

if (errors.length) {
  console.error('timeline.json has problems:\n  ' + errors.join('\n  '));
  if (!process.argv.includes('--force')) process.exit(1);
}

// pretty-print timeline.json: one object per line for shots and narration
function pretty(T) {
  const one = (o) => JSON.stringify(o);
  const out = [];
  out.push('{');
  const keys = Object.keys(T);
  keys.forEach((k, ki) => {
    const last = ki === keys.length - 1 ? '' : ',';
    const v = T[k];
    if (Array.isArray(v) && ['scenes', 'shots', 'narration', 'music', 'sfx'].includes(k)) {
      out.push(`  ${JSON.stringify(k)}: [`);
      v.forEach((o, i) => out.push('    ' + one(o) + (i < v.length - 1 ? ',' : '')));
      out.push('  ]' + last);
    } else if (Array.isArray(v) && k === 'livecode') {
      out.push(`  ${JSON.stringify(k)}: [`);
      v.forEach((o, i) => {
        const { keys: kk, ...rest } = o;
        const s = JSON.stringify(rest).slice(0, -1) + `,\n      "keys": ${JSON.stringify(kk)}}`;
        out.push('    ' + s + (i < v.length - 1 ? ',' : ''));
      });
      out.push('  ]' + last);
    } else {
      out.push(`  ${JSON.stringify(k)}: ${JSON.stringify(v)}${last}`);
    }
  });
  out.push('}');
  return out.join('\n') + '\n';
}

const clean = JSON.parse(JSON.stringify(T));
clean.shots.forEach((s) => delete s.end);
(clean.livecode || []).forEach((l) => delete l.typedEnd);
fs.writeFileSync(file, pretty(clean));
fs.writeFileSync(
  path.join(ROOT, 'lib', 'timeline.js'),
  '/* GENERATED from timeline.json by tools/timeline.js — do not edit. */\n' +
    'window.TIMELINE = ' + JSON.stringify(T) + ';\n'
);
console.log(`timeline ok: ${T.shots.length} shots, ${T.frames} frames, ${T.narration.length} narration lines, ${(T.livecode || []).length} live code lines`);
