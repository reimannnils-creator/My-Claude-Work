#!/usr/bin/env python3
"""Erzeugt alle Texturen der Schriftrolle per Code (kein KI-Bildmodell, keine Mojang-Dateien).

Aufruf:  python3 tools/gen_textures.py            -> schreibt nach texturen/
Maße:    Vanilla-Buch = 320x207 GUI-Pixel (book_screen.json, $book_size), 1 Texel = 1 GUI-Pixel.
         Die Rolle ist dasselbe Maß im Hochformat: 207x320.
"""
import json
import math
import random
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "texturen"

W, H = 207, 320


def rgb(h, a=255):
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), a)


# Papier: 0 = hellstes Licht ... 9 = Tinte (Vanilla-nahe Pergamenttöne, ins Gelbbraune gezogen)
PAP = [rgb(c) for c in ("fdf1cc", "f7e5b6", "f0d9a2", "e6c98c", "d8b676",
                        "c29c5f", "a47e49", "846034", "5b401f", "3a270f")]
WOOD = [rgb(c) for c in ("c08f45", "a1712e", "815722", "664318", "4b2f10", "2c1a07")]
GOLD = [rgb(c) for c in ("fff0a8", "ecc046", "bb861f", "7c5413")]
RED = [rgb(c) for c in ("e0604a", "bb3626", "902418", "5e140e")]
CLEAR = (0, 0, 0, 0)

BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]


def dither(x, y):
    return (BAYER[y & 3][x & 3] + 0.5) / 16.0


def clamp(v, lo, hi):
    return lo if v < lo else hi if v > hi else v


def smooth_noise(w, h, cell, rnd):
    gw, gh = w // cell + 2, h // cell + 2
    g = [[rnd.uniform(-1, 1) for _ in range(gw)] for _ in range(gh)]
    out = [[0.0] * w for _ in range(h)]
    for y in range(h):
        gy, fy = y // cell, (y % cell) / cell
        sy = fy * fy * (3 - 2 * fy)
        for x in range(w):
            gx, fx = x // cell, (x % cell) / cell
            sx = fx * fx * (3 - 2 * fx)
            a = g[gy][gx] * (1 - sx) + g[gy][gx + 1] * sx
            b = g[gy + 1][gx] * (1 - sx) + g[gy + 1][gx + 1] * sx
            out[y][x] = a * (1 - sy) + b * sy
    return out


# ---------------------------------------------------------------- Papierblatt
PX0, PX1 = 14, 192          # Papier (inklusive) vor dem Ausfransen
PY0, PY1 = 14, 305


def edge_offsets(rnd):
    """Ausgefranster Rand: je Zeile 0..3 Pixel nach innen."""
    res = []
    v = 1.0
    for y in range(H):
        if rnd.random() < 0.22:
            v = clamp(v + rnd.choice((-1, 1)), 0, 2)
        res.append(int(v))
    for _ in range(5):                       # kleine Risse
        y = rnd.randrange(50, H - 60)
        for i, d in enumerate((1, 2, 3, 2, 1)):
            res[y + i] = max(res[y + i], d)
    return res


