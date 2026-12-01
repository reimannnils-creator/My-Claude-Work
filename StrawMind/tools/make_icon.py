"""Erzeugt das App-Icon (1024 px) für StrawMind: Oktagramm im Markenverlauf.
Aufruf: python3 make_icon.py <Ausgabeordner>"""
import math, sys, os
from PIL import Image, ImageDraw, ImageFilter

S = 1024
SS = 4  # Supersampling

def lerp(a, b, t): return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))
def hexc(h): return ((h >> 16) & 255, (h >> 8) & 255, h & 255)

def gradient(size, stops, angle_deg=45):
    w = h = size
    img = Image.new("RGB", (w, h))
    px = img.load()
    a = math.radians(angle_deg)
    dx, dy = math.cos(a), math.sin(a)
    proj = [(x * dx + y * dy) for x, y in ((0, 0), (w, 0), (0, h), (w, h))]
    lo, hi = min(proj), max(proj)
    for y in range(h):
        for x in range(w):
            t = ((x * dx + y * dy) - lo) / (hi - lo)
            n = len(stops) - 1
            i = min(int(t * n), n - 1)
            px[x, y] = lerp(stops[i], stops[i + 1], t * n - i)
    return img

def octagram(cx, cy, outer, inset, rot=0.0):
    inner = outer * (1 - inset) * 0.765
    pts = []
    for i in range(16):
        ang = i * math.pi / 8 - math.pi / 2 + rot
        r = outer if i % 2 == 0 else inner
        pts.append((cx + math.cos(ang) * r, cy + math.sin(ang) * r))
    return pts

def render(dark=False):
    big = S * SS
    bg_stops = [hexc(0x1A1022), hexc(0x0E0A14)] if dark else [hexc(0xFFF7ED), hexc(0xFDF2F8)]
    bg = gradient(256, bg_stops, 60).resize((big, big), Image.BICUBIC)
    grad = gradient(256, [hexc(0xF97316), hexc(0xEC4899), hexc(0xA855F7)], 45).resize((big, big), Image.BICUBIC)
    c = big / 2
    outer = big * 0.36
    # Schatten
    shadow = Image.new("L", (big, big), 0)
    ImageDraw.Draw(shadow).polygon(octagram(c, c + big * 0.02, outer, 0.12), fill=110 if not dark else 160)
    shadow = shadow.filter(ImageFilter.GaussianBlur(big * 0.03))
    shadow_col = Image.new("RGB", (big, big), hexc(0xA855F7) if not dark else (0, 0, 0))
    bg.paste(shadow_col, (0, 0), shadow)
    # Stern
    mask = Image.new("L", (big, big), 0)
    ImageDraw.Draw(mask).polygon(octagram(c, c, outer, 0.12), fill=255)
    bg.paste(grad, (0, 0), mask)
    # Kern
    core = Image.new("L", (big, big), 0)
    ImageDraw.Draw(core).polygon(octagram(c, c, outer * 0.34, 0.12, math.radians(22.5)), fill=235)
    bg.paste(Image.new("RGB", (big, big), (255, 255, 255)), (0, 0), core)
    return bg.resize((S, S), Image.LANCZOS)

if __name__ == "__main__":
    out = sys.argv[1]
    os.makedirs(out, exist_ok=True)
    render(False).save(os.path.join(out, "AppIcon.png"))
    render(True).save(os.path.join(out, "AppIcon-Dark.png"))
    print("ok")
