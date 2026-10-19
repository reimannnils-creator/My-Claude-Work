"""Modellkatalog, Download mit Prüfsumme und ONNX-Sitzungsverwaltung."""

from __future__ import annotations

import hashlib
import os
import threading
import urllib.request
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable

from .paths import models_dir

REMBG = "https://github.com/danielgatis/rembg/releases/download/v0.0.0/"

# Modellarten
SEGMENT = "segment"   # Hintergrund entfernen (Salienz-/Matting-Modelle)
SAM = "sam"           # Segment Anything – Auswahl per Klick/Rechteck
INPAINT = "inpaint"   # Objektentfernung (Inpainting)

IMAGENET_MEAN = (0.485, 0.456, 0.406)
IMAGENET_STD = (0.229, 0.224, 0.225)


@dataclass(frozen=True)
class ModelFile:
    filename: str
    url: str
    md5: str | None = None
    size: int = 0  # Bytes (zur Anzeige/Fortschritt; 0 = unbekannt)


@dataclass(frozen=True)
class ModelInfo:
    id: str
    name: str
    kind: str
    files: tuple[ModelFile, ...]
    description: str
    input_size: int = 1024
    mean: tuple[float, float, float] = IMAGENET_MEAN
    std: tuple[float, float, float] = IMAGENET_STD
    sigmoid: bool = False
    license: str = ""
    speed: str = ""     # grobe Einordnung für die Oberfläche
    quality: str = ""
    extra: dict = field(default_factory=dict, compare=False, hash=False)

    @property
    def size_mb(self) -> float:
        return sum(f.size for f in self.files) / (1024 * 1024)

    def paths(self) -> list[Path]:
        return [models_dir() / f.filename for f in self.files]

    def is_installed(self) -> bool:
        return all(p.is_file() and p.stat().st_size > 0 for p in self.paths())


def _f(name: str, md5: str | None, size: int, url: str | None = None) -> ModelFile:
    return ModelFile(name, url or REMBG + name, md5, size)


