#!/usr/bin/env python3
"""voice/tts.py - offline text-to-speech with Piper (called by voice/voice.js).

Reads a JSON list of jobs on stdin:
  [{"text": "...", "model": "voice/models/en-us-ryan-high.onnx",
    "length_scale": 1.1, "out": "voice/raw/n01.wav"}, ...]
Loads every model once, writes one 22.05 kHz WAV per job.
With --phonemes it only prints the phonemes (to check pronunciation).
"""
import json
import sys
import wave

from piper import PiperVoice, SynthesisConfig

jobs = json.load(sys.stdin)
voices = {}
for job in jobs:
    model = job["model"]
    if model not in voices:
        voices[model] = PiperVoice.load(model)
    voice = voices[model]
    if "--phonemes" in sys.argv:
        print(job["text"], "->", voice.phonemize(job["text"]))
        continue
    cfg = SynthesisConfig(
        length_scale=job.get("length_scale", 1.0),
        noise_scale=job.get("noise_scale", 0.6),
        noise_w_scale=job.get("noise_w", 0.7),
    )
    with wave.open(job["out"], "wb") as wf:
        voice.synthesize_wav(job["text"], wf, syn_config=cfg)
    print("wrote", job["out"], flush=True)
