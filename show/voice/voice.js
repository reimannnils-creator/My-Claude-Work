#!/usr/bin/env node
/* voice/voice.js — the narration, spoken by an offline TTS (Piper).
 *
 *   npm run voice                 synthesise what changed, then assemble
 *   node voice/voice.js --measure only synthesise + measure (no timeline needed)
 *   node voice/voice.js n05 n06   only these lines
 *   node voice/voice.js --all     re-synthesise everything
 *
 * 1. reads the lines (text, speaker) from tools/narration.js
 * 2. synthesises every line with Piper (voice/tts.py):
 *      narrator: en_US "ryan" (high),   calm pace (length scale 1.10)
 *      robot:    en_US "ryan" (medium), pitched up 3 semitones, tempo preserved
 * 3. trims silence, resamples to 48 kHz, levels every line to the same loudness
 * 4. measures each line -> voice/durations.json (seconds + frames at the film's fps)
 * 5. assemble (needs timeline.json): checks that every line fits its window
 *    (never speeds anything up: a line that does not fit must be shortened),
 *    writes voice/script.json, voice/script.srt and the full-length voice
 *    track voice/voice.wav (lines placed at their start frames)
 *
 * Models (not in the repository, ~190 MB) are fetched on first run from the
 * Piper project's GitHub releases (tag v0.0.2) into voice/models/.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const VOICE = __dirname;
const TL = path.join(ROOT, 'timeline.json');
const LINES = require('../tools/narration.js');
const SR = 48000;
const FPS = 40;

const MODELS = {
  narrator: { name: 'en-us-ryan-high', length: 1.1, pitch: 1 },
  robot: { name: 'en-us-ryan-medium', length: 1.0, pitch: Math.pow(2, 3 / 12) },
};

function ensureModel(name) {
  const onnx = path.join(VOICE, 'models', name + '.onnx');
  if (fs.existsSync(onnx)) return onnx;
  fs.mkdirSync(path.join(VOICE, 'models'), { recursive: true });
  const url = `https://github.com/rhasspy/piper/releases/download/v0.0.2/voice-${name}.tar.gz`;
  console.log('downloading', url);
  const tgz = path.join(VOICE, 'models', name + '.tar.gz');
  execFileSync('curl', ['-sSL', '-o', tgz, url], { stdio: 'inherit' });
  execFileSync('tar', ['xzf', tgz, '-C', path.join(VOICE, 'models'), '--wildcards', '*.onnx', '*.onnx.json']);
  fs.unlinkSync(tgz);
  return onnx;
}

function ff(args) {
  execFileSync('ffmpeg', ['-nostdin', '-hide_banner', '-loglevel', 'error', '-y', ...args]);
}
function duration(file) {
  return parseFloat(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]).toString());
}
function srtTime(sec) {
  const ms = Math.round(sec * 1000);
  const h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, s = Math.floor(ms / 1000) % 60, r = ms % 1000;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(r).padStart(3, '0')}`;
}

function synthesise() {
  const raw = path.join(VOICE, 'raw');
  const lines = path.join(VOICE, 'lines');
  fs.mkdirSync(raw, { recursive: true });
  fs.mkdirSync(lines, { recursive: true });
  for (const m of Object.values(MODELS)) m.onnx = ensureModel(m.name);

  const only = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  const todo = LINES.filter((l) => !only.length || only.includes(l.id));
  const say = (l) => l.say || l.text;
  const key = (l) => JSON.stringify([say(l), MODELS[l.who].name, MODELS[l.who].length]);

  // 1+2: synthesise (a line is only re-synthesised when its text or voice changed)
  const jobs = todo.filter((l) => {
    const stamp = path.join(raw, l.id + '.txt');
    return process.argv.includes('--all') || !fs.existsSync(stamp) || fs.readFileSync(stamp, 'utf8') !== key(l);
  }).map((l) => {
    const m = MODELS[l.who];
    return { id: l.id, key: key(l), text: say(l), model: path.relative(ROOT, m.onnx), length_scale: m.length, out: path.relative(ROOT, path.join(raw, l.id + '.wav')) };
  });
  if (jobs.length) {
    execFileSync('python3', [path.join(VOICE, 'tts.py')], { cwd: ROOT, input: JSON.stringify(jobs), stdio: ['pipe', 'ignore', 'inherit'] });
    for (const j of jobs) fs.writeFileSync(path.join(raw, j.id + '.txt'), j.key);
  }
  console.log(`synthesised ${jobs.length} line(s)`);

  // 3: trim, pitch (robot), resample, level
  const durFile = path.join(VOICE, 'durations.json');
  const durs = fs.existsSync(durFile) ? JSON.parse(fs.readFileSync(durFile, 'utf8')) : {};
  for (const l of todo) {
    const dst = path.join(lines, l.id + '.wav');
    if (!jobs.find((j) => j.id === l.id) && fs.existsSync(dst) && durs[l.id]) continue;
    const m = MODELS[l.who];
    const src = path.join(raw, l.id + '.wav');
    const trim = 'silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.02,areverse,silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.06,areverse';
    const pitch = m.pitch !== 1 ? `,asetrate=22050*${m.pitch.toFixed(5)},aresample=22050,atempo=${(1 / m.pitch).toFixed(5)}` : '';
    // (the default resampler with a long filter: soxr hangs after atempo, FIXES.md)
    const af = `${trim}${pitch},aresample=${SR}:filter_size=64,loudnorm=I=-18:TP=-2:LRA=7,aresample=${SR},adelay=10|10,apad=pad_dur=0.05`;
    ff(['-i', src, '-af', af, '-ac', '1', '-ar', String(SR), '-c:a', 'pcm_s16le', dst]);
    const sec = +duration(dst).toFixed(3);
    durs[l.id] = { sec, dur: Math.ceil(sec * FPS) };
  }
  fs.writeFileSync(durFile, JSON.stringify(durs, null, 1));
  const total = LINES.reduce((a, l) => a + (durs[l.id] ? durs[l.id].sec : 0), 0);
  console.log(`measured ${Object.keys(durs).length} lines, ${total.toFixed(1)} s of speech -> voice/durations.json`);
  return durs;
}

function assemble() {
  if (!fs.existsSync(TL)) return console.log('no timeline.json yet: only measured');
  const T = JSON.parse(fs.readFileSync(TL, 'utf8'));
  const FR = T.fps;
  const lines = path.join(VOICE, 'lines');
  const all = T.narration.slice().sort((a, b) => a.start - b.start);
  const problems = [];
  const silenceFrom = T.silenceFrom;
  all.forEach((l, i) => {
    const sc = T.scenes.find((s) => s.id === l.scene);
    const end = l.start + l.dur - 1;
    const next = all[i + 1];
    if (end > sc.end) problems.push(`${l.id} "${l.text}" ends F${end}, scene ${sc.id} ends F${sc.end}`);
    if (next && end >= next.start - 4) problems.push(`${l.id} "${l.text}" ends F${end}, next line ${next.id} starts F${next.start} (needs ${end - next.start + 5} frames)`);
    if (end >= silenceFrom - 4) problems.push(`${l.id} runs into the final silence`);
  });

  const script = all.map((l) => ({
    id: l.id, scene: l.scene, who: l.who, text: l.text, say: l.say || undefined,
    startFrame: l.start, frames: l.dur, startSec: +((l.start - 1) / FR).toFixed(3), sec: l.sec,
    file: `voice/lines/${l.id}.wav`, voice: MODELS[l.who].name + (l.who === 'robot' ? ' (+3 semitones)' : ''),
  }));
  fs.writeFileSync(path.join(VOICE, 'script.json'), JSON.stringify(script, null, 1));
  const HOLD = 14;
  const srt = script.map((l, i) => {
    const next = script[i + 1];
    let endF = l.startFrame + l.frames + HOLD;
    if (next && endF > next.startFrame) endF = next.startFrame;
    return `${i + 1}\n${srtTime((l.startFrame - 1) / FR)} --> ${srtTime((endF - 1) / FR)}\n${l.text}\n`;
  }).join('\n');
  fs.writeFileSync(path.join(VOICE, 'script.srt'), srt);

  // full-length voice track: each line at (start - 1) / fps seconds
  const total = T.frames / FR;
  const inputs = [];
  const filters = [];
  script.forEach((l, i) => {
    inputs.push('-i', path.join(ROOT, l.file));
    const ms = Math.round(((l.startFrame - 1) / FR) * 1000);
    filters.push(`[${i}]adelay=${ms}|${ms}[d${i}]`);
  });
  const mix = script.map((_, i) => `[d${i}]`).join('') + `amix=inputs=${script.length}:normalize=0:dropout_transition=0,apad=whole_dur=${total},atrim=0:${total}[out]`;
  fs.writeFileSync(path.join(VOICE, 'raw', 'filter.txt'), filters.join(';') + ';' + mix);
  ff([...inputs, '-filter_complex_script', path.join(VOICE, 'raw', 'filter.txt'), '-map', '[out]', '-ac', '1', '-ar', String(SR), '-c:a', 'pcm_s16le', path.join(VOICE, 'voice.wav')]);

  console.log(`voice: ${script.length} lines, ${script.reduce((a, l) => a + l.sec, 0).toFixed(1)} s of speech, voice/voice.wav written`);
  if (problems.length) {
    console.log('LINES THAT DO NOT FIT (shorten the text or move the start frame):\n  ' + problems.join('\n  '));
    process.exitCode = 2;
  } else console.log('all lines fit their windows');
}

synthesise();
if (!process.argv.includes('--measure')) assemble();
