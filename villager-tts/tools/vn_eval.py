"""Compare a voice with the real Villager-News lines it was never trained on (held-out dialogs).

    python tools/vn_eval.py WORK_DIR --onnx voice.onnx [--n 30] [--png out.png] [--wav out.wav]
    python tools/vn_eval.py WORK_DIR --engine            # the current villagertts speech pipeline

Prints word error rate (Whisper), envelope distance to the real line (mel-cepstral distortion after DTW,
same scale as tools/train_vn.py), pitch error and duration ratio. --png draws spectrogram + pitch of real
vs. ours for the first lines, --wav writes them back to back (real, then ours).
"""
import argparse, json, os, re, sys

import numpy as np
from scipy.io import wavfile
from scipy.signal import resample_poly

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, ".."))
from train_vn import analyse, align, mcd  # noqa: E402

SR = 22050


def words(t):
    return re.findall(r"[a-z']+", t.lower())


def wer(ref, hyp):
    a, b = words(ref), words(hyp)
    d = np.arange(len(b) + 1)
    for i, x in enumerate(a, 1):
        nd = d.copy()
        nd[0] = i
        for j, y in enumerate(b, 1):
            nd[j] = min(d[j] + 1, nd[j - 1] + 1, d[j - 1] + (x != y))
        d = nd
    return d[-1] / max(1, len(a))


_ASR = None


def transcribe(x):
    global _ASR
    from faster_whisper import WhisperModel
    if _ASR is None:
        _ASR = WhisperModel("small", device="cpu", compute_type="int8")
    seg, _ = _ASR.transcribe(resample_poly(x, 16000, SR).astype(np.float32), language="en", beam_size=5)
    return " ".join(s.text.strip() for s in seg)


def make_onnx_speaker(path, noise=0.667, noise_w=0.8, length=1.0):
    import io, wave
    from piper import PiperVoice, SynthesisConfig
    v = PiperVoice.load(path, path + ".json")
    cfg = SynthesisConfig(noise_scale=noise, noise_w_scale=noise_w, length_scale=length)

    def speak(text):
        buf = io.BytesIO()
        with wave.open(buf, "wb") as w:
            v.synthesize_wav(text, w, syn_config=cfg)
        buf.seek(0)
        with wave.open(buf) as w:
            x = np.frombuffer(w.readframes(w.getnframes()), "<i2") / 32768.0
            sr = w.getframerate()
        return x if sr == SR else resample_poly(x, SR, sr)
    return speak


def make_engine_speaker():
    from villagertts import VillagerTTS
    tts = VillagerTTS(lang="en", mode="speech")
    return lambda text: resample_poly(tts.synthesize(text).samples.astype(np.float64), 1, 2)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("work")
    ap.add_argument("--onnx")
    ap.add_argument("--engine", action="store_true")
    ap.add_argument("--n", type=int, default=30)
    ap.add_argument("--png")
    ap.add_argument("--wav")
    ap.add_argument("--noise", type=float, default=0.667)
    a = ap.parse_args()
    speak = make_engine_speaker() if a.engine else make_onnx_speaker(a.onnx, noise=a.noise)
    lines = [r for r in json.load(open(os.path.join(a.work, "lines.json")))
             if r["speaker"] == "villager" and r["split"] == "test" and r["clean"]
             and r["clean"] == re.sub(r"\s+", " ", r["text"]).strip()]
    lines = lines[:: max(1, len(lines) // a.n)][: a.n]
    W, D, P, R, pairs = [], [], [], [], []
    for r in lines:
        y = speak(r["clean"])
        sr, x = wavfile.read(os.path.join(a.work, "ref", r["file"] + ".wav"))
        x = x / 32768.0
        tmp = "/tmp/_vn_eval.wav"
        wavfile.write(tmp, SR, (np.clip(y, -1, 1) * 32767).astype(np.int16))
        W.append(wer(r["clean"], transcribe(y)))
        o, t = analyse(tmp), analyse(os.path.join(a.work, "ref", r["file"] + ".wav"))
        al = align(o, t)
        if al:
            D.append(mcd(o["cep"][al[0]], t["cep"][al[1]]))
        if (o["f0"] > 0).sum() > 5 and (t["f0"] > 0).sum() > 5:
            P.append(12 * np.log2(np.median(o["f0"][o["f0"] > 0]) / np.median(t["f0"][t["f0"] > 0])))
        R.append(len(y) / len(x))
        pairs.append((r["clean"], x, y))
    print(f"WER {np.mean(W):.3f} | Hüllkurven-Abstand {np.mean(D):.2f} | Tonhöhe unsere-echt Median {np.median(P):+.2f} "
          f"|abs| {np.median(np.abs(P)):.2f} Halbtöne | Dauer unsere/echt {np.median(R):.2f}  ({len(lines)} Test-Zeilen)")
    if a.png:
        import matplotlib
        matplotlib.use("Agg")
        import matplotlib.pyplot as plt
        import parselmouth
        k = min(3, len(pairs))
        fig, ax = plt.subplots(k, 2, figsize=(18, 3.6 * k))
        ax = np.atleast_2d(ax)
        for i, (txt, x, y) in enumerate(pairs[:k]):
            for c, (sig, name) in enumerate(((x, "ECHT"), (y, "UNSERE"))):
                b = ax[i, c]
                b.specgram(sig, NFFT=512, Fs=SR, noverlap=400, cmap="magma", vmin=-130)
                b.set_ylim(0, 8000)
                p = parselmouth.Sound(sig, SR).to_pitch_ac(time_step=0.01, pitch_floor=75, pitch_ceiling=700)
                f = p.selected_array["frequency"]
                f[f == 0] = np.nan
                b2 = b.twinx()
                b2.plot(p.xs(), f, "c.", ms=3)
                b2.set_ylim(0, 700)
                b.set_title(f"{name}: {txt[:70]}")
        plt.tight_layout()
        plt.savefig(a.png, dpi=55)
    if a.wav:
        out = []
        for _, x, y in pairs[:6]:
            out += [x / (np.abs(x).max() + 1e-9) * 0.8, np.zeros(SR // 2), y / (np.abs(y).max() + 1e-9) * 0.8, np.zeros(SR)]
        wavfile.write(a.wav, SR, (np.concatenate(out) * 32767).astype(np.int16))


if __name__ == "__main__":
    main()
