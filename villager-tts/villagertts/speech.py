"""Neural speech backend (Piper) used by the "speech" mode.

Piper is an optional dependency (``pip install piper-tts``). Voice models are downloaded once from
Hugging Face into a cache directory (``$VILLAGER_TTS_MODELS`` or ``~/.cache/villager-tts``) or taken
from there if you put them in by hand.
"""

from __future__ import annotations

import os
import urllib.request
import wave

import numpy as np

MODELS = {
    "de": "de/de_DE/thorsten/medium/de_DE-thorsten-medium",
    "en": "en/en_US/ryan/medium/en_US-ryan-medium",
}
BASE_URL = "https://huggingface.co/rhasspy/piper-voices/resolve/main/"
_VOICES: dict = {}


def available() -> bool:
    try:
        import piper  # noqa: F401
        return True
    except ImportError:
        return False


def model_dir() -> str:
    d = os.environ.get("VILLAGER_TTS_MODELS") or os.path.join(os.path.expanduser("~"), ".cache", "villager-tts")
    os.makedirs(d, exist_ok=True)
    return d


def ensure_model(lang: str) -> str:
    """Path of the .onnx file for ``lang`` ("de"/"en"), downloading it on first use."""
    rel = MODELS.get(lang, MODELS["en"])
    name = rel.rsplit("/", 1)[-1]
    path = os.path.join(model_dir(), name + ".onnx")
    for ext in (".onnx", ".onnx.json"):
        target = os.path.join(model_dir(), name + ext)
        if not os.path.exists(target) or os.path.getsize(target) == 0:
            tmp = target + ".part"
            try:
                urllib.request.urlretrieve(BASE_URL + rel + ext, tmp)
            except OSError as e:
                raise RuntimeError(
                    f"Sprachmodell {name} konnte nicht geladen werden ({e}). Lade {BASE_URL + rel + ext} "
                    f"manuell nach {model_dir()} oder nutze mode='mumble'.") from e
            os.replace(tmp, target)
    return path


def speak(text: str, lang: str, speed: float = 1.0) -> tuple[np.ndarray, int]:
    """Speech for ``text`` as float64 mono and its sample rate (speed > 1 = faster)."""
    from piper import PiperVoice, SynthesisConfig

    if lang not in _VOICES:
        _VOICES[lang] = PiperVoice.load(ensure_model(lang))
    voice = _VOICES[lang]
    import io
    buf = io.BytesIO()
    # zero noise makes the neural model deterministic (same text -> same speech)
    cfg = SynthesisConfig(length_scale=float(np.clip(1.0 / max(speed, 0.2), 0.3, 3.0)),
                          noise_scale=0.0, noise_w_scale=0.0)
    with wave.open(buf, "wb") as w:
        voice.synthesize_wav(text, w, syn_config=cfg)
    buf.seek(0)
    with wave.open(buf, "rb") as w:
        sr = w.getframerate()
        x = np.frombuffer(w.readframes(w.getnframes()), dtype="<i2").astype(np.float64) / 32768.0
    return x, sr
