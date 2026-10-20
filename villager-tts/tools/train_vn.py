"""Step 2: train the villager voice conversion on the parallel corpus from tools/vn_dataset.py.

    python tools/train_vn.py WORK_DIR [-o villagertts/data/vn_model.json]

Learned from the real villager lines (no hand-set constants):
* spectral envelope: a small neural net (MLP) maps Piper's envelope (mel-cepstrum, +-2 frames context)
  to the villager's; trained on DTW-aligned frame pairs, evaluated on held-out dialogs (MCD)
* pitch: mean and spread of log-f0 of the villager lines vs. Piper (Gaussian mapping)
* tempo: duration ratio villager / Piper for the same sentence
* breathiness: aperiodicity per band, villager - Piper

The model is plain numbers in JSON; villagertts/vocoder.py and the browser page run the same net.
"""
import argparse, json, os, sys, time
from multiprocessing import Pool

import numpy as np
import pyworld as pw
from scipy.fft import dct, idct
from scipy.io import wavfile

SR, FRAME_MS, NFFT = 22050, 5.0, 1024
N_MEL, N_CEP, CTX = 64, 30, 2
AP_EDGES = [0, 1000, 2000, 4000, 6000, 8000, 11025]


def mel(f):
    return 2595.0 * np.log10(1.0 + np.asarray(f) / 700.0)


