"""Bilder laden und speichern."""

from __future__ import annotations

from pathlib import Path

import numpy as np
from PIL import Image, ImageOps

IMAGE_EXTENSIONS = (".png", ".jpg", ".jpeg", ".webp", ".bmp", ".tif", ".tiff", ".gif", ".jfif")

SAVE_FORMATS = {
    "PNG": ".png",
    "WebP": ".webp",
    "TIFF": ".tif",
    "JPEG": ".jpg",
    "BMP": ".bmp",
}

# Formate ohne Transparenz: Hintergrund wird mit einer Farbe gefüllt
NO_ALPHA_FORMATS = {"JPEG", "BMP"}


def pil_to_rgba_arrays(img: Image.Image) -> tuple[np.ndarray, np.ndarray | None]:
    """Wandelt ein PIL-Bild in (RGB uint8, Alpha uint8 oder None) um."""
    img = ImageOps.exif_transpose(img)
    if img.mode in ("I;16", "I;16B", "I;16L", "I"):
        arr = np.asarray(img, dtype=np.float32)
        arr = (arr / max(float(arr.max()), 1.0) * 255.0).clip(0, 255).astype(np.uint8)
        img = Image.fromarray(arr, "L")
    if img.mode == "P":
        img = img.convert("RGBA")
    has_alpha = img.mode in ("RGBA", "LA", "PA") or (img.mode == "P" and "transparency" in img.info)
    if has_alpha:
        rgba = np.asarray(img.convert("RGBA"))
        alpha = rgba[..., 3].copy()
        if alpha.min() == 255:
            alpha = None
        return np.array(rgba[..., :3], order="C"), alpha
    # np.array statt np.asarray: Pillow liefert sonst schreibgeschützte Arrays
    return np.array(img.convert("RGB"), order="C"), None


def load_image(path: str | Path) -> tuple[np.ndarray, np.ndarray | None]:
    with Image.open(path) as img:
        img.load()
        if getattr(img, "n_frames", 1) > 1:
            img.seek(0)
        return pil_to_rgba_arrays(img)


def save_image(
    path: str | Path,
    rgba: np.ndarray,
    fmt: str | None = None,
    quality: int = 95,
    fill_color: tuple[int, int, int] = (255, 255, 255),
    dpi: int | None = None,
) -> Path:
    """Speichert ein RGBA-Array. Formate ohne Alpha bekommen eine Füllfarbe."""
    path = Path(path)
    if fmt is None:
        ext = path.suffix.lower()
        fmt = next((k for k, v in SAVE_FORMATS.items() if v == ext or (k == "JPEG" and ext == ".jpeg")
                    or (k == "TIFF" and ext == ".tiff")), "PNG")
    img = Image.fromarray(rgba, "RGBA") if rgba.shape[-1] == 4 else Image.fromarray(rgba, "RGB")
    kwargs: dict = {}
    if dpi:
        kwargs["dpi"] = (dpi, dpi)
    if fmt in NO_ALPHA_FORMATS and img.mode == "RGBA":
        bg = Image.new("RGB", img.size, fill_color)
        bg.paste(img, mask=img.getchannel("A"))
        img = bg
    if fmt == "JPEG":
        kwargs.update(quality=int(quality), optimize=True, subsampling=0 if quality >= 90 else 2)
    elif fmt == "WebP":
        if quality >= 100:
            kwargs.update(lossless=True)
        else:
            kwargs.update(quality=int(quality), method=6, exact=True)
    elif fmt == "PNG":
        kwargs.update(optimize=False, compress_level=6)
    elif fmt == "TIFF":
        kwargs.update(compression="tiff_lzw")
    path.parent.mkdir(parents=True, exist_ok=True)
    img.save(path, format=fmt, **kwargs)
    return path


def save_mask(path: str | Path, alpha: np.ndarray) -> Path:
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(alpha, "L").save(path)
    return path


def load_mask(path: str | Path, size: tuple[int, int] | None = None) -> np.ndarray:
    """Lädt eine Graustufenmaske (bei RGBA wird der Alphakanal genutzt)."""
    with Image.open(path) as img:
        img = ImageOps.exif_transpose(img)
        if img.mode in ("RGBA", "LA") and np.asarray(img.getchannel("A")).min() < 255:
            m = img.getchannel("A")
        else:
            m = img.convert("L")
        if size is not None and m.size != size:
            m = m.resize(size, Image.Resampling.BILINEAR)
        return np.asarray(m, dtype=np.uint8).copy()


def is_image_file(path: str | Path) -> bool:
    return Path(path).suffix.lower() in IMAGE_EXTENSIONS
