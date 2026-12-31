"""Geruest fuer die neuen Arenen: Kampfinsel, Deckungen, Podeste, vier Nebeninseln, Fernsicht."""
import math

import numpy as np

from common import *
import figures as F
from voxel import Sculpt, V, spline, hash01

R = 62               # Radius der Kampfinsel
SAT = 108            # Abstand der Nebeninseln
SAT_R = 27
UP = {"facing_direction": 1}


def base(seed):
    return Vox(W, H, seed)


def pos(ang, r):
    x, _, z = polar(ang, r)
    return x, z


def ground(v, th):
    """Kampfinsel mit gemustertem Boden. th: tops, soil, rock, floor(d, winkel, x, z)."""
    v.island(C, C, R + 3, FY, th.get("depth", 46), th["tops"], th["soil"], th["rock"], seed=th["seed"], rough=0.05,
             flat=R + 2, spikes=0.7)
    v.pattern(C, C, FY, R, th["floor"])


def rim(v, block, post, light, cap=None, gap=7.0, height=1):
    """niedrige Randmauer mit Luecken an den vier Bruecken und Laternen dazwischen."""
    for k in range(int(2 * math.pi * R * 2)):
        ang = k * 360 / int(2 * math.pi * R * 2)
        if min(abs((ang % 90)), 90 - (ang % 90)) * math.pi / 180 * R < gap:
            continue
        x, z = pos(ang, R)
        for h in range(1, height + 1):
            v.set(x, FY + h, z, block)
    for i in range(24):
        ang = i * 15 + 7.5
        x, z = pos(ang, R - 1)
        lamp(v, x, FY, z, post, light, cap, 3)


def satellites(v, th, build):
    """vier Nebeninseln (O, S, W, N) mit Bruecken; build[i](v, x, z, i) baut darauf."""
    deck, slab, edge, post, light = th["bridge"]
    for i, ang in enumerate((0, 90, 180, 270)):
        x, z = pos(ang, SAT)
        v.island(x, z, SAT_R, FY, 34, th["tops"], th["soil"], th["rock"], seed=th["seed"] + i + 1, rough=0.1,
                 flat=SAT_R - 4, spikes=0.8)
        a, b = pos(ang, R - 2), pos(ang, SAT - SAT_R + 3)
        bridge(v, (a[0], FY, a[1]), (b[0], FY, b[1]), 7, 3, deck, slab, edge, slab, edge, post, light)
    for i, ang in enumerate((0, 90, 180, 270)):
        x, z = pos(ang, SAT)
        build[i](v, x, z, i)


def backdrop(v, th, deco, count=(0, 45, 90, 135, 180, 225, 270, 315), far=147, seed=9):
    """ferne Inseln; bringt Tiefe und den grossen Durchmesser. deco(v, x, y, z, r, i)."""
    rng = np.random.default_rng(seed)
    for i, ang in enumerate(count):
        cardinal = ang % 90 == 0
        r = float(11 + rng.integers(0, 5))
        dist = far if cardinal else far + 32 + rng.integers(0, 14)
        x, z = pos(ang + rng.uniform(-3, 3) if not cardinal else ang, dist)
        x, z = min(W - 4 - int(r), max(3 + int(r), x)), min(W - 4 - int(r), max(3 + int(r), z))
        y = FY + int(rng.integers(-24, 34))
        v.island(x, z, r, y, r * 1.8, th["tops"], th["soil"], th["rock"], seed=th["seed"] + 20 + i, rough=0.22,
                 spikes=1.0)
        deco(v, x, y, z, r, i)


def sea_of_clouds(v, top, low, light=None, n=60, ylow=10, yspan=16, seed=5):
    rng = np.random.default_rng(seed)
    for i in range(n):
        a, d = rng.random() * 6.283, 45 + math.sqrt(rng.random()) * 108
        x, z = C + d * math.cos(a), C + d * math.sin(a)
        y = ylow + rng.random() * yspan
        cloud(v, (min(W - 26, max(24, x)), y, min(W - 26, max(24, z))),
              (10 + rng.random() * 13, 2.2 + rng.random() * 2, 8 + rng.random() * 11), top, low, light, seed=i)


def platforms(v, block, slab, post, light, radius=33, height=4):
    """vier Podeste mit Treppenrampe auf den Diagonalen (zweite Kampfebene)."""
    for ang in (45, 135, 225, 315):
        x, z = pos(ang, radius)
        for dx in range(-4, 5):
            for dz in range(-4, 5):
                if abs(dx) + abs(dz) < 8:
                    v.set(x + dx, FY + height, z + dz, block)
        for sx in (-3, 3):
            for sz in (-3, 3):
                for h in range(1, height):
                    v.set(x + sx, FY + h, z + sz, post)
                v.set(x + sx, FY + height + 1, z + sz, light,
                      LANTERN if light.endswith("lantern") and light != "sea_lantern" else None)
        # Rampe zur Mitte hin: halbe Stufen
        ux, uz = math.cos(math.radians(ang)), math.sin(math.radians(ang))
        for i in range(height * 2):
            d = 4.0 + (height * 2 - i) * 1.0 - 1
            level = (i + 1) / 2
            for k in (-1.4, -0.7, 0, 0.7, 1.4):
                px, pz = int(round(x - ux * d * 1.0 - uz * k)), int(round(z - uz * d * 1.0 + ux * k))
                full = int(level)
                for h in range(1, full + 1):
                    v.set(px, FY + h, pz, block, keep=True)
                if level > full:
                    v.set(px, FY + full + 1, pz, slab, SLAB, keep=True)


