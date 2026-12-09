"""max_icon.py – neues Maxvok-Symbol: 3D-Piks (max3d.py) als Porträt auf dunklem Grund mit farbigem Schein.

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


def background():
    ys, xs = np.mgrid[0:S, 0:S].astype(np.float32)
    d = np.sqrt((xs - S * 0.5) ** 2 + (ys - S * 0.46) ** 2) / (S * 0.72)
    t = np.clip(d, 0, 1)
    c0 = np.array([0.075, 0.105, 0.20], np.float32)   # Mitte: tiefes Marineblau
    c1 = np.array([0.008, 0.012, 0.030], np.float32)  # Rand: fast schwarz
    img = c0[None, None, :] * (1 - t[..., None]) ** 1.3 + c1[None, None, :] * (1 - (1 - t[..., None]) ** 1.3)
    img = img + blob(S * 0.86, S * 0.18, S * 0.46, (0.10, 0.80, 1.00), 0.34)   # Cyan oben rechts
    img = img + blob(S * 0.10, S * 0.34, S * 0.46, (0.62, 0.24, 1.00), 0.34)   # Lila links
    img = img + blob(S * 0.50, S * 1.02, S * 0.52, (0.14, 1.00, 0.56), 0.40)   # Grün unten
    return np.clip(img, 0, 1)


def build(ss=2):
    max3d.LOOK["mode"] = "black"
    fig = max3d.render(S, 0.0, 0.0, zoom=1.62, ss=ss, target=(0.0, 0.30, 0.0), cam_y=0.30)
    fig = fig.astype(np.float32) / 255.0
    a = fig[..., 3:4]
    bg = background()
    # Schein hinter der Figur (aus der Silhouette, weich)
    sil = Image.fromarray((a[..., 0] * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(S * 0.035))
    glow = np.asarray(sil, np.float32)[..., None] / 255.0
    bg = np.clip(bg + glow * np.array([0.05, 0.33, 0.52], np.float32) * 0.9, 0, 1)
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
