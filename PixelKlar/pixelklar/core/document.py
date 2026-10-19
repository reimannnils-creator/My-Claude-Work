"""Bearbeitungszustand eines Bildes inkl. Rückgängig/Wiederholen."""

from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path

import numpy as np

from .refine import MaskParams, refine_alpha

LAYERS = ("work", "raw", "keep", "drop", "obj")


@dataclass
class Snapshot:
    label: str
    arrays: dict = field(default_factory=dict)


class Document:
    """Hält Originalbild, bearbeitetes Bild und alle Masken-Ebenen.

    - work: aktuelles RGB-Bild (nach Objektentfernungen)
    - raw:  KI-Maske (float32 0..1) oder None
    - keep: Pinselebene „sicher Vordergrund“ (uint8)
    - drop: Pinselebene „sicher Hintergrund“ (uint8)
    - obj:  Markierung für die Objektentfernung (uint8)

    Arrays werden nie in-place verändert, nachdem sie im Verlauf liegen:
    vor jeder Änderung wird `begin()` aufgerufen, das die betroffene Ebene kopiert.
    """

    def __init__(self, rgb: np.ndarray, alpha: np.ndarray | None = None,
                 path: str | Path | None = None, history_limit: int = 40):
        self.path = Path(path) if path else None
        self.original = rgb
        self.input_alpha = alpha
        h, w = rgb.shape[:2]
        self.work = rgb
        self.raw: np.ndarray | None = None
        if alpha is not None:
            # Bereits transparente Eingabe: vorhandenen Alphakanal als Startmaske nutzen
            self.raw = alpha.astype(np.float32) / 255.0
        self.keep = np.zeros((h, w), np.uint8)
        self.drop = np.zeros((h, w), np.uint8)
        self.obj = np.zeros((h, w), np.uint8)
        self.model_id: str | None = None
        self.history_limit = history_limit
        self._undo: list[Snapshot] = []
        self._redo: list[Snapshot] = []
        self.revision = 0  # erhöht sich bei jeder Änderung (für Caches)
        self.work_revision = 0
        self._refine_cache: tuple | None = None
        self.dirty = False

    # ------------------------------------------------------------------ Eigenschaften
    @property
    def size(self) -> tuple[int, int]:
        return self.work.shape[1], self.work.shape[0]

    @property
    def shape(self) -> tuple[int, int]:
        return self.work.shape[:2]

    @property
    def name(self) -> str:
        return self.path.name if self.path else "Unbenannt"

    def has_mask(self) -> bool:
        return self.raw is not None or bool(self.keep.any()) or bool(self.drop.any())

    # ------------------------------------------------------------------ Verlauf
    def _snapshot(self, label: str) -> Snapshot:
        return Snapshot(label, {name: getattr(self, name) for name in LAYERS})

    def begin(self, label: str, *layers: str) -> None:
        """Vor einer Änderung aufrufen. Kopiert die genannten Ebenen (copy-on-write)."""
        self._undo.append(self._snapshot(label))
        if len(self._undo) > self.history_limit:
            del self._undo[0]
        self._redo.clear()
        for name in layers:
            arr = getattr(self, name)
            if arr is not None:
                setattr(self, name, arr.copy())
        self.touch("work" in layers)

    def touch(self, work_changed: bool = False) -> None:
        self.revision += 1
        if work_changed:
            self.work_revision += 1
        self.dirty = True

    def _restore(self, snap: Snapshot) -> None:
        for name, arr in snap.arrays.items():
            if getattr(self, name) is not arr and name == "work":
                self.work_revision += 1
            setattr(self, name, arr)
        self.revision += 1
        self.dirty = True

    def undo(self) -> str | None:
        if not self._undo:
            return None
        snap = self._undo.pop()
        self._redo.append(self._snapshot(snap.label))
        self._restore(snap)
        return snap.label

    def redo(self) -> str | None:
        if not self._redo:
            return None
        snap = self._redo.pop()
        self._undo.append(self._snapshot(snap.label))
        self._restore(snap)
        return snap.label

    def can_undo(self) -> bool:
        return bool(self._undo)

    def can_redo(self) -> bool:
        return bool(self._redo)

    def undo_label(self) -> str:
        return self._undo[-1].label if self._undo else ""

    def redo_label(self) -> str:
        return self._redo[-1].label if self._redo else ""

    # ------------------------------------------------------------------ Masken
    def set_raw(self, raw: np.ndarray | None, label: str = "KI-Freistellung", model_id: str | None = None) -> None:
        self.begin(label)
        self.raw = raw
        if model_id:
            self.model_id = model_id

    def refined(self, params: MaskParams) -> np.ndarray:
        """Nachbearbeitete KI-Maske (gecacht)."""
        raw = self.raw
        if raw is None:
            h, w = self.shape
            return np.ones((h, w), np.float32)
        key = (id(raw), id(self.work), params.key())
        if self._refine_cache is not None and self._refine_cache[0] == key:
            return self._refine_cache[1]
        out = refine_alpha(raw, self.work, params)
        self._refine_cache = (key, out)
        return out

    def final_alpha(self, params: MaskParams, refined: np.ndarray | None = None) -> np.ndarray:
        """Endgültige Maske = nachbearbeitete KI-Maske + Pinselkorrekturen."""
        base = self.refined(params) if refined is None else refined
        return apply_overrides(base, self.keep, self.drop)

    def clear_cache(self) -> None:
        self._refine_cache = None


def apply_overrides(base: np.ndarray, keep: np.ndarray, drop: np.ndarray,
                    region: tuple[int, int, int, int] | None = None) -> np.ndarray:
    """Kombiniert Maske mit Pinselebenen. Optional nur für einen Ausschnitt."""
    if region is not None:
        x0, y0, x1, y1 = region
        base, keep, drop = base[y0:y1, x0:x1], keep[y0:y1, x0:x1], drop[y0:y1, x0:x1]
    if not keep.any() and not drop.any():
        return base
    k = keep.astype(np.float32) * (1.0 / 255.0)
    d = drop.astype(np.float32) * (1.0 / 255.0)
    # Pinsel „Behalten“ und „Entfernen“ schließen sich gegenseitig aus (siehe Canvas),
    # daher genügt: erst Hintergrund erzwingen, dann Vordergrund.
    return np.maximum(base * (1.0 - d), k).astype(np.float32)
