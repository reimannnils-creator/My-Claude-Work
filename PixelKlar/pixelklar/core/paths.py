"""Speicherorte für Modelle und Einstellungen."""

from __future__ import annotations

import os
import sys
from pathlib import Path

_models_dir_override: Path | None = None


def app_home() -> Path:
    """Basisordner der Anwendung (über PIXELKLAR_HOME überschreibbar)."""
    env = os.environ.get("PIXELKLAR_HOME")
    if env:
        path = Path(env)
    elif sys.platform == "win32":
        path = Path(os.environ.get("APPDATA", Path.home())) / "PixelKlar"
    elif sys.platform == "darwin":
        path = Path.home() / "Library" / "Application Support" / "PixelKlar"
    else:
        base = os.environ.get("XDG_DATA_HOME") or str(Path.home() / ".local" / "share")
        path = Path(base) / "pixelklar"
    path.mkdir(parents=True, exist_ok=True)
    return path


def models_dir() -> Path:
    """Ordner, in dem die ONNX-Modelle liegen."""
    if _models_dir_override is not None:
        path = _models_dir_override
    elif os.environ.get("PIXELKLAR_MODELS"):
        path = Path(os.environ["PIXELKLAR_MODELS"])
    else:
        path = app_home() / "models"
    path.mkdir(parents=True, exist_ok=True)
    return path


def set_models_dir(path: str | Path | None) -> None:
    """Setzt einen benutzerdefinierten Modellordner (None = Standard)."""
    global _models_dir_override
    _models_dir_override = Path(path) if path else None