def paper_levels(seed=7):
    """Liefert (Stufen-Raster HxW mit None außerhalb, linker Rand, rechter Rand)."""
    rnd = random.Random(seed)
    lv = [[1.4] * W for _ in range(H)]
    big = smooth_noise(W, H, 34, rnd)
    mid = smooth_noise(W, H, 11, rnd)
    for y in range(H):
        for x in range(W):
            lv[y][x] += big[y][x] * 0.75 + mid[y][x] * 0.3
    # Papyrus: senkrechte Streifen (zweite Faserlage, scheint durch)
    x = PX0
    while x < PX1:
        sw = rnd.randint(9, 16)
        off = rnd.uniform(-0.28, 0.28)
        for y in range(H):
            for xx in range(x, min(x + sw, W)):
                lv[y][xx] += off
            if x < W and rnd.random() < 0.55:
                lv[y][x] += 0.45
        x += sw
    # waagrechte Fasern
    for _ in range(1500):
        y, x, n = rnd.randrange(H), rnd.randrange(W), rnd.randint(3, 22)
        d = rnd.choice((-0.75, -0.55, 0.55, 0.7))
        for xx in range(x, min(x + n, W)):
            lv[y][xx] += d
    # senkrechte Fasern
    for _ in range(330):
        y, x, n = rnd.randrange(H), rnd.randrange(W), rnd.randint(3, 11)
        d = rnd.choice((-0.55, 0.55))
        for yy in range(y, min(y + n, H)):
            lv[yy][x] += d
    # Altersflecken
    for cx, cy, r, s in ((38, 84, 9, 0.9), (168, 214, 13, 0.8), (150, 60, 5, 1.1), (52, 262, 7, 1.0), (178, 138, 4, 1.2)):
        for y in range(cy - r - 2, cy + r + 3):
            for x in range(cx - r - 2, cx + r + 3):
                if 0 <= x < W and 0 <= y < H:
                    d = math.hypot(x - cx, (y - cy) * 1.25) + mid[y][x] * 2.5
                    if d < r:
                        lv[y][x] += s * (0.35 + 0.65 * (d / r) ** 3)
    # Sommersprossen
    for _ in range(240):
        x, y = rnd.randrange(W), rnd.randrange(H)
        lv[y][x] += rnd.choice((1.2, 1.6, 2.2, -0.9))
    left, right = edge_offsets(rnd), edge_offsets(rnd)
    return lv, [PX0 + o for o in left], [PX1 - o for o in right]


def render_paper():
    """Das komplette Blatt (ohne Rollen, ohne Schlagschatten) als Stufenraster."""
    lv, lft, rgt = paper_levels()
    grid = [[None] * W for _ in range(H)]
    for y in range(PY0, PY1 + 1):
        a, b = lft[y], rgt[y]
        for x in range(a, b + 1):
            dl, dr = x - a, b - x
            v = lv[y][x]
            v += max(0.0, (11 - dl) / 11) ** 1.6 * 2.0        # Rand bräunt nach
            v += max(0.0, (13 - dr) / 13) ** 1.5 * 2.6        # rechts mehr (Licht von links)
            n = int(clamp(math.floor(v + (dither(x, y) - 0.5) * 0.9 + 0.5), 0, 6))
            if dl == 0:
                n = 6
            elif dr == 0:
                n = 7
            elif dl == 1:
                n = max(0, n - 2)                              # Lichtkante links
            elif dr == 1:
                n = max(n, 5)
            grid[y][x] = n
    return grid


PAPER = None


def paper():
    global PAPER
    if PAPER is None:
        PAPER = render_paper()
    return PAPER


# ---------------------------------------------------------------- Rollen + Stäbe
RX0, RX1 = 13, 193      # Papierwickel
ROLL_H = 28


def roll_profile(h, t):
    """t = 0 (oben) .. 1 (unten) -> Helligkeitsstufe des Zylinders, Licht von oben."""
    keys = [(0.0, 4.6), (0.08, 2.4), (0.2, 0.3), (0.3, 0.0), (0.45, 1.2), (0.62, 2.8),
            (0.78, 4.4), (0.9, 6.4), (0.96, 6.0), (1.0, 5.2)]
    for (a, va), (b, vb) in zip(keys, keys[1:]):
        if a <= t <= b:
            return va + (vb - va) * (t - a) / (b - a)
    return keys[-1][1]


