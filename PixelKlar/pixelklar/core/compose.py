"""Zusammensetzen des Ergebnisses: Motiv, Hintergrund, Schatten, Kontur, Zuschnitt."""

from __future__ import annotations

from dataclasses import dataclass
from functools import lru_cache

import cv2
import numpy as np
from PIL import Image

from .params import Params

BG_MODES = {
    "transparent": "Transparent",
    "color": "Farbe",
    "gradient": "Farbverlauf",
    "blur": "Original weichgezeichnet",
    "grayscale": "Original schwarz-weiß (Farbakzent)",
    "original": "Original (nur Effekte)",
    "image": "Eigenes Bild",
}

IMAGE_FITS = {
    "cover": "Füllen (zuschneiden)",
    "contain": "Einpassen",
    "stretch": "Strecken",
    "center": "Zentriert (Originalgröße)",
    "tile": "Kacheln",
}

ASPECTS = {
    "free": "Frei (enges Motiv)",
    "original": "Wie Originalbild",
    "1:1": "1:1 Quadrat",
    "4:3": "4:3",
    "3:4": "3:4 Hochformat",
    "3:2": "3:2",
    "2:3": "2:3 Hochformat",
    "16:9": "16:9",
    "9:16": "9:16 Story",
    "4:5": "4:5 Instagram",
}


@dataclass
class BackgroundParams(Params):
    mode: str = "transparent"
    color: tuple = (255, 255, 255)
    color2: tuple = (60, 110, 220)
    gradient_type: str = "linear"   # linear | radial
    gradient_angle: int = 90
    blur_radius: int = 25
    bg_brightness: int = 0          # -100..100
    bg_saturation: int = 100        # 0..200 %
    image_path: str = ""
    image_fit: str = "cover"
    # Motiv
    fg_brightness: int = 0          # -100..100
    fg_contrast: int = 0            # -100..100
    fg_saturation: int = 0          # -100..100
    decontaminate: bool = True      # Farbsäume an halbtransparenten Kanten entfernen
    decontam_radius: int = 0        # 0 = automatisch
    # Schatten
    shadow: bool = False
    shadow_type: str = "drop"       # drop | floor
    shadow_color: tuple = (0, 0, 0)
    shadow_opacity: int = 50        # %
    shadow_blur: int = 18           # px
    shadow_x: int = 12              # px (bei Bodenschatten: Neigung)
    shadow_y: int = 12              # px
    shadow_squash: int = 20         # % Höhe des Bodenschattens
    # Kontur (Sticker-Effekt)
    outline: bool = False
    outline_width: int = 12
    outline_color: tuple = (255, 255, 255)
    outline_opacity: int = 100      # %
    outline_soft: int = 1           # px Kantenglättung


@dataclass
class CropParams(Params):
    enabled: bool = False
    aspect: str = "free"
    padding: float = 5.0            # % der Motivgröße
    padding_px: int = 0             # zusätzlich in Pixeln
    alpha_threshold: int = 12       # 0..255 – ab welcher Deckkraft zählt ein Pixel zum Motiv
    align_bottom: bool = False      # Motiv unten ausrichten (z. B. für Produktfotos)


# --------------------------------------------------------------------------- Helfer
#
# Alle Bildebenen sind uint8 (HxWx3), Deckkraftwerte float32 (HxW, 0..1). Teure Operationen
# laufen über OpenCV (mehrkernig, SIMD), glatte Felder werden in reduzierter Auflösung
# berechnet, damit auch 20+ Megapixel-Fotos interaktiv bleiben.

def _f(img: np.ndarray) -> np.ndarray:
    return img.astype(np.float32) * (1.0 / 255.0)


def _u8(img: np.ndarray) -> np.ndarray:
    return np.clip(img * 255.0 + 0.5, 0, 255).astype(np.uint8)


def _solid(h: int, w: int, color) -> np.ndarray:
    out = np.empty((h, w, 3), np.uint8)
    out[:] = np.asarray(color[:3], np.uint8)
    return out


def _small_size(h: int, w: int, max_side: int) -> tuple[int, int, float]:
    s = max(1.0, max(h, w) / max_side)
    return max(1, int(round(w / s))), max(1, int(round(h / s))), s


