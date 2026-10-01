#!/usr/bin/env node
/* tools/check.js — final checks (section 13.7 of the brief)
 *   node tools/check.js [file.mp4]
 * - timeline.json: exactly 100 gap-free shots (tools/timeline.js)
 * - the film: 24000 frames, 40 fps, 1920x1080, 10:00, H.264 yuv420p, AAC 48 kHz
 * - audio in sync: the voice track's loudness envelope, cross-correlated
 *   with the film's audio, must peak at 0 ms offset
 * - silence from F23921
 * - stills around every scene change and every voice line start
 *   -> render/check/*.png (contact sheets)
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..');
const FILE = process.argv[2] || path.join(ROOT, 'claude-explained.mp4');
const T = JSON.parse(fs.readFileSync(path.join(ROOT, 'timeline.json'), 'utf8'));
const OUT = path.join(ROOT, 'render', 'check');
fs.mkdirSync(OUT, { recursive: true });
const sh = (cmd) => execFileSync('bash', ['-c', cmd], { maxBuffer: 1 << 30 }).toString().trim();
const results = [];
const ok = (name, pass, info) => { results.push({ name, pass, info }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}  ${info || ''}`); };

execFileSync('node', [path.join(ROOT, 'tools', 'timeline.js')], { stdio: 'inherit' });
ok('timeline: 100 gap-free shots', T.shots.length === 100 && T.shots.every((s, i) => s.start === (i ? T.shots[i - 1].start + T.shots[i - 1].frames : 1)) && T.shots.reduce((a, s) => a + s.frames, 0) === T.frames);

const v = JSON.parse(sh(`ffprobe -v error -count_packets -select_streams v:0 -show_entries stream=codec_name,width,height,pix_fmt,r_frame_rate,nb_read_packets -of json "${FILE}"`)).streams[0];
const a = JSON.parse(sh(`ffprobe -v error -select_streams a:0 -show_entries stream=codec_name,sample_rate,channels -of json "${FILE}"`)).streams[0];
const dur = parseFloat(sh(`ffprobe -v error -show_entries format=duration -of csv=p=0 "${FILE}"`));
ok('video codec H.264 yuv420p', v.codec_name === 'h264' && v.pix_fmt === 'yuv420p', `${v.codec_name} ${v.pix_fmt}`);
ok('1920x1080', v.width === 1920 && v.height === 1080, `${v.width}x${v.height}`);
ok('40 fps', v.r_frame_rate === T.fps + '/1', v.r_frame_rate);
ok('exactly ' + T.frames + ' frames', +v.nb_read_packets === T.frames, v.nb_read_packets);
ok('duration 10:00', Math.abs(dur - T.frames / T.fps) < 0.05, dur.toFixed(3) + ' s');
ok('audio AAC 48 kHz', a.codec_name === 'aac' && +a.sample_rate === 48000, `${a.codec_name} ${a.sample_rate} Hz ${a.channels} ch`);

// audio sync: envelope of the voice track vs envelope of the film audio (10 ms steps)
const py = `
import numpy as np, subprocess, json, sys
def pcm(src):
    raw = subprocess.run(['ffmpeg','-v','error','-i',src,'-ac','1','-ar','8000','-f','s16le','-'],capture_output=True).stdout
    return np.frombuffer(raw,dtype=np.int16).astype(float)/32768
film = pcm(sys.argv[1]); voice = pcm(sys.argv[2])
n = min(len(film), len(voice)) // 80 * 80
ef = np.sqrt((film[:n]**2).reshape(-1,80).mean(1)); ev = np.sqrt((voice[:n]**2).reshape(-1,80).mean(1))
ef -= ef.mean(); ev -= ev.mean()
best = max(range(-50,51), key=lambda k: float(np.dot(np.roll(ef,k), ev)))
tail = film[int((float(sys.argv[3]))*8000)+8:]
print(json.dumps({'lag_ms': best*10, 'tail_max': float(np.abs(tail).max()) if len(tail) else 0}))
`;
const r = JSON.parse(execFileSync('python3', ['-c', py, FILE, path.join(ROOT, 'voice', 'voice.wav'), String((T.silenceFrom - 1) / T.fps)]).toString());
ok('audio in sync with the voice track', Math.abs(r.lag_ms) <= 10, `offset ${r.lag_ms} ms`);
ok('silence from F' + T.silenceFrom, r.tail_max < 1e-3, `max ${r.tail_max.toExponential(1)}`);

// frames around scene changes and voice line starts
const grab = (frames, name) => {
  const sel = frames.map((F) => `eq(n\\,${F - 1})`).join('+');
  execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-y', '-i', FILE, '-vf', `select='${sel}',scale=480:270,tile=6x${Math.ceil(frames.length / 6)}`, '-frames:v', '1', '-vsync', '0', path.join(OUT, name)]);
};
const cuts = [];
for (const sc of T.scenes.slice(1)) cuts.push(sc.start - 1, sc.start);
for (let i = 0; i < cuts.length; i += 30) grab(cuts.slice(i, i + 30), `scene-changes-${i / 30 + 1}.png`);
const starts = T.narration.map((l) => l.start + 2);
for (let i = 0; i < starts.length; i += 30) grab(starts.slice(i, i + 30), `voice-starts-${i / 30 + 1}.png`);
ok('stills of scene changes and voice starts written', true, path.relative(ROOT, OUT));

fs.writeFileSync(path.join(OUT, 'check.json'), JSON.stringify(results, null, 1));
if (results.some((x) => !x.pass)) process.exit(1);