MODELS: list[ModelInfo] = [
    # ------------------------------------------------------------------ Freistellen
    ModelInfo(
        "birefnet-general", "BiRefNet Allgemein (beste Qualität)", SEGMENT,
        (_f("BiRefNet-general-epoch_244.onnx", "7a35a0141cbbc80de11d9c9a28f52697", 972666916),),
        "Aktuell eines der besten frei verfügbaren Freistell-Modelle. Sehr feine Kanten "
        "(Haare, Fell, Gitter). Langsam und speicherhungrig.",
        sigmoid=True, license="MIT", speed="langsam", quality="★★★★★",
    ),
    ModelInfo(
        "birefnet-general-lite", "BiRefNet Allgemein Lite (empfohlen)", SEGMENT,
        (_f("BiRefNet-general-bb_swin_v1_tiny-epoch_232.onnx", "4fab47adc4ff364be1713e97b7e66334", 224005088),),
        "Sehr gute Qualität bei deutlich geringerer Rechenzeit. Guter Standard für fast alle Motive.",
        sigmoid=True, license="MIT", speed="mittel", quality="★★★★☆",
    ),
    ModelInfo(
        "birefnet-portrait", "BiRefNet Porträt", SEGMENT,
        (_f("BiRefNet-portrait-epoch_150.onnx", "c3a64a6abf20250d090cd055f12a3b67", 972666916),),
        "Spezialisiert auf Menschen und Porträts – besonders gute Haare.",
        sigmoid=True, license="MIT", speed="langsam", quality="★★★★★",
    ),
    ModelInfo(
        "birefnet-hrsod", "BiRefNet Hochauflösend (HRSOD)", SEGMENT,
        (_f("BiRefNet-HRSOD_DHU-epoch_115.onnx", "c017ade5de8a50ff0fd74d790d268dda", 972666916),),
        "Für hochaufgelöste Fotos mit einem klar erkennbaren Hauptmotiv.",
        sigmoid=True, license="MIT", speed="langsam", quality="★★★★☆",
    ),
    ModelInfo(
        "birefnet-dis", "BiRefNet Feinstrukturen (DIS)", SEGMENT,
        (_f("BiRefNet-DIS-epoch_590.onnx", "2d4d44102b446f33a4ebb2e56c051f2b", 972666916),),
        "Dichotome Segmentierung: sehr detaillierte Objekte wie Fahrräder, Pflanzen, Zäune.",
        sigmoid=True, license="MIT", speed="langsam", quality="★★★★☆",
    ),
    ModelInfo(
        "birefnet-massive", "BiRefNet Massive", SEGMENT,
        (_f("BiRefNet-massive-TR_DIS5K_TR_TEs-epoch_420.onnx", "33e726a2136a3d59eb0fdf613e31e3e9", 972666916),),
        "Auf einem sehr großen Datensatz trainiert – robust bei ungewöhnlichen Motiven.",
        sigmoid=True, license="MIT", speed="langsam", quality="★★★★★",
    ),
    ModelInfo(
        "bria-rmbg-2.0", "BRIA RMBG 2.0", SEGMENT,
        (_f("bria-rmbg-2.0.onnx", None, 1024331469),),
        "Sehr hochwertiges kommerzielles Modell. Lizenz: nur nicht-kommerzielle Nutzung erlaubt!",
        sigmoid=False, license="CC BY-NC 4.0 (nicht kommerziell)", speed="langsam", quality="★★★★★",
    ),
    ModelInfo(
        "isnet-general-use", "ISNet Allgemein", SEGMENT,
        (_f("isnet-general-use.onnx", "fc16ebd8b0c10d971d3513d564d01e29", 178648008),),
        "Gute Allround-Qualität mit 1024 px Eingabe, schneller als BiRefNet.",
        mean=(0.5, 0.5, 0.5), std=(1.0, 1.0, 1.0), license="Apache-2.0",
        speed="mittel", quality="★★★★☆",
    ),
    ModelInfo(
        "isnet-anime", "ISNet Anime / Illustration", SEGMENT,
        (_f("isnet-anime.onnx", "6f184e756bb3bd901c8849220a83e38e", 176069933),),
        "Für Anime-, Comic- und Illustrationsfiguren.",
        mean=(0.485, 0.456, 0.406), std=(1.0, 1.0, 1.0), license="Apache-2.0",
        speed="mittel", quality="★★★★☆",
    ),
    ModelInfo(
        "u2net", "U²-Net", SEGMENT,
        (_f("u2net.onnx", "60024c5c889badc19c04ad937298a77b", 175997641),),
        "Klassiker mit 320 px Eingabe. Solide, aber weichere Kanten.",
        input_size=320, license="Apache-2.0", speed="schnell", quality="★★★☆☆",
    ),
    ModelInfo(
        "u2net-human", "U²-Net Personen", SEGMENT,
        (_f("u2net_human_seg.onnx", "c09ddc2e0104f800e3e1bb4652583d1f", 175997641),),
        "U²-Net speziell für Personen (Ganzkörper).",
        input_size=320, license="Apache-2.0", speed="schnell", quality="★★★☆☆",
    ),
    ModelInfo(
        "silueta", "Silueta", SEGMENT,
        (_f("silueta.onnx", "55e59e0d8062d2f5d013f4725ee84782", 44173029),),
        "Verkleinertes U²-Net (43 MB). Schnell bei ähnlicher Qualität.",
        input_size=320, license="Apache-2.0", speed="schnell", quality="★★★☆☆",
    ),
    ModelInfo(
        "u2netp", "U²-Net Mini (sehr schnell)", SEGMENT,
        (_f("u2netp.onnx", "8e83ca70e441ab06c318d82300c84806", 4574861),),
        "Nur 4,5 MB – sehr schnell, für Vorschauen und schwache Rechner.",
        input_size=320, license="Apache-2.0", speed="sehr schnell", quality="★★☆☆☆",
    ),
    # ------------------------------------------------------------------ Auswahl
    ModelInfo(
        "sam-vit-b", "Segment Anything (ViT-B)", SAM,
        (
            _f("sam_vit_b_01ec64.encoder.quant.onnx", "26fc0e01d2fa34ed2d3f91259118482d", 108836115),
            _f("sam_vit_b_01ec64.decoder.quant.onnx", "45391530307d1aee79b2a1507769e6c7", 8755366),
        ),
        "Objekte per Klick oder Rechteck auswählen. Schnell, gute Qualität.",
        license="Apache-2.0", speed="mittel", quality="★★★★☆",
    ),
    ModelInfo(
        "sam-vit-l", "Segment Anything (ViT-L)", SAM,
        (
            _f("sam_vit_l_0b3195.encoder.quant.onnx", "83f7fe08c2f8b94b6d08c3e44cf1de0e", 332620194),
            _f("sam_vit_l_0b3195.decoder.quant.onnx", "e78ca201f5ae92288945623f48088b7c", 8755384),
        ),
        "Größeres SAM-Modell: genauere Auswahl, aber langsamer.",
        license="Apache-2.0", speed="langsam", quality="★★★★★",
    ),
    # ------------------------------------------------------------------ Inpainting
    ModelInfo(
        "lama", "LaMa (beste Qualität)", INPAINT,
        (_f("lama_fp32.onnx", "2777748dc5275b27dafc63c5d4f1f730", 208044816,
            "https://huggingface.co/Carve/LaMa-ONNX/resolve/main/lama_fp32.onnx"),),
        "Large Mask Inpainting – füllt auch große Bereiche glaubwürdig mit Struktur auf.",
        input_size=512, license="Apache-2.0", speed="mittel", quality="★★★★★",
    ),
    ModelInfo(
        "migan", "MI-GAN (schnell)", INPAINT,
        (_f("migan_pipeline_v2.onnx", "52c80ef189f79853164a14e4fee43474", 28079181,
            "https://huggingface.co/andraniksargsyan/migan/resolve/main/migan_pipeline_v2.onnx"),),
        "Leichtes Inpainting-Modell (28 MB). Sehr schnell, gut für kleinere Objekte.",
        input_size=512, license="MIT", speed="schnell", quality="★★★★☆",
    ),
]