def cover(v, inner, outer, r_in=19, r_out=47):
    """Deckungen: 8 kleine innen, 8 groessere aussen. inner/outer(v, x, z, i)."""
    for i in range(8):
        x, z = pos(i * 45 + 22.5, r_in)
        inner(v, x, z, i)
    for i, ang in enumerate((20, 70, 110, 160, 200, 250, 290, 340)):
        x, z = pos(ang, r_out)
        outer(v, x, z, i)


# ------------------------------------------------------------------ Bauteile
def boulder(v, x, z, r, mats, seed=0, y=FY + 1):
    sc = Sculpt(v)
    rng = np.random.default_rng(seed)
    sc.ellipsoid(V(x, y, z), (r, r * 0.85, r * 0.8), mats)
    for _ in range(3):
        o = V(x + rng.uniform(-r, r), y + rng.uniform(-0.5, r * 0.4), z + rng.uniform(-r, r))
        sc.ellipsoid(o, (r * 0.55,) * 3, mats)
    sc.bake()


def column(v, x, z, h, shaft, cap, st=None, broken=False, y=FY):
    for dx in (-1, 0, 1):
        for dz in (-1, 0, 1):
            v.set(x + dx, y + 1, z + dz, cap)
            if not broken:
                v.set(x + dx, y + h, z + dz, cap)
    for k in range(2, h):
        v.set(x, y + k, z, shaft, st)
        if not broken or k < h * 0.6:
            for dx, dz in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                v.set(x + dx, y + k, z + dz, shaft, st)


