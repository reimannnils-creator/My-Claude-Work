"""Neural speech backend (Piper) used by the "speech" mode.

Piper is an optional dependency (``pip install piper-tts``). Voice models are downloaded once from
Hugging Face into a cache directory (``$VILLAGER_TTS_MODELS`` or ``~/.cache/villager-tts``) or taken
from there if you put them in by hand.

English has its own villager voice: Piper fine-tuned on the Villager-News lines (tools/vn_finetune.py),
shipped packed in ``villagertts/data/voice_villager_en.*`` and rebuilt into the cache on first use.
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


DATA = os.path.join(os.path.dirname(__file__), "data")


def has_villager_voice(lang: str) -> bool:
    """True if a voice trained on the real villager lines exists for ``lang`` (no conversion needed)."""
    return os.path.exists(os.path.join(DATA, f"voice_villager_{lang}.q8"))


def ensure_villager_model(lang: str) -> str:
    """Rebuild the packed villager voice (8-bit weights) into the cache once; returns the .onnx path."""
    import gzip
    import json
    import shutil
    pre = os.path.join(DATA, f"voice_villager_{lang}")
    meta = json.load(open(pre + ".json"))
    tag = f"{os.path.getsize(pre + '.q8')}-{int(os.path.getmtime(pre + '.q8'))}"
    path = os.path.join(model_dir(), f"villager_{lang}-{tag}.onnx")
    if not os.path.exists(path):
        raw = bytearray(gzip.open(pre + ".skel.onnx.gz").read())
        q = open(pre + ".q8", "rb").read()
        B = meta["block"]
        for t in meta["tensors"]:
            nb = t["blocks"]
            qa = np.frombuffer(q, np.int8, nb * B, t["q_offset"]).reshape(nb, B).astype(np.float32)
            sc = np.frombuffer(q, np.float32, nb, t["q_offset"] + nb * B)
            a = (qa * sc[:, None]).ravel()[:t["n"]].astype("<f4").tobytes()
            raw[t["file_offset"]:t["file_offset"] + len(a)] = a
        open(path + ".part", "wb").write(raw)
        os.replace(path + ".part", path)
        shutil.copy(pre + ".config.json", path + ".json")
    return path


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


def speak(text: str, lang: str, speed: float = 1.0, villager_voice: bool = False) -> tuple[np.ndarray, int]:
    """Speech for ``text`` as float64 mono and its sample rate (speed > 1 = faster).

    ``villager_voice``: use the voice trained on the villager lines (if there is one for ``lang``).
    """
    from piper import PiperVoice, SynthesisConfig

    key = ("vn:" if villager_voice else "") + lang
    if key not in _VOICES:
        path = ensure_villager_model(lang) if villager_voice else ensure_model(lang)
        _VOICES[key] = PiperVoice.load(path, path + ".json")
    voice = _VOICES[key]
    import io
    buf = io.BytesIO()
    if villager_voice:   # a little variation sounds more alive (as tuned by ear on this voice)
        cfg = SynthesisConfig(length_scale=float(np.clip(1.0 / max(speed, 0.2), 0.3, 3.0)),
                              noise_scale=0.3, noise_w_scale=0.8)
    else:                # zero noise makes the neural model deterministic (same text -> same speech)
        cfg = SynthesisConfig(length_scale=float(np.clip(1.0 / max(speed, 0.2), 0.3, 3.0)),
                              noise_scale=0.0, noise_w_scale=0.0)
    with wave.open(buf, "wb") as w:
        voice.synthesize_wav(text, w, syn_config=cfg)
    buf.seek(0)
    with wave.open(buf, "rb") as w:
        sr = w.getframerate()
        x = np.frombuffer(w.readframes(w.getnframes()), dtype="<i2").astype(np.float64) / 32768.0
    return x, sr
