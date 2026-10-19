"""Energiebasierte Sprachaktivitätserkennung (kein gelerntes Modell) und Endpointing.

Aufbau (alles kausal, daher offline und im Streaming bit-identisch, unabhängig von der Chunk-Größe):

* ``EnergyVAD``  – Rahmen-Ebene: Sprachband-Energie (100–4000 Hz, 25-ms-Hann-Fenster, 10-ms-Schritt) in dB,
  adaptiver Rauschboden (niedriges Perzentil über die letzten ~4 s), Hysterese (an/aus-Schwelle über dem
  Rauschboden) und absolute Mindestenergie gegen digitale Stille.
* ``Segmenter``  – Segment-Ebene: öffnet ein Segment erst nach Mindest-Sprachdauer, schließt es nach
  ``endpoint_silence_s`` Stille, erzwingt eine harte Grenze bei ``max_segment_s`` (Schnitt am energieärmsten
  Punkt der letzten Sekunden), füllt vorn/hinten auf (ohne Überlappung mit Nachbarsegmenten).
* ``detect_speech`` – bequemer Offline-Zugriff: Liste ``(start_s, end_s)``.

Zeitbezug: Rahmen ``i`` umfasst die Samples ``[i*HOP, i*HOP+FRAME)``; als Sprachaktivität zugeschrieben wird
der mittlere Abschnitt ``[i*HOP+120, i*HOP+280)``.
"""
from __future__ import annotations

from collections import deque
from dataclasses import dataclass

import numpy as np

from stimme.config import STT

SR = STT.sr
FRAME = STT.win  # 400
HOP = STT.hop  # 160
_NFFT = 512
_ATTR_OFF = (FRAME - HOP) // 2  # 120


@dataclass
class VADConfig:
    on_db: float = 8.0  # Rahmen wird Sprache, wenn Energie > Rauschboden + on_db
    off_db: float = 4.0  # ... und bleibt es, solange Energie > Rauschboden + off_db (Hysterese)
    min_speech_db: float = -55.0  # absolute Untergrenze (dB re Vollaussteuerung-RMS)
    band_hz: tuple[float, float] = (100.0, 4000.0)
    floor_window_s: float = 4.0  # Fenster der Rauschboden-Schätzung
    floor_percentile: float = 10.0
    floor_cap_db: float = -40.0  # Obergrenze des Rauschbodens in der Anlaufphase (Audio, das sofort mit Sprache beginnt)
    floor_min_db: float = -80.0
    warmup_s: float = 0.2  # Anlaufphase: so lange wird die Entscheidung zurückgehalten


@dataclass
class SegmenterConfig:
    endpoint_silence_s: float = 0.7  # Segment endet nach so viel Stille
    min_speech_s: float = 0.12  # Mindest-Sprachdauer, bevor ein Segment geöffnet wird
    onset_window_s: float = 0.25  # ... innerhalb dieses Fensters
    pre_pad_s: float = 0.15
    post_pad_s: float = 0.20
    max_segment_s: float | None = 18.0  # harte Grenze (None = unbegrenzt)
    cut_search_s: float = 4.0  # Schnittpunkt-Suche in den letzten Sekunden vor der harten Grenze


@dataclass
class Segment:
    start: int  # Samples @16 kHz (absolut ab Strombeginn)
    end: int
    reason: str  # "silence" | "max_len" | "flush"
    n_speech_frames: int = 0

    @property
    def start_s(self) -> float:
        return self.start / SR

    @property
    def end_s(self) -> float:
        return self.end / SR

    @property
    def duration_s(self) -> float:
        return (self.end - self.start) / SR


def frame_span(i: int) -> tuple[int, int]:
    """Sample-Abschnitt, der Rahmen ``i`` zugeschrieben wird."""
    s = i * HOP + _ATTR_OFF
    return s, s + HOP


