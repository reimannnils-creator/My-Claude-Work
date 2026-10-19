"""The public entry point: text in, villager out."""

from __future__ import annotations

from dataclasses import dataclass, field

import numpy as np

from . import audio_io, prosody, textproc
from .gestures import paint_unit, unit_duration
from .synth import render
from .tracks import Tracks
from .units import Unit
from .voice import Voice, get_voice

DEFAULT_SR = 44100
LEAD_IN = 0.05
TAIL = 0.12


@dataclass
class Speech:
    """The result of a synthesis: audio plus timing information for lip-sync."""

    samples: np.ndarray                       # float32, mono, [-1, 1]
    sr: int
    text: str = ""
    lang: str = "en"
    timeline: list[tuple[str, float, float]] = field(default_factory=list)
    units: list[Unit] = field(default_factory=list)

    @property
    def duration(self) -> float:
        return len(self.samples) / self.sr

    def save(self, path: str) -> str:
        return audio_io.save(path, self.samples, self.sr)

    def play(self) -> bool:
        return audio_io.play(self.samples, self.sr)

    def __len__(self) -> int:
        return len(self.samples)


class VillagerTTS:
    """Text-to-speech engine with the voice of a Minecraft villager.

    >>> tts = VillagerTTS()
    >>> speech = tts.synthesize("Hallo Reisender! Hast du Smaragde?")
    >>> speech.save("hallo.wav")

    Inline markup: ``[yes] [no] [hurt] [death] [ambient] [trade] [celebrate]``,
    ``[pause 300ms]``, ``[pitch +3]``, ``[speed 1.3]``, ``[volume 0.6]``, ``[reset]``.
    """

    def __init__(self, voice: "str | Voice" = "villager", sr: int = DEFAULT_SR, lang: str = "auto",
                 seed: int = 0, speed: float = 1.0, pitch: float = 0.0, volume: float = 1.0,
                 lofi: float = 0.0, peak_db: float = -1.5):
        self.voice = get_voice(voice)
        self.sr = int(sr)
        self.lang = lang
        self.seed = seed
        self.speed = speed
        self.pitch = pitch
        self.volume = volume
        self.lofi = lofi
        self.peak_db = peak_db

    # ------------------------------------------------------------------ API
    def synthesize(self, text: str, **overrides) -> Speech:
        """Render ``text``. Keyword overrides: voice, lang, seed, speed, pitch, volume, lofi."""
        o = {"voice": self.voice, "lang": self.lang, "seed": self.seed, "speed": self.speed,
             "pitch": self.pitch, "volume": self.volume, "lofi": self.lofi}
        o.update(overrides)
        voice = get_voice(o["voice"])
        lang = textproc.detect_lang(text) if o["lang"] == "auto" else o["lang"]
        items = textproc.parse(text, lang)
        units = prosody.plan(items, voice, lang, seed=o["seed"], pitch=o["pitch"], volume=1.0)
        return self._render_units(units, voice, lang, text, o)

    def event(self, name: str, variant: int = 0, **overrides) -> Speech:
        """Render one of the villager's sound events (ambient, yes, no, hurt, death, ...)."""
        return self.synthesize(f"[{name} {variant}]", **overrides)

    def say(self, text: str, **overrides) -> Speech:
        """Synthesize and play (if the system has a player)."""
        sp = self.synthesize(text, **overrides)
        sp.play()
        return sp

    # -------------------------------------------------------------- internals
    def _render_units(self, units: list[Unit], voice: Voice, lang: str, text: str, o: dict) -> Speech:
        sr = self.sr
        rate = max(0.25, voice.speed * o["speed"])
        timeline: list[tuple[str, float, float]] = []
        parts: list[np.ndarray] = []
        offset = 0.0
        chunks = self.layout(units, voice, rate)
        for ci, (tr, t_end, chunk_timeline) in enumerate(chunks):
            timeline += [(label, offset + s, offset + e) for label, s, e in chunk_timeline]
            y = render(tr, voice, sr, seed=self._seed32(text, o["seed"], voice.name, "noise", ci))
            n_end = min(len(y), int((t_end + (TAIL if ci == len(chunks) - 1 else 0.0)) * sr))
            parts.append(y[:n_end])
            offset += n_end / sr
        if not timeline:
            return Speech(np.zeros(int(sr * 0.1), dtype=np.float32), sr, text, lang, [], units)

        y = np.concatenate(parts)
        y = self._post(y, sr, len(y) / sr, o)
        return Speech(y, sr, text, lang, timeline, units)

    @staticmethod
    def layout(units: list[Unit], voice: Voice, rate: float):
        """Lay units out in time and paint the control tracks.

        Returns one ``(tracks, end_time, timeline)`` per chunk (long input is cut at pauses).
        Exposed so other implementations (the browser port) can be checked against it.
        """
        out = []
        chunks = _split_chunks(units, voice, rate)
        for ci, chunk in enumerate(chunks):
            lead = LEAD_IN if ci == 0 else 0.0
            total = lead + sum(unit_duration(u, voice, rate) + u.gap_after / (rate * u.rate)
                               for u in chunk) + TAIL + 0.1
            tr = Tracks(total)
            t = lead
            timeline: list[tuple[str, float, float]] = []
            for ui, u in enumerate(chunk):
                if u.kind == "pause":
                    t += u.pause / (rate * u.rate)
                    continue
                start = t
                t = paint_unit(tr, u, t, voice, rate, index=1000 * ci + ui)
                timeline.append((u.tag, start, t))
                t += u.gap_after / (rate * u.rate)
            out.append((tr, t, timeline))
        return out

    @staticmethod
    def _seed32(*parts) -> int:
        import hashlib
        h = hashlib.blake2b("|".join(map(str, parts)).encode("utf-8"), digest_size=4).digest()
        return int.from_bytes(h, "big")

    def _post(self, y: np.ndarray, sr: int, end_time: float, o: dict) -> np.ndarray:
        n_end = min(len(y), int(end_time * sr))
        y = y[:n_end]
        peak = np.max(np.abs(y)) + 1e-12
        y = y / peak
        # gentle saturation: the "game audio" thickness
        y = np.tanh(1.5 * y) / np.tanh(1.5)
        if o["lofi"] > 0:
            y = _lofi(y, sr, float(o["lofi"]))
        y = y * (10 ** (self.peak_db / 20)) * float(np.clip(o["volume"], 0.0, 2.0))
        # short fades to avoid clicks
        k = min(len(y) // 2, int(0.006 * sr))
        if k > 0:
            ramp = np.linspace(0.0, 1.0, k)
            y[:k] *= ramp
            y[-k:] *= ramp[::-1]
        return np.clip(y, -1.0, 1.0).astype(np.float32)


def _split_chunks(units: list[Unit], voice: Voice, rate: float, max_s: float = 14.0) -> list[list[Unit]]:
    """Cut long input at pauses so rendering memory stays bounded."""
    chunks: list[list[Unit]] = [[]]
    acc = 0.0
    for u in units:
        chunks[-1].append(u)
        acc += unit_duration(u, voice, rate) + u.gap_after / (rate * u.rate)
        if u.kind == "pause" and acc >= max_s:
            chunks.append([])
            acc = 0.0
    return [c for c in chunks if c] or [[]]


def _lofi(y: np.ndarray, sr: int, amount: float) -> np.ndarray:
    """Cheap bit/sample-rate reduction (amount 0..1)."""
    amount = float(np.clip(amount, 0.0, 1.0))
    hold = max(1, int(round(1 + amount * (sr / 11025.0 - 1))))
    if hold > 1:
        y = np.repeat(y[::hold], hold)[:len(y)]
    bits = 16 - 8 * amount
    levels = 2.0 ** (bits - 1)
    return np.round(y * levels) / levels


def synthesize(text: str, **kw) -> Speech:
    """One-shot convenience: ``villagertts.synthesize("Hallo")``."""
    ctor = {k: kw.pop(k) for k in list(kw) if k in ("voice", "sr", "lang", "seed", "speed", "pitch",
                                                      "volume", "lofi", "peak_db")}
    return VillagerTTS(**ctor).synthesize(text, **kw)
