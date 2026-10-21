"""Loudness per bar and spectrogram of a rendered file, to check the dynamics of the arrangement."""
import subprocess, sys
from pathlib import Path
import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
sys.path.insert(0, str(Path(__file__).parent))
import melody
SR = 44100
path, offset_bar = sys.argv[1], float(sys.argv[2]) if len(sys.argv) > 2 else 0.0
raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout
x = np.frombuffer(raw, np.float32).astype(np.float64)
bar = int(melody.BAR * SR)
nb = len(x) // bar
rms = [20 * np.log10(np.sqrt(np.mean(x[i * bar:(i + 1) * bar] ** 2)) + 1e-9) for i in range(nb)]
tl = {b["bar"]: b for b in melody.timeline()}
print("bar  section     chord  RMS dBFS")
for i, r in enumerate(rms):
    b = tl.get(int(offset_bar) + i)
    print(f"{int(offset_bar) + i:3d}  {b['section'] if b else '?':10s}  {b['chord'] if b else '?':5s}  {r:6.1f}")
fig, ax = plt.subplots(2, 1, figsize=(16, 8), gridspec_kw={"height_ratios": [1, 3]})
ax[0].plot(np.arange(nb) * melody.BAR + offset_bar * melody.BAR, rms); ax[0].set_ylabel("dBFS/bar"); ax[0].grid(alpha=.3)
ax[1].specgram(x, NFFT=2048, Fs=SR, noverlap=1024, cmap="magma", vmin=-120, vmax=-25)
ax[1].set_ylim(0, 9000)
fig.tight_layout(); fig.savefig(Path(path).with_suffix(".png"), dpi=70)