class EnergyVAD:
    """Rahmenweise Sprachaktivität; zustandsbehaftet, beliebig große Eingabestücke."""

    def __init__(self, config: VADConfig | None = None):
        self.cfg = config or VADConfig()
        c = self.cfg
        self._win = np.hanning(FRAME + 1)[:-1].astype(np.float32)  # periodisches Hann
        self._wsq = float(np.sum(self._win.astype(np.float64) ** 2))
        k = np.arange(_NFFT // 2 + 1) * (SR / _NFFT)
        self._band = (k >= c.band_hz[0]) & (k <= c.band_hz[1])
        self._W = max(10, int(round(c.floor_window_s * SR / HOP)))
        self._warm = max(2, int(round(c.warmup_s * SR / HOP)))
        self.reset()

    def reset(self) -> None:
        self._tail = np.zeros(0, np.float32)
        self._n_frames = 0  # bereits zurückgegebene Rahmen
        self._hist = np.zeros(0, np.float32)  # dB-Verlauf (letzte W-1 Rahmen, plus ggf. gehaltene Warm-up-Rahmen)
        self._held = np.zeros(0, np.float32)  # Warm-up: gehaltene Rahmen-dB
        self._warmed = False
        self._active = False
        self._floor = float("nan")
        self._flushed = False

    @property
    def floor_db(self) -> float:
        """Aktueller Rauschboden-Schätzwert (NaN vor Ende der Anlaufphase)."""
        return self._floor

    @property
    def n_frames(self) -> int:
        return self._n_frames

    def _frame_db(self, x: np.ndarray) -> np.ndarray:
        n = (len(x) - FRAME) // HOP + 1
        if n <= 0:
            return np.zeros(0, np.float32)
        fr = np.lib.stride_tricks.sliding_window_view(x, FRAME)[::HOP][:n] * self._win
        p = np.abs(np.fft.rfft(fr, n=_NFFT, axis=1)) ** 2
        ms = 2.0 * p[:, self._band].sum(axis=1) / (_NFFT * self._wsq)
        return (10.0 * np.log10(ms + 1e-12)).astype(np.float32)

    def _floors(self, db: np.ndarray, hist: np.ndarray, warm_batch: bool) -> np.ndarray:
        """Rauschboden je Rahmen in ``db``; ``hist`` = vorausgehende Rahmen-dB (höchstens W-1, beginnt bei Rahmen 0,
        solange weniger als W Rahmen vergangen sind). Das Fenster eines Rahmens endet bei ihm (kein Lookahead);
        nur die Anlaufphase nutzt ein gemeinsames Fenster über die gehaltenen Rahmen."""
        c = self.cfg
        n = len(db)
        W = self._W
        if warm_batch:
            f = float(np.percentile(db, c.floor_percentile))
            return np.full(n, min(f, c.floor_cap_db), np.float32)
        k = int(round(c.floor_percentile / 100.0 * (W - 1)))
        allv = np.concatenate([hist, db])
        h = len(hist)
        out = np.empty(n, np.float32)
        n_part = min(n, max(0, W - 1 - h))  # Rahmen mit noch unvollständigem Fenster
        for j in range(n_part):
            out[j] = min(float(np.percentile(allv[: h + j + 1], c.floor_percentile)), c.floor_cap_db)
        if n_part < n:
            wv = np.lib.stride_tricks.sliding_window_view(allv[h + n_part - W + 1 :], W)  # [n-n_part, W]
            for s in range(0, len(wv), 4096):
                blk = wv[s : s + 4096]
                out[n_part + s : n_part + s + len(blk)] = np.partition(blk, k, axis=1)[:, k]
        return out

    def _decide(self, db: np.ndarray, floor: np.ndarray) -> np.ndarray:
        c = self.cfg
        flags = np.zeros(len(db), bool)
        act = self._active
        for i in range(len(db)):
            score = db[i] - floor[i]
            act = (score > (c.off_db if act else c.on_db)) and db[i] > c.min_speech_db
            flags[i] = act
        self._active = act
        if len(db):
            self._floor = float(floor[-1])
        return flags

    def _emit(self, db: np.ndarray):
        W = self._W
        if not self._warmed:
            self._held = np.concatenate([self._held, db])
            if len(self._held) < self._warm and not self._flushed:
                return np.zeros(0, bool), np.zeros(0, np.float32), self._n_frames
            db = self._held
            self._held = np.zeros(0, np.float32)
            self._warmed = True
            fl = self._floors(db, np.zeros(0, np.float32), True)
        else:
            if len(db) == 0:
                return np.zeros(0, bool), np.zeros(0, np.float32), self._n_frames
            fl = self._floors(db, self._hist, False)
        first = self._n_frames
        flags = self._decide(db, fl)
        self._hist = np.concatenate([self._hist, db])[-(W - 1) :]
        self._n_frames += len(db)
        return flags, db, first

    def process(self, samples: np.ndarray):
        """Verarbeitet Samples (float32 @16 kHz). Gibt ``(flags, db, first_index)`` der neu abgeschlossenen
        Rahmen zurück (zu Beginn bis zu ``warmup_s`` verzögert, danach lückenlos)."""
        x = np.concatenate([self._tail, np.asarray(samples, np.float32)])
        n = (len(x) - FRAME) // HOP + 1 if len(x) >= FRAME else 0
        self._tail = x[n * HOP :] if n > 0 else x
        return self._emit(self._frame_db(x[: (n - 1) * HOP + FRAME]) if n > 0 else np.zeros(0, np.float32))

    def flush(self):
        """Stromende: Rest mit Nullen zu einem vollständigen Rahmen auffüllen und Anlaufphase beenden."""
        self._flushed = True
        db = np.zeros(0, np.float32)
        if len(self._tail) > 0:
            x = np.concatenate([self._tail, np.zeros(max(0, FRAME - len(self._tail)), np.float32)])
            db = self._frame_db(x[:FRAME])
        self._tail = np.zeros(0, np.float32)
        return self._emit(db)


class SegmenterConfig:
    endpoint_silence_s: float = 0.7  # Segment endet nach so viel Stille
    min_speech_s: float = 0.12  # Mindest-Sprachdauer, bevor ein Segment geöffnet wird
    onset_window_s: float = 0.25  # ... innerhalb dieses Fensters
    pre_pad_s: float = 0.15
    post_pad_s: float = 0.20
    max_segment_s: float | None = 18.0  # harte Grenze (None = unbegrenzt)
    cut_search_s: float = 4.0  # Schnittpunkt-Suche in den letzten Sekunden vor der harten Grenze


@dataclass
class Segment:
    start: int  # Samples @16 kHz (absolut ab Strombeginn)
    end: int
    reason: str  # "silence" | "max_len" | "flush"
    n_speech_frames: int = 0

    @property
    def start_s(self) -> float:
        return self.start / SR

    @property
    def end_s(self) -> float:
        return self.end / SR

    @property
    def duration_s(self) -> float:
        return (self.end - self.start) / SR


def frame_span(i: int) -> tuple[int, int]:
    """Sample-Abschnitt, der Rahmen ``i`` zugeschrieben wird."""
    s = i * HOP + _ATTR_OFF
    return s, s + HOP


class EnergyVAD:
    """Rahmenweise Sprachaktivität; zustandsbehaftet, beliebig große Eingabestücke."""

    def __init__(self, config: VADConfig | None = None):
        self.cfg = config or VADConfig()
        c = self.cfg
        self._win = np.hanning(FRAME + 1)[:-1].astype(np.float32)  # periodisches Hann
        self._wsq = float(np.sum(self._win.astype(np.float64) ** 2))
        k = np.arange(_NFFT // 2 + 1) * (SR / _NFFT)
        self._band = (k >= c.band_hz[0]) & (k <= c.band_hz[1])
        self._W = max(10, int(round(c.floor_window_s * SR / HOP)))
        self._warm = max(2, int(round(c.warmup_s * SR / HOP)))
        self.reset()

    def reset(self) -> None:
        self._tail = np.zeros(0, np.float32)
        self._n_frames = 0  # bereits zurückgegebene Rahmen
        self._hist = np.zeros(0, np.float32)  # dB-Verlauf (letzte W-1 Rahmen, plus ggf. gehaltene Warm-up-Rahmen)
        self._held = np.zeros(0, np.float32)  # Warm-up: gehaltene Rahmen-dB
        self._warmed = False
        self._active = False
        self._floor = float("nan")
        self._flushed = False

    @property
    def floor_db(self) -> float:
        """Aktueller Rauschboden-Schätzwert (NaN vor Ende der Anlaufphase)."""
        return self._floor

    @property
    def n_frames(self) -> int:
        return self._n_frames

    def _frame_db(self, x: np.ndarray) -> np.ndarray:
        n = (len(x) - FRAME) // HOP + 1
        if n <= 0:
            return np.zeros(0, np.float32)
        fr = np.lib.stride_tricks.sliding_window_view(x, FRAME)[::HOP][:n] * self._win
        p = np.abs(np.fft.rfft(fr, n=_NFFT, axis=1)) ** 2
        ms = 2.0 * p[:, self._band].sum(axis=1) / (_NFFT * self._wsq)
        return (10.0 * np.log10(ms + 1e-12)).astype(np.float32)

    def _floors(self, db: np.ndarray, hist: np.ndarray, warm_batch: bool) -> np.ndarray:
        """Rauschboden je Rahmen in ``db``; ``hist`` = vorausgehende Rahmen-dB (höchstens W-1, beginnt bei Rahmen 0,
        solange weniger als W Rahmen vergangen sind). Das Fenster eines Rahmens endet bei ihm (kein Lookahead);
        nur die Anlaufphase nutzt ein gemeinsames Fenster über die gehaltenen Rahmen."""
        c = self.cfg
        n = len(db)
        W = self._W
        if warm_batch:
            f = float(np.percentile(db, c.floor_percentile))
            return np.full(n, min(f, c.floor_cap_db), np.float32)
        k = int(round(c.floor_percentile / 100.0 * (W - 1)))
        allv = np.concatenate([hist, db])
        h = len(hist)
        out = np.empty(n, np.float32)
        n_part = min(n, max(0, W - 1 - h))  # Rahmen mit noch unvollständigem Fenster
        for j in range(n_part):
            out[j] = min(float(np.percentile(allv[: h + j + 1], c.floor_percentile)), c.floor_cap_db)
        if n_part < n:
            wv = np.lib.stride_tricks.sliding_window_view(allv[h + n_part - W + 1 :], W)  # [n-n_part, W]
            for s in range(0, len(wv), 4096):
                blk = wv[s : s + 4096]
                out[n_part + s : n_part + s + len(blk)] = np.partition(blk, k, axis=1)[:, k]
        return out

    def _decide(self, db: np.ndarray, floor: np.ndarray) -> np.ndarray:
        c = self.cfg
        flags = np.zeros(len(db), bool)
        act = self._active
        for i in range(len(db)):
            score = db[i] - floor[i]
            act = (score > (c.off_db if act else c.on_db)) and db[i] > c.min_speech_db
            flags[i] = act
        self._active = act
        if len(db):
            self._floor = float(floor[-1])
        return flags

    def _emit(self, db: np.ndarray):
        W = self._W
        if not self._warmed:
            self._held = np.concatenate([self._held, db])
            if len(self._held) < self._warm and not self._flushed:
                return np.zeros(0, bool), np.zeros(0, np.float32), self._n_frames
            db = self._held
            self._held = np.zeros(0, np.float32)
            self._warmed = True
            fl = self._floors(db, np.zeros(0, np.float32), True)
        else:
            if len(db) == 0:
                return np.zeros(0, bool), np.zeros(0, np.float32), self._n_frames
            fl = self._floors(db, self._hist, False)
        first = self._n_frames
        flags = self._decide(db, fl)
        self._hist = np.concatenate([self._hist, db])[-(W - 1) :]
        self._n_frames += len(db)
        return flags, db, first

    def process(self, samples: np.ndarray):
        """Verarbeitet Samples (float32 @16 kHz). Gibt ``(flags, db, first_index)`` der neu abgeschlossenen
        Rahmen zurück (zu Beginn bis zu ``warmup_s`` verzögert, danach lückenlos)."""
        x = np.concatenate([self._tail, np.asarray(samples, np.float32)])
        n = (len(x) - FRAME) // HOP + 1 if len(x) >= FRAME else 0
        self._tail = x[n * HOP :] if n > 0 else x
        return self._emit(self._frame_db(x[: (n - 1) * HOP + FRAME]) if n > 0 else np.zeros(0, np.float32))

    def flush(self):
        """Stromende: Rest mit Nullen zu vollständigen Rahmen auffüllen und Anlaufphase beenden."""
        self._flushed = True
        pieces = []
        if len(self._tail) >= HOP // 2 or (self._n_frames == 0 and len(self._tail) > 0 and not self._warmed):
            pad = np.zeros(FRAME - len(self._tail) if len(self._tail) < FRAME else 0, np.float32)
            x = np.concatenate([self._tail, pad])
            n = (len(x) - FRAME) // HOP + 1
            pieces.append(self._frame_db(x[: (n - 1) * HOP + FRAME]))
        self._tail = np.zeros(0, np.float32)
        db = np.concatenate(pieces) if pieces else np.zeros(0, np.float32)
        return self._emit(db)


class Segmenter:
    """Endpointing auf Basis von ``EnergyVAD``; ``push`` liefert abgeschlossene ``Segment``e."""

    def __init__(self, vad: VADConfig | None = None, seg: SegmenterConfig | None = None):
        self.vad_cfg = vad or VADConfig()
        self.cfg = seg or SegmenterConfig()
        self.vad = EnergyVAD(self.vad_cfg)
        c = self.cfg
        self._onset_n = max(1, int(round(c.min_speech_s * SR / HOP)))
        self._onset_win = max(self._onset_n, int(round(c.onset_window_s * SR / HOP)))
        self._endpoint_frames = max(1, int(round(c.endpoint_silence_s * SR / HOP)))
        self._pre = int(round(c.pre_pad_s * SR))
        self._post = int(round(c.post_pad_s * SR))
        self._max = None if c.max_segment_s is None else int(round(c.max_segment_s * SR))
        self._cut_search = int(round(c.cut_search_s * SR))
        self.reset()

    def reset(self) -> None:
        self.vad.reset()
        self.total_samples = 0
        self._recent: deque[tuple[int, bool, float]] = deque(maxlen=self._onset_win)
        self._open = False
        self._start = 0
        self._prev_end = 0
        self._last_speech_frame = -1
        self._seg_frames: list[tuple[int, bool, float]] = []
        self._n_speech = 0

    # --- Zustand für Aufrufer -------------------------------------------------------------------
    @property
    def is_open(self) -> bool:
        return self._open

    @property
    def open_start(self) -> int | None:
        return self._start if self._open else None

    @property
    def keep_from(self) -> int:
        """Ab diesem Sample muss der Aufrufer Audio vorhalten (offenes Segment bzw. Vorlauf für den nächsten Beginn)."""
        if self._open:
            return self._start
        back = (self._onset_win + 4) * HOP + FRAME + self._pre + self.vad._warm * HOP
        return max(self._prev_end, self.total_samples - back, 0)

    @property
    def last_speech_end(self) -> int | None:
        if not self._open or self._last_speech_frame < 0:
            return None
        return frame_span(self._last_speech_frame)[1]

    # --- Verarbeitung ---------------------------------------------------------------------------
    def push(self, samples: np.ndarray) -> list[Segment]:
        samples = np.asarray(samples, np.float32)
        self.total_samples += len(samples)
        flags, db, first = self.vad.process(samples)
        return self._consume(flags, db, first)

    def flush(self) -> list[Segment]:
        flags, db, first = self.vad.flush()
        out = self._consume(flags, db, first)
        if self._open:
            seg = self._close(None)
            if seg is not None:
                seg.reason = "flush"
                out.append(seg)
        return out

    def _open_segment(self, start: int, n_speech: int, frames: list) -> None:
        self._open = True
        self._start = max(start, self._prev_end, 0)
        self._seg_frames = frames
        self._n_speech = n_speech

    def _close(self, end: int | None) -> Segment | None:
        """Schließt das offene Segment. ``end=None``: Ende = letzte Sprache + Nachlauf (Stille/Strom-Ende)."""
        start, n_speech = self._start, self._n_speech
        reason = "max_len" if end is not None else "silence"
        self._open = False
        self._seg_frames = []
        self._recent.clear()
        if end is None:
            lse = frame_span(self._last_speech_frame)[1] if self._last_speech_frame >= 0 else start
            end = lse + self._post
        end = min(end, self.total_samples)
        if n_speech < self._onset_n or end <= start:
            return None
        self._prev_end = end
        return Segment(start, end, reason, n_speech)

    def _best_cut(self) -> int:
        """Energieärmster Punkt (geglättet) in den letzten ``cut_search_s`` des offenen Segments."""
        fr = self._seg_frames
        cur_end = frame_span(fr[-1][0])[1]
        lo = max(self._start + (self._max or 0) // 2, cur_end - self._cut_search)
        cand = [(i, d) for (i, _f, d) in fr if frame_span(i)[0] >= lo]
        if len(cand) < 12:
            return cur_end
        idx = np.array([c[0] for c in cand])
        d = np.array([c[1] for c in cand], np.float64)
        sm = np.convolve(d, np.ones(9) / 9.0, mode="same")
        sm[:4] = np.inf
        sm[-4:] = np.inf
        return frame_span(int(idx[int(np.argmin(sm))]))[0] + HOP // 2

    def _consume(self, flags: np.ndarray, db: np.ndarray, first: int) -> list[Segment]:
        out: list[Segment] = []
        for k in range(len(flags)):
            i = first + k
            f = bool(flags[k])
            e = float(db[k])
            if not self._open:
                self._recent.append((i, f, e))
                if f and sum(1 for _, ff, _ in self._recent if ff) >= self._onset_n:
                    fr = list(self._recent)
                    first_sp = next(j for j, ff, _ in fr if ff)
                    self._last_speech_frame = i
                    self._open_segment(
                        frame_span(first_sp)[0] - self._pre,
                        sum(1 for _, ff, _ in fr if ff),
                        [x for x in fr if x[0] >= first_sp],
                    )
                    self._recent.clear()
                continue
            self._seg_frames.append((i, f, e))
            if f:
                self._last_speech_frame = i
                self._n_speech += 1
            if i - self._last_speech_frame >= self._endpoint_frames:
                seg = self._close(None)
                if seg is not None:
                    out.append(seg)
            elif self._max is not None and frame_span(i)[1] - self._start >= self._max:
                cut = self._best_cut()
                rest = [x for x in self._seg_frames if frame_span(x[0])[0] >= cut]
                seg = self._close(cut)
                if seg is not None:
                    out.append(seg)
                self._prev_end = max(self._prev_end, cut)
                sp = [x[0] for x in rest if x[1]]
                if sp:  # Sprache setzt sich nach dem Schnitt fort -> nahtlos weiter
                    self._last_speech_frame = sp[-1]
                    self._open_segment(cut, len(sp), rest)
        return out


def detect_speech(
    wav: np.ndarray,
    sr: int = SR,
    vad: VADConfig | None = None,
    min_silence_s: float = 0.3,
    pad_s: float = 0.1,
    max_segment_s: float | None = None,
) -> list[tuple[float, float]]:
    """Sprachsegmente ``[(start_s, end_s), ...]`` eines Offline-Signals (Lücken < ``min_silence_s`` werden überbrückt)."""
    if sr != SR:
        from scipy.signal import resample_poly
        from math import gcd

        g = gcd(sr, SR)
        wav = resample_poly(np.asarray(wav, np.float64), SR // g, sr // g)
    cfg = SegmenterConfig(
        endpoint_silence_s=min_silence_s, pre_pad_s=pad_s, post_pad_s=pad_s, max_segment_s=max_segment_s
    )
    seg = Segmenter(vad, cfg)
    segs = seg.push(np.asarray(wav, np.float32)) + seg.flush()
    return [(s.start_s, s.end_s) for s in segs]