MODELS_BY_ID = {m.id: m for m in MODELS}


def get_model(model_id: str) -> ModelInfo:
    try:
        return MODELS_BY_ID[model_id]
    except KeyError as exc:
        raise KeyError(f"Unbekanntes Modell: {model_id}") from exc


def models_of_kind(kind: str) -> list[ModelInfo]:
    return [m for m in MODELS if m.kind == kind]


# --------------------------------------------------------------------------- Download

class DownloadCancelled(Exception):
    pass


ProgressCb = Callable[[int, int, str], None]  # (geladen, gesamt, Dateiname)


def _md5(path: Path) -> str:
    h = hashlib.md5()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def download_model(
    model: ModelInfo,
    progress: ProgressCb | None = None,
    cancel: threading.Event | None = None,
    verify: bool = True,
) -> list[Path]:
    """Lädt alle Dateien eines Modells herunter (mit Fortsetzung über .part-Dateien)."""
    out: list[Path] = []
    for mf in model.files:
        target = models_dir() / mf.filename
        if target.is_file() and target.stat().st_size > 0:
            out.append(target)
            continue
        part = target.with_suffix(target.suffix + ".part")
        start = part.stat().st_size if part.exists() else 0
        req = urllib.request.Request(mf.url, headers={"User-Agent": "PixelKlar/1.0"})
        if start:
            req.add_header("Range", f"bytes={start}-")
        with urllib.request.urlopen(req, timeout=60) as resp:
            if start and resp.status != 206:
                start = 0  # Server unterstützt kein Fortsetzen
            length = int(resp.headers.get("Content-Length") or 0)
            total = start + length if length else mf.size
            done = start
            with open(part, "ab" if start else "wb") as fh:
                while True:
                    if cancel is not None and cancel.is_set():
                        raise DownloadCancelled()
                    chunk = resp.read(1 << 18)
                    if not chunk:
                        break
                    fh.write(chunk)
                    done += len(chunk)
                    if progress:
                        progress(done, total, mf.filename)
        if verify and mf.md5:
            digest = _md5(part)
            if digest != mf.md5:
                part.unlink(missing_ok=True)
                raise IOError(
                    f"Prüfsumme von {mf.filename} stimmt nicht (erwartet {mf.md5}, erhalten {digest}). "
                    "Bitte erneut herunterladen."
                )
        os.replace(part, target)
        out.append(target)
    return out


