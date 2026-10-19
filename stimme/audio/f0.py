"""Eigener F0-Tracker (Praat/pYIN-artig): normalisierte Autokorrelation + Viterbi über einer log-F0-Gitterachse.

Ablauf (alles für alle Frames vektorisiert, kein gelerntes Modell):
1. Hochpass (~45 Hz) und Dezimierung auf ~11 kHz (Tiefpass), Frames mittig auf ``t * hop`` (wie ``tts_mel``).
2. Je Frame (46 ms, Hann, mittelwertfrei): FFT-Autokorrelation, durch die Fenster-Autokorrelation geteilt (Boersma) ->
   normierte Autokorrelation ``r(tau)`` in ``[-1, 1]``; Abtastung auf einem logarithmischen F0-Gitter (``55-400 Hz``).
3. Viterbi (Maximierung): Zustände = F0-Gitterpunkte + "stimmlos". Stärke stimmhaft ``r + 0,01*log2(f/fmin)``, stimmlos
   ``voicing_threshold`` (steigt bei leisen Frames); Übergangskosten ``octave_jump_cost*|log2(f1/f2)|`` (unterdrückt
   Oktavsprünge) bzw. ``voiced_unvoiced_cost`` beim Wechsel stimmhaft/stimmlos.
4. Verfeinerung: lokales Maximum von ``r`` nahe dem Gitterpunkt + parabolische Interpolation (Teilabtastwert).
5. Nachbearbeitung: zu kurze stimmhafte Inseln entfernen, Median-Glättung innerhalb stimmhafter Abschnitte.

``n_frames = len(wav) // hop + 1`` (identisch zu ``tts_mel``); stimmlos = 0.
"""
from __future__ import annotations

import numpy as np
import scipy.fft as sfft
from scipy import ndimage, signal

F0_VERSION = 1

try:  # optional: schneller Viterbi; ohne numba läuft eine (langsamere) numpy-Variante
    from numba import njit

    _HAVE_NUMBA = True
except Exception:  # pragma: no cover
    _HAVE_NUMBA = False

    def njit(*a, **k):  # type: ignore[misc]
        def deco(f):
            return f

        return deco if not (len(a) == 1 and callable(a[0])) else a[0]


# --------------------------------------------------------------------------------------------------
# Viterbi
# --------------------------------------------------------------------------------------------------
@njit(cache=True)
def _viterbi_nb(score: np.ndarray, unv: np.ndarray, jump_cost: float, vu_cost: float) -> np.ndarray:  # pragma: no cover
    """Maximiert die Summe der Stärken minus Übergangskosten. ``score [T, K]`` stimmhaft, ``unv [T]`` stimmlos.

    Rückgabe: Zustandsfolge ``[T]`` (0..K-1 = F0-Gitterindex, K = stimmlos). Übergang in O(K) je Frame (Distanztransformation
    der linearen Kosten ``jump_cost * |dk|``, ``jump_cost`` bereits je Gitterschritt).
    """
    T, K = score.shape
    delta = np.empty(K + 1)
    back = np.empty((T, K + 1), dtype=np.int16)
    f = np.empty(K)
    fi = np.empty(K, dtype=np.int64)
    b = np.empty(K)
    bi = np.empty(K, dtype=np.int64)
    new = np.empty(K + 1)
    for k in range(K):
        delta[k] = score[0, k]
    delta[K] = unv[0]
    for t in range(1, T):
        f[0] = delta[0]
        fi[0] = 0
        for k in range(1, K):
            c = f[k - 1] - jump_cost
            if c > delta[k]:
                f[k] = c
                fi[k] = fi[k - 1]
            else:
                f[k] = delta[k]
                fi[k] = k
        b[K - 1] = delta[K - 1]
        bi[K - 1] = K - 1
        for k in range(K - 2, -1, -1):
            c = b[k + 1] - jump_cost
            if c > delta[k]:
                b[k] = c
                bi[k] = bi[k + 1]
            else:
                b[k] = delta[k]
                bi[k] = k
        best_v = -1e30
        best_v_i = 0
        for k in range(K):
            if f[k] >= b[k]:
                best = f[k]
                arg = fi[k]
            else:
                best = b[k]
                arg = bi[k]
            cu = delta[K] - vu_cost
            if cu > best:
                best = cu
                arg = K
            new[k] = best + score[t, k]
            back[t, k] = arg
            if delta[k] > best_v:
                best_v = delta[k]
                best_v_i = k
        # stimmlos: aus stimmlos (kostenlos) oder aus bestem stimmhaften Zustand (vu_cost)
        if delta[K] >= best_v - vu_cost:
            new[K] = delta[K] + unv[t]
            back[t, K] = K
        else:
            new[K] = best_v - vu_cost + unv[t]
            back[t, K] = best_v_i
        for k in range(K + 1):
            delta[k] = new[k]
    path = np.empty(T, dtype=np.int64)
    s = 0
    for k in range(K + 1):
        if delta[k] > delta[s]:
            s = k
    for t in range(T - 1, -1, -1):
        path[t] = s
        s = back[t, s]
    return path