MEL_FREQS = 700.0 * (10 ** (np.linspace(0, mel(SR / 2), N_MEL) / 2595.0) - 1.0)
BIN_FREQS = np.arange(NFFT // 2 + 1) * SR / NFFT


def encode(logamp):
    """log-amplitude envelope (frames x 513) -> mel-cepstrum (frames x N_CEP)."""
    m = np.array([np.interp(MEL_FREQS, BIN_FREQS, row) for row in np.atleast_2d(logamp)])
    return dct(m, type=2, axis=1, norm="ortho")[:, :N_CEP]


def decode(cep):
    """mel-cepstrum -> log-amplitude on the 513 FFT bins."""
    c = np.zeros((cep.shape[0], N_MEL))
    c[:, :N_CEP] = cep
    m = idct(c, type=2, axis=1, norm="ortho")
    return np.array([np.interp(BIN_FREQS, MEL_FREQS, row) for row in m])


def analyse(path):
    sr, x = wavfile.read(path)
    x = x.astype(np.float64) / (32768.0 if x.dtype == np.int16 else 1.0)
    if x.ndim > 1:
        x = x.mean(axis=1)
    assert sr == SR, (path, sr)
    x = np.ascontiguousarray(x)
    f0, t = pw.dio(x, SR, f0_floor=65.0, f0_ceil=700.0, frame_period=FRAME_MS)
    f0 = pw.stonemask(x, f0, t, SR)
    sp = pw.cheaptrick(x, f0, t, SR, fft_size=NFFT)
    ap = pw.d4c(x, f0, t, SR, fft_size=NFFT)
    la = 0.5 * np.log(sp + 1e-12)
    lev = la.mean(axis=1)
    speech = lev > lev.max() - 6.0                                  # ~ within 50 dB of the loudest frame
    bands = np.array([ap[:, (BIN_FREQS >= a) & (BIN_FREQS < b)].mean(axis=1) for a, b in zip(AP_EDGES[:-1], AP_EDGES[1:])]).T
    return {"f0": f0, "cep": encode(la), "speech": speech, "ap": bands}


def _pair(job):
    ref, pip = job
    try:
        return analyse(ref), analyse(pip)
    except Exception as e:  # broken file
        print("skip", ref, e)
        return None


def with_context(cep, ctx=CTX):
    n = len(cep)
    idx = np.clip(np.arange(n)[:, None] + np.arange(-ctx, ctx + 1)[None, :], 0, n - 1)
    return cep[idx].reshape(n, -1)


def span(mask):
    on = np.flatnonzero(mask)
    return (on[0], on[-1] + 1) if len(on) else (0, 0)


def align(src, tgt, conv=None):
    """DTW path between the speech parts (on cepstra c1.., source optionally converted first)."""
    import librosa
    a0, a1 = span(src["speech"])
    b0, b1 = span(tgt["speech"])
    if a1 - a0 < 10 or b1 - b0 < 10:
        return None
    A = src["cep"][a0:a1]
    if conv is not None:
        A = conv(with_context(src["cep"])[a0:a1])
    B = tgt["cep"][b0:b1]
    _, wp = librosa.sequence.dtw(X=A[:, 1:].T, Y=B[:, 1:].T, metric="euclidean", step_sizes_sigma=np.array([[1, 1], [0, 1], [1, 0]]))
    wp = wp[::-1]
    return wp[:, 0] + a0, wp[:, 1] + b0


class MLP:
    """Tiny tanh MLP trained with Adam in numpy (no torch/sklearn needed at runtime)."""

    def __init__(self, sizes, seed=0):
        rng = np.random.default_rng(seed)
        self.W = [rng.normal(0, np.sqrt(1.0 / a), (a, b)) for a, b in zip(sizes[:-1], sizes[1:])]
        self.b = [np.zeros(b) for b in sizes[1:]]

    def forward(self, x, keep=False):
        hs = [x]
        for i, (W, b) in enumerate(zip(self.W, self.b)):
            x = x @ W + b
            if i < len(self.W) - 1:
                x = np.tanh(x)
            hs.append(x)
        return (x, hs) if keep else x

    def fit(self, X, Y, Xv, Yv, epochs=40, batch=512, lr=5e-4, l2=1e-4):
        params = self.W + self.b
        m = [np.zeros_like(p) for p in params]
        v = [np.zeros_like(p) for p in params]
        step, best, best_state = 0, np.inf, None
        rng = np.random.default_rng(1)
        for ep in range(epochs):
            perm = rng.permutation(len(X))
            for s in range(0, len(X), batch):
                ix = perm[s:s + batch]
                out, hs = self.forward(X[ix], keep=True)
                g = 2 * (out - Y[ix]) / len(ix)
                gW, gb = [None] * len(self.W), [None] * len(self.b)
                for i in range(len(self.W) - 1, -1, -1):
                    gW[i] = hs[i].T @ g + l2 * self.W[i]
                    gb[i] = g.sum(axis=0)
                    if i:
                        g = (g @ self.W[i].T) * (1 - hs[i] ** 2)
                step += 1
                cur_lr = lr * min(1.0, step / 500) * (0.5 ** (ep / 4))
                for k, (p, gr) in enumerate(zip(params, gW + gb)):
                    m[k] = 0.9 * m[k] + 0.1 * gr
                    v[k] = 0.999 * v[k] + 0.001 * gr * gr
                    p -= cur_lr * (m[k] / (1 - 0.9 ** step)) / (np.sqrt(v[k] / (1 - 0.999 ** step)) + 1e-8)
            val = float(np.mean((self.forward(Xv) - Yv) ** 2))
            print(f"  Epoche {ep + 1:2d}: Validierung {val:.4f}", flush=True)
            if val < best:
                best, best_state = val, ([w.copy() for w in self.W], [b.copy() for b in self.b])
        self.W, self.b = best_state
        return best


def mcd(a, b):
    """Mel-cepstral distortion in dB (without c0)."""
    d = a[:, 1:] - b[:, 1:]
    return float(np.mean(10.0 / np.log(10) * np.sqrt(2.0 * np.sum(d * d, axis=1))))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("work")
    ap.add_argument("-o", default=os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "villagertts", "data", "vn_model.json"))
    ap.add_argument("--epochs", type=int, default=40)
    a = ap.parse_args()
    lines = json.load(open(os.path.join(a.work, "lines.json")))
    sel = [r for r in lines if r["speaker"] == "villager" and r["clean"]
           and os.path.exists(os.path.join(a.work, "piper", r["file"] + ".wav"))]
    t0 = time.time()
    with Pool(4) as p:
        feats = p.map(_pair, [(os.path.join(a.work, "ref", r["file"] + ".wav"), os.path.join(a.work, "piper", r["file"] + ".wav")) for r in sel], chunksize=8)
    data = [(r, f[0], f[1]) for r, f in zip(sel, feats) if f is not None]
    print(len(data), "Paare analysiert in", round(time.time() - t0), "s")

    # ---- pitch, tempo, breathiness statistics (training split)
    tr = [d for d in data if d[0]["split"] == "train"]
    te = [d for d in data if d[0]["split"] == "test"]
    lf_t = np.log(np.concatenate([t["f0"][t["f0"] > 0] for _, t, _ in tr]))
    lf_s = np.log(np.concatenate([s["f0"][s["f0"] > 0] for _, _, s in tr]))
    rate = np.median([(lambda x: x[1] - x[0])(span(t["speech"])) / max(1, (lambda x: x[1] - x[0])(span(s["speech"]))) for _, t, s in tr])
    ap_t = np.concatenate([t["ap"][t["f0"] > 0] for _, t, _ in tr]).mean(axis=0)
    ap_s = np.concatenate([s["ap"][s["f0"] > 0] for _, _, s in tr]).mean(axis=0)
    print("log-f0 Villager", lf_t.mean().round(3), lf_t.std().round(3), "| Piper", lf_s.mean().round(3), lf_s.std().round(3))
    print("Villager-Median", round(float(np.exp(np.median(lf_t))), 1), "Hz; Dauer-Verhältnis", round(float(rate), 3))
    print("Aperiodizität Villager-Piper je Band", np.round(ap_t - ap_s, 3))

    # ---- spectral mapping: align, train, re-align with the converted source, train again
    def pairs(ds, conv=None):
        X, Y = [], []
        for _, t, s in ds:
            al = align(s, t, conv)
            if al is None:
                continue
            i, j = al
            ok = (s["f0"][i] > 0) & (t["f0"][j] > 0)               # voiced on both sides: clean envelopes
            X.append(with_context(s["cep"])[i[ok]])
            Y.append(t["cep"][j[ok]])
        return np.concatenate(X), np.concatenate(Y)

    X, Y = pairs(tr)
    Xv, Yv = pairs(te)
    print("Frames: Training", len(X), "Test", len(Xv))
    mu_x, sd_x = X.mean(0), X.std(0) + 1e-6
    mu_y, sd_y = Y.mean(0), Y.std(0) + 1e-6
    net = MLP([X.shape[1], 192, 192, N_CEP])
    net.fit((X - mu_x) / sd_x, (Y - mu_y) / sd_y, (Xv - mu_x) / sd_x, (Yv - mu_y) / sd_y, epochs=a.epochs // 2)
    conv = lambda Z: net.forward((Z - mu_x) / sd_x) * sd_y + mu_y
    print("Neu ausrichten mit konvertierter Quelle …")
    X, Y = pairs(tr, conv)
    Xv, Yv = pairs(te, conv)
    mu_x, sd_x = X.mean(0), X.std(0) + 1e-6
    mu_y, sd_y = Y.mean(0), Y.std(0) + 1e-6
    net = MLP([X.shape[1], 192, 192, N_CEP], seed=1)
    net.fit((X - mu_x) / sd_x, (Y - mu_y) / sd_y, (Xv - mu_x) / sd_x, (Yv - mu_y) / sd_y, epochs=a.epochs)
    pred = net.forward((Xv - mu_x) / sd_x) * sd_y + mu_y
    src_c = Xv[:, CTX * N_CEP:(CTX + 1) * N_CEP]
    bias = Y.mean(0) - X[:, CTX * N_CEP:(CTX + 1) * N_CEP].mean(0)
    ev = {"mcd_unchanged": mcd(src_c, Yv), "mcd_global_eq": mcd(src_c + bias, Yv), "mcd_mlp": mcd(pred, Yv)}
    print("Test-MCD (dB, kleiner = näher an den echten Villagern):", {k: round(v, 2) for k, v in ev.items()})

    out = {
        "about": "Villager-News voice conversion (tools/train_vn.py). Envelope MLP on mel-cepstrum; pitch/tempo/breath stats.",
        "sr": SR, "frame_ms": FRAME_MS, "nfft": NFFT, "n_mel": N_MEL, "n_cep": N_CEP, "ctx": CTX,
        "in_mean": mu_x.round(5).tolist(), "in_std": sd_x.round(5).tolist(),
        "out_mean": mu_y.round(5).tolist(), "out_std": sd_y.round(5).tolist(),
        "W": [w.astype(np.float32).round(6).tolist() for w in net.W], "b": [b.astype(np.float32).round(6).tolist() for b in net.b],
        "f0": {"src_mean": float(lf_s.mean()), "src_std": float(lf_s.std()), "tgt_mean": float(lf_t.mean()), "tgt_std": float(lf_t.std()),
               "tgt_median_hz": float(np.exp(np.median(lf_t)))},
        "rate": float(rate),
        "ap_edges": AP_EDGES, "ap_delta": (ap_t - ap_s).round(4).tolist(),
        "eval": {k: round(v, 3) for k, v in ev.items()}, "n_train_frames": int(len(X)), "n_pairs": len(data),
    }
    os.makedirs(os.path.dirname(a.o), exist_ok=True)
    json.dump(out, open(a.o, "w"))
    print("->", a.o, round(os.path.getsize(a.o) / 1e6, 2), "MB")


if __name__ == "__main__":
    main()
