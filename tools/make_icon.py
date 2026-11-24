#!/usr/bin/env python3
"""Erzeugt das better/vok App-Icon (1024x1024, ohne Transparenz, ohne Rundung).

Benötigt nur Pillow + numpy, läuft komplett offline.
Aufruf:  python3 tools/make_icon.py [Ausgabeordner]
Standard-Ausgabe: BetterVok/Resources/Assets.xcassets/AppIcon.appiconset/

Look: dunkelgrüner Waldverlauf mit Lichtkegel, dahinter eine halbtransparente
Glasplatte mit Lichtbrechungskante, davor Piks der Igel (nach rechts blickend)
mit weicher Beleuchtung, Rim-Light, Glanzkante und mehrschichtigem Schatten.
Keine Umrisse in Schwarz.
"""
import json
import math
import os
import re
import sys

import numpy as np
from PIL import Image, ImageDraw

S = 1024          # Zielgröße
SS = 4            # Supersampling für Masken

# ----------------------------------------------------------------------------
# Hilfsfunktionen: Unschärfe, Masken, Bezier-Pfade
# ----------------------------------------------------------------------------
_kcache = {}


def blur(a, sigma):
    """Gauß-Unschärfe per FFT (nur numpy). a: (H,W) oder (H,W,C)."""
    if sigma <= 0.01:
        return a
    if a.ndim == 3:
        return np.stack([blur(a[..., c], sigma) for c in range(a.shape[2])], axis=2)
    pad = int(sigma * 3) + 2
    p = np.pad(a, pad, mode="edge")
    h, w = p.shape
    key = (h, w, round(sigma, 3))
    if key not in _kcache:
        fy = np.fft.fftfreq(h)[:, None]
        fx = np.fft.rfftfreq(w)[None, :]
        _kcache[key] = np.exp(-2 * (math.pi ** 2) * (sigma ** 2) * (fx ** 2 + fy ** 2))
    r = np.fft.irfft2(np.fft.rfft2(p) * _kcache[key], s=p.shape)
    return r[pad:-pad, pad:-pad].astype(np.float32)


def flatten_path(d, steps=28):
    """Wandelt SVG-Pfad (nur absolute M L Q C Z) in Liste von Polygonen um."""
    toks = re.findall(r"[MLQCZ]|-?\d+\.?\d*", d)
    polys, cur, i, pos = [], [], 0, (0.0, 0.0)
    cmd = None
    nums = lambda n: [float(toks[i + k]) for k in range(n)]
    while i < len(toks):
        t = toks[i]
        if t in "MLQCZ":
            cmd = t
            i += 1
            if cmd == "Z":
                if cur:
                    polys.append(cur)
                cur = []
                continue
        if cmd == "M":
            x, y = nums(2); i += 2
            if cur:
                polys.append(cur)
            cur = [(x, y)]; pos = (x, y); cmd = "L"
        elif cmd == "L":
            x, y = nums(2); i += 2
            cur.append((x, y)); pos = (x, y)
        elif cmd == "Q":
            x1, y1, x, y = nums(4); i += 4
            for k in range(1, steps + 1):
                u = k / steps
                cur.append(((1 - u) ** 2 * pos[0] + 2 * (1 - u) * u * x1 + u * u * x,
                            (1 - u) ** 2 * pos[1] + 2 * (1 - u) * u * y1 + u * u * y))
            pos = (x, y)
        elif cmd == "C":
            x1, y1, x2, y2, x, y = nums(6); i += 6
            for k in range(1, steps + 1):
                u = k / steps; v = 1 - u
                cur.append((v ** 3 * pos[0] + 3 * v * v * u * x1 + 3 * v * u * u * x2 + u ** 3 * x,
                            v ** 3 * pos[1] + 3 * v * v * u * y1 + 3 * v * u * u * y2 + u ** 3 * y))
            pos = (x, y)
        else:
            i += 1
    if cur:
        polys.append(cur)
    return polys


def poly_mask(polys, tf):
    """Rastert Polygone (mit Transformation tf) zu AA-Maske (S,S) float 0..1."""
    img = Image.new("L", (S * SS, S * SS), 0)
    dr = ImageDraw.Draw(img)
    for pg in polys:
        dr.polygon([tf(x, y, SS) for x, y in pg], fill=255)
    img = img.resize((S, S), Image.BOX)
    return np.asarray(img, dtype=np.float32) / 255.0


