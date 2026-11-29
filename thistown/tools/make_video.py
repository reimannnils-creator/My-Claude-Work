#!/usr/bin/env python3
"""ThisTown pipeline: story JSON -> finished Short (MP4) + metadata.

  python3 tools/make_video.py stories/2026-11-30_a.json [--tts files|piper] [--size 1080x1920] [--fps 30] [--workers 3]
          [--workdir work/<id>] [--out out/<id>] [--skip-render]

Voice clips: put them in <workdir>/voice_raw/beat_NN.mp3 (from the Claude_Hub TTS tool) or use --tts piper.
Result: <out>/final.mp4, <out>/thumb.jpg, <out>/meta.json, <out>/qc.json
"""
import argparse
import json
import os
import shutil
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)
import audio  # noqa: E402
import tts  # noqa: E402

CHANNEL = json.load(open(os.path.join(ROOT, 'channel.json')))


def sh(cmd, **kw):
    r = subprocess.run(cmd, capture_output=True, text=True, **kw)
    if r.returncode != 0:
        raise SystemExit('FAILED: ' + ' '.join(cmd) + '\n' + (r.stderr or r.stdout)[-1500:])
    return r


def probe(path):
    r = sh(['ffprobe', '-v', 'error', '-show_streams', '-show_format', '-of', 'json', path])
    return json.loads(r.stdout)


def qc(final, workdir, out):
    info = probe(final)
    v = next(s for s in info['streams'] if s['codec_type'] == 'video')
    a = next((s for s in info['streams'] if s['codec_type'] == 'audio'), None)
    dur = float(info['format']['duration'])
    problems = []
    if int(v['height']) <= int(v['width']):
        problems.append('video is not vertical')
    if not (8 <= dur <= 58):
        problems.append('duration %.1fs outside 8-58s' % dur)
    if a is None:
        problems.append('no audio stream')
    vol = None
    if a is not None:
        r = subprocess.run(['ffmpeg', '-hide_banner', '-i', final, '-af', 'volumedetect', '-vn', '-f', 'null', '-'], capture_output=True, text=True)
        for line in r.stderr.splitlines():
            if 'mean_volume' in line:
                vol = float(line.split('mean_volume:')[1].split('dB')[0])
        if vol is not None and vol < -30:
            problems.append('audio too quiet (%.1f dB)' % vol)
    # sample frames: not black, not all identical
    from PIL import Image
    import numpy as np
    lum = []
    for k in range(6):
        t = dur * (k + 0.5) / 6
        tmp = os.path.join(workdir, 'qc_%d.jpg' % k)
        sh(['ffmpeg', '-y', '-v', 'error', '-ss', '%.2f' % t, '-i', final, '-frames:v', '1', '-vf', 'scale=270:480', tmp])
        im = np.asarray(Image.open(tmp).convert('L'), dtype=np.float32)
        lum.append(float(im.mean()))
        os.remove(tmp)
    if min(lum) < 14:
        problems.append('a sampled frame is nearly black (%.1f)' % min(lum))
    if max(lum) - min(lum) < 1.0:
        problems.append('frames look identical')
    rep = {'duration': round(dur, 2), 'size': '%sx%s' % (v['width'], v['height']), 'fps': v.get('r_frame_rate'), 'audio_mean_db': vol, 'frame_luma': [round(x, 1) for x in lum], 'problems': problems}
    json.dump(rep, open(os.path.join(out, 'qc.json'), 'w'), indent=1)
    return rep


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('story')
    ap.add_argument('--workdir'); ap.add_argument('--out')
    ap.add_argument('--tts', default='files', choices=['files', 'piper'])
    ap.add_argument('--size'); ap.add_argument('--fps', type=int); ap.add_argument('--workers', type=int)
    ap.add_argument('--skip-render', action='store_true'); ap.add_argument('--voice-speed', type=float, default=1.0)
    ap.add_argument('--shadow', type=int, default=2048)
    a = ap.parse_args()

    story = json.load(open(a.story))
    import zernio  # noqa: E402
    zernio.check_title({'title': story['title'], 'hashtags': story.get('hashtags')})  # channel rules: 'In This Town ...', never roblox/animation in the title
    sid = story.get('id') or os.path.splitext(os.path.basename(a.story))[0]
    workdir = a.workdir or os.path.join(ROOT, 'work', sid)
    out = a.out or os.path.join(ROOT, 'out', sid)
    os.makedirs(workdir, exist_ok=True); os.makedirs(out, exist_ok=True)
    r = CHANNEL['render']
    w, h = (a.size or '%dx%d' % (r['width'], r['height'])).split('x')
    fps = a.fps or r['fps']; workers = a.workers or r['workers']

    print('== 1/5 voice'); tts.process(a.story, workdir, a.tts, a.voice_speed)
    if not a.skip_render:
        print('== 2/5 render')
        sh_cmd = ['node', os.path.join(HERE, 'render_video.mjs'), a.story, workdir, '--fps', str(fps), '--w', w, '--h', h, '--workers', str(workers), '--shadow', str(a.shadow)]
        rc = subprocess.run(sh_cmd).returncode
        if rc != 0:
            raise SystemExit('render failed')
    print('== 3/5 audio')
    music = story.get('music', {})
    mix_wav = os.path.join(workdir, 'audio_mix.wav')
    audio.mix(workdir, music.get('mood', 'lofi'), int(music.get('seed', 1)), mix_wav, music_level=float(music.get('level', 0.26)))
    print('== 4/5 mux')
    final = os.path.join(out, 'final.mp4')
    sh(['ffmpeg', '-y', '-v', 'error', '-i', os.path.join(workdir, 'video_silent.mp4'), '-i', mix_wav,
        '-af', 'loudnorm=I=-14:TP=-1.0:LRA=11,aresample=48000', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', final])
    tl = json.load(open(os.path.join(workdir, 'timeline.json')))
    th = float(story.get('thumb_time', min(1.2, tl['duration'] / 3)))
    sh(['ffmpeg', '-y', '-v', 'error', '-ss', '%.2f' % th, '-i', final, '-frames:v', '1', '-q:v', '2', os.path.join(out, 'thumb.jpg')])
    meta = {
        'id': sid, 'title': story['title'], 'description': story.get('description', ''),
        'hashtags': story.get('hashtags') or CHANNEL['defaultHashtags'], 'tags': story.get('tags') or CHANNEL['defaultTags'],
        'duration': tl['duration'], 'mood': music.get('mood'), 'topic': story.get('topic', ''),
    }
    json.dump(meta, open(os.path.join(out, 'meta.json'), 'w'), indent=1, ensure_ascii=False)
    shutil.copy(a.story, os.path.join(out, 'story.json'))
    print('== 5/5 quality check')
    rep = qc(final, workdir, out)
    print(json.dumps(rep, indent=1))
    if rep['problems']:
        raise SystemExit('QC FAILED: ' + '; '.join(rep['problems']))
    print('OK ->', final)


if __name__ == '__main__':
    main()
