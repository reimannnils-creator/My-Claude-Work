"""Streaming-Erkennung für das Live-Mikrofon: ``StreamingSession`` (erzeugt über ``Recognizer.stream()``).

* ``feed(chunk, sr)`` nimmt beliebig große PCM-Stücke an (int16-Bytes, int16-/float-Arrays), puffert und
  resampelt inkrementell (exakt wie das Offline-Resampling), segmentiert per VAD-Endpointing (Segment endet nach
  ~0,7 s Stille, harte Grenze bei ~18 s) und liefert eine Liste von ``Partial``-Ereignissen:
  Zwischenergebnisse (greedy, etwa alle 0,5 s Audio, solange ein Segment offen ist) und Finals (Beam-Search + LM)
  für jedes abgeschlossene Segment.
* Die Segmentierung ist dieselbe wie offline (``Recognizer.segment``): gleiches Audio ergibt unabhängig von den
  Chunk-Größen dieselben Segmente und denselben Final-Text wie ``Recognizer.transcribe``.
* Rechnung geschieht synchron im Aufruf von ``feed``/``flush`` (der Server ruft das im Executor auf). Eine
  Sitzung ist nicht für paralleles Füttern aus mehreren Threads gedacht (intern gesperrt), mehrere Sitzungen
  können sich aber ein ``Recognizer`` teilen.
"""
from __future__ import annotations

import math
import threading
import time
from dataclasses import dataclass, field

import numpy as np

from stimme.stt.recognizer import (
    Recognizer,
    SegmentResult,
    TranscribeResult,
    Word,
    to_mono_float32,
)
from stimme.stt.vad import SR, Segmenter, SegmenterConfig, VADConfig


@dataclass
class Partial:
    text: str
    is_final: bool
    start_s: float  # Segmentbeginn (Sekunden seit Sitzungsbeginn)
    end_s: float  # Final: Segmentende; Zwischenergebnis: bisher verarbeitete Audiozeit
    words: list[Word] = field(default_factory=list)  # nur bei Finals
    segment: int = 0  # laufende Nummer des Segments

    def to_dict(self) -> dict:
        d = {"type": "final" if self.is_final else "partial", "text": self.text, "start": self.start_s,
             "end": self.end_s, "segment": self.segment}
        if self.is_final:
            d["words"] = [{"word": w.text, "start": w.start, "end": w.end, "confidence": w.confidence}
                          for w in self.words]
        return d


