"""Nachbearbeitung der Alpha-Maske: Kantenverfeinerung, Tonwerte, Morphologie, Inseln."""

from __future__ import annotations

from dataclasses import dataclass

import cv2
import numpy as np

from .params import Params


@dataclass
class MaskParams(Params):
    invert: bool = False
    # Kantenverfeinerung (geführter Filter am Originalbild)
    edge_refine: bool = True
    edge_radius: int = 6          # px
    edge_eps: float = 0.0008      # Regularisierung (kleiner = schärfer)
    # Tonwerte
    black_point: float = 0.0      # 0..1 – darunter wird transparent
    white_point: float = 1.0      # 0..1 – darüber wird deckend
    gamma: float = 1.0
    binarize: bool = False        # harte Kanten (ohne Halbtransparenz)
    threshold: float = 0.5
    smooth_contour: int = 0       # px – glättet die Kontur ohne Weichzeichnung
    # Bereinigung
    remove_islands: float = 0.0   # % der Bildfläche – kleinere Vordergrundinseln entfernen
    fill_holes: float = 0.0       # % der Bildfläche – kleinere Löcher füllen
    keep_largest: bool = False    # nur das größte zusammenhängende Objekt behalten
    # Form
    shift: int = 0                # px – positiv = erweitern, negativ = schrumpfen
    feather: float = 0.0          # px – weiche Kante


def _box(img: np.ndarray, r: int) -> np.ndarray:
    return cv2.boxFilter(img, -1, (2 * r + 1, 2 * r + 1), borderType=cv2.BORDER_REFLECT)


def _guided_coeffs(I: np.ndarray, p: np.ndarray, r: int, eps: float):
    """Koeffizienten (mean_a, mean_b) des Farb-Guided-Filters (He et al.)."""
    mean_I = _box(I, r)
    mean_p = _box(p, r)
    mean_Ip = _box(I * p[..., None], r)
    cov_Ip = mean_Ip - mean_I * mean_p[..., None]

    Ir, Ig, Ib = I[..., 0], I[..., 1], I[..., 2]
    mr, mg, mb = mean_I[..., 0], mean_I[..., 1], mean_I[..., 2]
    var_rr = _box(Ir * Ir, r) - mr * mr + eps
    var_rg = _box(Ir * Ig, r) - mr * mg
    var_rb = _box(Ir * Ib, r) - mr * mb
    var_gg = _box(Ig * Ig, r) - mg * mg + eps
    var_gb = _box(Ig * Ib, r) - mg * mb
    var_bb = _box(Ib * Ib, r) - mb * mb + eps

    # Inverse der symmetrischen 3x3-Kovarianzmatrix je Pixel
    inv_rr = var_gg * var_bb - var_gb * var_gb
    inv_rg = var_gb * var_rb - var_rg * var_bb
    inv_rb = var_rg * var_gb - var_gg * var_rb
    inv_gg = var_rr * var_bb - var_rb * var_rb
    inv_gb = var_rb * var_rg - var_rr * var_gb
    inv_bb = var_rr * var_gg - var_rg * var_rg
    det = var_rr * inv_rr + var_rg * inv_rg + var_rb * inv_rb
    det = np.where(np.abs(det) < 1e-12, 1e-12, det)

    c0, c1, c2 = cov_Ip[..., 0], cov_Ip[..., 1], cov_Ip[..., 2]
    a = np.empty_like(I)
    a[..., 0] = (inv_rr * c0 + inv_rg * c1 + inv_rb * c2) / det
    a[..., 1] = (inv_rg * c0 + inv_gg * c1 + inv_gb * c2) / det
    a[..., 2] = (inv_rb * c0 + inv_gb * c1 + inv_bb * c2) / det
    b = mean_p - (a * mean_I).sum(axis=2)
    return _box(a, r), _box(b, r)