def draw_roll(px, cy, h, phase=0, top=True, seed=3):
    """Papierwickel mit Mitte cy und Höhe h. phase verschiebt die Fasern (Drehung)."""
    rnd = random.Random(seed)
    period = 64
    tex = [[0.0] * W for _ in range(period)]
    for _ in range(230):
        y, x, n = rnd.randrange(period), rnd.randrange(RX0, RX1), rnd.randint(4, 24)
        d = rnd.choice((-0.8, -0.5, 0.6, 0.9))
        for xx in range(x, min(x + n, RX1 + 1)):
            tex[y][xx] += d
    for _ in range(120):
        tex[rnd.randrange(period)][rnd.randrange(RX0, RX1)] += rnd.choice((1.5, -1.0))
    y0 = int(round(cy - h / 2))
    edge = int(h * (0.66 if top else 0.3))          # Kante des äußersten Wickels
    for i in range(h):
        y = y0 + i
        if not 0 <= y < H:
            continue
        t = i / (h - 1)
        ta = math.asin(clamp(t * 2 - 1, -1, 1))         # Abwicklung auf dem Zylinder
        v_tex = int(math.floor(ta * h / 2 + phase)) % period
        inset = 2 if i in (0, h - 1) else 1 if i in (1, h - 2) else 0
        for x in range(RX0 + inset, RX1 - inset + 1):
            v = roll_profile(h, t) + tex[v_tex][x] * (0.45 + 0.4 * (1 - abs(t * 2 - 1)))
            v += max(0, (7 - (x - RX0)) / 7) * 0.6 + max(0, (12 - (RX1 - x)) / 12) * 1.8
            if i == edge and RX0 + 3 < x < RX1 - 3:
                v += 2.2
            if i == edge + 1 and RX0 + 3 < x < RX1 - 3:
                v -= 1.2
            n = int(clamp(math.floor(v + (dither(x, y) - 0.5) * 0.9 + 0.5), 0, 7))
            if i == 0 or i == h - 1 or x == RX0 + inset or x == RX1 - inset:
                n = 8 if (i == h - 1 or x == RX1 - inset) else 7
            elif x == RX0 + inset + 1:
                n = max(0, n - 1)
            px[x, y] = PAP[n]
        # Stirnseiten: die Lagen des Wickels als dunklere Ringe
        for side, x_in in ((1, RX0), (-1, RX1)):
            for k in range(1, 5):
                x = x_in + side * k
                if 2 < i < h - 3:
                    ring = abs(i - (h - 1) / 2) + k
                    if k == 4 and i % 1 == 0 and (i < 5 or i > h - 6):
                        continue
                    if k == 4:
                        px[x, y] = PAP[6 if t < 0.55 else 7]
                    elif int(ring) % 4 == 0 and k < 3:
                        px[x, y] = PAP[int(clamp(roll_profile(h, t) + 2, 1, 7))]


def _rows_shape(px, x0, x1, cy, half_of, shade_of):
    for x in range(x0, x1 + 1):
        half = half_of(x)
        y0, y1 = int(round(cy - half)), int(round(cy + half)) - 1
        for y in range(y0, y1 + 1):
            if 0 <= x < W and 0 <= y < H:
                t = (y - y0) / max(1, y1 - y0)
                edge = y == y0 or y == y1
                px[x, y] = shade_of(x, y, t, edge)


def draw_rod(px, cy):
    """Holzstab-Enden mit gedrechseltem Knauf und Messingring, links und rechts."""
    for mirror in (False, True):
        def X(x, m=mirror):
            return W - 1 - x if m else x

        def wood(x, y, t, edge, lighten=0, m=mirror):
            if edge:
                return WOOD[5] if t > 0.5 else WOOD[4]
            v = [1.6, 0.2, 0.9, 2.0, 2.8, 3.6, 4.2, 3.6][min(7, int(t * 8))] - lighten + (0.5 if m else 0)
            if ((x * 7 + y * 3) % 11) == 0:
                v += 0.8
            return WOOD[int(clamp(v + (dither(x, y) - 0.5) * 0.8 + 0.5, 0, 4))]

        def gold(x, y, t, edge):
            if edge:
                return GOLD[3]
            return GOLD[1 if t < 0.2 else 0 if t < 0.34 else 1 if t < 0.62 else 2 if t < 0.88 else 3]

        def part(xa, xb, half_of, shade):
            for x in range(xa, xb + 1):
                half = half_of(x)
                y0, y1 = int(round(cy - half)), int(round(cy + half)) - 1
                for y in range(y0, y1 + 1):
                    if 0 <= y < H:
                        t = (y - y0) / max(1, y1 - y0)
                        px[X(x), y] = shade(X(x), y, t, y in (y0, y1) or x in (xa, xb) and shade is wood and xa == 0)

        knob = {0: 4, 1: 7, 2: 9, 3: 10, 4: 10, 5: 9, 6: 7}
        part(0, 6, lambda x: knob[x], wood)
        part(7, 8, lambda x: 5, wood)                      # Hals
        part(9, 12, lambda x: 9, gold)                     # Messingring


