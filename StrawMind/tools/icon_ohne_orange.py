"""Färbt Orange-/Lachs-Töne im StrawMind-Icon in Hellgelb (und rötliches Pink in Pink) um.
Aufruf: python3 recolor.py <ein.png> <aus.png>"""
import sys
import numpy as np
from PIL import Image

src = Image.open(sys.argv[1])
has_alpha = src.mode == "RGBA"
rgba = np.asarray(src.convert("RGBA")).astype(np.float64) / 255
rgb = rgba[..., :3]
r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
mx = rgb.max(axis=2); mn = rgb.min(axis=2); d = mx - mn
s = np.where(mx > 0, d / np.maximum(mx, 1e-9), 0)
h = np.zeros_like(mx)
nz = d > 1e-9
hr = ((g - b) / np.where(nz, d, 1)) % 6
hg = (b - r) / np.where(nz, d, 1) + 2
hb = (r - g) / np.where(nz, d, 1) + 4
h = np.where(mx == r, hr, np.where(mx == g, hg, hb)) * 60
h = np.where(nz, h, 0)
v = mx

colored = s > 0.06

def smooth(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)

def hsv2rgb(h, s, v):
    c = v * s
    hp = (h % 360) / 60
    x = c * (1 - np.abs(hp % 2 - 1))
    z = np.zeros_like(h)
    conds = [(hp < 1), (hp < 2), (hp < 3), (hp < 4), (hp < 5), (hp <= 6)]
    rs = [c, x, z, z, x, c]; gs = [x, c, c, x, z, z]; bs = [z, z, x, c, c, x]
    R = np.select(conds, rs); G = np.select(conds, gs); B = np.select(conds, bs)
    m = v - c
    return np.stack([R + m, G + m, B + m], axis=-1)

# Gelb-Variante: Hue 55°, je oranger desto blasser
ky = np.clip((50 - h) / 36, 0, 1)
Y = hsv2rgb(np.full_like(h, 55.0), s * (1 - 0.45 * ky), np.minimum(1, v + 0.03 * ky))
# Pink-Variante: Hue 328°
P = hsv2rgb(np.full_like(h, 328.0), s, v)
out = rgb.copy()
gold = colored & (h >= 40) & (h < 60)
wg = smooth(60, 40, h)[..., None]
G = hsv2rgb(h + smooth(60, 40, h) * (55 - h), s * (1 - 0.3 * smooth(60, 40, h)), v)
out = np.where(gold[..., None], G, out)
yel = colored & (h >= 30) & (h < 40)
out = np.where(yel[..., None], Y, out)
band = colored & (h >= 6) & (h < 30)
w = smooth(30, 6, h)[..., None]
out = np.where(band[..., None], (1 - w) * Y + w * P, out)
red = colored & ((h < 6) | (h >= 340))
wr = np.where(h >= 340, smooth(340, 360, h), 1.0)
R = hsv2rgb(np.where(h >= 340, h + wr * (328 - h), 328.0), s, v)
out = np.where(red[..., None], R, out)
orange = gold | yel | band
reddish = red
res = np.concatenate([out, rgba[..., 3:4]], axis=2) if has_alpha else out
img = Image.fromarray((np.clip(res, 0, 1) * 255 + 0.5).astype(np.uint8), "RGBA" if has_alpha else "RGB")
img.save(sys.argv[2])
print("umgefärbt:", int(orange.sum()), "gelb/orange,", int(reddish.sum()), "rötlich")
