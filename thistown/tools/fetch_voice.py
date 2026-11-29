#!/usr/bin/env python3
"""Download raw TTS clips (URLs returned by the Claude_Hub generate_speech tool) into <workdir>/voice_raw.
Usage: python3 tools/fetch_voice.py <workdir> <url0> <url1> ...   (url order = beat order)
"""
import os
import subprocess
import sys

workdir, urls = sys.argv[1], sys.argv[2:]
os.makedirs(os.path.join(workdir, 'voice_raw'), exist_ok=True)
for i, u in enumerate(urls):
    dst = os.path.join(workdir, 'voice_raw', 'beat_%02d.mp3' % i)
    r = subprocess.run(['curl', '-sS', '-L', '-m', '60', '-o', dst, '-w', '%{http_code}', u], capture_output=True, text=True)
    print(i, r.stdout, os.path.getsize(dst) if os.path.exists(dst) else 0)
    if r.stdout.strip() != '200':
        sys.exit('download failed for beat %d' % i)