def ellipse_poly(cx, cy, rx, ry, rot=0.0, n=120):
    c, s = math.cos(math.radians(rot)), math.sin(math.radians(rot))
    pts = []
    for k in range(n):
        a = 2 * math.pi * k / n
        x, y = rx * math.cos(a), ry * math.sin(a)
        pts.append((cx + x * c - y * s, cy + x * s + y * c))
    return pts


def superellipse_mask(cx, cy, hw, hh, n=5.0):
    """iOS-ähnliches Quadrat (Superellipse)."""
    pts = []
    for k in range(360):
        a = 2 * math.pi * k / 360
        ca, sa = math.cos(a), math.sin(a)
        x = cx + hw * np.sign(ca) * abs(ca) ** (2 / n)
        y = cy + hh * np.sign(sa) * abs(sa) ** (2 / n)
        pts.append((x, y))
    img = Image.new("L", (S * SS, S * SS), 0)
    ImageDraw.Draw(img).polygon([(x * SS, y * SS) for x, y in pts], fill=255)
    img = img.resize((S, S), Image.BOX)
    return np.asarray(img, dtype=np.float32) / 255.0


def over(img, color, alpha):
    a = alpha[..., None]
    return img * (1 - a) + np.asarray(color, dtype=np.float32) * a


def hexc(h):
    h = h.lstrip("#")
    return np.array([int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4)], dtype=np.float32)


def shift(a, dx, dy):
    return np.roll(np.roll(a, int(dy), axis=0), int(dx), axis=1)


def drop_shadow(img, mask, dx, dy, sigma, alpha, color=(0, 0.05, 0.02), clip=None):
    sh = blur(shift(mask, dx, dy), sigma) * alpha
    if clip is not None:
        sh = sh * clip
    return over(img, color, sh)


LIGHT = np.array([-0.42, -0.62, 0.66], dtype=np.float32)
LIGHT /= np.linalg.norm(LIGHT)


def normals(mask, sigma, relief):
    h = blur(mask, sigma)
    gy, gx = np.gradient(h)
    k = relief * sigma
    n = np.stack([-gx * k, -gy * k, np.ones_like(h)], axis=2)
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    return n


def lit(img, mask, color, sigma=10, relief=3.0, ambient=0.5, spec=0.25, shin=36, rim=0.45):
    """Beleuchtet eine Ebene wie ein weiches, aufgeblasenes Relief."""
    n = normals(mask, sigma, relief)
    diff = np.clip((n * LIGHT).sum(axis=2), 0, 1) / LIGHT[2]
    shade = (ambient + (1 - ambient) * diff)[..., None]
    col = color * shade
    hv = LIGHT + np.array([0, 0, 1.0], dtype=np.float32)
    hv /= np.linalg.norm(hv)
    sp = np.clip((n * hv).sum(axis=2), 0, 1) ** shin * spec
    col = col + sp[..., None] * np.array([1.0, 0.98, 0.9], dtype=np.float32)
    # Rim-Light: heller schmaler Streifen an nach oben/links zeigenden Rändern
    edge = np.clip(mask - blur(mask, 3.0), 0, 1)
    facing = np.clip(-(n[..., 0] * LIGHT[0] + n[..., 1] * LIGHT[1]) * -1.0, 0, 1)
    rl = (edge * facing * rim * 2.2)[..., None]
    col = col + rl * np.array([1.0, 0.97, 0.85], dtype=np.float32)
    # weicher Innenschatten unten rechts
    inner = np.clip(mask - blur(shift(mask, -6, -8), 7.0), 0, 1)
    col = col * (1 - 0.35 * inner[..., None])
    return over(img, np.clip(col, 0, 1.4), mask)


