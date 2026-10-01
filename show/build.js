#!/usr/bin/env node
/* build.js — assembly: video segments + music + sound effects + voice
 *            -> claude-explained.mp4
 *
 *   node build.js            final: render/segments/*.mp4 -> claude-explained.mp4
 *   node build.js --preview  preview: render/preview/*.mp4 -> render/preview.mp4
 *
 * 1. joins the 100 shot segments in order without re-encoding (concat demuxer)
 * 2. makes sure the audio stems exist (audio/music.wav, audio/sfx.wav,
 *    voice/voice.wav) — rendered from formulas / TTS if missing
 * 3. mixes: the music is ducked automatically under the voice (side-chain
 *    compressor keyed by the voice track), sound effects on top, then the
 *    whole mix is normalised to -16 LUFS (two-pass loudnorm) and gated to
 *    digital silence from F23921
 * 4. muxes H.264 + AAC 48 kHz, checks frames / duration with ffprobe
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = __dirname;
const T = JSON.parse(fs.readFileSync(path.join(ROOT, 'timeline.json'), 'utf8'));
const PREVIEW = process.argv.includes('--preview');
const SEG = path.join(ROOT, 'render', PREVIEW ? 'preview' : 'segments');
const OUT = PREVIEW ? path.join(ROOT, 'render', 'preview.mp4') : path.join(ROOT, 'claude-explained.mp4');
const TMP = path.join(ROOT, 'render', 'build');
const pad = (n) => String(n).padStart(3, '0');
const SILENCE = (T.silenceFrom - 1) / T.fps; // F23921 starts at exactly 598.000 s
const DURATION = T.frames / T.fps;

function ff(args, opts = {}) {
  return execFileSync('ffmpeg', ['-nostdin', '-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: ['ignore', 'pipe', 'inherit'], ...opts });
}
function probe(args) {
  return execFileSync('ffprobe', ['-v', 'error', ...args]).toString().trim();
}
function step(msg) { console.log('• ' + msg); }

function concatVideo() {
  const missing = T.shots.filter((s) => !fs.existsSync(path.join(SEG, pad(s.id) + '.mp4')));
  if (missing.length) throw new Error('missing segments: ' + missing.map((s) => pad(s.id)).join(' ') + ' — run record.js' + (PREVIEW ? ' --preview' : ''));
  const list = path.join(TMP, 'segments.txt');
  fs.writeFileSync(list, T.shots.map((s) => `file '${path.join(SEG, pad(s.id) + '.mp4')}'`).join('\n') + '\n');
  const video = path.join(TMP, PREVIEW ? 'video-preview.mp4' : 'video.mp4');
  step(`joining ${T.shots.length} segments without re-encoding`);
  ff(['-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', video]);
  return video;
}

function stems() {
  const music = path.join(ROOT, 'audio', 'music.wav');
  const sfx = path.join(ROOT, 'audio', 'sfx.wav');
  const voice = path.join(ROOT, 'voice', 'voice.wav');
  const newer = (a, list) => !fs.existsSync(a) || list.some((b) => fs.existsSync(b) && fs.statSync(b).mtimeMs > fs.statSync(a).mtimeMs);
  if (newer(music, [path.join(ROOT, 'audio', 'music.js'), path.join(ROOT, 'timeline.json')])) { step('rendering music from formulas'); execFileSync('node', [path.join(ROOT, 'audio', 'music.js')], { stdio: 'inherit' }); }
  if (newer(sfx, [path.join(ROOT, 'audio', 'sfx.js'), path.join(ROOT, 'timeline.json')])) { step('rendering sound effects'); execFileSync('node', [path.join(ROOT, 'audio', 'sfx.js')], { stdio: 'inherit' }); }
  if (!fs.existsSync(voice)) { step('synthesising the voice'); execFileSync('node', [path.join(ROOT, 'voice', 'voice.js')], { stdio: 'inherit' }); }
  return { music, sfx, voice };
}

function mix({ music, sfx, voice }) {
  step('mixing: music ducked under the voice, sound effects, voice');
  const raw = path.join(TMP, 'mix-raw.wav');
  // music -9 dB, then a side-chain compressor listens to the voice and pulls
  // the music down while someone speaks (automatic ducking)
  const fc = [
    '[0:a]volume=-9dB,aformat=channel_layouts=stereo[m]',
    '[2:a]aformat=channel_layouts=stereo,asplit=2[v1][v2]',
    '[m][v1]sidechaincompress=threshold=0.015:ratio=5:attack=25:release=450:knee=4:makeup=1[md]',
    '[1:a]volume=-4dB,aformat=channel_layouts=stereo[s]',
    '[v2]volume=0dB[v]',
    '[md][s][v]amix=inputs=3:normalize=0:dropout_transition=0,atrim=0:' + DURATION + '[out]',
  ].join(';');
  ff(['-i', music, '-i', sfx, '-i', voice, '-filter_complex', fc, '-map', '[out]', '-ar', '48000', '-c:a', 'pcm_s24le', raw]);

  step('measuring loudness (pass 1 of 2)');
  const err = execFileSync('bash', ['-c', `ffmpeg -nostdin -hide_banner -i "${raw}" -af "atrim=0:${SILENCE},loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json" -f null - 2>&1 | tail -n 14`]).toString();
  const m = JSON.parse(err.slice(err.indexOf('{'), err.lastIndexOf('}') + 1));
  step(`measured ${m.input_i} LUFS, true peak ${m.input_tp} dBTP -> normalising to -16 LUFS (pass 2)`);
  const out = path.join(TMP, 'mix.wav');
  const ln = `loudnorm=I=-16:TP=-1.5:LRA=11:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true`;
  // hard gate: digital silence from F23921
  ff(['-i', raw, '-af', `${ln},aresample=48000,volume=enable='gte(t,${SILENCE.toFixed(4)})':volume=0,atrim=0:${DURATION}`, '-ar', '48000', '-c:a', 'pcm_s16le', out]);
  return out;
}

function mux(video, audio) {
  step('muxing H.264 + AAC 48 kHz');
  ff(['-i', video, '-i', audio, '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k', '-ar', '48000',
    '-movflags', '+faststart', '-metadata', 'title=' + T.title, '-t', String(DURATION), OUT]);
}

function check() {
  const v = JSON.parse(probe(['-count_packets', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,r_frame_rate,nb_read_packets,pix_fmt,codec_name', '-of', 'json', OUT])).streams[0];
  const a = JSON.parse(probe(['-select_streams', 'a:0', '-show_entries', 'stream=codec_name,sample_rate,channels,duration', '-of', 'json', OUT])).streams[0];
  const dur = parseFloat(probe(['-show_entries', 'format=duration', '-of', 'csv=p=0', OUT]));
  // preview: every 4th frame of each shot (0, 4, 8 ...), so ceil(frames / 4) per shot
  const want = PREVIEW ? T.shots.reduce((a, s) => a + Math.ceil(s.frames / 4), 0) : T.frames;
  const loud = execFileSync('bash', ['-c', `ffmpeg -nostdin -hide_banner -i "${OUT}" -af ebur128=framelog=quiet -f null - 2>&1 | grep -E "^\\s+I:" | tail -1`]).toString().trim();
  console.log(`\n${path.relative(ROOT, OUT)}: ${v.codec_name} ${v.width}x${v.height} ${v.pix_fmt} ${v.r_frame_rate} fps, ${v.nb_read_packets} frames (expected ${want}), ` +
    `audio ${a.codec_name} ${a.sample_rate} Hz ${a.channels} ch, duration ${dur.toFixed(3)} s, loudness ${loud.replace(/\s+/g, ' ')}`);
  if (+v.nb_read_packets !== want) throw new Error('frame count mismatch');
}

function main() {
  fs.mkdirSync(TMP, { recursive: true });
  const t0 = Date.now();
  if (process.argv.includes('--audio-only')) { mix(stems()); console.log('audio: render/build/mix.wav'); return; }
  const video = concatVideo();
  const audio = mix(stems());
  mux(video, audio);
  check();
  console.log(`built in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
}

main();