def guided_filter(guide: np.ndarray, src: np.ndarray, radius: int, eps: float) -> np.ndarray:
    """Farb-Guided-Filter in voller Auflösung. guide HxWx3 float32 (0..1), src HxW float32."""
    mean_a, mean_b = _guided_coeffs(guide, src, max(1, radius), eps)
    return (mean_a * guide).sum(axis=2) + mean_b


def sample_at(img: np.ndarray, xs: np.ndarray, ys: np.ndarray) -> np.ndarray:
    """Bilineares Abtasten eines (kleinen) Bildes an beliebigen Gleitkomma-Koordinaten."""
    n = xs.size
    cols = 4096  # cv2.remap erlaubt höchstens 32767 Zeilen/Spalten
    rows = max(1, -(-n // cols))
    mx = np.zeros(rows * cols, np.float32)
    my = np.zeros(rows * cols, np.float32)
    mx[:n] = xs
    my[:n] = ys
    out = cv2.remap(img, mx.reshape(rows, cols), my.reshape(rows, cols), cv2.INTER_LINEAR,
                    borderMode=cv2.BORDER_REPLICATE)
    return out.reshape((rows * cols,) + img.shape[2:])[:n]


def _ellipse(r: int) -> np.ndarray:
    return cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))


def edge_refine(image: np.ndarray, alpha: np.ndarray, radius: int, eps: float,
                max_side: int = 1024) -> np.ndarray:
    """Verfeinert nur den Kantenbereich der Maske mit dem geführten Filter.

    Die Filterkoeffizienten werden in reduzierter Auflösung berechnet („Fast Guided Filter“),
    angewendet wird der Filter in voller Auflösung – aber nur auf Pixeln im Kantenband.
    """
    h, w = alpha.shape
    s = max(1.0, max(h, w) / max_side)
    sw, sh = max(1, int(round(w / s))), max(1, int(round(h / s)))
    if s > 1.0:
        guide_s = cv2.resize(image, (sw, sh), interpolation=cv2.INTER_AREA).astype(np.float32) / 255.0
        alpha_s = cv2.resize(alpha, (sw, sh), interpolation=cv2.INTER_AREA)
    else:
        guide_s = image.astype(np.float32) / 255.0
        alpha_s = alpha
    r_s = max(1, int(round(radius / s)))
    mean_a, mean_b = _guided_coeffs(guide_s, alpha_s, r_s, eps)

    # Kantenband (in reduzierter Auflösung bestimmt, dann hochskaliert)
    binary = (alpha_s > 0.5).astype(np.uint8)
    k = _ellipse(r_s + 1)
    band = (cv2.dilate(binary, k) != cv2.erode(binary, k)) | ((alpha_s > 0.02) & (alpha_s < 0.98))
    weight_s = cv2.GaussianBlur(band.astype(np.float32), (0, 0), max(1.0, r_s / 2))
    weight_s = np.clip(weight_s * 2.0, 0.0, 1.0)
    weight = cv2.resize(weight_s, (w, h), interpolation=cv2.INTER_LINEAR) if s > 1.0 else weight_s

    flat = weight.ravel()
    idx = np.flatnonzero(flat > 1e-3)
    out = alpha.copy()
    if idx.size == 0:
        return out
    ys, xs = np.divmod(idx, w)
    # Pixelmitte in Koordinaten des verkleinerten Gitters
    fx = (xs + 0.5) * (sw / w) - 0.5
    fy = (ys + 0.5) * (sh / h) - 0.5
    a_k = sample_at(mean_a, fx, fy)
    b_k = sample_at(mean_b, fx, fy).ravel()
    g_k = image.reshape(-1, 3)[idx].astype(np.float32) * (1.0 / 255.0)
    q = np.clip((a_k * g_k).sum(axis=1) + b_k, 0.0, 1.0)
    w_k = flat[idx]
    of = out.ravel()
    of[idx] = of[idx] * (1.0 - w_k) + q * w_k
    return out


def _components(binary: np.ndarray):
    return cv2.connectedComponentsWithStats(binary.astype(np.uint8), connectivity=8)