# ----------------------------------------------------------------------------
# Szene
# ----------------------------------------------------------------------------
def background():
    yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)
    t = yy / S
    top, bot = hexc("#15603f"), hexc("#06261a")
    img = top[None, None, :] * (1 - t[..., None]) + bot[None, None, :] * t[..., None]
    # seitliche Vignette
    r = np.sqrt(((xx - S / 2) / (S * 0.75)) ** 2 + ((yy - S * 0.45) / (S * 0.8)) ** 2)
    img *= (1 - 0.45 * np.clip(r, 0, 1.2) ** 2)[..., None]
    # Lichtkegel von oben
    cone = Image.new("L", (S, S), 0)
    ImageDraw.Draw(cone).polygon([(430, -80), (600, -80), (1010, 1024), (60, 1024)], fill=255)
    cone = blur(np.asarray(cone, dtype=np.float32) / 255.0, 70)
    fall = np.clip(1.15 - t, 0, 1) ** 1.6
    img += (cone * fall * 0.30)[..., None] * hexc("#a8e66a")[None, None, :]
    # sanfter Glanzpunkt oben
    glow = np.exp(-(((xx - 520) / 330) ** 2 + ((yy - 60) / 230) ** 2))
    img += (glow * 0.22)[..., None] * hexc("#d9ffa8")[None, None, :]
    # Bokeh-Kugeln, damit das Glas etwas zu brechen hat
    for cx, cy, rad, col, a in [(190, 820, 170, "#7bc243", 0.75), (870, 190, 150, "#38b57a", 0.70),
                                (820, 800, 150, "#ffc83a", 0.45), (230, 260, 150, "#c8f59a", 0.55),
                                (560, 470, 200, "#2f9a68", 0.35)]:
        blob = np.exp(-(((xx - cx) ** 2 + (yy - cy) ** 2) / (2 * (rad * 0.55) ** 2)))
        img = over(img, hexc(col), np.clip(blob * a, 0, 1))
    return np.clip(img, 0, 1).astype(np.float32)


def glass_plate(img):
    cx, cy, hw, hh = 512, 522, 398, 398
    m = superellipse_mask(cx, cy, hw, hh, n=5.2)
    # mehrschichtiger Schlagschatten der Platte
    img = drop_shadow(img, m, 0, 46, 46, 0.55, (0.0, 0.04, 0.02))
    img = drop_shadow(img, m, 0, 22, 18, 0.35, (0.0, 0.03, 0.015))
    img = drop_shadow(img, m, 0, 6, 5, 0.30, (0.0, 0.02, 0.01))
    # Milchglas: Hintergrund unscharf + aufgehellt
    back = blur(img, 22)
    yy = np.mgrid[0:S, 0:S][0].astype(np.float32)
    ty = np.clip((yy - (cy - hh)) / (2 * hh), 0, 1)
    tint = hexc("#8fe0a8")[None, None, :]
    glass = back * 1.15 + tint * (0.16 + 0.08 * (1 - ty))[..., None]
    img = img * (1 - m[..., None]) + glass * m[..., None]
    # Füllung: weißer Verlauf (oben stärker)
    img = over(img, (1, 1, 1), m * (0.30 - 0.20 * ty))
    # Lichtbrechung am Rand: Höhenfeld der Platte
    n = normals(m, 26, 5.5)
    edge_dist = blur(m, 1.0)
    inner_band = np.clip(m - blur(shift(m, 0, 0), 30), 0, 1)
    ndl = -(n[..., 0] * LIGHT[0] + n[..., 1] * LIGHT[1])  # >0: Fläche zeigt zum Licht
    bright = np.clip(ndl * 2.4, 0, 1) * np.clip(inner_band * 2.0, 0, 1)
    dark = np.clip(-ndl * 2.0, 0, 1) * np.clip(inner_band * 2.0, 0, 1)
    img = over(img, hexc("#e8fff0"), bright * 0.42)
    img = over(img, hexc("#03180f"), dark * 0.35)
    # Lichtbrechungskante: dünne helle Linie mit Winkelverlauf
    ring = np.clip(m - blur(m, 2.2) * 1.02, 0, 1)
    ring = np.clip(ring * 3.0, 0, 1)
    wgt = np.clip(0.18 + 0.82 * np.clip(ndl * 1.6 + 0.25, 0, 1), 0, 1)
    img = over(img, (1, 1, 1), ring * wgt * 0.85)
    # zweite, innere Kante (Dicke des Glases)
    m2 = superellipse_mask(cx, cy, hw - 11, hh - 11, n=5.2)
    ring2 = np.clip(m2 - blur(m2, 2.0) * 1.02, 0, 1)
    ring2 = np.clip(ring2 * 3.0, 0, 1)
    img = over(img, (1, 1, 1), ring2 * wgt * 0.20)
    # Lichtbrechung unten: warmes Grün sammelt sich an der unteren Innenkante
    low = np.clip(m - blur(shift(m, 0, 40), 26), 0, 1) * np.clip((yy - cy) / hh, 0, 1)
    img = over(img, hexc("#9be35a"), np.clip(low * 0.55, 0, 1))
    # oberer Glanz: großer weicher Bogen
    yy2, xx2 = np.mgrid[0:S, 0:S].astype(np.float32)
    inner_glow = np.exp(-(((xx2 - 330) / 260) ** 2 + ((yy2 - 330) / 200) ** 2))
    img = over(img, (1, 1, 1), m * inner_glow * 0.10)
    arc = np.exp(-(((xx2 - 470) / 360) ** 2 + ((yy2 - (cy - hh + 40)) / 150) ** 2))
    img = over(img, (1, 1, 1), m * arc * 0.20)
    return img, m


