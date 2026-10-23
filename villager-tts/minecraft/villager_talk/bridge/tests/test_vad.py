"""Feeds a WAV (with silence around it) through the bridge's voice detection, like a microphone would."""
import sys, threading, time
import numpy as np
from scipy.io import wavfile
from scipy.signal import resample_poly
sys.path.insert(0, ".")
import villager_talk_bridge as b

events = []
voice = type("V", (), {"speaking": threading.Event()})()
ears = b.Ears(lambda: events.append("start"), lambda t, l: events.append(("text", t, l)), voice, model="small")
sr, x = wavfile.read(sys.argv[1])
x = resample_poly(x.astype(np.float32) / 32768, 16000, sr).astype(np.float32)
rng = np.random.default_rng(0)
sig = np.concatenate([rng.normal(0, 0.002, 16000 * 2), x * 0.5, rng.normal(0, 0.002, 16000 * 2)]).astype(np.float32)
sig[2 * 16000:2 * 16000 + len(x)] += rng.normal(0, 0.002, len(x)).astype(np.float32)
threading.Thread(target=ears._vad_loop, daemon=True).start()
for i in range(0, len(sig) - 480, 480):
    ears.q.put(sig[i:i + 480])
time.sleep(25)
print(events)