def remove_small_islands(alpha: np.ndarray, min_area: int, keep_largest: bool) -> np.ndarray:
    binary = alpha > 0.5
    n, labels, stats, _ = _components(binary)
    if n <= 1:
        return alpha
    areas = stats[1:, cv2.CC_STAT_AREA]
    keep = np.zeros(n, dtype=bool)
    if keep_largest:
        keep[1 + int(np.argmax(areas))] = True
    else:
        keep[1:] = areas >= min_area
    remove = ~keep[labels] & binary
    if not remove.any():
        return alpha
    # Weiche Ränder entfernter Inseln mit wegnehmen
    remove = cv2.dilate(remove.astype(np.uint8), _ellipse(2)).astype(bool) & ~(keep[labels] & binary)
    out = alpha.copy()
    out[remove] = 0.0
    return out


def fill_small_holes(alpha: np.ndarray, max_area: int) -> np.ndarray:
    holes = alpha <= 0.5
    n, labels, stats, _ = _components(holes)
    if n <= 1:
        return alpha
    h, w = alpha.shape
    fill = np.zeros(n, dtype=bool)
    for i in range(1, n):
        x, y, bw, bh, area = stats[i]
        touches_border = x == 0 or y == 0 or x + bw >= w or y + bh >= h
        fill[i] = (not touches_border) and area <= max_area
    mask = fill[labels]
    if not mask.any():
        return alpha
    out = alpha.copy()
    out[mask] = 1.0
    return out


def apply_levels(alpha: np.ndarray, black: float, white: float, gamma: float) -> np.ndarray:
    black = float(np.clip(black, 0.0, 0.99))
    white = float(np.clip(white, black + 0.01, 1.0))
    out = np.clip((alpha - black) / (white - black), 0.0, 1.0)
    if abs(gamma - 1.0) > 1e-3:
        out = np.power(out, 1.0 / max(gamma, 0.05))
    return out


def shift_mask(alpha: np.ndarray, px: int) -> np.ndarray:
    if px == 0:
        return alpha
    k = _ellipse(abs(px))
    return cv2.dilate(alpha, k) if px > 0 else cv2.erode(alpha, k)


def smooth_contour(alpha: np.ndarray, px: int) -> np.ndarray:
    """Glättet zackige Konturen: weichzeichnen und anschließend wieder versteilen."""
    if px <= 0:
        return alpha
    blurred = cv2.GaussianBlur(alpha, (0, 0), float(px))
    # Steigung so wählen, dass ein ca. 1–2 px breiter, kantengeglätteter Übergang entsteht
    return np.clip((blurred - 0.5) * (2.5 * px) + 0.5, 0.0, 1.0)


def refine_alpha(raw: np.ndarray, image: np.ndarray | None, p: MaskParams) -> np.ndarray:
    """Wendet alle Masken-Einstellungen in sinnvoller Reihenfolge an."""
    alpha = raw.astype(np.float32, copy=True)
    if p.invert:
        alpha = 1.0 - alpha
    if p.edge_refine and image is not None and p.edge_radius > 0:
        alpha = edge_refine(image, alpha, int(p.edge_radius), float(p.edge_eps))
    alpha = apply_levels(alpha, p.black_point, p.white_point, p.gamma)
    if p.binarize:
        alpha = (alpha >= p.threshold).astype(np.float32)
    if p.smooth_contour > 0:
        alpha = smooth_contour(alpha, int(p.smooth_contour))
    total = alpha.shape[0] * alpha.shape[1]
    if p.keep_largest or p.remove_islands > 0:
        alpha = remove_small_islands(alpha, int(total * p.remove_islands / 100.0), p.keep_largest)
    if p.fill_holes > 0:
        alpha = fill_small_holes(alpha, int(total * p.fill_holes / 100.0))
    alpha = shift_mask(alpha, int(p.shift))
    if p.feather > 0:
        alpha = cv2.GaussianBlur(alpha, (0, 0), float(p.feather))
    return np.clip(alpha, 0.0, 1.0).astype(np.float32)