def _viterbi_np(score: np.ndarray, unv: np.ndarray, jump_cost: float, vu_cost: float) -> np.ndarray:
    """Referenzimplementierung (K x K je Frame, langsam); gleiche Semantik wie ``_viterbi_nb``."""
    T, K = score.shape
    trans = np.zeros((K + 1, K + 1))
    kk = np.arange(K)
    trans[:K, :K] = -jump_cost * np.abs(kk[:, None] - kk[None, :])
    trans[:K, K] = -vu_cost
    trans[K, :K] = -vu_cost
    delta = np.concatenate([score[0], [unv[0]]]).astype(np.float64)
    back = np.zeros((T, K + 1), dtype=np.int64)
    for t in range(1, T):
        cand = delta[:, None] + trans
        back[t] = cand.argmax(0)
        delta = cand.max(0) + np.concatenate([score[t], [unv[t]]])
    path = np.empty(T, dtype=np.int64)
    s = int(delta.argmax())
    for t in range(T - 1, -1, -1):
        path[t] = s
        s = back[t, s]
    return path


def _viterbi(score: np.ndarray, unv: np.ndarray, jump_cost: float, vu_cost: float) -> np.ndarray:
    if _HAVE_NUMBA:
        return _viterbi_nb(score.astype(np.float64), unv.astype(np.float64), float(jump_cost), float(vu_cost))
    return _viterbi_np(score, unv, jump_cost, vu_cost)


# --------------------------------------------------------------------------------------------------
# Autokorrelation
# --------------------------------------------------------------------------------------------------
def _frame_matrix(x: np.ndarray, centers: np.ndarray, win: int) -> np.ndarray:
    """Frames ``[len(centers), win]`` mittig um ``centers`` (Spiegelung am Rand, bei sehr kurzem Signal Nullen)."""
    pad = win // 2
    mode = "reflect" if x.shape[0] > win else "constant"
    xp = np.pad(x, (pad, win - pad), mode=mode)
    idx = centers[:, None] + np.arange(win)[None, :]
    return xp[idx]


def _normalized_autocorr(frames: np.ndarray, hann: np.ndarray, rw: np.ndarray, n_lags: int, nfft: int) -> tuple[np.ndarray, np.ndarray]:
    """Normierte Autokorrelation ``[n, n_lags]`` und Frame-RMS ``[n]``."""
    rms = np.sqrt(np.mean(frames * frames, axis=1))
    fr = frames - frames.mean(axis=1, keepdims=True)
    fr *= hann
    spec = sfft.rfft(fr, nfft, axis=1, workers=1)
    ac = sfft.irfft((spec.real**2 + spec.imag**2), nfft, axis=1, workers=1)[:, :n_lags]
    e0 = ac[:, :1]
    r = np.where(e0 > 1e-10, ac / np.maximum(e0, 1e-10) / rw[None, :n_lags], 0.0)
    return np.clip(r, -1.0, 1.0).astype(np.float32), rms


