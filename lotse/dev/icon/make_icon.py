# Erzeugt das App-Symbol: die Lotse-Qualle (gleiche Geometrie wie Design/Jelly.swift, Ruhepose)
# hell auf Navy. Aufruf: python3 make_icon.py AppIcon.png
import math, sys
from PIL import Image, ImageDraw

S = 1024
SS = 4
W = S * SS

def lerp(a, b, t): return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))

img = Image.new("RGB", (W, W))
d = ImageDraw.Draw(img)
top, bottom = (0x2A, 0x4B, 0x85), (0x19, 0x30, 0x5C)
for y in range(W):
    d.line([(0, y), (W, y)], fill=lerp(top, bottom, y / (W - 1)))

def cubic(p0, p1, p2, p3, n=60):
    out = []
    for i in range(n + 1):
        t = i / n
        a = (1 - t) ** 3; b = 3 * (1 - t) ** 2 * t; c = 3 * (1 - t) * t ** 2; e = t ** 3
        out.append((a * p0[0] + b * p1[0] + c * p2[0] + e * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + e * p3[1]))
    return out

def quad(p0, p1, p2, n=30):
    out = []
    for i in range(n + 1):
        t = i / n
        a = (1 - t) ** 2; b = 2 * (1 - t) * t; c = t ** 2
        out.append((a * p0[0] + b * p1[0] + c * p2[0], a * p0[1] + b * p1[1] + c * p2[1]))
    return out

# Qualle in ein Feld der Breite w und Höhe 1.3 w setzen, zentriert
w = W * 0.56
h = w * 1.3
ox = (W - w) / 2
oy = (W - h) / 2 + W * 0.02
body = (0xF4, 0xF7, 0xFC)
tent = (0xA9, 0xBC, 0xDD)
eye = (0x1F, 0x3A, 0x6B)

cx = ox + w / 2
bw = w * 0.80
bh = w * 0.56
y0 = oy + h * 0.07
yb = y0 + bh

# Tentakel (Ruhepose, leichte Welle), zur Spitze dünner
xs = [-0.28, -0.095, 0.095, 0.28]
lens = [0.38, 0.45, 0.43, 0.36]
ph = 0.15
for i, f in enumerate(xs):
    x0 = cx + bw * f
    L = h * lens[i]
    n = 40
    prev = (x0, yb - w * 0.03)
    for k in range(1, n + 1):
        s = k / n
        amp = w * 0.07 * s
        x = x0 + amp * math.sin(2 * math.pi * (ph - s * 0.85) + i * 1.3)
        y = yb - w * 0.03 + L * s
        lw = w * 0.068 * (1 - 0.55 * s)
        d.line([prev, (x, y)], fill=tent, width=int(lw))
        r = lw / 2
        d.ellipse([x - r, y - r, x + r, y + r], fill=tent)
        prev = (x, y)

# Glocke
left = (cx - bw / 2, yb); right = (cx + bw / 2, yb)
pts = cubic(left, (cx - bw / 2, yb - bh * 0.62), (cx - bw * 0.27, y0), (cx, y0))
pts += cubic((cx, y0), (cx + bw * 0.27, y0), (cx + bw / 2, yb - bh * 0.62), right)[1:]
for j in range(4):
    xa = right[0] - bw * j / 4; xb = right[0] - bw * (j + 1) / 4
    pts += quad((xa, yb), ((xa + xb) / 2, yb + w * 0.06), (xb, yb))[1:]
d.polygon(pts, fill=body)

# Augen
ey = y0 + bh * 0.63
ex = bw * 0.17
ew, eh = w * 0.095, w * 0.125
for sgn in (-1, 1):
    d.ellipse([cx + sgn * ex - ew / 2, ey - eh / 2, cx + sgn * ex + ew / 2, ey + eh / 2], fill=eye)

out = img.resize((S, S), Image.LANCZOS)
out.save(sys.argv[1] if len(sys.argv) > 1 else "AppIcon.png")