def delete_model(model: ModelInfo) -> None:
    for p in model.paths():
        p.unlink(missing_ok=True)
        p.with_suffix(p.suffix + ".part").unlink(missing_ok=True)


# --------------------------------------------------------------------------- ONNX

_DEVICE_PROVIDERS = {
    "auto": None,
    "cpu": ["CPUExecutionProvider"],
    "cuda": ["CUDAExecutionProvider", "CPUExecutionProvider"],
    "directml": ["DmlExecutionProvider", "CPUExecutionProvider"],
    "coreml": ["CoreMLExecutionProvider", "CPUExecutionProvider"],
    "rocm": ["ROCMExecutionProvider", "CPUExecutionProvider"],
}

DEVICE_LABELS = {
    "auto": "Automatisch (GPU, falls verfügbar)",
    "cpu": "CPU",
    "cuda": "NVIDIA CUDA",
    "directml": "DirectML (Windows-GPU)",
    "coreml": "Apple CoreML",
    "rocm": "AMD ROCm",
}

_settings = {"device": "auto", "threads": 0}
_sessions: dict[tuple, object] = {}
_lock = threading.Lock()


def available_providers() -> list[str]:
    import onnxruntime as ort

    return list(ort.get_available_providers())


def available_devices() -> list[str]:
    provs = set(available_providers())
    devs = ["auto", "cpu"]
    for key, plist in _DEVICE_PROVIDERS.items():
        if plist and key != "cpu" and plist[0] in provs:
            devs.append(key)
    return devs


def configure_runtime(device: str = "auto", threads: int = 0) -> None:
    """Setzt Gerät und Threadanzahl; vorhandene Sitzungen werden verworfen."""
    if device not in _DEVICE_PROVIDERS:
        device = "auto"
    if device != _settings["device"] or threads != _settings["threads"]:
        clear_sessions()
    _settings["device"] = device
    _settings["threads"] = max(0, int(threads))


def _providers() -> list[str]:
    avail = available_providers()
    wanted = _DEVICE_PROVIDERS.get(_settings["device"])
    if wanted is None:
        order = ["CUDAExecutionProvider", "DmlExecutionProvider", "ROCMExecutionProvider",
                 "CoreMLExecutionProvider", "CPUExecutionProvider"]
        wanted = [p for p in order if p in avail]
    return [p for p in wanted if p in avail] or ["CPUExecutionProvider"]


def get_session(path: Path):
    """Gibt eine (gecachte) ONNX-Runtime-Sitzung für die Modelldatei zurück."""
    import onnxruntime as ort

    key = (str(path), _settings["device"], _settings["threads"])
    with _lock:
        sess = _sessions.get(key)
        if sess is None:
            if not Path(path).is_file():
                raise FileNotFoundError(f"Modelldatei fehlt: {path}")
            opts = ort.SessionOptions()
            opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
            if _settings["threads"]:
                opts.intra_op_num_threads = _settings["threads"]
            opts.log_severity_level = 3
            try:
                sess = ort.InferenceSession(str(path), sess_options=opts, providers=_providers())
            except Exception:
                # Fallback, z. B. wenn ein GPU-Provider nicht initialisiert werden kann
                sess = ort.InferenceSession(str(path), sess_options=opts,
                                            providers=["CPUExecutionProvider"])
            _sessions[key] = sess
        return sess


def clear_sessions() -> None:
    with _lock:
        _sessions.clear()


def active_provider_name() -> str:
    p = _providers()[0]
    return p.replace("ExecutionProvider", "")
