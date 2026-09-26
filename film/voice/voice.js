#!/usr/bin/env node
/* voice/voice.js — the narration, spoken by an offline TTS (Piper).
 *
 *   npm run voice
 *
 * 1. reads the narration lines (text, speaker, start frame) from timeline.json
 * 2. synthesises every line with Piper (voice/tts.py):
 *      narrator: en_US "ryan" (high),  calm pace (length scale 1.12)
 *      Blink:    en_US "ryan" (medium), pitched up 3 semitones, same tempo
 * 3. trims silence, resamples to 48 kHz, levels every line to the same loudness
 * 4. measures each line and writes its length (frames) back to timeline.json
 * 5. checks that every line fits its window (never speeds anything up:
 *    a line that does not fit is reported and its text must be shortened)
 * 6. writes voice/script.json, voice/script.srt and the full-length
 *    voice track voice/voice.wav (lines placed at their start frames)
 *
 * Models (not in the repository, ~250 MB) are fetched on first run from
 * the Piper project's GitHub releases into voice/models/.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const VOICE = __dirname;
const TL = path.join(ROOT, 'timeline.json');
const T = JSON.parse(fs.readFileSync(TL, 'utf8'));
const FPS = 30, SR = 48000;

const MODELS = {
  narrator: { name: 'en-us-ryan-high', length: 1.12, pitch: 1 },
  blink: { name: 'en-us-ryan-medium', length: 1.0, pitch: Math.pow(2, 3 / 12) },
};

// Words the TTS should say differently from the subtitle.
const SAY = {
  'So... what will you type?': 'So. What will you type?',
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
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args]);
}
function duration(file) {
  return parseFloat(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]).toString());
}

function srtTime(sec) {
  const ms = Math.round(sec * 1000);
  const h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, s = Math.floor(ms / 1000) % 60, r = ms % 1000;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(r).padStart(3, '0')}`;
}

function main() {
  const raw = path.join(VOICE, 'raw');
  const lines = path.join(VOICE, 'lines');
  fs.mkdirSync(raw, { recursive: true });
  fs.mkdirSync(lines, { recursive: true });
  for (const m of Object.values(MODELS)) m.onnx = ensureModel(m.name);

  const only = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  const todo = T.narration.filter((l) => !only.length || only.includes(l.id));

  // 1+2: synthesise (a line is only re-synthesised when its text or voice changed)
  const key = (l) => JSON.stringify([SAY[l.text] || l.text, MODELS[l.who].name, MODELS[l.who].length]);
  const jobs = todo.filter((l) => {
    const stamp = path.join(raw, l.id + '.txt');
    return process.argv.includes('--all') || !fs.existsSync(stamp) || fs.readFileSync(stamp, 'utf8') !== key(l);
  }).map((l) => {
    const m = MODELS[l.who];
    return { id: l.id, key: key(l), text: SAY[l.text] || l.text, model: path.relative(ROOT, m.onnx), length_scale: m.length, out: path.relative(ROOT, path.join(raw, l.id + '.wav')) };
  });
  if (jobs.length) {
    execFileSync('python3', [path.join(VOICE, 'tts.py')], { cwd: ROOT, input: JSON.stringify(jobs), stdio: ['pipe', 'ignore', 'inherit'] });
    for (const j of jobs) fs.writeFileSync(path.join(raw, j.id + '.txt'), j.key);
  }
  console.log(`synthesised ${jobs.length} line(s)`);

  // 3: trim, pitch (Blink), resample, level
  for (const l of todo) {
    const m = MODELS[l.who];
    const src = path.join(raw, l.id + '.wav');
    const dst = path.join(lines, l.id + '.wav');
    const trim = 'silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.02,areverse,silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.06,areverse';
    const pitch = m.pitch !== 1 ? `,asetrate=22050*${m.pitch.toFixed(5)},aresample=22050,atempo=${(1 / m.pitch).toFixed(5)}` : '';
    const af = `${trim}${pitch},aresample=${SR}:filter_size=64,loudnorm=I=-18:TP=-2:LRA=7,aresample=${SR},adelay=10|10,apad=pad_dur=0.05`;
    ff(['-i', src, '-af', af, '-ac', '1', '-ar', String(SR), '-c:a', 'pcm_s16le', dst]);
  }

  // 4+5: measure and check
  const all = T.narration.slice().sort((a, b) => a.start - b.start);
  const problems = [];
  for (const l of T.narration) {
    const file = path.join(lines, l.id + '.wav');
    if (!fs.existsSync(file)) continue;
    l.sec = +duration(file).toFixed(3);
    l.dur = Math.ceil(l.sec * FPS);
  }
  all.forEach((l, i) => {
    const sc = T.scenes.find((s) => s.id === l.scene);
    const end = l.start + l.dur - 1;
    const next = all[i + 1];
    if (end > sc.end) problems.push(`${l.id} "${l.text}" ends F${end}, scene ${sc.id} ends F${sc.end}`);
    if (next && end >= next.start - 4) problems.push(`${l.id} "${l.text}" ends F${end}, next line ${next.id} starts F${next.start} (needs ${end - next.start + 5} frames)`);
    if (end >= 17940) problems.push(`${l.id} runs into the final silence`);
  });

  fs.writeFileSync(TL, JSON.stringify(T, null, 1));
  execFileSync('node', [path.join(ROOT, 'tools', 'timeline.js'), '--force'], { stdio: 'inherit' });

  // 6: script.json, script.srt, voice.wav
  const script = all.map((l) => ({
    id: l.id, scene: l.scene, who: l.who, text: l.text, say: SAY[l.text] || undefined,
    startFrame: l.start, frames: l.dur, startSec: +((l.start - 1) / FPS).toFixed(3), sec: l.sec,
    file: `voice/lines/${l.id}.wav`, voice: MODELS[l.who].name + (l.who === 'blink' ? ' (+3 semitones)' : ''),
  }));
  fs.writeFileSync(path.join(VOICE, 'script.json'), JSON.stringify(script, null, 1));
  const HOLD = 14;
  const srt = script.map((l, i) => {
    const next = script[i + 1];
    let endF = l.startFrame + l.frames + HOLD;
    if (next && endF > next.startFrame) endF = next.startFrame;
    return `${i + 1}\n${srtTime((l.startFrame - 1) / FPS)} --> ${srtTime((endF - 1) / FPS)}\n${l.text}\n`;
  }).join('\n');
  fs.writeFileSync(path.join(VOICE, 'script.srt'), srt);

  // full-length voice track: each line at (start - 1) / 30 s
  const total = T.frames / FPS;
  const inputs = [];
  const filters = [];
  script.forEach((l, i) => {
    inputs.push('-i', path.join(ROOT, l.file));
    const ms = Math.round(((l.startFrame - 1) / FPS) * 1000);
    filters.push(`[${i}]adelay=${ms}|${ms}[d${i}]`);
  });
  const mix = script.map((_, i) => `[d${i}]`).join('') + `amix=inputs=${script.length}:normalize=0:dropout_transition=0,apad=whole_dur=${total},atrim=0:${total}[out]`;
  ff([...inputs, '-filter_complex', filters.join(';') + ';' + mix, '-map', '[out]', '-ac', '1', '-ar', String(SR), '-c:a', 'pcm_s16le', path.join(VOICE, 'voice.wav')]);

  console.log(`voice: ${script.length} lines, ${script.reduce((a, l) => a + l.sec, 0).toFixed(1)} s of speech, voice/voice.wav written`);
  if (problems.length) {
    console.log('LINES THAT DO NOT FIT (shorten the text or move the start frame):\n  ' + problems.join('\n  '));
    process.exitCode = 2;
  } else console.log('all lines fit their windows');
}

main();