def cast_shadow(px, y_from, direction, depth, strength):
    """Schatten des Wickels auf dem Papier (nur auf Papierpixeln)."""
    index = {c: i for i, c in enumerate(PAP)}
    for k in range(depth):
        y = y_from + direction * k
        if not 0 <= y < H:
            continue
        add = strength * (1 - k / depth) ** 1.3
        for x in range(W):
            c = px[x, y]
            if c[3] and c in index:
                n = int(clamp(math.floor(index[c] + add + (dither(x, y) - 0.5) * 0.9 + 0.5), 0, 8))
                px[x, y] = PAP[n]


def render_scroll(top_c=16.0, bot_c=304.0, roll_h=ROLL_H, phase=0):
    """Rolle mit Wickelmitten top_c / bot_c. Das Blatt bleibt liegen und wird freigelegt."""
    img = Image.new("RGBA", (W, H), CLEAR)
    px = img.load()
    g = paper()
    for y in range(max(0, int(top_c)), min(H, int(round(bot_c)) + 1)):
        for x in range(W):
            if g[y][x] is not None:
                px[x, y] = PAP[g[y][x]]
    top_edge, bot_edge = int(round(top_c + roll_h / 2)), int(round(bot_c - roll_h / 2))
    if bot_edge > top_edge:
        cast_shadow(px, top_edge, 1, min(10, bot_edge - top_edge), 2.6)
        cast_shadow(px, bot_edge - 1, -1, min(5, bot_edge - top_edge), 1.6)
    draw_rod(px, bot_c)
    draw_roll(px, bot_c, roll_h, phase=-phase, top=False, seed=11)
    draw_rod(px, top_c)
    draw_roll(px, top_c, roll_h, phase=phase, top=True, seed=3)
    return img