# --- Igel ------------------------------------------------------------------
FOOT = "M112 380 L112 391 Q112 406 130 406 L196 406 Q216 406 216 391 L216 380Z"
BODY = ("M372 194 L397 207 C421 211 438 238 458 261 C474 278 490 282 500 289 C508 295 508 308 500 314 "
        "C487 326 452 336 414 334 C388 333 366 334 346 341 C336 345 328 350 326 358 L326 362 L372 362 "
        "Q398 362 398 388 Q398 413 372 413 L292 413 Q272 413 272 394 L272 372 C256 380 230 381 204 377 "
        "C180 374 164 366 150 350 L150 300 L340 210Z")
SPINES = ("M397 207 L384 190 Q346.4 163.2 322 124 L337 186 Q295.9 134.1 238 102 L252 172 "
          "Q209.6 134.4 156 116 L172 188 Q132.8 160.4 86 150 L110 216 Q71.8 204.2 32 208 L74 256 "
          "Q40.8 260.8 12 278 L66 312 Q53.5 336.6 34 356 C58 384 126 386 186 374 C236 364 272 340 292 306 "
          "C286 282 298 252 334 238 C352 226 374 210 397 207Z")
NOSE = "M481 289 C493 285 508 290 508 300 C508 310 497 313 489 309 C480 305 477 293 481 289Z"


