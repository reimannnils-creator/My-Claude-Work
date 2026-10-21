"""Phonemdauern aus dem CTC-Aligner: Viterbi-Forced-Alignment -> robuste Dauern in Mel-Frames.

    python -m stimme.tts.extract_durations --ckpt $STIMME_DATA/runs/aligner2/ckpt_best.pt [--threads 2]
    python -m stimme.tts.extract_durations --ckpt ... --validate-only --plots 5

Ausgabe in ``<data-dir>`` (Standard ``$STIMME_DATA/tts``):

* ``dur.u16``        flaches uint16-Memmap, je Äußerung ``n = len(wrap_ids(text_to_ids(text)))`` Dauern, Summe == n_frames
* ``dur_index.jsonl`` ``{"id","offset","n"}`` (+ ``ok``, ``conf``, ``per``) in Manifest-Reihenfolge, offset in Elementen
* ``dur_errors.jsonl`` jede Äußerung mit Fehler/Warnung und Ursache (nichts wird stillschweigend verworfen)
* ``dur_report.json`` Validierungszahlen, ``dur_plots/*.png`` Mel + Phonemgrenzen

Dauerableitung (Begründung in docs/TTS_ALIGNER.md): CTC ist spitzig und bei jungen Modellen bündelig. Aus dem Viterbi-Pfad folgt
je Token ein Spitzen-Intervall [s_i, e_i]. Standard (``--method dp``): ein DP wählt alle Grenzen gemeinsam (Mel-Fluss-Gewinn,
Log-Normal-Dauerprior je Symbol relativ zum Sprechtempo, weiche Spitzen-Anker, Stillestrafen); Betonungszeichen und klanglose
Pausen-Token bekommen 1 Frame, Anfangs-/Endstille gehört dem ``<sp>`` des Wrappers. ``flux``/``mid`` sind die einfachen Ableitungen
innerhalb der Spitzenlücke (zum Vergleich, ``--compare``).
"""
from __future__ import annotations

import argparse
import json
import sys
import time
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np
import torch
import torch.nn.functional as F
from numba import njit

from stimme import config as C
from stimme.tts.aligner import (
    BLANK,
    edit_distance,
    greedy_collapse,
    KIND_MARKER,
    KIND_NORMAL,
    KIND_PAUSE,
    load_aligner,
    symbol_kinds,
    sp_id,
    set_language,
    text_api,
    wrap_ids,
)

NEG = -1.0e30


