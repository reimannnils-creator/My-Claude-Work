#!/usr/bin/env node
/* tools/make-timeline.js — builds timeline.json from the plan.
 *
 *   tools/plan.js          scenes, shots (lengths + ideas), narration starts, live code
 *   tools/narration.js     the spoken lines
 *   voice/durations.json   measured length of every voice line (voice/voice.js)
 *   timeline.json          the result: the single source of truth
 *
 * Then run tools/timeline.js (validation + lib/timeline.js for the shots).
 * Sound cues of the shots (timeline.json "sfx") are kept; tools/collect.js
 * refreshes them.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const plan = require('./plan.js');
const lines = require('./narration.js');
const durFile = path.join(ROOT, 'voice', 'durations.json');
const durs = fs.existsSync(durFile) ? JSON.parse(fs.readFileSync(durFile, 'utf8')) : {};
const old = fs.existsSync(path.join(ROOT, 'timeline.json')) ? JSON.parse(fs.readFileSync(path.join(ROOT, 'timeline.json'), 'utf8')) : {};

const FPS = 40;
const T = {
  title: 'Claude, Explained: A Written Movie',
  fps: FPS,
  width: 1920,
  height: 1080,
  frames: 24000,
  bpm: 120,
  framesPerBeat: 20,
  framesPerBar: 80,
  silenceFrom: 23921,
  note: 'All frame numbers in this file are FILM frames, 1-based (F1 .. F24000), like the scene table. Inside a shot, local frames are 0-based: local f = F - shot.start. 40 fps, 120 BPM: 1 beat = 20 frames, 1 bar = 80 frames.',
  scenes: [],
  shots: [],
  livecode: [],
  narration: [],
  music: [],
  sfx: old.sfx || [],
};

let F = 1;
let id = 0;
for (const sc of plan.scenes) {
  const first = id + 1;
  const start = F;
  for (const sh of sc.shots) {
    id++;
    T.shots.push({ id, scene: sc.id, start: F, frames: sh.frames, title: sh.title, theme: plan.SHOT_THEME[id] || plan.SCENE_THEME[sc.id], idea: sh.idea });
    F += sh.frames;
  }
  T.scenes.push({ id: sc.id, start, end: F - 1, shots: [first, id], name: sc.name, theme: plan.SCENE_THEME[sc.id], content: sc.content });
  T.music.push({ scene: sc.id, character: sc.name, desc: sc.music });
}

for (const l of lines) {
  const sc = T.scenes.find((s) => s.id === l.scene);
  if (AT(l.id) === undefined) throw new Error('no start (AT) for line ' + l.id);
  const o = { id: l.id, scene: l.scene, start: sc.start + AT(l.id), who: l.who, text: l.text };
  if (l.say) o.say = l.say;
  if (durs[l.id]) { o.sec = durs[l.id].sec; o.dur = durs[l.id].dur; }
  T.narration.push(o);
}
function AT(id) { return plan.AT[id]; }
for (const id of Object.keys(plan.AT)) if (!lines.find((l) => l.id === id)) console.warn('plan.AT has a line that does not exist: ' + id);
T.narration.sort((a, b) => a.start - b.start);

for (const lc of plan.livecode) {
  const shot = T.shots.find((s) => s.id === lc.shot);
  const keys = {};
  for (const [prop, ks] of Object.entries(lc.keys)) keys[prop] = ks.map(([f, v, ease]) => (ease ? { F: shot.start + f, v, ease } : { F: shot.start + f, v }));
  const o = { id: lc.id, scene: lc.scene, shots: [lc.shot], line: lc.line, bind: lc.bind, dp: lc.dp, type: shot.start + lc.type, fade: lc.fade.map((f) => shot.start + f), plan: lc.plan, keys };
  for (const k of ['hl', 'readout', 'bindText', 'pulse', 'framesPerChar', 'placeholder']) if (lc[k] !== undefined) o[k] = lc[k];
  T.livecode.push(o);
}

require('child_process').execFileSync('node', [path.join(__dirname, 'credits.js')], { stdio: 'inherit' });
// pretty-print through tools/timeline.js (validates + publishes lib/timeline.js)
fs.writeFileSync(path.join(ROOT, 'timeline.json'), JSON.stringify(T, null, 1));
require('child_process').execFileSync('node', [path.join(__dirname, 'timeline.js'), ...process.argv.slice(2)], { stdio: 'inherit' });