def wall_piece(v, x, z, ang, length, h, block, top=None):
    """kurze Mauer quer zur Richtung ang (Deckung), oben unregelmaessig."""
    ux, uz = -math.sin(math.radians(ang)), math.cos(math.radians(ang))
    for i in range(-length // 2, length // 2 + 1):
        px, pz = int(round(x + ux * i)), int(round(z + uz * i))
        hh = h - (1 if (i * 7) % 5 == 0 else 0)
        for k in range(1, hh + 1):
            v.set(px, FY + k, pz, top if top and k == hh else block)


def crates(v, x, z, blocks, seed=0):
    rng = np.random.default_rng(seed)
    for dx, dz, dy in ((0, 0, 1), (1, 0, 1), (0, 1, 1), (-1, 0, 1), (0, 0, 2), (1, 1, 1), (0, 1, 2), (0, 0, 3)):
        v.set(x + dx, FY + dy, z + dz, blocks[int(rng.integers(len(blocks)))])


def spike(v, x, y, z, h, r, mats, lean=(0.0, 0.0)):
    """spitzer Kristall/Felsdorn."""
    sc = Sculpt(v)
    sc.cone(V(x, y, z), V(x + lean[0], y + h, z + lean[1]), r, 0.3, mats)
    sc.bake()


def palm(v, x, y, z, h, seed=0, trunk="stripped_jungle_log", leaf="jungle_leaves"):
    rng = np.random.default_rng(seed)
    a = rng.random() * 6.283
    pts = [V(x + math.cos(a) * (t ** 2) * h * 0.25, y + t * h, z + math.sin(a) * (t ** 2) * h * 0.25)
           for t in np.linspace(0, 1, h + 1)]
    for p in pts:
        v.set(*p, trunk, LOG)
    top = pts[-1]
    for k in range(7):
        b = k * 2 * math.pi / 7 + a
        for i in range(1, 7):
            droop = -0.12 * i * i + 0.45 * i
            q = top + V(math.cos(b) * i, droop, math.sin(b) * i)
            v.set(*q, leaf, LEAF, keep=True)
            v.set(q[0], q[1] - (1 if i > 3 else 0), q[2], leaf, LEAF, keep=True)


def pine(v, x, y, z, h, leaf="spruce_leaves", trunk="spruce_log", snow=False):
    for k in range(h - 2):
        v.set(x, y + k, z, trunk, LOG)
    r = max(2.0, h * 0.32)
    for k in range(2, h + 1):
        t = (k - 2) / (h - 2)
        rr = r * (1 - t) + 0.6 - (0.9 if k % 3 == 0 else 0)
        v.disc(x, z, y + k, max(0.4, rr), leaf, LEAF, keep=True)
        if snow and k % 3 == 1 and rr > 1.4:
            v.disc(x, z, y + k + 1, rr - 0.8, "snow", None, keep=True)
    v.set(x, y + h + 1, z, leaf, LEAF)


def tower(v, x, y, z, r, h, wall, trim, roof, window="glowstone", roof_h=None):
    """runder Turm mit Fenstern, Zinnenkranz und Kegeldach. y = Bodenblock."""
    for k in range(1, h + 1):
        v.disc(x, z, y + k, r, wall, r0=r - 1.6)
        if k % 9 == 0:
            v.disc(x, z, y + k, r + 1, trim, r0=r - 1.6)
        if k % 9 in (4, 5):
            for a in range(0, 360, 90):
                v.set(x + round(r * math.cos(math.radians(a))), y + k, z + round(r * math.sin(math.radians(a))), window)
    v.disc(x, z, y + h + 1, r + 2, trim)
    for a in range(0, 360, 30):
        v.set(x + (r + 2) * math.cos(math.radians(a)), y + h + 2, z + (r + 2) * math.sin(math.radians(a)), wall)
    rh = roof_h or int(r * 2.2)
    for k in range(rh):
        rr = (r + 1) * (1 - k / rh)
        v.disc(x, z, y + h + 2 + k, rr, roof, r0=max(-1.0, rr - 2.0))
    v.set(x, y + h + rh + 2, z, trim)
    for k in range(3, 6):
        v.set(x, y + h + rh + k, z, "end_rod", UP)


def house(v, x, y, z, w, d, h, wall, frame, roof, roof_slab):
    """Haus mit Fachwerk und Satteldach; y = Bodenblock."""
    for dx in range(-w, w + 1):
        for dz in range(-d, d + 1):
            edge = abs(dx) == w or abs(dz) == d
            corner = abs(dx) == w and abs(dz) == d
            v.set(x + dx, y, z + dz, "cobblestone")
            if not edge:
                continue
            for k in range(1, h + 1):
                name = frame if corner or k == h or (abs(dx) == w and dz == 0) or (abs(dz) == d and dx == 0) else wall
                if k in (2, 3) and not corner and (dx % 3 == 0 and dz % 3 == 0 or (abs(dz) == d and abs(dx) == 2)):
                    name = "glowstone"
                v.set(x + dx, y + k, z + dz, name)
    for k in range(w + 2):
        top = y + h + 1 + k
        for dz in range(-d - 1, d + 2):
            for s in (-1, 1):
                xx = x + s * (w + 1 - k)
                v.set(xx, top, z + dz, roof)
            if abs(dz) == d and k < w:
                for dx in range(-(w - k), w - k + 1):
                    v.set(x + dx, top, z + dz, wall)
    for dz in range(-d - 1, d + 2):
        v.set(x, y + h + w + 3, z + dz, roof_slab, SLAB)


def pyramid(v, x, y, z, half, steps, trim=None, cap="gold_block", inner="sandstone"):
    """Stufenpyramide; steps = Materialien im Wechsel je Stufenring."""
    k = 0
    h = half
    while h > 1:
        name = steps[k % len(steps)]
        v.fill(x - h, y + k + 1, z - h, x + h, y + k + 1, z + h, name)
        if trim and k % 5 == 4:
            v.fill(x - h, y + k + 1, z - h, x + h, y + k + 1, z + h, trim)
        k += 1
        h -= 1
    for i in range(4):
        v.fill(x - 1 + i // 2, y + k + i, z - 1 + i // 2, x + 1 - i // 2, y + k + i, z + 1 - i // 2, cap)


def statue_base(v, x, z, half, height, body, edge, light, y=FY):
    for k in range(1, height + 1):
        h = half - (1 if 1 < k < height else 0)
        for dx in range(-h, h + 1):
            for dz in range(-h, h + 1):
                v.set(x + dx, y + k, z + dz, edge if (abs(dx) == h and abs(dz) == h) or k == height else body)
    for sx in (-1, 1):
        for sz in (-1, 1):
            v.set(x + sx * half, y + height + 1, z + sz * half, light)
    return y + height + 1


def flora(v, names, r0=10, r1=R - 3, count=260, seed=3, on=("grass_block", "moss_block"), states=None):
    scatter(v, FY, C, C, r0, r1, names, count, seed, on, states)


def light_ring():
    """Nebellichter: Mitte, Deckungen, Nebeninseln."""
    out = [(C, FY + 14, C)]
    for a in range(0, 360, 45):
        x, z = pos(a + 22.5, 29)
        out.append((x, FY + 5, z))
    for a in range(0, 360, 45):
        x, z = pos(a, 54)
        out.append((x, FY + 7, z))
    for a in (0, 90, 180, 270):
        x, z = pos(a, SAT)
        out.append((x, FY + 12, z))
    return out


def done(v):
    return v, {"lights": light_ring()}
