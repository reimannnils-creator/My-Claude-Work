"""Zentrale Konstanten und Pfade. Alle Module importieren von hier – nie eigene Kopien anlegen."""
from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
# Rohdaten, Feature-Caches, Trainingsläufe: ausserhalb des Repos (gross, nicht in git)
DATA = Path(os.environ.get("STIMME_DATA", "/home/user/stimme-data"))
RAW = DATA / "raw"
TTS_DATA = DATA / "tts"
STT_DATA = DATA / "stt"
TEXT_DATA = DATA / "text"
RUNS = DATA / "runs"
# Ausgelieferte (kleine, inference-only) Gewichte; im Repo versioniert
MODELS = Path(os.environ.get("STIMME_MODELS", REPO / "models"))


@dataclass(frozen=True)
class TTSAudio:
    sr: int = 22050
    n_fft: int = 1024
    win: int = 1024
    hop: int = 256
    n_mels: int = 80
    fmin: float = 0.0
    fmax: float = 11025.0
    log_floor: float = 1e-5  # ln(clamp(mel_magnitude, log_floor))


@dataclass(frozen=True)
class STTAudio:
    sr: int = 16000
    n_fft: int = 512
    win: int = 400  # 25 ms
    hop: int = 160  # 10 ms
    n_mels: int = 80
    fmin: float = 20.0
    fmax: float = 7600.0
    log_floor: float = 1e-6


TTS = TTSAudio()
STT = STTAudio()