def extract_f0(
    wav: np.ndarray,
    sr: int = 22050,
    hop: int = 256,
    fmin: float = 55.0,
    fmax: float = 400.0,
    *,
    analysis_sr: float = 11025.0,
    bins_per_octave: int = 48,
    voicing_threshold: float = 0.45,
    silence_threshold: float = 0.012,
    octave_cost: float = 0.01,
    octave_jump_cost: float = 0.35,
    voiced_unvoiced_cost: float = 0.14,
    min_voiced_frames: int = 3,
    median_size: int = 5,
    return_strength: bool = False,
):
    """F0 je Frame in Hz (``float32[n_frames]``, 0 = stimmlos), ``n_frames = len(wav) // hop + 1``.

    ``wav``: float32 in [-1, 1] (int16 wird skaliert) bei Abtastrate ``sr``; Frame ``t`` ist auf Sample ``t * hop`` zentriert.
    ``return_strength=True`` liefert zusätzlich die normierte Autokorrelation am gewählten Lag (Periodizität, 0 stimmlos).
    """
    x = np.asarray(wav)
    if x.dtype == np.int16:
        x = x.astype(np.float32) / 32768.0
    x = np.ascontiguousarray(x, dtype=np.float32).reshape(-1)
    n = x.shape[0]
    n_frames = n // hop + 1
    f0 = np.zeros(n_frames, dtype=np.float32)
    strength = np.zeros(n_frames, dtype=np.float32)
    if n < 8 or not np.isfinite(x).all() or np.abs(x).max() < 1e-6:
        return (f0, strength) if return_strength else f0

    # --- 1. Vorverarbeitung: Hochpass, Dezimierung ---
    dec = max(1, int(round(sr / analysis_sr)))
    ana_sr = sr / dec
    sos = signal.butter(4, 45.0 / (sr / 2.0), btype="highpass", output="sos")
    xh = signal.sosfiltfilt(sos, x.astype(np.float64)) if n > 64 else x.astype(np.float64)
    xd = signal.resample_poly(xh, 1, dec).astype(np.float32) if dec > 1 else xh.astype(np.float32)

    # --- 2. Normierte Autokorrelation je Frame ---
    win = int(round(3.0 / fmin * ana_sr / 2.0)) * 2  # ~3 Perioden der tiefsten Frequenz (gerade)
    tau_max = int(np.ceil(ana_sr / fmin)) + 2
    nfft = sfft.next_fast_len(win + tau_max + 2, real=True)
    hann = signal.windows.hann(win, sym=False).astype(np.float32)
    rw = sfft.irfft(np.abs(sfft.rfft(hann, nfft)) ** 2, nfft)[: tau_max + 3]
    rw = (rw / rw[0]).astype(np.float32)
    centers = np.round(np.arange(n_frames) * hop / dec).astype(np.int64)

    # Gitter (log-F0) und Lags
    n_oct = np.log2(fmax / fmin)
    K = int(np.ceil(n_oct * bins_per_octave)) + 1
    grid_f = fmin * 2.0 ** (np.arange(K) / bins_per_octave)
    grid_tau = ana_sr / grid_f
    i0 = np.minimum(np.floor(grid_tau).astype(np.int64), tau_max)
    frac = (grid_tau - i0).astype(np.float32)

    obs = np.empty((n_frames, K), dtype=np.float32)
    rms = np.empty(n_frames, dtype=np.float32)
    r_all = np.empty((n_frames, tau_max + 1), dtype=np.float32)
    blk = 2048
    for a in range(0, n_frames, blk):
        b = min(a + blk, n_frames)
        fr = _frame_matrix(xd, centers[a:b], win)
        r, rm = _normalized_autocorr(fr, hann, rw, tau_max + 2, nfft)
        r_all[a:b] = r[:, : tau_max + 1]
        rms[a:b] = rm
        obs[a:b] = r[:, i0] * (1.0 - frac) + r[:, i0 + 1] * frac

    # --- 3. Viterbi ---
    ref = max(float(np.percentile(rms, 95)), 1e-8)
    ratio = rms / ref
    sil = silence_threshold / (1.0 + voicing_threshold)
    unv = voicing_threshold + np.maximum(0.0, 2.0 - ratio / sil)
    voiced_score = obs + octave_cost * np.log2(grid_f / fmin)[None, :]
    jump_step = octave_jump_cost / bins_per_octave
    path = _viterbi(voiced_score, unv, jump_step, voiced_unvoiced_cost)
    voiced = path < K

    # --- 4. Verfeinerung: lokales Maximum + parabolische Interpolation ---
    if voiced.any():
        vi = np.nonzero(voiced)[0]
        tau0 = grid_tau[path[vi]]
        half = 6
        c0 = np.round(tau0).astype(np.int64)
        offs = np.arange(-half, half + 1)
        lag = np.clip(c0[:, None] + offs[None, :], 1, tau_max)
        rv = r_all[vi[:, None], lag]
        w_allowed = np.maximum(2, np.ceil(0.03 * tau0)).astype(np.int64)
        rv = np.where(np.abs(offs)[None, :] <= w_allowed[:, None], rv, -2.0)
        j = rv.argmax(1)
        ic = np.clip(lag[np.arange(vi.size), j], 2, tau_max - 1)
        ym, y0, yp = r_all[vi, ic - 1], r_all[vi, ic], r_all[vi, ic + 1]
        den = ym - 2.0 * y0 + yp
        delta = np.where(den < -1e-9, 0.5 * (ym - yp) / np.minimum(den, -1e-9), 0.0)
        delta = np.clip(delta, -1.0, 1.0)
        tau = ic + delta
        at_edge = (j == 0) | (j == 2 * half) | (np.abs(offs[j]) > w_allowed)
        tau = np.where(at_edge, tau0, tau)
        f0[vi] = ana_sr / tau
        strength[vi] = np.clip(y0, 0.0, 1.0)
    f0 = np.where((f0 >= fmin * 0.98) & (f0 <= fmax * 1.02), f0, 0.0).astype(np.float32)

    # --- 5. Nachbearbeitung ---
    f0 = _postprocess(f0, min_voiced_frames, median_size)
    strength = np.where(f0 > 0, strength, 0.0).astype(np.float32)
    return (f0, strength) if return_strength else f0


def _postprocess(f0: np.ndarray, min_len: int, median_size: int) -> np.ndarray:
    """Entfernt stimmhafte Inseln < ``min_len`` Frames, glättet je stimmhaftem Abschnitt per Median."""
    v = f0 > 0
    if not v.any():
        return f0
    edges = np.diff(np.concatenate([[0], v.astype(np.int8), [0]]))
    starts = np.nonzero(edges == 1)[0]
    ends = np.nonzero(edges == -1)[0]
    out = f0.copy()
    for s, e in zip(starts, ends):
        if e - s < min_len:
            out[s:e] = 0.0
        elif median_size > 1 and e - s >= 3:
            out[s:e] = ndimage.median_filter(f0[s:e], size=min(median_size, (e - s) | 1), mode="nearest")
    return out
