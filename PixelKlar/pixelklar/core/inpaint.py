"""Objektentfernung (Inpainting) mit LaMa, MI-GAN oder klassischen OpenCV-Verfahren."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Callable

import cv2
import numpy as np

from .models import get_model, get_session
from .params import Params

INPAINT_METHODS = {
    "lama": "KI: LaMa (beste Qualität)",
    "migan": "KI: MI-GAN (schnell)",
    "telea": "Klassisch: Telea (schnell, kleine Bereiche)",
    "ns": "Klassisch: Navier-Stokes (kleine Bereiche)",
}


@dataclass
class InpaintParams(Params):
    method: str = "lama"
    grow: int = 8             # px – Maske vor dem Füllen erweitern (fängt Schatten/Säume ab)
    feather: int = 6          # px – weicher Übergang beim Einsetzen
    context: float = 1.0      # Kontextrand relativ zur Objektgröße
    min_crop: int = 512       # px – Mindestgröße des Ausschnitts
    classic_radius: int = 7   # px – Radius für Telea/Navier-Stokes
    separate_regions: bool = True  # weit entfernte Bereiche einzeln bearbeiten (schärfer)


ProgressCb = Callable[[int, int], None]


def _ellipse(r: int) -> np.ndarray:
    return cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))


def _regions(mask: np.ndarray, p: InpaintParams, shape) -> list[tuple[int, int, int, int]]:
    """Zerlegt die Maske in Bearbeitungsausschnitte (quadratisch, mit Kontext)."""
    h, w = shape
    n, labels, stats, _ = cv2.connectedComponentsWithStats(mask.astype(np.uint8), connectivity=8)
    boxes = []
    if not p.separate_regions or n <= 2:
        ys, xs = np.nonzero(mask)
        if len(xs):
            boxes.append([xs.min(), ys.min(), xs.max() + 1, ys.max() + 1])
    else:
        for i in range(1, n):
            x, y, bw, bh, _ = stats[i]
            boxes.append([x, y, x + bw, y + bh])

    def expand(b):
        x0, y0, x1, y1 = b
        size = max(x1 - x0, y1 - y0)
        side = max(p.min_crop, int(size * (1 + 2 * p.context)))
        side = min(side, max(h, w))
        cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        nx0, ny0 = int(round(cx - side / 2)), int(round(cy - side / 2))
        nx0 = min(max(0, nx0), max(0, w - side))
        ny0 = min(max(0, ny0), max(0, h - side))
        return [nx0, ny0, min(w, nx0 + side), min(h, ny0 + side)]

    crops = [expand(b) + [b] for b in boxes]
    # Überlappende Ausschnitte zusammenfassen
    merged = True
    while merged and len(crops) > 1:
        merged = False
        for i in range(len(crops)):
            for j in range(i + 1, len(crops)):
                a, b = crops[i], crops[j]
                if a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3]:
                    ia, ib = a[4], b[4]
                    union = [min(ia[0], ib[0]), min(ia[1], ib[1]), max(ia[2], ib[2]), max(ia[3], ib[3])]
                    crops[i] = expand(union) + [union]
                    del crops[j]
                    merged = True
                    break
            if merged:
                break
    return [tuple(int(v) for v in c[:4]) for c in crops]


def _to_square(img: np.ndarray, side: int, border) -> tuple[np.ndarray, tuple[int, int]]:
    h, w = img.shape[:2]
    pb, pr = side - h, side - w
    if pb or pr:
        img = cv2.copyMakeBorder(img, 0, pb, 0, pr, border, value=0)
    return img, (h, w)


def _run_lama(crop: np.ndarray, mask: np.ndarray) -> np.ndarray:
    model = get_model("lama")
    sess = get_session(model.paths()[0])
    h, w = crop.shape[:2]
    side = max(h, w)
    img_sq, _ = _to_square(crop, side, cv2.BORDER_REFLECT)
    m_sq, _ = _to_square(mask, side, cv2.BORDER_CONSTANT)
    size = 512
    interp = cv2.INTER_AREA if side > size else cv2.INTER_CUBIC
    img_in = cv2.resize(img_sq, (size, size), interpolation=interp).astype(np.float32) / 255.0
    m_in = cv2.resize(m_sq, (size, size), interpolation=cv2.INTER_LINEAR)
    m_in = (m_in > 0).astype(np.float32)
    out = sess.run(None, {
        "image": img_in.transpose(2, 0, 1)[None],
        "mask": m_in[None, None],
    })[0][0].transpose(1, 2, 0)
    out = np.clip(out, 0, 255).astype(np.uint8)
    out = cv2.resize(out, (side, side), interpolation=cv2.INTER_CUBIC if side > size else cv2.INTER_AREA)
    return out[:h, :w]


def _run_migan(crop: np.ndarray, mask: np.ndarray) -> np.ndarray:
    model = get_model("migan")
    sess = get_session(model.paths()[0])
    h, w = crop.shape[:2]
    side = max(h, w)
    img_sq, _ = _to_square(crop, side, cv2.BORDER_REFLECT)
    m_sq, _ = _to_square(mask, side, cv2.BORDER_CONSTANT)
    size = 512
    if side != size:
        interp = cv2.INTER_AREA if side > size else cv2.INTER_CUBIC
        img_in = cv2.resize(img_sq, (size, size), interpolation=interp)
        m_in = cv2.resize(m_sq, (size, size), interpolation=cv2.INTER_LINEAR)
    else:
        img_in, m_in = img_sq, m_sq
    known = np.where(m_in > 0, 0, 255).astype(np.uint8)   # MI-GAN: 255 = bekannt, 0 = füllen
    out = sess.run(None, {
        "image": np.ascontiguousarray(img_in.transpose(2, 0, 1)[None]),
        "mask": known[None, None],
    })[0][0].transpose(1, 2, 0)
    out = np.ascontiguousarray(out)
    if side != size:
        out = cv2.resize(out, (side, side), interpolation=cv2.INTER_CUBIC if side > size else cv2.INTER_AREA)
    return out[:h, :w]


def inpaint(
    image: np.ndarray,
    mask: np.ndarray,
    p: InpaintParams,
    progress: ProgressCb | None = None,
) -> np.ndarray:
    """Entfernt die markierten Bereiche (mask > 0) und füllt sie plausibel auf."""
    binary = (mask > 127).astype(np.uint8)
    if not binary.any():
        return image.copy()
    if p.grow > 0:
        binary = cv2.dilate(binary, _ellipse(int(p.grow)))
    h, w = binary.shape
    result = image.copy()

    if p.method in ("telea", "ns"):
        flag = cv2.INPAINT_TELEA if p.method == "telea" else cv2.INPAINT_NS
        regions = _regions(binary, p, (h, w))
        for i, (x0, y0, x1, y1) in enumerate(regions):
            pad = max(16, p.classic_radius * 4)
            cx0, cy0, cx1, cy1 = max(0, x0 - pad), max(0, y0 - pad), min(w, x1 + pad), min(h, y1 + pad)
            sub_img = np.ascontiguousarray(result[cy0:cy1, cx0:cx1])
            sub_m = np.ascontiguousarray(binary[cy0:cy1, cx0:cx1] * 255)
            bgr = cv2.cvtColor(sub_img, cv2.COLOR_RGB2BGR)
            filled = cv2.inpaint(bgr, sub_m, float(p.classic_radius), flag)
            result[cy0:cy1, cx0:cx1] = np.where(sub_m[..., None] > 0,
                                                cv2.cvtColor(filled, cv2.COLOR_BGR2RGB), sub_img)
            if progress:
                progress(i + 1, len(regions))
        return result

    runner = _run_lama if p.method == "lama" else _run_migan
    regions = _regions(binary, p, (h, w))
    for i, (x0, y0, x1, y1) in enumerate(regions):
        crop = np.ascontiguousarray(result[y0:y1, x0:x1])
        m = np.ascontiguousarray(binary[y0:y1, x0:x1] * 255)
        if not m.any():
            continue
        filled = runner(crop, m)
        # Weiches Einblenden: innen vollständig ersetzen, außen sanft auslaufen lassen
        mf = m.astype(np.float32) / 255.0
        if p.feather > 0:
            soft = cv2.GaussianBlur(cv2.dilate(mf, _ellipse(max(1, p.feather // 2))), (0, 0), p.feather / 2)
            mf = np.maximum(mf, soft)
        mf = mf[..., None]
        blended = filled.astype(np.float32) * mf + crop.astype(np.float32) * (1.0 - mf)
        result[y0:y1, x0:x1] = np.clip(blended + 0.5, 0, 255).astype(np.uint8)
        if progress:
            progress(i + 1, len(regions))
    return result