# --------------------------------------------------------------------------------------------------
# CTC-Viterbi (eigene Implementierung)
# --------------------------------------------------------------------------------------------------
@njit(cache=True)
def _ctc_viterbi(lp, y, blank):
    t_n = lp.shape[0]
    l_n = y.shape[0]
    s_n = 2 * l_n + 1
    alpha = np.full((t_n, s_n), NEG)
    bp = np.zeros((t_n, s_n), dtype=np.int8)
    alpha[0, 0] = lp[0, blank]
    if l_n > 0:
        alpha[0, 1] = lp[0, y[0]]
    for t in range(1, t_n):
        for s in range(s_n):
            tok = blank if s % 2 == 0 else y[s // 2]
            best = alpha[t - 1, s]
            arg = 0
            if s >= 1 and alpha[t - 1, s - 1] > best:
                best = alpha[t - 1, s - 1]
                arg = 1
            if s >= 3 and s % 2 == 1 and y[s // 2] != y[s // 2 - 1] and alpha[t - 1, s - 2] > best:
                best = alpha[t - 1, s - 2]
                arg = 2
            if best > NEG / 2:
                alpha[t, s] = best + lp[t, tok]
            bp[t, s] = arg
    path = np.full(t_n, -1, dtype=np.int32)
    s_end = s_n - 1
    if l_n > 0 and alpha[t_n - 1, s_n - 2] > alpha[t_n - 1, s_n - 1]:
        s_end = s_n - 2
    score = alpha[t_n - 1, s_end]
    if score < NEG / 2:
        return path, score
    s = s_end
    path[t_n - 1] = s
    for t in range(t_n - 1, 0, -1):
        s -= bp[t, s]
        path[t - 1] = s
    return path, score


def ctc_viterbi(logp: np.ndarray, target, blank: int = BLANK) -> tuple[np.ndarray, float]:
    """Bester CTC-Pfad für ``target``. Rückgabe: Zustandspfad[T] (gerade = Blank, ``2i+1`` = Token i) und Pfadscore.

    Nicht ausrichtbar (zu wenige Frames) -> Pfad nur -1, Score <= -1e29.
    """
    lp = np.ascontiguousarray(logp, dtype=np.float64)
    y = np.ascontiguousarray(target, dtype=np.int64)
    return _ctc_viterbi(lp, y, int(blank))


@njit(cache=True)
def _seq_viterbi(lp, y):
    t_n = lp.shape[0]
    l_n = y.shape[0]
    alpha = np.full((t_n, l_n), NEG)
    bp = np.zeros((t_n, l_n), dtype=np.int8)
    alpha[0, 0] = lp[0, y[0]]
    for t in range(1, t_n):
        for i in range(l_n):
            best = alpha[t - 1, i]
            arg = 0
            if i >= 1 and alpha[t - 1, i - 1] > best:
                best = alpha[t - 1, i - 1]
                arg = 1
            if best > NEG / 2:
                alpha[t, i] = best + lp[t, y[i]]
            bp[t, i] = arg
    path = np.full(t_n, -1, dtype=np.int32)
    score = alpha[t_n - 1, l_n - 1]
    if score < NEG / 2:
        return path, score
    i = l_n - 1
    for t in range(t_n - 1, -1, -1):
        path[t] = i
        i -= bp[t, i]
    return path, score


def seq_viterbi(logp: np.ndarray, target) -> tuple[np.ndarray, float]:
    """Blank-freies monotones Alignment (jedes Token >= 1 Frame, Stay/Advance) auf Frame-Log-Wahrscheinlichkeiten.

    Rückgabe: Token-Index je Frame[T] (oder -1) und Score."""
    return _seq_viterbi(np.ascontiguousarray(logp, dtype=np.float64), np.ascontiguousarray(target, dtype=np.int64))


def token_spans(path: np.ndarray, n_tokens: int) -> tuple[np.ndarray, np.ndarray]:
    """Erster/letzter Emissions-Frame je Token aus dem Zustandspfad."""
    first = np.full(n_tokens, -1, dtype=np.int64)
    last = np.full(n_tokens, -1, dtype=np.int64)
    odd = np.nonzero(path % 2 == 1)[0]
    tok = (path[odd] - 1) // 2
    # path ist monoton -> je Token zusammenhängend
    uniq, idx0 = np.unique(tok, return_index=True)
    first[uniq] = odd[idx0]
    uniq_r, idx_r = np.unique(tok[::-1], return_index=True)
    last[uniq_r] = odd[::-1][idx_r]
    return first, last


# --------------------------------------------------------------------------------------------------
# Dauerableitung
# --------------------------------------------------------------------------------------------------
def loudness(mel: np.ndarray) -> np.ndarray:
    """Frame-Lautheit = ln(Summe der Mel-Beträge) (logsumexp über die Bänder der Log-Mel)."""
    m = mel.max(axis=1, keepdims=True)
    return (m[:, 0] + np.log(np.exp(mel - m).sum(axis=1))).astype(np.float32)


def spectral_flux(mel: np.ndarray, w: int = 2) -> np.ndarray:
    """d[t] = mittlere |Differenz| zwischen den Mittelwerten von Frames [t-w,t) und [t,t+w) (d[0]=0)."""
    t_n = len(mel)
    cs = np.concatenate([np.zeros((1, mel.shape[1])), np.cumsum(mel, axis=0, dtype=np.float64)], axis=0)
    t = np.arange(t_n)
    lo, hi = np.maximum(t - w, 0), np.minimum(t + w, t_n)
    nl, nr = np.maximum(t - lo, 1), np.maximum(hi - t, 1)
    left = (cs[t] - cs[lo]) / nl[:, None]
    right = (cs[hi] - cs[t]) / nr[:, None]
    d = np.abs(right - left).mean(axis=1)
    d[0] = 0.0
    return d.astype(np.float32)


@dataclass
class DeriveConfig:
    method: str = "dp"  # "dp" (Spitzen-verankerte Segmentierung) | "flux" | "mid"
    flux_win: int = 2
    mid_prior: float = 0.5  # Gewicht des Abstands zur Lückenmitte (in normiertem Mel-Fluss)
    collapse_pauses: bool = True
    collapse_markers: bool = True  # Betonungszeichen ˈ ˌ auf 1 Frame
    sil_min_frames: int = 3  # so viele stille Frames braucht ein Pausen-Token, um mehr als 1 Frame zu behalten
    sil_thr: float | None = None  # Lautheitsschwelle (ln), None = pro Äußerung geschätzt
    dp_dmax: int = 45  # Segmentierung: längste Sprach-Token-Dauer (Frames)
    dp_w_flux: float = 1.0  # Gewinn je normiertem Mel-Fluss an einer Grenze
    dp_w_spike: float = 0.12  # Strafe je Frame Abstand der CTC-Spitze vom eigenen Segment
    dp_w_sil: float = 0.25  # Strafe je stillem Frame in einem Sprach-Token (Verschlüsse ausgenommen)
    dp_w_pause: float = 0.4  # Strafe je nicht-stillem Frame in einem Pausen-Token
    dp_sigma: float = 0.55  # Streuung des Log-Dauer-Priors


def silence_threshold_utt(loud: np.ndarray) -> float:
    lo, hi = np.percentile(loud, 5), np.percentile(loud, 90)
    return float(lo + 0.3 * (hi - lo))


_PRIOR_MS = {"vowel_long": 100.0, "vowel_short": 65.0, "diphthong": 110.0, "plosive": 70.0, "affricate": 95.0,
             "fricative": 85.0, "nasal": 65.0, "liquid": 60.0, "other": 60.0, "special": 60.0, "pause": 60.0}
_PRIOR_SYM_MS = {"ə": 45.0, "ɐ": 55.0, "ʔ": 35.0, "h": 55.0, "j": 50.0}


def build_priors(symbols: list[str] | None, n: int) -> tuple[np.ndarray, np.ndarray]:
    """Grobe, aus der Phonetik gesetzte Erwartungsdauern (ms) je Symbol + Verschluss-Flag (Plosive/Affrikaten dürfen Stille enthalten).

    Nur Prior für die Segmentierung (relativ zueinander, wird je Äußerung auf die Sprechdauer skaliert) – keine Messwerte."""
    mu = np.full(n, 60.0)
    clo = np.zeros(n, dtype=bool)
    if symbols is None:
        return mu, clo
    for i, sym in enumerate(symbols[:n]):
        cls = symbol_class(sym)
        mu[i] = _PRIOR_SYM_MS.get(sym, _PRIOR_MS.get(cls, 60.0))
        clo[i] = cls in ("plosive", "affricate")
    return mu, clo


@njit(cache=True)
def _segment_dp(f, sil_cum, c, mu_log, kind, closure, logd, dmin, dmax, w_f, w_s, w_sil, w_ns, sigma):
    """Segmentierung in N Token: Grenzen b_1..b_{N-1} maximieren Mel-Fluss-Gewinn minus Dauer-/Spitzen-/Stillestrafen."""
    t_n = sil_cum.shape[0] - 1
    n = c.shape[0]
    score = np.full((n + 1, t_n + 1), NEG)
    bp = np.zeros((n + 1, t_n + 1), dtype=np.int32)
    score[0, 0] = 0.0
    for i in range(n):
        k = kind[i]
        for tp in range(i, t_n):
            base = score[i, tp]
            if base < NEG / 2:
                continue
            if i == n - 1:
                dlo = t_n - tp
                dhi = dlo
            elif k == 2:
                dlo = 1
                dhi = 1
            elif i == 0:
                dlo = 1
                dhi = t_n - tp
            elif k == 1:
                dlo = 1
                dhi = min(t_n - tp, 150)
            else:
                dlo = dmin
                dhi = min(t_n - tp, dmax)
            if dlo > t_n - tp:
                dlo = t_n - tp
            for d in range(dlo, dhi + 1):
                t = tp + d
                if i < n - 1 and (t_n - t) < (n - 1 - i):
                    break
                sc = sil_cum[t] - sil_cum[tp]
                ns = d - sc
                if k == 2:
                    cost = 0.0
                elif k == 1:
                    if i == 0 or i == n - 1:
                        cost = w_ns * ns
                    else:
                        cost = w_ns * max(0, ns - 1)
                else:
                    z = (logd[d] - mu_log[i]) / sigma
                    cost = 0.5 * z * z
                    cen = c[i]
                    if cen < tp:
                        cost += w_s * (tp - cen)
                    elif cen > t - 1:
                        cost += w_s * (cen - (t - 1))
                    if not closure[i]:
                        cost += w_sil * sc
                tot = base - cost
                if i < n - 1:
                    tot += w_f * f[t]
                if tot > score[i + 1, t]:
                    score[i + 1, t] = tot
                    bp[i + 1, t] = tp
    bounds = np.zeros(n + 1, dtype=np.int64)
    t = t_n
    bounds[n] = t_n
    if score[n, t_n] < NEG / 2:
        return bounds, NEG
    for i in range(n, 0, -1):
        tp = bp[i, t]
        bounds[i - 1] = tp
        t = tp
    return bounds, score[n, t_n]


def dp_durations(first: np.ndarray, last: np.ndarray, n_frames: int, kinds: np.ndarray, mel: np.ndarray,
                 mu_ms: np.ndarray, closure: np.ndarray, cfg: "DeriveConfig") -> np.ndarray | None:
    """Spitzen-verankerte Segmentierung (DP). ``None`` wenn nicht lösbar (dann Rückfall auf die Lückenmethode)."""
    n = len(first)
    loud = loudness(mel)
    thr = cfg.sil_thr if cfg.sil_thr is not None else silence_threshold_utt(loud)
    silent = (loud < thr).astype(np.int64)
    sil_cum = np.concatenate([[0], np.cumsum(silent)]).astype(np.int64)
    flux = spectral_flux(mel, cfg.flux_win)
    fn = np.clip(flux / (float(np.percentile(flux, 90)) + 1e-6), 0.0, 3.0)
    fn = np.append(fn, 0.0)
    kinds = np.asarray(kinds).astype(np.int8)
    frame_ms = 1000.0 * C.TTS.hop / C.TTS.sr
    mu = np.maximum(mu_ms / frame_ms, 1.0)
    normal = kinds == KIND_NORMAL
    n_speech = float(n_frames - silent.sum())
    if normal.any() and mu[normal].sum() > 0:
        mu = mu * max(n_speech, float(normal.sum())) / mu[normal].sum()  # Sprechtempo der Äußerung
    mu = np.clip(mu, 2.0, cfg.dp_dmax * 0.7)
    centers = (first + last) / 2.0
    dmin = 2 if (2 * normal.sum() + (~normal).sum()) <= n_frames else 1
    logd = np.log(np.maximum(np.arange(n_frames + 2, dtype=np.float64), 1.0))
    bounds, sc = _segment_dp(fn.astype(np.float64), sil_cum, centers.astype(np.float64), np.log(mu), kinds.astype(np.int64),
                             closure.astype(np.bool_), logd, dmin, cfg.dp_dmax, cfg.dp_w_flux, cfg.dp_w_spike, cfg.dp_w_sil,
                             cfg.dp_w_pause, cfg.dp_sigma)
    if sc < NEG / 2:
        return None
    dur = np.diff(bounds)
    if dur.sum() != n_frames or dur.min() < 1:
        return None
    return dur.astype(np.int64)


def derive_durations(first: np.ndarray, last: np.ndarray, n_frames: int, kinds: np.ndarray | None = None,
                     mel: np.ndarray | None = None, cfg: DeriveConfig | None = None,
                     priors: tuple[np.ndarray, np.ndarray] | None = None) -> np.ndarray:
    """Dauern[N] (int, >=1, Summe == n_frames) aus Spitzen-Intervallen.

    ``first/last``: Emissions-Frames je Token (monoton, ``last[i] < first[i+1]``); ``kinds``: int8[N] (0 Phonem,
    1 Pause, 2 Marker ohne Akustik; bool wird als Pause gelesen); ``mel``: Log-Mel[T,80] für Grenzwahl und
    Stille-Erkennung (ohne Mel: Lückenmitte, keine Stauchung).
    """
    cfg = cfg or DeriveConfig()
    n = len(first)
    if n == 0:
        return np.zeros(0, dtype=np.int64)
    assert n_frames >= n, "weniger Frames als Token"
    if cfg.method == "dp" and mel is not None and priors is not None and n > 2:
        dur = dp_durations(first, last, n_frames, kinds if kinds is not None else np.zeros(n, dtype=np.int8), mel,
                           priors[0], priors[1], cfg)
        if dur is not None:
            return dur
    # Schnitt b[i] = erster Frame von Token i+1, e_i < b_i <= s_{i+1}
    lo = last[:-1] + 1
    hi = first[1:]
    b = (lo + hi + 1) // 2  # Lückenmitte (aufgerundet)
    use_flux = cfg.method in ("flux", "dp") and mel is not None
    if use_flux and n > 1:
        flux = spectral_flux(mel, cfg.flux_win)
        fn = flux / (float(np.percentile(flux, 90)) + 1e-6)
        for i in range(n - 1):
            if hi[i] > lo[i]:
                cand = np.arange(lo[i], hi[i] + 1)
                half = max((hi[i] - lo[i]) / 2.0, 1.0)
                mid = (lo[i] + hi[i]) / 2.0
                score = fn[cand] - cfg.mid_prior * ((cand - mid) / half) ** 2
                b[i] = cand[int(np.argmax(score))]
    bounds = np.concatenate([[0], b, [n_frames]]).astype(np.int64)  # Token i = [bounds[i], bounds[i+1])
    return postprocess_bounds(bounds, kinds, mel, cfg)


def postprocess_bounds(bounds: np.ndarray, kinds: np.ndarray | None, mel: np.ndarray | None,
                       cfg: DeriveConfig) -> np.ndarray:
    """Grenzen (Token i = [bounds[i], bounds[i+1])) -> Dauern; Pausen ohne Stille und Marker auf 1 Frame stauchen."""
    n = len(bounds) - 1
    n_frames = int(bounds[-1])
    bounds = bounds.astype(np.int64).copy()
    kinds = np.zeros(n, dtype=np.int8) if kinds is None else np.asarray(kinds).astype(np.int8)
    pause, marker = kinds == KIND_PAUSE, kinds == KIND_MARKER

    if cfg.collapse_pauses and mel is not None and n > 2 and pause[1:-1].any():
        loud = loudness(mel)
        thr = cfg.sil_thr if cfg.sil_thr is not None else silence_threshold_utt(loud)
        silent = loud < thr
        i = 1
        while i < n - 1:  # nur innere Token; Anfangs-/Endstille bleibt dem Wrapper-<sp>
            if not pause[i]:
                i += 1
                continue
            j = i
            while j + 1 < n - 1 and pause[j + 1]:
                j += 1
            a, z = bounds[i], bounds[j + 1]  # Lauf i..j belegt [a, z)
            r = j - i + 1
            if silent[a:z].sum() < cfg.sil_min_frames and (z - a) > r:
                start = a + ((z - a) - r) // 2
                for k in range(i, j + 1):
                    bounds[k] = start + (k - i)
                bounds[j + 1] = start + r
            i = j + 1
    dur = np.diff(bounds)
    # Marker (Betonungszeichen) haben keine eigene Akustik: genau 1 Frame, Rest an die Nachbarn
    if cfg.collapse_markers and marker.any():
        for k in np.nonzero(marker)[0]:
            free = int(dur[k]) - 1
            if free <= 0:
                continue
            lt = k > 0 and kinds[k - 1] == KIND_NORMAL
            rt = k < n - 1 and kinds[k + 1] == KIND_NORMAL
            if lt and rt:
                dur[k - 1] += free // 2
                dur[k + 1] += free - free // 2
            elif rt:
                dur[k + 1] += free
            elif lt:
                dur[k - 1] += free
            elif k > 0:
                dur[k - 1] += free
            else:
                dur[k + 1] += free
            dur[k] = 1
    assert dur.sum() == n_frames and dur.min() >= 1, "Dauerableitung verletzt Summe/Mindestdauer"
    return dur.astype(np.int64)


def fallback_durations(n_tokens: int, n_frames: int) -> np.ndarray:
    """Notnagel: gleichmäßig verteilt (Rest vorn). Nur für nicht ausrichtbare Äußerungen – dort ist ``ok`` = False."""
    base = np.full(n_tokens, n_frames // max(n_tokens, 1), dtype=np.int64)
    base[: n_frames - int(base.sum())] += 1
    if n_frames < n_tokens:  # <1 Frame pro Token nicht erfüllbar
        base = np.zeros(n_tokens, dtype=np.int64)
        base[:n_frames] = 1
    return base


# --------------------------------------------------------------------------------------------------
# Symbolklassen (für Validierung; tolerant gegenüber IPA/ASCII-Symbolen)
# --------------------------------------------------------------------------------------------------
_VOW = set("aɐeɛəiɪoɔøœuʊyʏäöüæɑ")
_PLO = set("pbtdkgʔ")
_FRI = set("fvszʃʒçxhʁ")
_NAS = set("mnŋ")
_LIQ = set("lrjʀ")


def symbol_class(sym: str, pause: bool = False) -> str:
    if pause:
        return "pause"
    if sym.startswith("<"):
        return "special"
    base = sym[0] if sym else ""
    long_ = sym.endswith("ː") or sym.endswith(":")
    if base in _VOW:
        if len(sym.replace("ː", "").replace(":", "")) >= 2 and sym[1] in "ɪʊʏ̯" and base in "aɔ":
            return "diphthong"
        return "vowel_long" if long_ else "vowel_short"
    if len(sym) >= 2 and sym[:2] in ("pf", "ts", "tʃ", "dʒ"):
        return "affricate"
    if base in _PLO:
        return "plosive"
    if base in _FRI:
        return "fricative"
    if base in _NAS:
        return "nasal"
    if base in _LIQ:
        return "liquid"
    return "other"


# --------------------------------------------------------------------------------------------------
# Datenzugriff
# --------------------------------------------------------------------------------------------------
class DataView:
    def __init__(self, data_dir: Path):
        self.dir = Path(data_dir)
        self.records = [json.loads(l) for l in open(self.dir / "manifest.jsonl", encoding="utf-8") if l.strip()]
        self.mel = np.memmap(self.dir / "mel.f16", dtype=np.float16, mode="r").reshape(-1, C.TTS.n_mels)
        e = self.dir / "energy.f16"
        self.energy = np.memmap(e, dtype=np.float16, mode="r") if e.exists() else None

    def mel_of(self, i: int) -> np.ndarray:
        r = self.records[i]
        return np.asarray(self.mel[r["mel_offset"] : r["mel_offset"] + r["n_frames"]], dtype=np.float32)

    def energy_of(self, i: int) -> np.ndarray | None:
        if self.energy is None:
            return None
        r = self.records[i]
        return np.asarray(self.energy[r["mel_offset"] : r["mel_offset"] + r["n_frames"]], dtype=np.float32)


def utt_ids(rec: dict) -> list[int]:
    base = rec["ids"] if "ids" in rec else text_api().text_to_ids(rec["text"])
    return wrap_ids(base)


# --------------------------------------------------------------------------------------------------
# Extraktion
# --------------------------------------------------------------------------------------------------
@dataclass
class ExtractOpts:
    min_conf: float = 0.35  # mittlere Spitzenwahrscheinlichkeit, darunter -> Warnung "unsicher"
    max_per: float = 0.35  # Greedy-PER, darüber -> Text/Audio passen nicht
    long_token: int = 100  # Frames (1,16 s): Nicht-Pausen-Token darüber -> Warnung
    source: str = "ctc"  # "ctc" (Spitzen + Mel-Fluss) | "aux" (blank-freies Viterbi auf dem dichten Hilfskopf)
    priors: tuple | None = None  # (mu_ms[n_symbols], closure[n_symbols]) für method="dp"
    derive: DeriveConfig = field(default_factory=DeriveConfig)


def align_utterance(logp: np.ndarray, ids: list[int], mel: np.ndarray, kinds: np.ndarray,
                    opts: ExtractOpts, aux_logp: np.ndarray | None = None) -> dict:
    """Eine Äußerung: Viterbi -> Dauern -> Plausibilität. Rückgabe-Dict mit ``dur``, ``ok``, ``issues`` (Liste)."""
    n_frames, n = logp.shape[0], len(ids)
    out: dict = {"issues": [], "ok": True}
    greedy = greedy_collapse(logp.argmax(-1))
    out["per"] = edit_distance(greedy, ids) / max(n, 1)
    path, score = ctc_viterbi(logp, ids)
    if score < NEG / 2 or not np.isfinite(score):
        out.update(ok=False, dur=fallback_durations(n, n_frames), conf=0.0, spans=None)
        out["issues"].append({"severity": "error", "reason": "nicht ausrichtbar",
                              "detail": f"{n_frames} Frames für {n} Token (+Wiederholungen) – CTC braucht mehr Frames als Token"})
        return out
    first, last = token_spans(path, n)
    spike_p = np.array([np.exp(logp[first[i] : last[i] + 1, ids[i]].max()) for i in range(n)])
    out["conf"] = float(spike_p.mean())
    out["min_conf"] = float(spike_p.min())
    out["spike_p"] = spike_p
    ids_a = np.asarray(ids)
    pri = (opts.priors[0][ids_a], opts.priors[1][ids_a]) if opts.priors is not None else None
    dur = derive_durations(first, last, n_frames, kinds[ids_a], mel, opts.derive, pri)
    out.update(dur=dur, spans=(first, last))
    if aux_logp is not None:
        apath, ascore = seq_viterbi(aux_logp, ids)
        if ascore > NEG / 2:
            adur = postprocess_bounds(np.concatenate([[0], np.cumsum(np.bincount(apath, minlength=n))]),
                                      kinds[np.asarray(ids)], mel, opts.derive)
            b_aux = np.concatenate([[0], np.cumsum(adur)])
            mid = (first + last) / 2.0
            inside = (mid >= b_aux[:-1] - 0.5) & (mid < b_aux[1:] + 0.5)
            out["aux_agree"] = float(inside.mean())
            if opts.source == "aux":
                out["dur"] = adur
        elif opts.source == "aux":
            out["issues"].append({"severity": "warnung", "reason": "Aux-Alignment nicht möglich, CTC-Dauern verwendet", "detail": ""})
    npause = kinds[np.asarray(ids)] == KIND_NORMAL
    longs = np.nonzero((dur > opts.long_token) & npause)[0]
    if len(longs):
        out["issues"].append({"severity": "warnung", "reason": "sehr langes Sprach-Token",
                              "detail": f"Token {longs[:5].tolist()} mit {dur[longs[:5]].tolist()} Frames"})
    low = np.nonzero(spike_p < 0.1)[0]
    if len(low) > max(3, 0.3 * n):
        out["issues"].append({"severity": "warnung", "reason": "viele unsichere Token",
                              "detail": f"{len(low)}/{n} Token mit Spitzenwahrscheinlichkeit < 0.1"})
    return out


def adaptive_thresholds(results: list[dict], opts: ExtractOpts) -> dict:
    """Schwellen für ``ok``: absolute Grenzen (``min_conf``/``max_per``), aber nie schärfer als ein robuster Ausreißertest
    (Median -/+ 3,5 robuste Sigma). So wird bei einem noch schwachen Modell nicht *alles* markiert, sondern nur die Ausreißer."""
    conf = np.array([r.get("conf", 0.0) for r in results if r.get("spans") is not None])
    per = np.array([r["per"] for r in results if r.get("spans") is not None])
    if len(conf) < 20:
        return {"conf_thr": opts.min_conf, "per_thr": opts.max_per}

    def robust(x):
        med = np.median(x)
        return med, 1.4826 * np.median(np.abs(x - med)) + 1e-6

    cm, cs = robust(conf)
    pm, ps = robust(per)
    return {"conf_thr": float(min(opts.min_conf, cm - 3.5 * cs)), "per_thr": float(max(opts.max_per, pm + 3.5 * ps)),
            "conf_median": float(cm), "per_median": float(pm)}


def apply_flags(results: list[dict], thr: dict) -> None:
    for r in results:
        if r.get("spans") is None:
            continue
        if r["conf"] < thr["conf_thr"]:
            r["ok"] = False
            r["issues"].append({"severity": "error", "reason": "niedrige Konfidenz",
                                "detail": f"mittlere Spitzenwahrscheinlichkeit {r['conf']:.2f} < {thr['conf_thr']:.2f}"})
        if r["per"] > thr["per_thr"]:
            r["ok"] = False
            r["issues"].append({"severity": "error", "reason": "Greedy-Dekodierung weicht stark vom Text ab",
                                "detail": f"PER {r['per']:.2f} > {thr['per_thr']:.2f} (Text/Audio passen nicht oder G2P-Fehler)"})


def _collect_diag(ids, spike_p, kinds, text, sym_conf, word_stats) -> None:
    """Sammelt Spitzenwahrscheinlichkeiten je Symbol und je Wort (Phonemfolge) – Hinweise auf G2P-Fehler."""
    kk = kinds[np.asarray(ids)]
    word: list[int] = []
    ps: list[float] = []

    def flush():
        if word:
            e = word_stats.setdefault(tuple(word), [0, 0.0, text])
            e[0] += 1
            e[1] += float(np.mean(ps))
        word.clear()
        ps.clear()

    for t, i in enumerate(ids):
        if kk[t] == KIND_PAUSE:
            flush()
            continue
        if kk[t] == KIND_NORMAL:
            sym_conf.setdefault(int(i), []).append(float(spike_p[t]))
            word.append(int(i))
            ps.append(float(spike_p[t]))
    flush()


def _write_diag(path: Path, sym_conf, word_stats, symbols) -> None:
    name = (lambda i: symbols[i]) if symbols is not None else str
    per_sym = {name(i): {"n": len(v), "mean_spike_p": round(float(np.mean(v)), 3)} for i, v in sorted(sym_conf.items())}
    words = [(k, v) for k, v in word_stats.items() if v[0] >= 5]
    words.sort(key=lambda kv: kv[1][1] / kv[1][0])
    worst = [{"phonemes": " ".join(name(i) for i in k), "n": v[0], "mean_spike_p": round(v[1] / v[0], 3), "beispieltext": v[2][:120]}
             for k, v in words[:60]]
    json.dump({"je_symbol": per_sym, "unsicherste_woerter_n>=5": worst}, open(path, "w", encoding="utf-8"), indent=1,
              ensure_ascii=False)


@torch.no_grad()
def extract_all(ckpt: Path, data_dir: Path, out_dir: Path, opts: ExtractOpts, limit: int = 0,
                batch_frames: int = 30000, log=print) -> dict:
    model, meta = load_aligner(ckpt)
    dv = DataView(data_dir)
    api = text_api()
    n_sym = model.n_symbols
    kinds = symbol_kinds(api.SYMBOLS, n_sym)
    if opts.derive.method == "dp" and opts.priors is None:
        opts.priors = build_priors(api.SYMBOLS, n_sym)
    recs = dv.records[: limit] if limit else dv.records
    ids_all = [utt_ids(r) for r in recs]
    lengths = np.array([r["n_frames"] for r in recs])
    order = np.argsort(lengths)
    batches: list[list[int]] = []
    cur: list[int] = []
    for i in order:
        if cur and (len(cur) + 1) * int(lengths[i]) > batch_frames:
            batches.append(cur)
            cur = []
        cur.append(int(i))
    if cur:
        batches.append(cur)
    results: list[dict | None] = [None] * len(recs)
    sym_conf: dict[int, list[float]] = {}
    word_stats: dict[tuple, list] = {}
    t0 = time.time()
    done = 0
    for bi, batch in enumerate(batches):
        t_max = int(lengths[batch].max())
        x = np.zeros((len(batch), t_max, C.TTS.n_mels), dtype=np.float32)
        mels = []
        for b, i in enumerate(batch):
            m = dv.mel_of(i)
            x[b, : len(m)] = m
            mels.append(m)
        lens = torch.tensor([len(m) for m in mels])
        with torch.autocast("cpu", dtype=torch.bfloat16):
            logits, aux = model(torch.from_numpy(x), lens, return_aux=True)
        lp_all = F.log_softmax(logits.float(), dim=-1).numpy()
        aux_all = F.log_softmax(aux.float(), dim=-1).numpy() if aux is not None else None
        if opts.source == "aux" and aux_all is None:
            raise RuntimeError("--source aux verlangt ein Modell mit Aux-Kopf (Training mit --aux-ce)")
        for b, i in enumerate(batch):
            lp = lp_all[b, : len(mels[b])]
            results[i] = align_utterance(lp, ids_all[i], mels[b], kinds, opts,
                                         aux_all[b, : len(mels[b])] if aux_all is not None else None)
            if results[i].get("spans") is not None:
                results[i]["spans"] = tuple(a.astype(np.int32) for a in results[i]["spans"])
            sp_p = results[i].pop("spike_p", None)
            if sp_p is not None:
                _collect_diag(ids_all[i], sp_p, kinds, recs[i].get("text", ""), sym_conf, word_stats)
        done += len(batch)
        if bi % 20 == 0:
            log(f"  {done}/{len(recs)} Äußerungen, {time.time() - t0:.0f}s")
    thr = adaptive_thresholds(results, opts)
    apply_flags(results, thr)
    log(f"Schwellen: {thr}")
    # Schreiben
    out_dir.mkdir(parents=True, exist_ok=True)
    offset = 0
    n_ok = n_err = n_warn = 0
    with open(out_dir / "dur.u16.tmp", "wb") as fd, open(out_dir / "dur_index.jsonl.tmp", "w", encoding="utf-8") as fi, \
            open(out_dir / "dur_errors.jsonl.tmp", "w", encoding="utf-8") as fe:
        for i, r in enumerate(recs):
            res = results[i]
            dur = res["dur"]
            assert len(dur) == len(ids_all[i])
            assert int(dur.max()) < 65536
            fd.write(dur.astype("<u2").tobytes())
            fi.write(json.dumps({"id": r["id"], "offset": offset, "n": len(dur), "ok": bool(res["ok"]),
                                 "conf": round(res.get("conf", 0.0), 4), "per": round(res["per"], 4)}) + "\n")
            offset += len(dur)
            if res["issues"]:
                sev = "error" if not res["ok"] else "warnung"
                n_err += sev == "error"
                n_warn += sev == "warnung"
                fe.write(json.dumps({"id": r["id"], "split": r.get("split"), "text": r.get("text"),
                                     "ok": bool(res["ok"]), "issues": res["issues"], "n_frames": r["n_frames"],
                                     "conf": round(res.get("conf", 0.0), 4), "per": round(res["per"], 4)},
                                    ensure_ascii=False) + "\n")
            n_ok += bool(res["ok"])
    _write_diag(out_dir / "dur_diag.json", sym_conf, word_stats, api.SYMBOLS)
    for name in ("dur.u16", "dur_index.jsonl", "dur_errors.jsonl"):
        (out_dir / (name + ".tmp")).replace(out_dir / name)
    summary = {"n_utts": len(recs), "n_ok": int(n_ok), "n_flagged_error": int(n_err), "n_warnings": int(n_warn),
               "n_elements": int(offset), "seconds": round(time.time() - t0, 1), "ckpt": str(ckpt),
               "derive": vars(opts.derive), "sp_id": sp_id(), "thresholds": thr, "source": opts.source}
    summary["written"] = time.strftime("%Y-%m-%d %H:%M:%S")
    json.dump(summary, open(out_dir / "dur_meta.json", "w"), indent=1)
    log(f"Dauern geschrieben: {summary}")
    return summary


# --------------------------------------------------------------------------------------------------
# Validierung (objektiv) und Plots
# --------------------------------------------------------------------------------------------------
def load_durations(out_dir: Path):
    idx = [json.loads(l) for l in open(out_dir / "dur_index.jsonl", encoding="utf-8") if l.strip()]
    dur = np.memmap(out_dir / "dur.u16", dtype="<u2", mode="r")
    return idx, dur


def validate(data_dir: Path, out_dir: Path, ckpt: Path | None = None, log=print) -> dict:
    dv = DataView(data_dir)
    idx, dur = load_durations(out_dir)
    api = text_api()
    syms = api.SYMBOLS
    n_sym = max(max(utt_ids(r)) for r in dv.records[:200]) + 1 if syms is None else len(syms)
    kinds = symbol_kinds(syms, n_sym)
    sp = sp_id()
    rep: dict = {}
    # (e) Konsistenz
    bad_sum = bad_n = bad_off = bad_min = 0
    off_expect = 0
    for r, e in zip(dv.records, idx):
        ids = utt_ids(r)
        d = np.asarray(dur[e["offset"] : e["offset"] + e["n"]], dtype=np.int64)
        bad_n += e["n"] != len(ids)
        bad_off += e["offset"] != off_expect
        off_expect += e["n"]
        bad_sum += int(d.sum()) != r["n_frames"]
        bad_min += int(d.min()) < 1
    rep["konsistenz"] = {"utts": len(idx), "summe_ungleich_n_frames": int(bad_sum), "n_ungleich_len_wrap_ids": int(bad_n),
                         "offset_luecken": int(bad_off), "dauer_<1": int(bad_min), "dur_u16_elemente": int(dur.size),
                         "erwartet": int(off_expect)}
    # Sammeln
    e_pause_real, e_pause_all, e_pause_end, e_speech = [], [], [], []
    loud_pause_real, loud_speech, loud_pause_end = [], [], []
    cls_dur: dict[str, list[int]] = {}
    sym_dur: dict[int, list[int]] = {}
    word_dur, dur1_pause, dur1_speech, n_pause, n_speech = [], 0, 0, 0, 0
    n_marker = dur1_marker = 0
    utt_dur = [r["n_frames"] * C.TTS.hop / C.TTS.sr for r in dv.records[: len(idx)]]
    # Frame-Ebene nur auf einer Stichprobe (Geschwindigkeit): jede 4. Äußerung
    for k in range(0, len(idx), 4):
        r, e = dv.records[k], idx[k]
        ids = np.asarray(utt_ids(r))
        d = np.asarray(dur[e["offset"] : e["offset"] + e["n"]], dtype=np.int64)
        starts = np.concatenate([[0], np.cumsum(d)[:-1]])
        mel = dv.mel_of(k)
        loud = loudness(mel)
        en = dv.energy_of(k)
        en = en if en is not None else loud
        isp = kinds[ids] == KIND_PAUSE
        ismk = kinds[ids] == KIND_MARKER
        for t_i in range(len(ids)):
            seg = slice(int(starts[t_i]), int(starts[t_i] + d[t_i]))
            if isp[t_i]:
                n_pause += 1
                dur1_pause += d[t_i] == 1
                if t_i in (0, len(ids) - 1):
                    e_pause_end.append(float(en[seg].mean())); loud_pause_end.append(float(loud[seg].mean()))
                elif d[t_i] > 1:
                    e_pause_real.append(float(en[seg].mean())); loud_pause_real.append(float(loud[seg].mean()))
                e_pause_all.append(float(en[seg].mean()))
            elif ismk[t_i]:
                n_marker += 1
                dur1_marker += d[t_i] == 1
            else:
                n_speech += 1
                dur1_speech += d[t_i] == 1
                e_speech.append(float(en[seg].mean())); loud_speech.append(float(loud[seg].mean()))
    # ganze Äußerungen für Dauerstatistik
    for r, e in zip(dv.records, idx):
        ids = np.asarray(utt_ids(r))
        d = np.asarray(dur[e["offset"] : e["offset"] + e["n"]], dtype=np.int64)
        isp = kinds[ids] == KIND_PAUSE
        ismk = kinds[ids] == KIND_MARKER
        for t_i in range(len(ids)):
            if not isp[t_i] and not ismk[t_i] and syms is not None:
                cls_dur.setdefault(symbol_class(syms[ids[t_i]]), []).append(int(d[t_i]))
                sym_dur.setdefault(int(ids[t_i]), []).append(int(d[t_i]))
        # Wortdauern: Segmente zwischen Pausensymbolen
        cur = 0
        for t_i in range(len(ids)):
            if isp[t_i]:
                if cur:
                    word_dur.append(cur)
                cur = 0
            elif not ismk[t_i]:
                cur += int(d[t_i])
        if cur:
            word_dur.append(cur)
    ms = 1000.0 * C.TTS.hop / C.TTS.sr

    def q(a):
        a = np.asarray(a, dtype=np.float64)
        return {"n": int(a.size), "mean": float(a.mean()), "p5": float(np.percentile(a, 5)),
                "p50": float(np.percentile(a, 50)), "p95": float(np.percentile(a, 95))} if a.size else {"n": 0}

    rep["energie"] = {
        "quelle_energie": "tts/energy.f16" if dv.energy is not None else "aus Mel abgeleitet (Lautheit)",
        "sprach_token_mean": float(np.mean(e_speech)) if e_speech else None,
        "pause_echt_(<sp>/Interp. innen, Dauer>1)_mean": float(np.mean(e_pause_real)) if e_pause_real else None,
        "pause_anfang_ende_mean": float(np.mean(e_pause_end)) if e_pause_end else None,
        "pause_alle_mean": float(np.mean(e_pause_all)) if e_pause_all else None,
        "lautheit_ln_sprache": float(np.mean(loud_speech)) if loud_speech else None,
        "lautheit_ln_pause_echt": float(np.mean(loud_pause_real)) if loud_pause_real else None,
        "lautheit_ln_pause_anfang_ende": float(np.mean(loud_pause_end)) if loud_pause_end else None,
        "n_pause_echt": len(e_pause_real), "n_pause_ende": len(e_pause_end), "n_sprach_token": len(e_speech),
    }
    rep["dauer_ms_je_klasse"] = {k: {**q(np.array(v) * ms)} for k, v in sorted(cls_dur.items())}
    if syms is not None:
        top = sorted(sym_dur.items(), key=lambda kv: -len(kv[1]))[:40]
        rep["dauer_ms_haeufige_symbole"] = {syms[i]: {"n": len(v), "mean_ms": round(float(np.mean(v)) * ms, 1)} for i, v in top}
    rep["wortdauer_ms"] = q(np.array(word_dur) * ms)
    rep["aeusserungsdauer_s"] = q(utt_dur)
    rep["dauer1_anteil"] = {"sprach_token": dur1_speech / max(n_speech, 1), "pausen_token": dur1_pause / max(n_pause, 1),
                            "marker_token": dur1_marker / max(n_marker, 1), "n_sprach": n_speech, "n_pause": n_pause,
                            "n_marker": n_marker, "stichprobe": "jede 4. Äußerung"}
    flags = [e for e in idx if not e["ok"]]
    rep["flags"] = {"nicht_ok": len(flags), "anteil": len(flags) / max(len(idx), 1)}
    for split in ("train", "val", "test"):
        pers = [e["per"] for r, e in zip(dv.records, idx) if r.get("split") == split]
        if pers:
            rep[f"greedy_per_{split}"] = {"mean": float(np.mean(pers)), "n": len(pers)}
    confs = np.array([e["conf"] for e in idx])
    rep["konfidenz"] = q(confs)
    json.dump(rep, open(out_dir / "dur_report.json", "w", encoding="utf-8"), indent=1, ensure_ascii=False)
    log(json.dumps(rep, indent=1, ensure_ascii=False))
    return rep


@torch.no_grad()
def compare_methods(ckpt: Path, data_dir: Path, n: int = 150, log=print) -> dict:
    """Vergleicht Dauerableitungen auf Val/Test-Äußerungen (unüberwacht): Mel-Varianz innerhalb der Token (kleiner = besser),
    Mel-Fluss an den Grenzen (Fenster 1, unabhängig vom Auswahlfenster 2) und Anteil gestauchter Pausen."""
    model, _ = load_aligner(ckpt)
    dv = DataView(data_dir)
    kinds = symbol_kinds(text_api().SYMBOLS, model.n_symbols)
    sel = [i for i, r in enumerate(dv.records) if r.get("split") in ("val", "test")][:n]
    mu_t, clo_t = build_priors(text_api().SYMBOLS, model.n_symbols)
    variants = {
        "dp": DeriveConfig(method="dp"),
        "dp_ohne_spitzenstrafe": DeriveConfig(method="dp", dp_w_spike=0.0),
        "dp_spitze_stark": DeriveConfig(method="dp", dp_w_spike=0.4),
        "mid_ohne_stauchung": DeriveConfig(method="mid", collapse_pauses=False, collapse_markers=False),
        "mid": DeriveConfig(method="mid"),
        "flux": DeriveConfig(method="flux"),
        "flux_prior0": DeriveConfig(method="flux", mid_prior=0.0),
        "flux_prior1": DeriveConfig(method="flux", mid_prior=1.0),
    }
    if model.aux is not None:
        variants["aux"] = DeriveConfig(method="mid")
    acc = {k: {"var_sum": 0.0, "var_n": 0, "flux_sum": 0.0, "flux_n": 0, "pause1": 0, "pause_n": 0} for k in variants}
    for i in sel:
        ids = utt_ids(dv.records[i])
        mel = dv.mel_of(i)
        lp_t, aux_t = model.log_probs_both(mel)
        lp = lp_t.numpy()
        path, score = ctc_viterbi(lp, ids)
        if score < NEG / 2:
            continue
        first, last = token_spans(path, len(ids))
        flux1 = spectral_flux(mel, 1)
        kk = kinds[np.asarray(ids)]
        apath = None
        if aux_t is not None:
            apath, ascore = seq_viterbi(aux_t.numpy(), ids)
            if ascore < NEG / 2:
                apath = None
        for name, cfg in variants.items():
            if name == "aux":
                if apath is None:
                    continue
                d = postprocess_bounds(np.concatenate([[0], np.cumsum(np.bincount(apath, minlength=len(ids)))]), kk, mel,
                                       DeriveConfig(method="mid"))
            else:
                ia = np.asarray(ids)
                d = derive_durations(first, last, len(mel), kk, mel, cfg, (mu_t[ia], clo_t[ia]))
            b = np.concatenate([[0], np.cumsum(d)])
            a_ = acc[name]
            for t in range(len(ids)):
                seg = mel[b[t] : b[t + 1]]
                if kk[t] == KIND_NORMAL and len(seg) >= 2:
                    a_["var_sum"] += float(seg.var(axis=0).mean()) * len(seg)
                    a_["var_n"] += len(seg)
                if kk[t] == KIND_PAUSE:
                    a_["pause_n"] += 1
                    a_["pause1"] += d[t] == 1
            inner = b[1:-1]
            inner = inner[(inner > 0) & (inner < len(mel))]
            a_["flux_sum"] += float(flux1[inner].sum())
            a_["flux_n"] += len(inner)
    rep = {k: {"mel_varianz_in_token": v["var_sum"] / max(v["var_n"], 1), "mel_fluss_an_grenzen": v["flux_sum"] / max(v["flux_n"], 1),
               "pause_token_auf_1_frame": v["pause1"] / max(v["pause_n"], 1)} for k, v in acc.items()}
    log(json.dumps(rep, indent=1))
    return rep


def make_plots(ckpt: Path, data_dir: Path, out_dir: Path, n_plots: int = 5, seconds: float = 3.0, log=print) -> list[Path]:
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    dv = DataView(data_dir)
    idx, dur = load_durations(out_dir)
    api = text_api()
    syms = api.SYMBOLS
    model, _ = load_aligner(ckpt) if ckpt else (None, None)
    pm = symbol_kinds(syms, model.n_symbols if model else 64) != KIND_NORMAL
    rng = np.random.default_rng(7)
    cand = [i for i, r in enumerate(dv.records[: len(idx)]) if r.get("split") in ("val", "test")] or list(range(len(idx)))
    picks = rng.choice(cand, size=min(n_plots, len(cand)), replace=False)
    plot_dir = out_dir / "dur_plots"
    plot_dir.mkdir(exist_ok=True)
    paths = []
    win = int(seconds * C.TTS.sr / C.TTS.hop)
    for pi, k in enumerate(picks):
        r, e = dv.records[k], idx[k]
        ids = utt_ids(r)
        d = np.asarray(dur[e["offset"] : e["offset"] + e["n"]], dtype=np.int64)
        bounds = np.concatenate([[0], np.cumsum(d)])
        mel = dv.mel_of(int(k))
        t_n = len(mel)
        # Fenster ab Äußerungsbeginn (zweites Plot-Fenster aus der Mitte, falls lang genug)
        w0 = 0 if pi % 2 == 0 or t_n <= win else max(0, min(t_n - win, t_n // 2 - win // 2))
        w1 = min(t_n, w0 + win)
        fig, (ax1, ax2) = plt.subplots(2, 1, figsize=(20, 7), gridspec_kw={"height_ratios": [3, 1]}, sharex=True)
        ax1.imshow(mel[w0:w1].T, origin="lower", aspect="auto", extent=[w0, w1, 0, 80], cmap="magma")
        loud = loudness(mel)
        for ti in range(len(ids)):
            a, z = bounds[ti], bounds[ti + 1]
            if z < w0 or a > w1:
                continue
            ax1.axvline(a, color="cyan", lw=0.8, alpha=0.9)
            lab = syms[ids[ti]] if syms is not None else str(ids[ti])
            if syms is not None and syms[ids[ti]] == "<sp>":
                lab = "·"
            ax1.text((max(a, w0) + min(z, w1)) / 2, 78 - 5 * (ti % 3), lab, color="white" if not pm[ids[ti]] else "yellow",
                     ha="center", va="top", fontsize=11, clip_on=True)
        ax1.set_title(f"{r['id']} [{r.get('split')}]  {r.get('text', '')[:110]}", fontsize=9)
        ax2.plot(np.arange(t_n), loud, color="k", lw=0.8)
        for ti in range(len(ids)):
            ax2.axvline(bounds[ti], color="c", lw=0.6)
        if model is not None:
            path, sc = ctc_viterbi(model.log_probs(mel).numpy(), ids)
            if sc > NEG / 2:
                fi, la = token_spans(path, len(ids))
                ax2.plot((fi + la) / 2.0, np.full(len(ids), loud.min()), "g^", ms=4)
        ax2.set_xlim(w0, w1)
        ax2.set_xlabel("Frame (11,6 ms)")
        ax2.set_ylabel("Lautheit (ln)")
        fig.tight_layout()
        p = plot_dir / f"align_{pi + 1}_{r['id']}.png"
        fig.savefig(p, dpi=80)
        plt.close(fig)
        paths.append(p)
    log("Plots: " + ", ".join(str(p) for p in paths))
    return paths


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Phonemdauern aus dem CTC-Aligner extrahieren und validieren")
    ap.add_argument("--ckpt", required=True)
    ap.add_argument("--lang", choices=["de", "en"], default="de", help="Text-Frontend/Symbolinventar (Standard de)")
    ap.add_argument("--data-dir", default=str(C.TTS_DATA))
    ap.add_argument("--out-dir", default=None, help="Standard: gleich --data-dir")
    ap.add_argument("--threads", type=int, default=2)
    ap.add_argument("--limit", type=int, default=0)
    ap.add_argument("--method", default="dp", choices=["dp", "flux", "mid"],
                    help="dp: spitzen-verankerte Segmentierung (Standard); flux: Grenze in der Spitzenlücke; mid: Lückenmitte")
    ap.add_argument("--no-collapse", action="store_true", help="Pausen-Token ohne Stille nicht auf 1 Frame stauchen")
    ap.add_argument("--sil-thr", type=float, default=None, help="Lautheitsschwelle (ln) für 'still'; Standard pro Äußerung")
    ap.add_argument("--source", default="ctc", choices=["ctc", "aux"],
                    help="ctc: Spitzen + Mel-Fluss; aux: blank-freies Viterbi auf dem dichten Hilfskopf (falls trainiert)")
    ap.add_argument("--min-conf", type=float, default=0.35)
    ap.add_argument("--max-per", type=float, default=0.35)
    ap.add_argument("--validate-only", action="store_true")
    ap.add_argument("--plots", type=int, default=0)
    ap.add_argument("--compare", action="store_true", help="Dauerableitungen auf Val/Test vergleichen (unüberwacht)")
    args = ap.parse_args(argv)
    set_language(args.lang)
    torch.set_num_threads(args.threads)
    data_dir = Path(args.data_dir)
    out_dir = Path(args.out_dir) if args.out_dir else data_dir
    opts = ExtractOpts(min_conf=args.min_conf, max_per=args.max_per, source=args.source,
                       derive=DeriveConfig(method=args.method, collapse_pauses=not args.no_collapse, sil_thr=args.sil_thr))
    if not args.validate_only:
        extract_all(Path(args.ckpt), data_dir, out_dir, opts, limit=args.limit)
    validate(data_dir, out_dir, Path(args.ckpt))
    if args.plots:
        make_plots(Path(args.ckpt), data_dir, out_dir, args.plots)
    if args.compare:
        compare_methods(Path(args.ckpt), data_dir)
    return 0


if __name__ == "__main__":
    sys.exit(main())
