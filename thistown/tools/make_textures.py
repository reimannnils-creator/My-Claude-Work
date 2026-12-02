#!/usr/bin/env python3
"""Turn raw generated images (assets/raw/<name>.jpg|png) into seamless game textures
(engine/assets/tex/<name>.jpg) + engine/assets/manifest.js.

  python3 tools/make_textures.py            # all raw images
  python3 tools/make_textures.py brick wood # only these

Per-texture options live in CONFIG. `neutral` textures are desaturated and normalised so that the engine can tint them
with a material colour (walls, hair, fabric, floors ...). Tiles are made seamless with an overlap cross-fade.
"""
import json
import os
import sys

import numpy as np
from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
RAW = os.path.join(ROOT, 'assets', 'raw')
OUT = os.path.join(ROOT, 'engine', 'assets', 'tex')

# size: output px; band: seam blend width (fraction); neutral: grayscale tintable (target mean 0..1); contrast: >1 boosts
CONFIG = {
    'default': dict(size=1024, band=0.07, neutral=None, contrast=1.0),
    'plaster': dict(size=1024, band=0.10, neutral=0.86),
    'carpet': dict(size=512, band=0.10, neutral=0.82),
    'wallpaper': dict(size=1024, band=0.08, neutral=0.88),
    'metal': dict(size=512, band=0.10, neutral=0.8),
    'wood_neutral': dict(size=1024, band=0.06, neutral=0.78),
    'door_wood': dict(size=1024, band=0.06, neutral=0.78),
    'fabric': dict(size=512, band=0.10, neutral=0.88),
    'denim': dict(size=512, band=0.10, neutral=0.75),
    'hair': dict(size=512, band=0.08, neutral=0.82, contrast=1.15),
    'concrete_wall': dict(size=1024, band=0.10, neutral=0.8),
    'cardboard': dict(size=512, band=0.10, neutral=None),
    'roof': dict(size=1024, band=0.07, neutral=0.82, contrast=1.1),
    'knit': dict(size=512, band=0.10, neutral=0.85),
    'jersey': dict(size=512, band=0.10, neutral=0.88),
    'fleece': dict(size=512, band=0.10, neutral=0.8),
    'plaid': dict(size=512, band=0.10, neutral=None),
    'leather': dict(size=512, band=0.10, neutral=0.7, contrast=1.15),
    'knit_chunky': dict(size=512, band=0.10, neutral=0.86),
    'hair_wavy': dict(size=512, band=0.08, neutral=0.8, contrast=1.15),
    'hair_curly': dict(size=512, band=0.08, neutral=0.78, contrast=1.2),
    'hair_silk': dict(size=512, band=0.08, neutral=0.78, contrast=1.15),
    'door_front': dict(size=1024, noseam=True, neutral=0.85),
    'storefront': dict(size=1024, noseam=True),
}


def smooth(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


def seamless(a, band):
    """Overlap cross-fade so that left/right and top/bottom edges meet continuously (output is slightly smaller)."""
    a = a.astype(np.float32)
    h, w = a.shape[:2]
    b = max(4, int(w * band))
    t = smooth(np.arange(b) / b)[None, :, None]
    # horizontal: blend the first b columns with the last b columns
    left = a[:, :b] * t + a[:, w - b:] * (1 - t)
    a = np.concatenate([left, a[:, b:w - b]], axis=1)
    h2 = a.shape[0]
    bv = max(4, int(h2 * band))
    tv = smooth(np.arange(bv) / bv)[:, None, None]
    top = a[:bv] * tv + a[h2 - bv:] * (1 - tv)
    a = np.concatenate([top, a[bv:h2 - bv]], axis=0)
    return a


def neutralise(a, target_mean, contrast=1.0):
    g = a.mean(axis=2, keepdims=True)
    lo, hi = np.percentile(g, 1), np.percentile(g, 99)
    g = np.clip((g - lo) / max(1e-3, hi - lo), 0, 1)
    g = (g - 0.5) * contrast + 0.5
    g = g * 0.55 + 0.45  # keep it bright so tinting stays vivid
    g = g * (target_mean / max(1e-3, g.mean()))
    return np.repeat(np.clip(g, 0, 1), 3, axis=2) * 255.0


def process(name):
    src = None
    for ext in ('jpg', 'jpeg', 'png', 'webp'):
        p = os.path.join(RAW, name + '.' + ext)
        if os.path.exists(p):
            src = p
            break
    if not src:
        print('missing raw image for', name)
        return None
    cfg = dict(CONFIG['default'])
    cfg.update(CONFIG.get(name, {}))
    im = Image.open(src).convert('RGB')
    s = min(im.size)
    im = im.crop(((im.width - s) // 2, (im.height - s) // 2, (im.width - s) // 2 + s, (im.height - s) // 2 + s))
    a = np.asarray(im, dtype=np.float32)
    if cfg['neutral']:
        a = neutralise(a, cfg['neutral'], cfg['contrast'])
    elif cfg['contrast'] != 1.0:
        a = np.clip((a - 128) * cfg['contrast'] + 128, 0, 255)
    if not cfg.get('noseam'):
        a = seamless(a, cfg['band'])
    out = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).resize((cfg['size'], cfg['size']), Image.LANCZOS)
    os.makedirs(OUT, exist_ok=True)
    dst = os.path.join(OUT, name + '.jpg')
    out.save(dst, quality=90)
    print('wrote', dst, out.size, 'neutral' if cfg['neutral'] else '')
    return name


FACADE_VARIANTS = {'blue': (150, 178, 215), 'pink': (232, 184, 200), 'green': (184, 212, 176), 'gray': (190, 194, 202), 'peach': (236, 190, 160), 'white': (240, 238, 232)}


def make_facade_variants():
    src = os.path.join(OUT, 'facade.jpg')
    if not os.path.exists(src):
        return
    a = np.asarray(Image.open(src).convert('RGB'), dtype=np.float32)
    mx, mn = a.max(axis=2), a.min(axis=2)
    sat = (mx - mn) / np.maximum(mx, 1)
    warm = (a[..., 0] > a[..., 2] + 10) & (a[..., 0] >= a[..., 1] - 3)   # beige wall: R >= G > B
    m = smooth((sat - 0.10) / 0.12) * warm
    lum = a.mean(axis=2, keepdims=True)
    for name, rgb in FACADE_VARIANTS.items():
        tgt = np.array(rgb, dtype=np.float32)[None, None, :] / 255.0
        col = lum * (tgt / max(0.2, tgt.mean())) * 1.0
        out = a * (1 - m[..., None]) + np.clip(col, 0, 255) * m[..., None]
        Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)).save(os.path.join(OUT, 'facade_%s.jpg' % name), quality=90)
        print('wrote facade_%s' % name)


def main():
    names = sys.argv[1:] or sorted({os.path.splitext(f)[0] for f in os.listdir(RAW) if f.lower().endswith(('.jpg', '.jpeg', '.png', '.webp'))})
    for n in names:
        process(n)
    make_facade_variants()
    have = sorted(f[:-4] for f in os.listdir(OUT) if f.endswith('.jpg'))
    with open(os.path.join(ROOT, 'engine', 'assets', 'manifest.js'), 'w') as f:
        f.write('/* generated by tools/make_textures.py */\nwindow.TT = window.TT || {};\nTT.ASSET_LIST = %s;\n' % json.dumps(have))
    print('manifest:', have)


if __name__ == '__main__':
    main()
