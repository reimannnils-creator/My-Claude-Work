"""Remove a plain colour-key background (green or magenta) from a generated photo: flood fill from the border over pixels close to the
corner colour, soft edge, despill, tight crop.   usage: python3 cutout.py raw/name.png cut/name.png"""
import sys
import numpy as np
from PIL import Image, ImageFilter
from collections import deque

src, dst = sys.argv[1], sys.argv[2]
im = Image.open(src).convert("RGB"); a = np.asarray(im).astype(np.float32); h, w, _ = a.shape
corners = np.array([a[0, 0], a[0, w - 1], a[h - 1, 0], a[h - 1, w - 1]]); key = np.median(corners, axis=0)
dist = np.sqrt(((a - key) ** 2).sum(axis=2))
cand = dist < 95                                      # pixels close to the key colour
bg = np.zeros((h, w), bool); q = deque()
for x in range(w):
    for y in (0, h - 1):
        if cand[y, x] and not bg[y, x]: bg[y, x] = True; q.append((y, x))
for y in range(h):
    for x in (0, w - 1):
        if cand[y, x] and not bg[y, x]: bg[y, x] = True; q.append((y, x))
while q:
    y, x = q.popleft()
    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        ny, nx = y + dy, x + dx
        if 0 <= ny < h and 0 <= nx < w and cand[ny, nx] and not bg[ny, nx]: bg[ny, nx] = True; q.append((ny, nx))
alpha = Image.fromarray(np.where(bg, 0, 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(1.3))
al = np.asarray(alpha).astype(np.float32) / 255
# despill: near the edge, pull the key channel(s) down towards the other channels
rgb = a.copy(); edge = (al > 0) & (al < 1)
ker = np.asarray(Image.fromarray((al > 0.99).astype(np.uint8) * 255).filter(ImageFilter.MinFilter(9))).astype(np.float32) / 255
near = (al > 0) & (ker < 1)
if key[1] > key[0] and key[1] > key[2]:               # green key
    rgb[..., 1] = np.where(near, np.minimum(rgb[..., 1], np.maximum(rgb[..., 0], rgb[..., 2])), rgb[..., 1])
else:                                                  # magenta key
    m = np.maximum(rgb[..., 1], np.minimum(rgb[..., 0], rgb[..., 2]) * .6)
    rgb[..., 0] = np.where(near, np.minimum(rgb[..., 0], np.maximum(m, rgb[..., 1])), rgb[..., 0])
    rgb[..., 2] = np.where(near, np.minimum(rgb[..., 2], np.maximum(m, rgb[..., 1])), rgb[..., 2])
out = np.dstack([np.clip(rgb, 0, 255), al * 255]).astype(np.uint8)
res = Image.fromarray(out, "RGBA"); box = res.getchannel("A").point(lambda v: 255 if v > 10 else 0).getbbox(); res = res.crop(box)
res.save(dst); print(dst, res.size, "key", key.astype(int))