def adjust_colors(rgb: np.ndarray, brightness: int, contrast: int, saturation: int) -> np.ndarray:
    """Helligkeit/Kontrast/Sättigung (-100..100) für uint8-RGB, über LUT und Gewichtung."""
    out = rgb
    if saturation:
        gray = cv2.cvtColor(cv2.cvtColor(out, cv2.COLOR_RGB2GRAY), cv2.COLOR_GRAY2RGB)
        f = 1.0 + saturation / 100.0
        out = cv2.addWeighted(out, f, gray, 1.0 - f, 0.0)
    if contrast or brightness:
        f = (1.0 + contrast / 100.0) if contrast >= 0 else 1.0 / (1.0 - contrast / 100.0)
        x = np.arange(256, dtype=np.float32) / 255.0
        lut = np.clip(((x - 0.5) * f + 0.5 + brightness / 200.0) * 255.0 + 0.5, 0, 255).astype(np.uint8)
        out = cv2.LUT(out, lut)
    return out


def _blur(img: np.ndarray, sigma: float) -> np.ndarray:
    """Gaußscher Weichzeichner, für große Radien über verkleinerte Zwischenstufe."""
    if sigma <= 0:
        return img
    h, w = img.shape[:2]
    factor = max(1.0, sigma / 8.0)
    if factor > 1.5:
        sw, sh = max(1, int(w / factor)), max(1, int(h / factor))
        small = cv2.resize(img, (sw, sh), interpolation=cv2.INTER_AREA)
        small = cv2.GaussianBlur(small, (0, 0), sigma / factor)
        return cv2.resize(small, (w, h), interpolation=cv2.INTER_LINEAR)
    return cv2.GaussianBlur(img, (0, 0), sigma)


def _sample(img: np.ndarray, xs: np.ndarray, ys: np.ndarray) -> np.ndarray:
    from .refine import sample_at

    return sample_at(img, xs, ys)


