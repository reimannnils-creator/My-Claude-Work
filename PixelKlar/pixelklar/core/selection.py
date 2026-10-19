"""Klassische Auswahlwerkzeuge: Pinsel, Lasso, Zauberstab, GrabCut."""

from __future__ import annotations

from functools import lru_cache

import cv2
import numpy as np


@lru_cache(maxsize=32)
def brush_stamp(radius: int, hardness: float) -> np.ndarray:
    """Kreisförmiger Pinselabdruck (float32 0..1) mit weichem Rand."""
    r = max(1, int(radius))
    yy, xx = np.mgrid[-r:r + 1, -r:r + 1].astype(np.float32)
    d = np.sqrt(xx * xx + yy * yy) / r
    hard = float(np.clip(hardness, 0.0, 1.0))
    if hard >= 0.999:
        stamp = np.clip(r + 0.5 - d * r, 0.0, 1.0)  # kantengeglättet
    else:
        t = np.clip((d - hard) / max(1e-3, 1.0 - hard), 0.0, 1.0)
        stamp = 1.0 - t * t * (3 - 2 * t)  # Smoothstep-Abfall
        stamp[d > 1.0] = 0.0
    return stamp.astype(np.float32)


def stroke(layer: np.ndarray, p0, p1, radius: int, hardness: float,
           strength: float = 1.0, erase: bool = False) -> tuple[int, int, int, int] | None:
    """Zeichnet eine Pinsellinie in eine uint8-Ebene (in place).

    erase=False: Ebene wird erhöht (Maximum), erase=True: verringert.
    Rückgabe: betroffenes Rechteck (x0, y0, x1, y1) oder None.
    """
    h, w = layer.shape
    r = max(1, int(radius))
    stamp = brush_stamp(r, hardness) * float(np.clip(strength, 0.0, 1.0))
    s255 = (stamp * 255.0 + 0.5).astype(np.uint8)
    x0, y0 = p0
    x1, y1 = p1
    dist = float(np.hypot(x1 - x0, y1 - y0))
    step = max(1.0, r * 0.2)
    n = max(1, int(dist / step) + 1)
    bx0, by0, bx1, by1 = w, h, 0, 0
    for i in range(n + 1 if dist > 0 else 1):
        t = i / n if dist > 0 else 0.0
        cx, cy = int(round(x0 + (x1 - x0) * t)), int(round(y0 + (y1 - y0) * t))
        lx0, ly0, lx1, ly1 = cx - r, cy - r, cx + r + 1, cy + r + 1
        ix0, iy0, ix1, iy1 = max(0, lx0), max(0, ly0), min(w, lx1), min(h, ly1)
        if ix0 >= ix1 or iy0 >= iy1:
            continue
        sub = layer[iy0:iy1, ix0:ix1]
        st = s255[iy0 - ly0:iy1 - ly0, ix0 - lx0:ix1 - lx0]
        if erase:
            np.minimum(sub, 255 - st, out=sub)
        else:
            np.maximum(sub, st, out=sub)
        bx0, by0, bx1, by1 = min(bx0, ix0), min(by0, iy0), max(bx1, ix1), max(by1, iy1)
    if bx0 >= bx1:
        return None
    return bx0, by0, bx1, by1


def polygon_mask(shape: tuple[int, int], points: list[tuple[float, float]], feather: float = 0.0) -> np.ndarray:
    """Gefülltes Polygon (Lasso) als uint8-Maske."""
    m = np.zeros(shape, np.uint8)
    if len(points) >= 3:
        pts = np.round(np.asarray(points, np.float32) * 4).astype(np.int32)
        cv2.fillPoly(m, [pts], 255, lineType=cv2.LINE_AA, shift=2)
    if feather > 0:
        m = cv2.GaussianBlur(m, (0, 0), feather)
    return m


def magic_wand(image: np.ndarray, x: int, y: int, tolerance: int = 32,
               contiguous: bool = True, smooth: int = 1) -> np.ndarray:
    """Zauberstab: wählt farbähnliche Pixel (uint8-Maske)."""
    h, w = image.shape[:2]
    x, y = int(np.clip(x, 0, w - 1)), int(np.clip(y, 0, h - 1))
    if contiguous:
        mask = np.zeros((h + 2, w + 2), np.uint8)
        flags = 8 | cv2.FLOODFILL_MASK_ONLY | cv2.FLOODFILL_FIXED_RANGE | (255 << 8)
        tol = (tolerance,) * 3
        src = image if image.flags.writeable and image.flags.c_contiguous else image.copy()
        cv2.floodFill(src, mask, (x, y), (0, 0, 0), tol, tol, flags)  # MASK_ONLY: Bild bleibt unverändert
        out = mask[1:-1, 1:-1]
    else:
        ref = image[y, x].astype(np.int16)
        diff = np.abs(image.astype(np.int16) - ref).max(axis=2)
        out = np.where(diff <= tolerance, 255, 0).astype(np.uint8)
    if smooth > 0:
        out = cv2.morphologyEx(out, cv2.MORPH_CLOSE,
                               cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * smooth + 1,) * 2))
    return out


def grabcut(image: np.ndarray, rect: tuple[int, int, int, int], iterations: int = 5,
            hint: np.ndarray | None = None) -> np.ndarray:
    """Klassische Vordergrundauswahl im Rechteck (ohne KI-Modell). Rückgabe uint8."""
    h, w = image.shape[:2]
    x0, y0, x1, y1 = rect
    x0, x1 = sorted((int(np.clip(x0, 0, w - 1)), int(np.clip(x1, 1, w))))
    y0, y1 = sorted((int(np.clip(y0, 0, h - 1)), int(np.clip(y1, 1, h))))
    if x1 - x0 < 3 or y1 - y0 < 3:
        return np.zeros((h, w), np.uint8)
    # Für Geschwindigkeit auf max. 1024 px verkleinern
    s = min(1.0, 1024 / max(h, w))
    small = cv2.resize(image, (max(1, int(w * s)), max(1, int(h * s))), interpolation=cv2.INTER_AREA) if s < 1 else image
    bgr = cv2.cvtColor(np.ascontiguousarray(small), cv2.COLOR_RGB2BGR)
    sh, sw = bgr.shape[:2]
    mask = np.zeros((sh, sw), np.uint8)
    r = (int(x0 * s), int(y0 * s), max(2, int((x1 - x0) * s)), max(2, int((y1 - y0) * s)))
    bgd, fgd = np.zeros((1, 65), np.float64), np.zeros((1, 65), np.float64)
    mode = cv2.GC_INIT_WITH_RECT
    if hint is not None:
        mask[:] = cv2.GC_BGD
        mask[r[1]:r[1] + r[3], r[0]:r[0] + r[2]] = cv2.GC_PR_FGD
        hs = cv2.resize(hint, (sw, sh), interpolation=cv2.INTER_NEAREST)
        mask[hs == 1] = cv2.GC_FGD
        mask[hs == 2] = cv2.GC_BGD
        mode = cv2.GC_INIT_WITH_MASK
    cv2.grabCut(bgr, mask, r, bgd, fgd, iterations, mode)
    fg = np.where((mask == cv2.GC_FGD) | (mask == cv2.GC_PR_FGD), 255, 0).astype(np.uint8)
    if s < 1:
        fg = cv2.resize(fg, (w, h), interpolation=cv2.INTER_LINEAR)
        fg = np.where(fg > 127, 255, 0).astype(np.uint8)
    return fg