class IncrementalResampler:
    """Blockweises ``resample_poly`` mit Kontext, bit-genau (bis auf Rundung) gleich dem Ganzsignal-Resampling.

    Blöcke beginnen an Vielfachen von ``down`` (Phasenlage) und tragen links/rechts ``hin`` Eingabesamples Kontext;
    nur Ausgaben, deren Filterträger vollständig bekannt ist, werden freigegeben."""

    def __init__(self, sr_in: int):
        sr_in = int(sr_in)
        if sr_in <= 0:
            raise ValueError(f"Ungültige Abtastrate: {sr_in}")
        self.sr_in = sr_in
        g = math.gcd(sr_in, SR)
        self.up, self.down = SR // g, sr_in // g
        self.passthrough = sr_in == SR
        half = 10 * max(self.up, self.down)  # Halblänge des scipy-Standardfilters (Eingabe-Taps = half / up)
        self.hin = math.ceil(half / self.up) + 2
        self.reset()

    def reset(self) -> None:
        self._buf = np.zeros(0, np.float64)
        self._buf_start = 0
        self._n_in = 0
        self._n_out = 0

    def _emit(self, n_end: int) -> np.ndarray:
        from scipy.signal import resample_poly

        up, down, hin = self.up, self.down, self.hin
        n0 = self._n_out
        if n_end <= n0:
            return np.zeros(0, np.float32)
        m0 = max(0, (n0 * down) // up - hin)
        m0 -= m0 % down
        m1 = min(self._n_in, ((n_end - 1) * down) // up + hin + 1)
        blk = self._buf[m0 - self._buf_start : m1 - self._buf_start]
        y = resample_poly(blk, up, down)
        base = (m0 // down) * up
        out = y[n0 - base : n_end - base].astype(np.float32)
        self._n_out = n_end
        keep = max(0, (n_end * down) // up - hin)
        keep -= keep % down
        if keep > self._buf_start:
            self._buf = self._buf[keep - self._buf_start :]
            self._buf_start = keep
        return out

    def process(self, x: np.ndarray) -> np.ndarray:
        if self.passthrough:
            return np.asarray(x, np.float32)
        self._buf = np.concatenate([self._buf, np.asarray(x, np.float64)])
        self._n_in += len(x)
        m = self._n_in - 1 - self.hin
        if m < 0:
            return np.zeros(0, np.float32)
        return self._emit(((m + 1) * self.up - 1) // self.down + 1)

    def flush(self) -> np.ndarray:
        if self.passthrough:
            return np.zeros(0, np.float32)
        return self._emit(-(-self._n_in * self.up // self.down))  # ceil(n_in * up / down)


class StreamingSession:
    def __init__(
        self,
        recognizer: Recognizer,
        *,
        endpoint_silence_s: float | None = None,
        max_segment_s: float | None = None,
        partial_interval_s: float = 0.5,
        partial_min_s: float = 0.4,
        emit_unchanged: bool = False,
        adaptive: bool = True,
        partial_max_s: float | None = None,
        vad_config: VADConfig | None = None,
        use_lm: bool | None = None,
    ):
        self.rec = recognizer
        self.endpoint_silence_s = float(endpoint_silence_s if endpoint_silence_s is not None else recognizer.endpoint_silence_s)
        self.max_segment_s = float(max_segment_s if max_segment_s is not None else recognizer.max_segment_s)
        self.partial_interval_s = float(partial_interval_s)
        self.partial_min_s = float(partial_min_s)
        self.emit_unchanged = emit_unchanged
        self.adaptive = adaptive
        self.partial_max_s = partial_max_s  # optional: Zwischenergebnisse nur für die letzten N s des Segments (billiger)
        self.use_lm = use_lm
        self._vad_config = vad_config if vad_config is not None else recognizer.vad_config
        self._lock = threading.Lock()
        self.reset()

    # ------------------------------------------------------------------------------------ Zustand
    def reset(self) -> None:
        """Verwirft alles (Puffer, Segmentierer, Ergebnisse); Zeit beginnt wieder bei 0."""
        with getattr(self, "_lock", threading.Lock()):
            self._seg = Segmenter(
                self._vad_config,
                SegmenterConfig(endpoint_silence_s=self.endpoint_silence_s, max_segment_s=self.max_segment_s),
            )
            self._rs: IncrementalResampler | None = None
            self._buf = np.zeros(0, np.float32)
            self._buf_start = 0
            self._odd = b""
            self._results: list[SegmentResult] = []
            self._n_final = 0
            self._flushed = False
            self._p_seg_start: int | None = None
            self._p_pos = 0
            self._p_text = ""
            self._p_cost = 0.0
            self.last_events: list[Partial] = []
            self.stats = {"partial_calls": 0, "partial_compute_s": 0.0, "partial_max_s": 0.0, "final_calls": 0,
                          "final_compute_s": 0.0, "final_max_s": 0.0}

    @property
    def audio_seconds(self) -> float:
        """Bisher verarbeitete Audiodauer (nach Resampling) in s."""
        return self._seg.total_samples / SR

    @property
    def in_speech(self) -> bool:
        """True, solange ein Segment offen ist (Sprache erkannt, Endpoint noch nicht erreicht)."""
        return self._seg.is_open

    # --------------------------------------------------------------------------------- Eingabe
    def _to_float(self, chunk, dtype: str | None) -> np.ndarray:
        if isinstance(chunk, (bytes, bytearray, memoryview)):
            raw = self._odd + bytes(chunk)
            dt = np.dtype(dtype or "int16")
            usable = len(raw) - len(raw) % dt.itemsize
            self._odd = raw[usable:]
            x = np.frombuffer(raw[:usable], dtype=dt.newbyteorder("<"))
            return to_mono_float32(x)
        return to_mono_float32(chunk)

    def feed(self, chunk, sr: int = SR, *, dtype: str | None = None) -> list[Partial]:
        """Nimmt Audio an. ``chunk``: ``bytes`` (int16 LE, mit ``dtype="float32"`` float32) oder numpy-Array
        (int16 skaliert, float erwartet [-1, 1]). Gibt die neuen Ereignisse zurück (meist leer)."""
        with self._lock:
            if self._flushed:
                raise RuntimeError("Sitzung ist beendet (finalize/flush) – reset() aufrufen, um neu zu beginnen.")
            x = self._to_float(chunk, dtype)
            if self._rs is None:
                self._rs = IncrementalResampler(sr)
            elif int(sr) != self._rs.sr_in:
                raise ValueError(f"Abtastrate darf sich innerhalb einer Sitzung nicht ändern ({self._rs.sr_in} -> {sr}).")
            return self._ingest(self._rs.process(x), partials=True)

    def _audio(self, a: int, b: int) -> np.ndarray:
        return self._buf[a - self._buf_start : b - self._buf_start]

    def _ingest(self, x16: np.ndarray, partials: bool) -> list[Partial]:
        events: list[Partial] = []
        if len(x16):
            self._buf = np.concatenate([self._buf, x16])
            for seg in self._seg.push(x16):
                ev = self._final(seg.start, seg.end)
                if ev is not None:
                    events.append(ev)
            if partials:
                ev = self._partial()
                if ev is not None:
                    events.append(ev)
            self._trim()
        return events

    def _trim(self) -> None:
        keep = min(self._seg.keep_from, self._seg.total_samples)
        if keep > self._buf_start:
            self._buf = self._buf[keep - self._buf_start :]
            self._buf_start = keep

    # ------------------------------------------------------------------------------- Ereignisse
    def _final(self, a: int, b: int) -> Partial | None:
        r = self.rec.transcribe_segment(self._audio(a, b), a / SR, final=True, use_lm=self.use_lm)
        idx = self._n_final
        self._n_final += 1
        self.stats["final_calls"] += 1
        self.stats["final_compute_s"] += r.compute_s
        self.stats["final_max_s"] = max(self.stats["final_max_s"], r.compute_s)
        self._results.append(r)
        self._p_seg_start = None
        self._p_text = ""
        if not r.text:
            return None
        return Partial(r.text, True, r.start_s, r.end_s, r.words, idx)

    def _partial(self) -> Partial | None:
        seg = self._seg
        if not seg.is_open:
            self._p_seg_start = None
            return None
        start, total = seg.open_start, seg.total_samples
        if self._p_seg_start != start:  # neues Segment
            self._p_seg_start, self._p_pos, self._p_text = start, start, ""
        interval = self.partial_interval_s
        if self.adaptive:  # Zwischenergebnis höchstens ~50 % der Echtzeit belegen
            interval = max(interval, 2.0 * self._p_cost)
        if total - self._p_pos < int(interval * SR) or total - start < int(self.partial_min_s * SR):
            return None
        a = start if self.partial_max_s is None else max(start, total - int(self.partial_max_s * SR))
        t0 = time.perf_counter()
        r = self.rec.transcribe_segment(self._audio(a, total), a / SR, final=False)
        cost = time.perf_counter() - t0
        self._p_pos, self._p_cost = total, cost
        self.stats["partial_calls"] += 1
        self.stats["partial_compute_s"] += cost
        self.stats["partial_max_s"] = max(self.stats["partial_max_s"], cost)
        if not r.text or (r.text == self._p_text and not self.emit_unchanged):
            return None
        self._p_text = r.text
        return Partial(r.text, False, start / SR, total / SR, [], self._n_final)

    # ----------------------------------------------------------------------------------- Ende
    def flush(self) -> list[Partial]:
        """Schließt das offene Segment (Final) und beendet die Eingabe. Gibt die letzten Ereignisse zurück."""
        with self._lock:
            if self._flushed:
                return []
            events: list[Partial] = []
            if self._rs is not None:
                events += self._ingest(self._rs.flush(), partials=False)
            for seg in self._seg.flush():
                ev = self._final(seg.start, seg.end)
                if ev is not None:
                    events.append(ev)
            self._flushed = True
            self._buf = np.zeros(0, np.float32)
            self.last_events = events
            return events

    def finalize(self) -> TranscribeResult:
        """Beendet die Sitzung (falls nötig mit ``flush``) und liefert das Gesamtergebnis (absolute Zeitstempel).
        ``rtf`` = gesamte Rechenzeit (Zwischenergebnisse + Finals) / Audiodauer."""
        if not self._flushed:
            self.flush()
        dur = self.audio_seconds
        compute = self.stats["partial_compute_s"] + self.stats["final_compute_s"]
        return Recognizer._assemble(self._results, dur, compute)