# ---------------------------------------------------------------- Band und Siegel
def draw_ribbon(img, cy, half_h, broken=0):
    """Rotes Band mit Wachssiegel über der geschlossenen Rolle. broken: 0 ganz, >0 Hälften fallen."""
    px = img.load()
    cx = W // 2

    def band(x0, y0, y1, dx, dy):
        for y in range(y0, y1):
            for i in range(11):
                x = x0 + i + dx
                yy = y + dy
                if 0 <= x < W and 0 <= yy < H:
                    n = [3, 2, 1, 0, 1, 1, 1, 1, 2, 2, 3][i]
                    px[x, yy] = RED[n]

    y0, y1 = int(cy - half_h - 2), int(cy + half_h + 2)
    if not broken:
        band(cx - 5, y0, y1, 0, 0)
    else:
        mid = int(cy)
        band(cx - 5, y0, mid - 2, -broken, broken * 2)
        band(cx - 5, mid + 2, y1, broken, broken * 4)

    def seal(sx, sy, keep):
        for y in range(-11, 12):
            for x in range(-11, 12):
                if not keep(x, y):
                    continue
                ang = math.atan2(y, x)
                r = 10.2 + 0.8 * math.sin(ang * 7)
                d = math.hypot(x, y)
                if d > r:
                    continue
                if d > r - 1.2:
                    n = 3
                elif 5.2 < d < 6.6:
                    n = 0 if (x + y) < 0 else 3
                else:
                    n = 1 if (x + y) < 4 else 2
                    if (x + 4) ** 2 + (y + 4) ** 2 < 6:
                        n = 0
                if abs(x) + abs(y) <= 3 and d <= 4:
                    n = 3 if abs(x) + abs(y) == 3 else 2
                if 0 <= sx + x < W and 0 <= sy + y < H:
                    px[sx + x, sy + y] = RED[n]

    if not broken:
        seal(cx, int(cy), lambda x, y: True)
    else:
        def crack(x, y):
            return x < (1 if (y // 3) % 2 else -1)
        seal(cx - broken, int(cy) + broken * 2, crack)
        seal(cx + broken, int(cy) + broken * 4, lambda x, y: not crack(x, y) and x > (1 if (y // 3) % 2 else -1))


# ---------------------------------------------------------------- Animation
FRAMES = 16
CLOSED_H = 40


def ease_out_back(t, s=0.9):
    t -= 1
    return t * t * ((s + 1) * t + s) + 1


def anim_frames():
    mid = H / 2
    closed_top, closed_bot = mid - CLOSED_H / 2 + 3, mid + CLOSED_H / 2 - 3
    out = []

    def closed(dy=0):
        return render_scroll(closed_top + dy, closed_bot + dy, CLOSED_H, phase=0)

    f = closed(-5)
    draw_ribbon(f, mid - 5, CLOSED_H - 4)
    out.append(f)
    f = closed(0)
    draw_ribbon(f, mid, CLOSED_H - 4)
    out.append(f)
    f = closed(0)
    draw_ribbon(f, mid, CLOSED_H - 4, broken=2)
    out.append(f)
    f = closed(0)
    draw_ribbon(f, mid, CLOSED_H - 4, broken=6)
    out.append(f)
    n = FRAMES - 4
    for i in range(1, n + 1):
        t = i / n
        u = t * t * (3 - 2 * t) if t < 0.5 else ease_out_back(t)
        if t < 0.5:
            u = 0.5 * (2 * t) ** 2.2
        else:
            u = 0.5 + 0.5 * ease_out_back((t - 0.5) * 2, 1.0)
        u = clamp(u, 0, 1.014)
        h = int(round(CLOSED_H + (ROLL_H - CLOSED_H) * min(1, u)))
        top = closed_top + (16 - closed_top) * u
        bot = closed_bot + (304 - closed_bot) * u
        phase = int(round((closed_top - top) * 0.9))
        out.append(render_scroll(top, bot, h, phase if i < n else 0))
    return out


# ---------------------------------------------------------------- Item 16x16
# Offene Rolle von vorn: zwei Wickel mit Holzknäufen, Blatt mit rissiger Kante, rotes Siegel.
# Licht von oben links: helle Oberkanten, Kontur oben/links braun, unten/rechts fast schwarz.
ITEM = [
    "...yyyyyyyyyy...",
    ".yyyWWWWWWWWxyy.",
    "yYZyHHHHHHHHxZzx",
    "yZzySSSSSSSSxzyx",
    ".xxxxxxxxxxxxxx.",
    "...nDDDDDDDDo...",
    "...nWHHHHHHMo...",
    "...nWHHqQRHSo...",
    "...nWHHQRrHSo...",
    "....nHHHrrMo....",
    "...nWHHHHMMSo...",
    ".yyyyyyyyyyyyyy.",
    "yYZyWWWWWWWWxZzx",
    "yZzyHHHHHHHHxzyx",
    ".xxySSSSSSSSxxx.",
    "...xxxxxxxxxx...",
]
ITEM_PAL = {
    "x": rgb("2a1605"), "y": rgb("5c3710"), "n": rgb("6b4618"), "o": rgb("3b2408"),
    "W": rgb("fff8df"), "H": rgb("fbe9b5"), "M": rgb("e9cb85"), "S": rgb("c9a35c"), "D": rgb("9a7433"),
    "Y": rgb("e3b65c"), "Z": rgb("c08a38"), "z": rgb("8a5a20"),
    "r": rgb("6d160f"), "R": rgb("b02a1c"), "Q": rgb("e2503a"), "q": rgb("ff9074"),
}


def item_texture():
    im = Image.new("RGBA", (16, 16), CLEAR)
    for y, row in enumerate(ITEM):
        for x, ch in enumerate(row):
            if ch != ".":
                im.putpixel((x, y), ITEM_PAL[ch])
    return im


def item_preview():
    """Großes Vorschaubild: 32-fach in einem Inventarfach, daneben Originalgröße 1x bis 4x."""
    n = 32
    im = Image.new("RGBA", (16 * n + 2 * n, 16 * n + 2 * n + 96), rgb("c6c6c6"))

    def fach(x, y, f):
        im.paste(rgb("373737"), (x, y, x + 18 * f, y + 18 * f))
        im.paste(rgb("ffffff"), (x + f, y + f, x + 18 * f, y + 18 * f))
        im.paste(rgb("8b8b8b"), (x + f, y + f, x + 17 * f, y + 17 * f))
        im.alpha_composite(item_texture().resize((16 * f, 16 * f), Image.NEAREST), (x + f, y + f))

    fach(0, 0, n)
    x = n
    for f in (1, 2, 3, 4):
        fach(x, 18 * n + 16, f)
        x += 18 * f + 24
    return im


def blocker_icon():
    """Unsichtbar genutzter Platzhalter für nicht gesetzte Fächer: graues Kreuz."""
    return make(16, 16, lambda x, y: (PAP[7] if 4 <= x <= 11 and (x == y or x == 15 - y) else None))


# ---------------------------------------------------------------- Bedienelemente
def make(w, h, fn):
    im = Image.new("RGBA", (w, h), CLEAR)
    for y in range(h):
        for x in range(w):
            c = fn(x, y)
            if c:
                im.putpixel((x, y), c)
    return im


def slot(fill=4, frame=None, speck=True):
    """18x18-Fach wie das Vanilla-Inventar: oben/links dunkel, unten/rechts hell."""
    rnd = random.Random(5)
    noise = {(rnd.randrange(1, 17), rnd.randrange(1, 17)): rnd.choice((-1, 1)) for _ in range(34)}

    def f(x, y):
        if (x, y) in ((17, 0), (0, 17)):
            return PAP[5]
        if y == 0 or x == 0:
            return PAP[7]
        if y == 17 or x == 17:
            return PAP[0]
        if frame is not None and (x in (1, 16) or y in (1, 16)):
            return frame
        n = fill
        if y == 1 or x == 1:
            n = fill + 1
        elif speck and (x, y) in noise:
            n = fill + noise[(x, y)]
        return PAP[int(clamp(n, 0, 9))]

    return make(18, 18, f)


def empty_cell():
    """Freier Platz im Fächer-Editor (18x18): nur vier blasse Eckpunkte."""
    ecken = {(2, 2), (3, 2), (2, 3), (15, 2), (14, 2), (15, 3), (2, 15), (3, 15), (2, 14), (15, 15), (14, 15), (15, 14)}
    return make(18, 18, lambda x, y: PAP[5] if (x, y) in ecken else None)


def button(state="default"):
    """Lederknopf (Nineslice 4)."""
    top, mid, bot = {"default": (WOOD[0], WOOD[2], WOOD[3]),
                     "hover": (GOLD[1], WOOD[1], WOOD[2]),
                     "pressed": (WOOD[4], WOOD[3], WOOD[2])}[state]

    def f(x, y):
        if (x, y) in ((0, 0), (15, 0), (0, 15), (15, 15)):
            return None
        if x in (0, 15) or y in (0, 15):
            return WOOD[5]
        if y == 1 or x == 1:
            return top
        if y >= 13 or x == 14:
            return bot
        return mid

    return make(16, 16, f)


def checkbox(on=False, hover=False):
    base = slot(1 if hover else 2, speck=False).crop((0, 0, 12, 12))
    im = make(12, 12, lambda x, y: PAP[7] if (x == 0 or y == 0) else PAP[0] if (x == 11 or y == 11)
              else PAP[1] if hover else PAP[3])
    del base
    if on:
        for x, y in ((2, 5), (3, 6), (4, 7), (5, 6), (6, 5), (7, 4), (8, 3), (9, 2)):
            im.putpixel((x, y), RED[1])
            im.putpixel((x, y + 1), RED[2])
    return im


def close_button(state="default"):
    fill = {"default": PAP[3], "hover": PAP[1], "pressed": PAP[4]}[state]
    ink = {"default": PAP[8], "hover": RED[2], "pressed": RED[3]}[state]

    def f(x, y):
        if (x, y) in ((0, 0), (12, 0), (0, 12), (12, 12)):
            return None
        if x in (0, 12) or y in (0, 12):
            return PAP[8]
        if 3 <= x <= 9 and 3 <= y <= 9 and (abs((x - 6) - (y - 6)) <= 0 or abs((x - 6) + (y - 6)) <= 0):
            return ink
        if x == 1 or y == 1:
            return PAP[0]
        if x == 11 or y == 11:
            return PAP[5]
        return fill

    return make(13, 13, f)


def scroll_bar(box=True):
    def f(x, y):
        if box:
            return WOOD[0] if x == 0 else WOOD[3] if x == 3 else WOOD[5] if y in (0, 7) else WOOD[1]
        return PAP[5] if x in (0, 3) or y in (0, 7) else PAP[3]
    return make(4, 8, f)


# ---------------------------------------------------------------- Entity-Textur (Rolle zum Antippen)
def entity_texture():
    """Box-UV für die kleine liegende Rolle: Wickel 12x4x4 @0,0  Knauf 2x3x3 @0,8  Band 2x5x5 @0,16."""
    im = Image.new("RGBA", (32, 32), CLEAR)

    def box(u, v, sx, sy, sz, cols):
        faces = [(u + sz, v, sx, sz, 0), (u + sz + sx, v, sx, sz, 3),
                 (u, v + sz, sz, sy, 2), (u + sz, v + sz, sx, sy, 1),
                 (u + sz + sx, v + sz, sz, sy, 2), (u + sz + sx + sz, v + sz, sx, sy, 2)]
        for fx, fy, fw, fh, tone in faces:
            for y in range(fh):
                for x in range(fw):
                    n = tone
                    if y == fh - 1:
                        n = min(3, tone + 1)
                    elif (x * 3 + y * 5) % 7 == 0:
                        n = min(3, tone + 1)
                    im.putpixel((fx + x, fy + y), cols[n])

    box(0, 0, 12, 4, 4, [PAP[0], PAP[1], PAP[3], PAP[5]])
    box(0, 8, 2, 3, 3, [WOOD[0], WOOD[1], WOOD[2], WOOD[4]])
    box(0, 16, 2, 5, 5, [RED[0], RED[1], RED[2], RED[3]])
    return im


def pack_icon():
    """256x256: Item groß auf Pergamentgrund mit Rahmen (64er-Raster, 4x)."""
    g = paper()
    bg = Image.new("RGBA", (64, 64))
    for y in range(64):
        for x in range(64):
            edge = min(x, y, 63 - x, 63 - y)
            n = 9 if edge == 0 else 5 if edge == 1 else 7 if edge == 2 else g[100 + y][60 + x]
            bg.putpixel((x, y), PAP[n])
    bg.alpha_composite(item_texture().resize((48, 48), Image.NEAREST), (8, 8))
    return bg.resize((256, 256), Image.NEAREST)


def nineslice(size, base, tiled=False):
    d = {"nineslice_size": size, "base_size": base}
    if tiled:
        d["tiled"] = True
    return d


SPLIT_TOP, SPLIT_BOT = 40, 280      # Zeilen, an denen die Rolle für das Spiel geteilt wird


def build():
    for sub in ("item", "rolle", "ui", "animation", "entity"):
        (OUT / sub).mkdir(parents=True, exist_ok=True)

    item_texture().save(OUT / "item/schriftrolle.png")
    item_preview().save(OUT / "item/schriftrolle_vorschau.png")
    blocker_icon().save(OUT / "item/sperre.png")
    big = render_scroll()
    big.save(OUT / "rolle/schriftrolle_gross.png")
    big.crop((0, 0, W, SPLIT_TOP)).save(OUT / "rolle/rolle_oben.png")
    big.crop((0, SPLIT_TOP, W, SPLIT_BOT)).save(OUT / "rolle/rolle_mitte.png")
    big.crop((0, SPLIT_BOT, W, H)).save(OUT / "rolle/rolle_unten.png")

    ui = {
        "fach": slot(4),
        "fach_hover": slot(2),
        "fach_gewaehlt": slot(3, frame=GOLD[1]),
        "feld_leer": empty_cell(),
        "knopf": button("default"),
        "knopf_hover": button("hover"),
        "knopf_gedrueckt": button("pressed"),
        "haken_aus": checkbox(False),
        "haken_aus_hover": checkbox(False, True),
        "haken_an": checkbox(True),
        "haken_an_hover": checkbox(True, True),
        "schliessen": close_button("default"),
        "schliessen_hover": close_button("hover"),
        "schliessen_gedrueckt": close_button("pressed"),
        "leiste_griff": scroll_bar(True),
        "leiste_bahn": scroll_bar(False),
    }
    for name, im in ui.items():
        im.save(OUT / f"ui/{name}.png")
    meta = {"knopf": nineslice(4, [16, 16]), "knopf_hover": nineslice(4, [16, 16]),
            "knopf_gedrueckt": nineslice(4, [16, 16]), "leiste_griff": nineslice(1, [4, 8]),
            "leiste_bahn": nineslice(1, [4, 8])}
    for name, d in meta.items():
        (OUT / f"ui/{name}.json").write_text(json.dumps(d, indent=2) + "\n")

    frames = anim_frames()
    for i, f in enumerate(frames):
        f.save(OUT / f"animation/frame_{i:02d}.png")
    strip = Image.new("RGBA", (W * len(frames), H), CLEAR)          # Flipbook: Bilder nebeneinander
    grid = Image.new("RGBA", (W * 4, H * 4), CLEAR)
    for i, f in enumerate(frames):
        strip.alpha_composite(f, (i * W, 0))
        grid.alpha_composite(f, ((i % 4) * W, (i // 4) * H))
    strip.save(OUT / "animation/ausrollen_flipbook.png")
    grid.save(OUT / "animation/ausrollen_spritesheet_4x4.png")
    (OUT / "animation/ausrollen_flipbook.json").write_text(json.dumps(
        {"anim_type": "flip_book", "initial_uv": [0, 0], "uv_size": [W, H], "frame_count": len(frames),
         "frame_step": W, "fps": 18, "hinweis": "Bedrock-JSON-UI-Flipbook wiederholt sich; im Add-on rollt "
         "die Rolle deshalb per size-Animation aus."}, indent=2, ensure_ascii=False) + "\n")

    entity_texture().save(OUT / "entity/rollenfach.png")
    pack_icon().save(OUT / "item/pack_icon.png")
    return frames


def gif(frames, path, scale=2):
    """Vorschau-GIF auf dunklem Grund."""
    bg = (38, 30, 24)
    seq, dur = [], []
    for i, f in enumerate(frames):
        c = Image.new("RGBA", (W + 16, H + 16), bg + (255,))
        c.alpha_composite(f, (8, 8))
        seq.append(c.convert("RGB").resize(((W + 16) * scale, (H + 16) * scale), Image.NEAREST))
        dur.append([350, 450, 110, 110][i] if i < 4 else 60)
    dur[-1] = 2200
    # gemeinsame Palette, damit die Farben zwischen den Bildern nicht springen
    sheet = Image.new("RGB", (seq[0].width * len(seq), seq[0].height))
    for i, s in enumerate(seq):
        sheet.paste(s, (i * s.width, 0))
    pal = sheet.quantize(colors=64, method=Image.MEDIANCUT, dither=Image.NONE)
    q = [s.quantize(palette=pal, dither=Image.NONE) for s in seq]
    q[0].save(path, save_all=True, append_images=q[1:], duration=dur, loop=0, optimize=False, disposal=1)


if __name__ == "__main__":
    fr = build()
    gif(fr, OUT / "animation/ausrollen_vorschau.gif")
    print("Texturen erzeugt:", OUT)