def estimate_foreground(image: np.ndarray, alpha: np.ndarray, radius: int = 0,
                        max_side: int = 1280) -> np.ndarray:
    """Blur-Fusion-Vordergrundschätzung (Forte & Pitié 2021), uint8 rein und raus.

    Entfernt die Hintergrundfarbe aus halbtransparenten Kantenpixeln (z. B. Haare vor
    grüner Wand). Die geglätteten Farbfelder werden verkleinert berechnet; die eigentliche
    Korrektur nur für halbtransparente Pixel in voller Auflösung.
    """
    h, w = alpha.shape
    soft = (alpha > 0.004) & (alpha < 0.996)
    idx = np.flatnonzero(soft)
    if idx.size == 0:
        return image
    if radius <= 0:
        radius = int(np.clip(max(h, w) / 12, 15, 301))
    sw, sh, s = _small_size(h, w, max_side)
    I = cv2.resize(image, (sw, sh), interpolation=cv2.INTER_AREA).astype(np.float32) / 255.0 \
        if s > 1 else image.astype(np.float32) / 255.0
    A = cv2.resize(alpha, (sw, sh), interpolation=cv2.INTER_AREA) if s > 1 else alpha
    a3 = A[..., None]

    def blur(x, r):
        r = max(1, int(round(r / s)))
        return cv2.blur(x, (r, r))

    def step(F, B, r):
        ba = blur(A, r)[..., None]
        bF = blur(F * a3, r) / (ba + 1e-5)
        bB = blur(B * (1 - a3), r) / ((1 - ba) + 1e-5)
        F = np.clip(bF + a3 * (I - a3 * bF - (1 - a3) * bB), 0.0, 1.0)
        return F, bF, bB

    F1, _, bB1 = step(I, I, radius)
    _, bF, bB = step(F1, bB1, max(3, radius // 15))

    ys, xs = np.divmod(idx, w)
    fx = (xs + 0.5) / s - 0.5
    fy = (ys + 0.5) / s - 0.5
    bF_k = _sample(bF, fx, fy)
    bB_k = _sample(bB, fx, fy)
    a_k = alpha.ravel()[idx][:, None]
    I_k = image.reshape(-1, 3)[idx].astype(np.float32) / 255.0
    F_k = np.clip(bF_k + a_k * (I_k - a_k * bF_k - (1 - a_k) * bB_k), 0.0, 1.0)
    out = image.copy()
    out.reshape(-1, 3)[idx] = (F_k * 255.0 + 0.5).astype(np.uint8)
    return out


def _gradient(h: int, w: int, c1, c2, kind: str, angle: int) -> np.ndarray:
    sw, sh, _s = _small_size(h, w, 512)
    a = np.asarray(c1[:3], np.float32)
    b = np.asarray(c2[:3], np.float32)
    yy, xx = np.mgrid[0:sh, 0:sw].astype(np.float32)
    xx *= w / sw
    yy *= h / sh
    if kind == "radial":
        cx, cy = (w - 1) / 2, (h - 1) / 2
        d = np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2)
        t = d / max(float(np.hypot(cx, cy)), 1.0)
    else:
        rad = np.deg2rad(angle)
        proj = xx * np.cos(rad) + yy * np.sin(rad)
        t = (proj - proj.min()) / max(float(proj.max() - proj.min()), 1.0)
    small = np.clip(a + (b - a) * np.clip(t, 0, 1)[..., None] + 0.5, 0, 255).astype(np.uint8)
    return cv2.resize(small, (w, h), interpolation=cv2.INTER_LINEAR)


@lru_cache(maxsize=4)
def _load_bg_image(path: str, w: int, h: int, fit: str) -> np.ndarray:
    with Image.open(path) as im:
        im = im.convert("RGB")
        iw, ih = im.size
        canvas = Image.new("RGB", (w, h), (0, 0, 0))
        if fit == "stretch":
            canvas = im.resize((w, h), Image.Resampling.LANCZOS)
        elif fit == "tile":
            for y in range(0, h, ih):
                for x in range(0, w, iw):
                    canvas.paste(im, (x, y))
        elif fit == "center":
            canvas.paste(im, ((w - iw) // 2, (h - ih) // 2))
        else:
            s = max(w / iw, h / ih) if fit == "cover" else min(w / iw, h / ih)
            nw, nh = max(1, round(iw * s)), max(1, round(ih * s))
            im = im.resize((nw, nh), Image.Resampling.LANCZOS)
            if fit == "contain":
                # Ränder mit unscharfer Version des Bildes füllen
                bg = np.asarray(im.resize((w, h), Image.Resampling.BILINEAR))
                canvas = Image.fromarray(_blur(bg, 30))
            canvas.paste(im, ((w - nw) // 2, (h - nh) // 2))
        out = np.asarray(canvas).copy()
        out.setflags(write=False)
        return out


def make_background(image: np.ndarray, alpha: np.ndarray, p: BackgroundParams) -> np.ndarray | None:
    """Erzeugt die Hintergrundebene (uint8 RGB) oder None für Transparenz."""
    h, w = alpha.shape
    mode = p.mode
    if mode == "transparent":
        return None
    if mode == "color":
        return _solid(h, w, p.color)
    if mode == "gradient":
        bg = _gradient(h, w, p.color, p.color2, p.gradient_type, p.gradient_angle)
    elif mode == "image":
        bg = None
        if p.image_path:
            try:
                bg = _load_bg_image(p.image_path, w, h, p.image_fit).copy()
            except (OSError, ValueError):
                bg = None
        if bg is None:
            bg = _solid(h, w, (128, 128, 128))
    elif mode == "blur":
        # Normalisierte Faltung in reduzierter Auflösung: das Motiv fließt nicht in die Unschärfe ein
        sigma = max(0.5, float(p.blur_radius))
        f = max(1.0, sigma / 6.0)
        sw, sh = max(1, int(w / f)), max(1, int(h / f))
        small = cv2.resize(image, (sw, sh), interpolation=cv2.INTER_AREA).astype(np.float32)
        inv = 1.0 - cv2.resize(alpha, (sw, sh), interpolation=cv2.INTER_AREA)
        num = cv2.GaussianBlur(small * inv[..., None], (0, 0), sigma / f)
        den = cv2.GaussianBlur(inv, (0, 0), sigma / f)[..., None]
        plain = cv2.GaussianBlur(small, (0, 0), sigma / f)
        res = np.where(den > 1e-2, num / np.maximum(den, 1e-2), plain)
        bg = cv2.resize(np.clip(res + 0.5, 0, 255).astype(np.uint8), (w, h), interpolation=cv2.INTER_LINEAR)
    elif mode == "grayscale":
        bg = cv2.cvtColor(cv2.cvtColor(image, cv2.COLOR_RGB2GRAY), cv2.COLOR_GRAY2RGB)
    else:  # original
        bg = image
    if mode in ("blur", "grayscale", "original", "image") and (p.bg_brightness or p.bg_saturation != 100):
        bg = adjust_colors(bg, p.bg_brightness, 0, p.bg_saturation - 100)
    return bg


def _over(top_rgb: np.ndarray, top_a: np.ndarray, bot_rgb: np.ndarray, bot_a: np.ndarray):
    """Porter-Duff „over“ (nicht vormultipliziert). RGB uint8, Alpha float32 HxW."""
    top_a = np.ascontiguousarray(top_a, dtype=np.float32)
    bot_a = np.ascontiguousarray(bot_a, dtype=np.float32)
    inv = np.subtract(1.0, top_a, dtype=np.float32)
    out_a = cv2.add(top_a, cv2.multiply(bot_a, inv))
    # Gewicht des oberen Layers; bei out_a == 0 ist auch top_a == 0 → Gewicht 0
    w1 = cv2.divide(top_a, cv2.max(out_a, 1e-6))
    w2 = np.subtract(1.0, w1, dtype=np.float32)
    rgb = cv2.blendLinear(np.ascontiguousarray(top_rgb), np.ascontiguousarray(bot_rgb), w1, w2)
    return rgb, out_a


def _shadow_layer(silhouette: np.ndarray, p: BackgroundParams) -> np.ndarray:
    h, w = silhouette.shape
    if p.shadow_type == "floor":
        ys = np.flatnonzero(silhouette.max(axis=1) > 0.5)
        if len(ys) == 0:
            return np.zeros_like(silhouette)
        bottom = float(ys[-1])
        squash = max(0.02, p.shadow_squash / 100.0)
        # y' = bottom + (y - bottom) * squash ; Neigung über shadow_x
        shear = p.shadow_x / 100.0
        m = np.float32([[1, shear, -shear * bottom], [0, squash, bottom * (1 - squash) + p.shadow_y]])
    else:
        m = np.float32([[1, 0, p.shadow_x], [0, 1, p.shadow_y]])
    sh = cv2.warpAffine(silhouette, m, (w, h), flags=cv2.INTER_LINEAR, borderValue=0)
    if p.shadow_blur > 0:
        sh = _blur(sh, p.shadow_blur / 2.0)
    return np.clip(sh * (p.shadow_opacity / 100.0), 0.0, 1.0)


def outline_alpha(alpha: np.ndarray, width: int, soft: int) -> np.ndarray:
    """Konturfläche um das Motiv (Distanztransformation – Laufzeit unabhängig von der Breite)."""
    outside = (alpha <= 0.5).astype(np.uint8)
    dist = cv2.distanceTransform(outside, cv2.DIST_L2, cv2.DIST_MASK_PRECISE)
    ol = np.clip(width + 0.5 - dist, 0.0, 1.0)
    if soft > 0:
        ol = cv2.GaussianBlur(ol, (0, 0), float(soft))
    return np.maximum(ol, alpha)


def render_under(image: np.ndarray, alpha: np.ndarray, p: BackgroundParams):
    """Alles unterhalb des Motivs: Hintergrund, Schatten, Kontur.

    Rückgabe: (rgb uint8 HxWx3, alpha uint8 HxW)
    """
    h, w = alpha.shape
    bg = make_background(image, alpha, p)
    if bg is None:
        rgb = np.zeros((h, w, 3), np.uint8)
        a = np.zeros((h, w), np.float32)
    else:
        rgb, a = bg, np.ones((h, w), np.float32)

    silhouette = alpha
    outline_a = None
    if p.outline and p.outline_width > 0:
        outline_a = outline_alpha(alpha, int(p.outline_width), int(p.outline_soft))
        silhouette = outline_a

    if p.shadow and p.shadow_opacity > 0:
        sh = _shadow_layer(silhouette, p)
        rgb, a = _over(_solid(h, w, p.shadow_color), sh, rgb, a)

    if outline_a is not None:
        rgb, a = _over(_solid(h, w, p.outline_color), outline_a * (p.outline_opacity / 100.0), rgb, a)

    if rgb is image:
        rgb = image.copy()
    return rgb, _u8(a)


def render_foreground(image: np.ndarray, alpha: np.ndarray, p: BackgroundParams) -> np.ndarray:
    """Motivfarben (uint8): Entfernung von Farbsäumen und Farbkorrektur."""
    fg = image
    if p.decontaminate:
        fg = estimate_foreground(fg, alpha, p.decontam_radius)
    if p.fg_brightness or p.fg_contrast or p.fg_saturation:
        fg = adjust_colors(fg, p.fg_brightness, p.fg_contrast, p.fg_saturation)
    return fg


def composite(fg: np.ndarray, alpha: np.ndarray, under_rgb: np.ndarray, under_a: np.ndarray) -> np.ndarray:
    """Motiv über die Unterebene legen. fg/under uint8, alpha float32 0..1 → RGBA uint8."""
    h, w = alpha.shape
    out = np.empty((h, w, 4), np.uint8)
    ua_max = int(under_a.max()) if under_a.size else 0
    ua_min = int(under_a.min()) if under_a.size else 0
    if ua_max == 0:
        out[..., :3] = fg
        out[..., 3] = _u8(alpha)
    elif ua_min == 255:
        a = np.ascontiguousarray(alpha, dtype=np.float32)
        out[..., :3] = cv2.blendLinear(np.ascontiguousarray(fg), np.ascontiguousarray(under_rgb), a,
                                       np.subtract(1.0, a, dtype=np.float32))
        out[..., 3] = 255
    else:
        rgb, oa = _over(fg, alpha, under_rgb, under_a.astype(np.float32) * (1.0 / 255.0))
        out[..., :3] = rgb
        out[..., 3] = _u8(oa)
    return out


def compose(image: np.ndarray, alpha: np.ndarray, p: BackgroundParams) -> np.ndarray:
    """Komplettes Ergebnis in einem Schritt (für Export/Stapelverarbeitung)."""
    under_rgb, under_a = render_under(image, alpha, p)
    fg = render_foreground(image, alpha, p)
    return composite(fg, alpha, under_rgb, under_a)


# --------------------------------------------------------------------------- Zuschnitt

def subject_bbox(alpha_u8: np.ndarray, threshold: int = 12):
    ys, xs = np.nonzero(alpha_u8 > threshold)
    if len(xs) == 0:
        return None
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


def crop_rect(alpha_u8: np.ndarray, p: CropParams, image_size: tuple[int, int]):
    """Berechnet den Zuschnitt (x0, y0, x1, y1) – darf über das Bild hinausragen."""
    w, h = image_size
    box = subject_bbox(alpha_u8, p.alpha_threshold)
    if box is None:
        return 0, 0, w, h
    x0, y0, x1, y1 = box
    bw, bh = x1 - x0, y1 - y0
    pad = max(bw, bh) * p.padding / 100.0 + p.padding_px
    x0, y0, x1, y1 = x0 - pad, y0 - pad, x1 + pad, y1 + pad
    if p.aspect != "free":
        if p.aspect == "original":
            ratio = w / h
        else:
            a, b = p.aspect.split(":")
            ratio = float(a) / float(b)
        cw, ch = x1 - x0, y1 - y0
        if cw / ch < ratio:
            nw = ch * ratio
            x0 -= (nw - cw) / 2
            x1 = x0 + nw
        else:
            nh = cw / ratio
            if p.align_bottom:
                y0 = y1 - nh
            else:
                y0 -= (nh - ch) / 2
                y1 = y0 + nh
    return int(round(x0)), int(round(y0)), int(round(x1)), int(round(y1))


def apply_crop(rgba: np.ndarray, rect) -> np.ndarray:
    h, w = rgba.shape[:2]
    x0, y0, x1, y1 = rect
    x1, y1 = max(x1, x0 + 1), max(y1, y0 + 1)
    pl, pt, pr, pb = max(0, -x0), max(0, -y0), max(0, x1 - w), max(0, y1 - h)
    out = rgba[max(0, y0):min(h, y1), max(0, x0):min(w, x1)]
    if pl or pt or pr or pb:
        opaque = rgba[..., 3].min() == 255
        out = cv2.copyMakeBorder(np.ascontiguousarray(out), pt, pb, pl, pr,
                                 cv2.BORDER_REPLICATE if opaque else cv2.BORDER_CONSTANT,
                                 value=(0, 0, 0, 0))
    return np.ascontiguousarray(out)


def resize_output(rgba: np.ndarray, mode: str, value: int) -> np.ndarray:
    """mode: none | long | width | height | scale (Prozent)."""
    if mode == "none" or value <= 0:
        return rgba
    h, w = rgba.shape[:2]
    if mode == "long":
        s = value / max(w, h)
    elif mode == "width":
        s = value / w
    elif mode == "height":
        s = value / h
    else:
        s = value / 100.0
    if abs(s - 1.0) < 1e-6:
        return rgba
    nw, nh = max(1, round(w * s)), max(1, round(h * s))
    # Vormultipliziert skalieren, damit an transparenten Kanten keine dunklen Säume entstehen
    a = rgba[..., 3:4].astype(np.float32) / 255.0
    pre = np.concatenate([rgba[..., :3].astype(np.float32) * a, a * 255.0], axis=2)
    interp = cv2.INTER_AREA if s < 1 else cv2.INTER_LANCZOS4
    pre = cv2.resize(pre, (nw, nh), interpolation=interp)
    na = np.clip(pre[..., 3:4], 0, 255) / 255.0
    rgb = np.where(na > 1e-4, pre[..., :3] / np.maximum(na, 1e-4), 0)
    out = np.concatenate([rgb, na * 255.0], axis=2)
    return np.clip(out + 0.5, 0, 255).astype(np.uint8)
