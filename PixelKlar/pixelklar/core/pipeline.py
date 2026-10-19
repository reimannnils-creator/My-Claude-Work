"""Gesamtablauf für Export, Stapelverarbeitung und Kommandozeile."""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np

from .compose import BackgroundParams, CropParams, apply_crop, compose, crop_rect, resize_output
from .imageio import SAVE_FORMATS, is_image_file, load_image, save_image, save_mask
from .models import get_model
from .params import Params
from .refine import MaskParams, refine_alpha
from .segment import predict_alpha


@dataclass
class ExportParams(Params):
    format: str = "PNG"
    quality: int = 95
    fill_color: tuple = (255, 255, 255)
    suffix: str = "_freigestellt"
    save_mask: bool = False
    resize_mode: str = "none"   # none | long | width | height | scale
    resize_value: int = 1024
    overwrite: bool = False


@dataclass
class ProcessSettings:
    model_id: str = "birefnet-general-lite"
    tta: bool = False
    mask: MaskParams = field(default_factory=MaskParams)
    bg: BackgroundParams = field(default_factory=BackgroundParams)
    crop: CropParams = field(default_factory=CropParams)
    export: ExportParams = field(default_factory=ExportParams)

    def to_dict(self) -> dict:
        return {
            "model_id": self.model_id,
            "tta": self.tta,
            "mask": self.mask.to_dict(),
            "bg": self.bg.to_dict(),
            "crop": self.crop.to_dict(),
            "export": self.export.to_dict(),
        }

    @classmethod
    def from_dict(cls, d: dict | None) -> "ProcessSettings":
        d = d or {}
        return cls(
            model_id=str(d.get("model_id", cls.model_id)),
            tta=bool(d.get("tta", False)),
            mask=MaskParams.from_dict(d.get("mask")),
            bg=BackgroundParams.from_dict(d.get("bg")),
            crop=CropParams.from_dict(d.get("crop")),
            export=ExportParams.from_dict(d.get("export")),
        )

    def save(self, path: str | Path) -> None:
        Path(path).write_text(json.dumps(self.to_dict(), indent=2, ensure_ascii=False), encoding="utf-8")

    @classmethod
    def load(cls, path: str | Path) -> "ProcessSettings":
        return cls.from_dict(json.loads(Path(path).read_text(encoding="utf-8")))


def finalize(image: np.ndarray, alpha: np.ndarray, bg: BackgroundParams, crop: CropParams,
             export: ExportParams) -> tuple[np.ndarray, np.ndarray]:
    """Komposition, Zuschnitt und Skalierung. Rückgabe (RGBA, Maske uint8)."""
    rgba = compose(image, alpha, bg)
    mask_u8 = np.clip(alpha * 255.0 + 0.5, 0, 255).astype(np.uint8)
    if crop.enabled:
        rect = crop_rect(mask_u8, crop, (image.shape[1], image.shape[0]))
        rgba = apply_crop(rgba, rect)
        m4 = np.zeros(mask_u8.shape + (4,), np.uint8)
        m4[..., 3] = mask_u8
        mask_u8 = apply_crop(m4, rect)[..., 3]
    if export.resize_mode != "none":
        rgba = resize_output(rgba, export.resize_mode, export.resize_value)
        m4 = np.zeros(mask_u8.shape + (4,), np.uint8)
        m4[..., 3] = mask_u8
        mask_u8 = resize_output(m4, export.resize_mode, export.resize_value)[..., 3]
    return rgba, mask_u8


def process_image(image: np.ndarray, s: ProcessSettings) -> tuple[np.ndarray, np.ndarray]:
    model = get_model(s.model_id)
    raw = predict_alpha(image, model, tta=s.tta)
    alpha = refine_alpha(raw, image, s.mask)
    return finalize(image, alpha, s.bg, s.crop, s.export)


def output_path(src: Path, out_dir: Path, export: ExportParams, rel: Path | None = None) -> Path:
    ext = SAVE_FORMATS.get(export.format, ".png")
    target_dir = out_dir / rel.parent if rel is not None else out_dir
    target = target_dir / f"{src.stem}{export.suffix}{ext}"
    if not export.overwrite:
        i = 2
        base = target
        while target.exists():
            target = base.with_name(f"{base.stem}_{i}{base.suffix}")
            i += 1
    return target


def process_file(src: str | Path, out_dir: str | Path, s: ProcessSettings,
                 rel: Path | None = None) -> Path:
    src, out_dir = Path(src), Path(out_dir)
    image, _ = load_image(src)
    rgba, mask = process_image(image, s)
    target = output_path(src, out_dir, s.export, rel)
    save_image(target, rgba, s.export.format, s.export.quality, s.export.fill_color)
    if s.export.save_mask:
        save_mask(target.with_name(target.stem + "_maske.png"), mask)
    return target


def collect_images(inputs: list[str | Path], recursive: bool = True) -> list[tuple[Path, Path]]:
    """Liefert (Datei, relativer Pfad zum Eingabeordner) für alle Bilder."""
    found: list[tuple[Path, Path]] = []
    for inp in inputs:
        p = Path(inp)
        if p.is_dir():
            it = p.rglob("*") if recursive else p.glob("*")
            for f in sorted(it):
                if f.is_file() and is_image_file(f):
                    found.append((f, f.relative_to(p)))
        elif p.is_file() and is_image_file(p):
            found.append((p, Path(p.name)))
    return found
