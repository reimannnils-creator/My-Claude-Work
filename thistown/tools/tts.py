#!/usr/bin/env python3
"""ThisTown narration: turns raw TTS audio into tight, loud, clean voice clips and writes timings.json.

Raw clips: <workdir>/voice_raw/beat_00.mp3 (any ffmpeg-readable format), one per beat that has "say".
They come from the Claude_Hub text-to-speech tool (best quality, see docs/PIPELINE.md) or, if no raw clip
exists and --provider piper is given, from the local Piper voice (offline fallback).

  python3 tools/tts.py process stories/x.json work/x [--provider files|piper] [--speed 1.0]
  python3 tools/tts.py raw-name 3            -> prints beat_03
"""
import argparse
import glob
import json
import os
import subprocess
import sys

PIPER_VOICE = os.environ.get('PIPER_VOICE', '/tmp/piper_voices/en_US-ryan-high.onnx')
FILTER = (
    'silenceremove=start_periods=1:start_threshold=-42dB:start_silence=0.02,'
    'silenceremove=stop_periods=-1:stop_duration=0.30:stop_threshold=-42dB:stop_silence=0.10,'
    'highpass=f=75,'
    'acompressor=threshold=-21dB:ratio=3.2:attack=4:release=90:makeup=3,'
    'equalizer=f=3200:t=q:w=1:g=2,'
    'loudnorm=I=-16:TP=-1.5:LRA=9,'
    'aresample=44100'
)


def run(cmd, **kw):
    r = subprocess.run(cmd, capture_output=True, text=True, **kw)
    if r.returncode != 0:
        raise RuntimeError('command failed: ' + ' '.join(cmd) + '\n' + r.stderr[-800:])
    return r


def duration(path):
    r = run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', path])
    return float(r.stdout.strip())


def find_raw(workdir, i):
    for ext in ('mp3', 'wav', 'm4a', 'ogg', 'flac', 'aac', 'opus'):
        p = os.path.join(workdir, 'voice_raw', 'beat_%02d.%s' % (i, ext))
        if os.path.exists(p):
            return p
    return None


def piper_synth(text, out_wav, length_scale=0.92):
    if not os.path.exists(PIPER_VOICE):
        raise RuntimeError('Piper voice missing: ' + PIPER_VOICE + '  (python3 -m piper.download_voices en_US-ryan-high --data-dir /tmp/piper_voices)')
    r = subprocess.run([sys.executable, '-m', 'piper', '-m', PIPER_VOICE, '-f', out_wav, '--length_scale', str(length_scale)], input=text, text=True, capture_output=True)
    if r.returncode != 0:
        raise RuntimeError('piper failed: ' + r.stderr[-500:])


def process(story_path, workdir, provider='files', speed=1.0, default_hold=0.22):
    story = json.load(open(story_path))
    os.makedirs(os.path.join(workdir, 'voice'), exist_ok=True)
    os.makedirs(os.path.join(workdir, 'voice_raw'), exist_ok=True)
    out = {'beats': []}
    missing = []
    for i, b in enumerate(story['beats']):
        text = (b.get('say') or '').strip()
        if not text:
            out['beats'].append({'dur': b.get('dur', 1.5), 'speech': 0, 'lead': 0})
            continue
        raw = find_raw(workdir, i)
        if raw is None and provider == 'piper':
            raw = os.path.join(workdir, 'voice_raw', 'beat_%02d.wav' % i)
            piper_synth(text, raw)
        if raw is None:
            missing.append(i)
            out['beats'].append({'dur': None})
            continue
        dst = os.path.join(workdir, 'voice', 'beat_%02d.wav' % i)
        flt = FILTER if speed == 1.0 else 'atempo=%s,%s' % (speed, FILTER)
        run(['ffmpeg', '-y', '-v', 'error', '-i', raw, '-af', flt, '-ac', '1', '-ar', '44100', '-c:a', 'pcm_s16le', dst])
        speech = duration(dst)
        hold = b.get('hold', default_hold)
        dur = max(speech + 0.03 + hold, b.get('min_dur', 0))
        out['beats'].append({'dur': round(dur, 3), 'speech': round(speech, 3), 'lead': 0.03, 'file': 'voice/beat_%02d.wav' % i})
    if missing:
        raise SystemExit('missing raw voice clips for beats %s: put them in %s/voice_raw/beat_NN.mp3' % (missing, workdir))
    json.dump(out, open(os.path.join(workdir, 'timings.json'), 'w'), indent=1)
    total = sum(b['dur'] for b in out['beats'])
    print('voice ok: %d clips, total %.1fs -> %s' % (sum(1 for b in out['beats'] if b.get('file')), total, os.path.join(workdir, 'timings.json')))
    return out


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    sp = ap.add_subparsers(dest='cmd')
    p = sp.add_parser('process'); p.add_argument('story'); p.add_argument('workdir'); p.add_argument('--provider', default='files'); p.add_argument('--speed', type=float, default=1.0)
    r = sp.add_parser('raw-name'); r.add_argument('i', type=int)
    a = ap.parse_args()
    if a.cmd == 'process':
        process(a.story, a.workdir, a.provider, a.speed)
    elif a.cmd == 'raw-name':
        print('beat_%02d' % a.i)
    else:
        ap.print_help()
