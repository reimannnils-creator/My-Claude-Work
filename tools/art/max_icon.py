"""max_icon.py – Maxvok-Symbol: 3D-Piks (max3d.py, eine Figur aus einem Mesh) auf Schwarz, sehr starker Glow nur unten.

Schreibt:  BetterVok/Resources/Assets.xcassets/IconMax.appiconset/icon-1024.png
           BetterVok/Resources/Assets.xcassets/IconPreviews/prev-max.imageset/prev-max.png (384 px)
Aufruf:    python3 max_icon.py [--ss 2] [--preview /pfad/vorschau.png]
"""
import argparse
import json
import os
import numpy as np
from PIL import Image, ImageFilter
import max3d

HERE = os.path.dirname(os.path.abspath(__file__))
CAT = os.path.normpath(os.path.join(HERE, "..", "..", "BetterVok", "Resources", "Assets.xcassets"))
S = 1024


def blob(cx, cy, r, color, strength):
    ys, xs = np.mgrid[0:S, 0:S].astype(np.float32)
    d = np.sqrt((xs - cx) ** 2 + (ys - cy) ** 2) / r
    a = np.exp(-d * d * 2.2) * strength
    return a[..., None] * np.array(color, np.float32)[None, None, :]


def ellipse_glow(cx, cy, rx, ry, color, strength, power=1.6):
    """Flacher Lichtfleck (breiter als hoch), weich auslaufend."""
    ys, xs = np.mgrid[0:S, 0:S].astype(np.float32)
    d = np.sqrt(((xs - cx) / rx) ** 2 + ((ys - cy) / ry) ** 2)
    a = np.exp(-(d ** power) * 2.0) * strength
    return a[..., None] * np.array(color, np.float32)[None, None, :]


def background():
    """Schwarz, Glow nur unten und dafür sehr stark: Cyan breit, Lila links, Grün rechts, weißer Kern am Boden."""
    img = np.zeros((S, S, 3), np.float32) + np.array([0.012, 0.014, 0.026], np.float32)
    img = img + ellipse_glow(S * 0.50, S * 1.00, S * 0.95, S * 0.46, (0.10, 0.82, 1.00), 1.05)
    img = img + ellipse_glow(S * 0.08, S * 0.98, S * 0.55, S * 0.34, (0.60, 0.22, 1.00), 0.95)
    img = img + ellipse_glow(S * 0.94, S * 0.98, S * 0.52, S * 0.32, (0.30, 1.00, 0.45), 0.85)
    img = img + ellipse_glow(S * 0.50, S * 1.04, S * 0.46, S * 0.15, (1.0, 1.0, 1.0), 0.80)
    return np.clip(img, 0, 1)


def build(ss=2):
    max3d.LOOK["mode"] = "black"
    fig = max3d.render(S, 0.0, 0.0, zoom=1.0, ss=ss, target=(0.0, -0.03, 0.0), cam_y=0.25)
    fig = fig.astype(np.float32) / 255.0
    a = fig[..., 3:4]
    bg = background()
    out = bg * (1 - a) + fig[..., :3] * a
    # leichte Vignette
    ys, xs = np.mgrid[0:S, 0:S].astype(np.float32)
    v = 1 - 0.28 * np.clip((np.sqrt((xs - S / 2) ** 2 + (ys - S / 2) ** 2) / (S * 0.72)) ** 2.4, 0, 1)
    out = out * v[..., None]
    return Image.fromarray((np.clip(out, 0, 1) * 255 + 0.5).astype(np.uint8), "RGB")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--ss", type=int, default=2)
    ap.add_argument("--preview", default="")
    ap.add_argument("--no-write", action="store_true")
    ap.add_argument("--from-png", default="", help="fertiges 1024-px-Bild (aus --preview) statt neu zu rendern")
    a = ap.parse_args()
    im = Image.open(a.from_png).convert("RGB") if a.from_png else build(a.ss)
    if a.preview:
        im.save(a.preview)
    if a.no_write:
        return
    folder = os.path.join(CAT, "IconMax.appiconset")
    os.makedirs(folder, exist_ok=True)
    im.save(os.path.join(folder, "icon-1024.png"), "PNG", optimize=True)
    prev = os.path.join(CAT, "IconPreviews", "prev-max.imageset")
    os.makedirs(prev, exist_ok=True)
    im.resize((384, 384), Image.LANCZOS).save(os.path.join(prev, "prev-max.png"), "PNG", optimize=True)
    print("Max-Symbol geschrieben")


if __name__ == "__main__":
    main()