def hedgehog(img, plate_mask):
    scale, ox, oy = 1.44, 494, 556

    def tf(x, y, ss=1):
        return ((ox + scale * (x - 260)) * ss, (oy + scale * (y - 257)) * ss)

    foot = poly_mask(flatten_path(FOOT), tf)
    body = poly_mask(flatten_path(BODY), tf)
    spines = poly_mask(flatten_path(SPINES), tf)
    ear = poly_mask([ellipse_poly(316, 266, 30, 35, -14)], tf)
    ear_in = poly_mask([ellipse_poly(318, 268, 14, 19, -14)], tf)
    eye = poly_mask([ellipse_poly(396, 279, 10.5, 14.5)], tf)
    nose = poly_mask(flatten_path(NOSE), tf)
    allm = np.clip(foot + body + spines, 0, 1)

    yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)

    # Schatten des Igels: weit (auf Glas), mittel, eng
    img = drop_shadow(img, allm, 26, 70, 34, 0.55, (0.0, 0.05, 0.02))
    img = drop_shadow(img, allm, 12, 30, 14, 0.40, (0.0, 0.04, 0.02))
    img = drop_shadow(img, allm, 4, 9, 4.5, 0.38, (0.02, 0.02, 0.0))

    # Verläufe für Farbflächen
    def vgrad(c_top, c_bot, y0, y1):
        t = np.clip((yy - y0) / (y1 - y0), 0, 1)[..., None]
        return hexc(c_top)[None, None, :] * (1 - t) + hexc(c_bot)[None, None, :] * t

    tan = vgrad("#f6dba5", "#c99a5c", 440, 790)
    # hinterer Fuß etwas dunkler (liegt hinten)
    img = lit(img, foot, tan * 0.82, sigma=7, relief=3.5, ambient=0.55, spec=0.10)
    # Körper
    img = lit(img, body, tan, sigma=11, relief=3.2, ambient=0.55, spec=0.18, shin=30)
    # Schatten der Stacheln auf dem Körper
    img = drop_shadow(img, spines, 8, 12, 9, 0.50, (0.20, 0.10, 0.0), clip=body)
    # Stacheln: Farbe dunkel zum Ansatz, heller zu den Spitzen
    cxs, cys = tf(262, 305)
    dist = np.sqrt((xx - cxs) ** 2 + (yy - cys) ** 2) / (scale * 250)
    t = np.clip(dist, 0, 1)[..., None]
    sp_col = hexc("#4a3524")[None, None, :] * (1 - t) + hexc("#a47c4a")[None, None, :] * t
    img_sp = lit(img, spines, sp_col, sigma=9, relief=3.6, ambient=0.5, spec=0.22, shin=26, rim=0.55)
    # Strähnen: einzelne Stacheln als feine Linien
    rng = np.random.default_rng(7)
    lay = Image.new("RGBA", (S * 2, S * 2), (0, 0, 0, 0))
    dr = ImageDraw.Draw(lay)
    pts = np.argwhere(spines > 0.99)
    ox_, oy_ = cxs, cys
    for _ in range(260):
        py, px = pts[rng.integers(len(pts))]
        dx, dy = px - ox_, py - oy_
        L = math.hypot(dx, dy) + 1e-6
        dx, dy = dx / L, dy / L
        ln = rng.uniform(40, 95)
        light = rng.random() < 0.55
        col = (255, 226, 160, int(rng.uniform(40, 85))) if light else (40, 24, 12, int(rng.uniform(50, 95)))
        dr.line([(px * 2, py * 2), ((px + dx * ln) * 2, (py + dy * ln) * 2)], fill=col, width=int(rng.uniform(3, 6)))
    lay = lay.resize((S, S), Image.LANCZOS)
    lay = np.asarray(lay, dtype=np.float32) / 255.0
    la = lay[..., 3] * spines
    img_sp = img_sp * (1 - la[..., None]) + lay[..., :3] * la[..., None]
    img = img_sp
    # Gesicht/Ohr: Ohr wirft Schatten auf Stacheln/Körper
    img = drop_shadow(img, ear, 6, 9, 6, 0.40, (0.15, 0.07, 0.0))
    img = lit(img, ear, tan * 1.02, sigma=7, relief=3.8, ambient=0.55, spec=0.15)
    pink = vgrad("#f7c4ae", "#e59a85", 400, 520)
    img = lit(img, ear_in, pink, sigma=5, relief=2.0, ambient=0.7, spec=0.0, rim=0.0)
    # Nase: dunkel glänzend
    img = lit(img, nose, hexc("#4a382a")[None, None, :], sigma=5, relief=4.0, ambient=0.6, spec=0.55, shin=22)
    # Auge: dunkel mit zwei Glanzpunkten
    img = drop_shadow(img, eye, 2, 3, 2, 0.25, (0.2, 0.1, 0.0), clip=body)
    img = lit(img, eye, hexc("#2e2117")[None, None, :], sigma=4, relief=4.5, ambient=0.6, spec=0.5, shin=30)
    hl = poly_mask([ellipse_poly(399.8, 272.6, 3.8, 3.8)], tf)
    img = over(img, (1, 1, 1), blur(hl, 0.6))
    hl2 = poly_mask([ellipse_poly(392.5, 285.5, 2.0, 2.0)], tf)
    img = over(img, (1, 1, 1), blur(hl2, 0.6) * 0.55)
    return img


def finish(img):
    yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)
    # leichte Gesamt-Vignette und Korn gegen Banding
    r = np.sqrt(((xx - S / 2) / (S * 0.72)) ** 2 + ((yy - S / 2) / (S * 0.72)) ** 2)
    img = img * (1 - 0.18 * np.clip(r - 0.55, 0, 1)[..., None])
    rng = np.random.default_rng(3)
    img = img + rng.normal(0, 0.004, size=img.shape).astype(np.float32)
    return np.clip(img, 0, 1)


def render():
    img = background()
    img, plate = glass_plate(img)
    img = hedgehog(img, plate)
    img = finish(img)
    return Image.fromarray((img * 255 + 0.5).astype(np.uint8), "RGB")


def main():
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(
        root, "BetterVok", "Resources", "Assets.xcassets", "AppIcon.appiconset")
    os.makedirs(out, exist_ok=True)
    im = render()
    assert im.mode == "RGB" and im.size == (1024, 1024)
    im.save(os.path.join(out, "icon-1024.png"), "PNG", optimize=True)
    contents = {
        "images": [{"filename": "icon-1024.png", "idiom": "universal", "platform": "ios", "size": "1024x1024"}],
        "info": {"author": "xcode", "version": 1},
    }
    with open(os.path.join(out, "Contents.json"), "w") as f:
        json.dump(contents, f, indent=2)
        f.write("\n")
    print("geschrieben:", os.path.join(out, "icon-1024.png"))


if __name__ == "__main__":
    main()
