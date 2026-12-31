"""Nacht-Lobby: Leere mit Riesenkristall in zwei Titanenhaenden, Waechtern, Drache und Mond."""
import math

import numpy as np

from common import *
import figures as F
from voxel import Sculpt, V, spline, hash01, profile

ROCK = ["black_concrete", "blackstone", "deepslate", "deepslate", "cobbled_deepslate", "tuff", "polished_deepslate"]
DARK = ["black_concrete", "blackstone", "polished_blackstone", "deepslate_tiles", "polished_deepslate", "cobbled_deepslate", "tuff"]
HAND = ["blackstone", "deepslate", "cobbled_deepslate", "tuff", "andesite", "stone", "polished_andesite"]
PURPLE = ["obsidian", "purple_concrete", "purple_concrete", "amethyst_block", "purpur_block"]
GOLD = ["brown_terracotta", "yellow_terracotta", "raw_gold_block", "gold_block"]
GLOW = ("flat", "pearlescent_froglight")
UP = {"minecraft:block_face": "up"}


def arena_floor(v):
    def floor(d, ang, x, z):
        r = math.radians(ang)
        # Sechsstern aus zwei Dreiecken
        star = False
        for off in (0, 60):
            k = max(math.cos(r - math.radians(off + i * 120 + 90)) for i in range(3))
            if abs(d * k - 17) < 0.8 and d < 35:
                star = True
        if star:
            return "pearlescent_froglight" if int(ang / 3) % 4 == 0 else "amethyst_block"
        if 35 <= d < 36.5:
            return "crying_obsidian"
        if 36.5 <= d < 38:
            return "gilded_blackstone" if int(ang // 4) % 3 == 0 else "polished_blackstone_bricks"
        if 50 <= d < 51.5:
            return "purpur_block" if int(ang // 3) % 2 else "crying_obsidian"
        if 57 <= d:
            return "chiseled_polished_blackstone" if int(ang // 3) % 3 == 0 else "polished_blackstone"
        if d < 9:
            return "obsidian" if int(d) % 3 else "crying_obsidian"
        spoke = abs(((ang + 15) % 30) - 15) * d / 57.3
        if 38 <= d < 57 and spoke < 0.7:
            return "purple_concrete"
        h = hash01(x, 0, z, 6)
        if 38 <= d < 50:
            return "sculk" if h > 0.9 else ("deepslate_tiles" if int(d) % 4 else "polished_deepslate")
        if 51.5 <= d < 57:
            return "deepslate_bricks" if h > 0.25 else "cracked_deepslate_bricks"
        return "polished_blackstone_bricks" if (int(d) + int(ang // 12)) % 2 else "deepslate_tiles"
    v.pattern(C, C, FY, 62, floor)
    for i in range(12):
        x, _, z = polar(i * 30 + 15, 46)
        v.set(x, FY, z, "pearlescent_froglight", LOG)


def crystal(v):
    cy = FY + 50
    sc = Sculpt(v)
    sc.octahedron(V(C, cy, C), 13, 25, 13, ["obsidian", "purple_concrete", "purple_concrete", "amethyst_block", "purpur_block", "magenta_concrete"])
    for ax, az in ((13, 0), (-13, 0), (0, 13), (0, -13)):
        sc.chain([V(C, cy + 25, C), V(C + ax, cy, C + az), V(C, cy - 25, C)], [0.9, 0.9, 0.9], GLOW)
    sc.chain([V(C + 13, cy, C), V(C, cy, C + 13), V(C - 13, cy, C), V(C, cy, C - 13), V(C + 13, cy, C)], [0.9] * 5, GLOW)
    sc.bake()
    for k, (R, nrm, mats) in enumerate(((24, (0.35, 1.0, 0.15), GOLD), (31, (-0.3, 1.0, -0.4), PURPLE))):
        sc = Sculpt(v)
        sc.torus(V(C, cy, C), R, 1.1, mats, nrm)
        sc.bake()
    for i in range(10):
        a = i * 2 * math.pi / 10
        sc = Sculpt(v)
        sc.octahedron(V(C + 19 * math.cos(a), cy + 17 * math.sin(a * 3) * 0.6, C + 19 * math.sin(a)), 1.8, 4.2, 1.8,
                      ["purple_concrete", "amethyst_block", "purpur_block", "magenta_concrete"])
        sc.bake()
    for k in range(5, 25, 1):
        v.set(C, cy - 25 - k + 4, C, "end_rod", {"facing_direction": 1}, keep=True)


def titan_hands(v):
    for s in (-1, 1):
        wrist = V(C + s * 25, FY + 24, C)
        sc = Sculpt(v)
        sc.chain([V(C + s * 38, FY - 3, C), V(C + s * 33, FY + 9, C), wrist + V(s * 2, -5, 0)], [9.5, 6.6, 6.2], HAND)
        for y, rr in ((FY + 9, 8.2), (FY + 15, 7.6)):
            sc.torus(V(C + s * (33 - (y - FY - 9) * 0.6), y, C), rr, 1.3, GOLD, (-s * 0.55, 1, 0))
        sc.bake()
        F.hand(v, wrist, V(-s, 0.35, 0), V(-s * 0.35, 1, 0), 33, HAND, thumb_side=s)
        for i in range(10):                              # leuchtende Risse am Unterarm
            a = i * 0.63
            x, y, z = int(C + s * 36 - s * 1.2 * i), FY + 2 + i, int(C + 7 * math.cos(a))
            if not v.empty(x, y, z):
                v.set(x, y, z, "crying_obsidian")


def obelisk(v, x, y, z, h, w=3):
    for k in range(h):
        r = w if k < h * 0.12 else max(1, int(round(w - 1 - (w - 1) * max(0, k - h * 0.75) / (h * 0.25))))
        for dx in range(-r, r + 1):
            for dz in range(-r, r + 1):
                edge = abs(dx) == r and abs(dz) == r
                rune = (dx == 0 or dz == 0) and k % 5 == 2 and k < h * 0.75 and max(abs(dx), abs(dz)) == r
                v.set(x + dx, y + 1 + k, z + dz, "pearlescent_froglight" if rune else
                      "polished_blackstone" if edge else "gilded_blackstone" if k % 9 == 8 else "obsidian")
    v.set(x, y + h + 1, z, "crying_obsidian")
    v.set(x, y + h + 3, z, "amethyst_block")
    v.set(x, y + h + 4, z, "amethyst_cluster", UP)
    for dx, dz in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        v.set(x + dx, y + h + 3, z + dz, "purple_stained_glass")


def crystal_cluster(v, x, y, z, size, seed):
    rng = np.random.default_rng(seed)
    sc = Sculpt(v)
    for i in range(6):
        a = i * 1.05 + rng.random()
        lean = 0 if i == 0 else 0.35 + rng.random() * 0.45
        ln = size * (1.0 if i == 0 else 0.4 + rng.random() * 0.4)
        base = V(x + math.cos(a) * lean * 3, y, z + math.sin(a) * lean * 3)
        tip = base + V(math.cos(a) * lean * ln, ln, math.sin(a) * lean * ln)
        mats = ["purple_concrete", "amethyst_block", "purpur_block", "magenta_concrete"]
        sc.capsule(base, base * 0.3 + tip * 0.7, size * 0.14, size * 0.12, mats)
        sc.capsule(base * 0.3 + tip * 0.7, tip, size * 0.12, 0.2, mats)
        sc.ellipsoid(tip, (0.9, 0.9, 0.9), GLOW)
    sc.bake()


def guardian(v, ang, dist, h):
    x, _, z = polar(ang, dist)
    for k, r in enumerate((9, 8, 8, 8, 8, 9)):
        v.disc(x, z, FY + 1 + k, r, "polished_blackstone_bricks" if k in (0, 5) else
               "gilded_blackstone" if k == 4 else "deepslate_tiles")
    for i in range(6):
        a = i * math.pi / 3
        v.set(x + 8 * math.cos(a), FY + 7, z + 8 * math.sin(a), "soul_lantern", LANTERN)
    F.knight(v, (x, FY + 7, z), (C - x, C - z + 18), h, DARK, ["purple_concrete", "amethyst_block", "purpur_block"],
             ["black_wool", "purple_terracotta", "purple_wool", "purple_wool"], PURPLE, ("flat", "pearlescent_froglight"))


def void_dragon(v):
    # Saeule im Westen, um die sich der Drache windet
    x, _, z = polar(200, 104)
    v.island(x, z, 20, FY, 46, ["blackstone", "sculk"], ["blackstone"], ROCK, seed=71, rough=0.2, hills=1)
    sc = Sculpt(v)
    sc.chain([V(x, FY, z), V(x + 2, FY + 24, z), V(x - 1, FY + 50, z), V(x, FY + 66, z)], [8, 5.5, 3.8, 1.2], DARK[:5])
    for k in range(5):
        a = k * 1.3
        sc.capsule(V(x, FY + 10 + k * 9, z), V(x + 9 * math.cos(a), FY + 18 + k * 9, z + 9 * math.sin(a)), 1.8, 0.4, DARK[:5])
    sc.bake()
    pts = []
    for i in range(15):
        t = i / 14
        a = math.radians(100 + t * 560)
        r = 12.5 - 3 * t
        pts.append(V(x + r * math.cos(a), FY + 6 + 56 * t, z + r * math.sin(a)))
    pts += [V(x + 7, FY + 68, z + 2), V(x + 13, FY + 73, z + 1), V(x + 20, FY + 72, z)]
    F.dragon(v, pts, 4.4, ["black_concrete", "black_concrete", "blackstone", "deepslate_tiles", "polished_deepslate"],
             ["purple_terracotta", "purple_concrete", "purpur_block"], ["obsidian", "crying_obsidian"],
             ["obsidian", "purple_concrete", "purple_concrete", "magenta_concrete"], GLOW, wing_t=0.7,
             wing_span=30.0, head_dir=(1, -0.2, 0.1))


def moon(v):
    c = (C + 62, FY + 82, C - 128)
    reg = v.region((c[0] - 20, c[1] - 20, c[2] - 20), (c[0] + 20, c[1] + 20, c[2] + 20))
    sl, x, y, z = reg
    d = np.sqrt((x - c[0]) ** 2 + (y - c[1]) ** 2 + (z - c[2]) ** 2)
    m = d <= 19
    n = v.noise.n3(x, y, z, 7.0)
    n2 = v.noise.n3(x + 50, y, z, 3.0)
    val = np.clip(n * 1.5 - 0.35 + (n2 - 0.5) * 0.5, 0, 0.999)
    mat = v.shade(["stone", "polished_andesite", "diorite", "calcite", "sea_lantern", "sea_lantern", "end_stone"], val)
    view = v.a[sl]
    view[m] = mat[m]


def outer_island(v, ang, dist, r, kind, seed):
    x, _, z = polar(ang, dist)
    x, z = min(W - r - 4, max(r + 3, x)), min(W - r - 4, max(r + 3, z))
    v.island(x, z, r, FY, r * 1.7, ["blackstone", "sculk", "blackstone"], ["blackstone", "deepslate"], ROCK,
             seed=seed, rough=0.14, flat=r)
    v.disc(x, z, FY, r * 0.66, "deepslate_tiles")
    v.disc(x, z, FY, r * 0.66, "crying_obsidian", r0=r * 0.66 - 1.3)
    if kind == "crystals":
        crystal_cluster(v, x, FY + 1, z, 22, seed)
    elif kind == "obelisks":
        obelisk(v, x, FY, z, 30, 4)
        for i in range(4):
            a = i * math.pi / 2 + 0.78
            obelisk(v, int(x + r * 0.55 * math.cos(a)), FY, int(z + r * 0.55 * math.sin(a)), 13, 2)
    else:
        for i in range(10):
            a = i * math.pi / 5
            px, pz = int(x + r * 0.6 * math.cos(a)), int(z + r * 0.6 * math.sin(a))
            h = 14 if i % 3 else 8
            v.fill(px - 1, FY + 1, pz - 1, px, FY + h, pz, "polished_blackstone")
            v.fill(px - 1, FY + h, pz - 1, px, FY + h, pz, "gilded_blackstone")
            v.set(px, FY + h + 1, pz, "soul_lantern", LANTERN)
        sc = Sculpt(v)
        sc.torus(V(x, FY + 13, z), r * 0.34, 1.6, PURPLE, (math.cos(math.radians(ang)), 0, math.sin(math.radians(ang))))
        sc.torus(V(x, FY + 13, z), r * 0.34 - 3, 0.7, GLOW, (math.cos(math.radians(ang)), 0, math.sin(math.radians(ang))))
        sc.bake()
    underside_decor(v, x, z, r, seed, chains=6, glow=None, count=0)
    for i in range(int(r * 1.3)):
        a, d = (i * 2.4) % 6.283, r * (0.72 + 0.22 * ((i * 7) % 5) / 5)
        px, pz = int(x + d * math.cos(a)), int(z + d * math.sin(a))
        yy = v.top_y(px, pz, FY + 4)
        if yy == FY and i % 2 == 0:
            v.set(px, FY + 1, pz, "amethyst_block" if i % 6 == 0 else "amethyst_cluster", None if i % 6 == 0 else UP)


def build():
    v = Vox(W, H, seed=37)
    v.island(C, C, 62, FY, 58, ["blackstone"], ["blackstone", "deepslate"], ROCK, seed=21, rough=0.06, flat=62)
    arena_floor(v)
    outer = [(0, 112, 26, "portal"), (90, 112, 26, "obelisks"), (270, 114, 28, "crystals"), (145, 116, 21, "crystals"),
             (35, 116, 21, "obelisks")]
    for i, (ang, dist, r, kind) in enumerate(outer):
        outer_island(v, ang, dist, r, kind, 50 + i)
    for ang, p1 in ((0, 90), (90, 90), (270, 90)):
        bridge(v, polar(ang, 56), polar(ang, p1), 9, 6, "polished_blackstone_bricks", "polished_blackstone_brick_slab",
               "chiseled_polished_blackstone", "polished_blackstone_slab", "blackstone", "nether_brick_fence", "soul_lantern")

    # Rand: Zinnen, Ketten, Seelenlaternen
    for x, z in rim_cells(v, FY, C, C, 62):
        ang = math.degrees(math.atan2(z - C, x - C)) % 360
        if min(abs(x - C), abs(z - C)) <= 5 and max(abs(x - C), abs(z - C)) > 40:
            continue
        if not v.empty(x, FY + 1, z):
            continue
        v.set(x, FY + 1, z, "polished_blackstone_wall")
        if int(ang) % 18 < 3:
            v.fill(x, FY + 1, z, x, FY + 3, z, "polished_blackstone_bricks")
            v.set(x, FY + 4, z, "soul_lantern", LANTERN)

    crystal(v)
    titan_hands(v)
    for ang in (45, 135, 225, 315):
        guardian(v, ang, 47, 30)
    # Seher im Norden, gegenueber vom Spawn
    for k, r in enumerate((11, 10, 10, 10, 11)):
        v.disc(C, C - 50, FY + 1 + k, r, "gilded_blackstone" if k == 3 else "polished_blackstone_bricks")
    F.wizard(v, (C, FY + 6, C - 50), (0, 1), 46, ["black_wool", "purple_terracotta", "purple_concrete", "purple_wool"],
             GOLD, ["deepslate", "cobbled_deepslate", "tuff"], ["light_gray_wool", "white_wool"],
             ["blackstone", "polished_blackstone"], GLOW, ("flat", "verdant_froglight"))
    void_dragon(v)
    moon(v)

    # Zackenkranz aus der Tiefe
    rng = np.random.default_rng(8)
    sc = Sculpt(v)
    tips = []
    for i in range(30):
        a = i * 2 * math.pi / 30 + rng.random() * 0.12
        r = 140 + rng.random() * 14
        x, z = C + r * math.cos(a), C + r * math.sin(a)
        x, z = min(W - 10, max(9, x)), min(W - 10, max(9, z))
        top = FY - 8 + rng.random() * 46
        lean = V(-math.cos(a), 0, -math.sin(a)) * (4 + rng.random() * 9)
        base = V(x, 8, z)
        tip = V(x, top, z) + lean
        mid = base * 0.45 + tip * 0.55 - lean * 0.35
        sc.chain([base, mid, tip], [6.5 + rng.random() * 3, 3.6, 0.5], DARK[:6])
        tips.append(tip)
    sc.bake()
    for i, t in enumerate(tips):
        x, y, z = int(t[0]), int(t[1]), int(t[2])
        v.set(x, y + 1, z, "crying_obsidian")
        if i % 2 == 0:
            v.set(x, y + 3, z, "amethyst_block")
            for dx, dy, dz in ((1, 3, 0), (-1, 3, 0), (0, 3, 1), (0, 3, -1), (0, 4, 0), (0, 2, 0)):
                v.set(x + dx, y + dy, z + dz, "purple_stained_glass")

    # schwebende Splitter und Truemmer
    for i in range(90):
        a, d = rng.random() * 6.283, 66 + math.sqrt(rng.random()) * 84
        x, z = C + d * math.cos(a), C + d * math.sin(a)
        y = FY - 34 + rng.random() * 90
        s = 1.2 + rng.random() * 2.8
        if not (8 < x < W - 8 and 8 < z < W - 8):
            continue
        reg = v.region((x - s - 2, y - s * 2 - 2, z - s - 2), (x + s + 2, y + s * 2 + 2, z + s + 2))
        if reg is None or v.a[reg[0]].any():
            continue
        sc = Sculpt(v)
        if i % 4 == 0:
            sc.octahedron(V(x, y, z), s, s * 2.2, s, ["purple_concrete", "amethyst_block", "purpur_block", "magenta_concrete"])
            sc.ellipsoid(V(x, y + s * 2.2, z), (0.8, 0.8, 0.8), GLOW)
        else:
            sc.octahedron(V(x, y, z), s * 1.3, s * 1.7, s * 1.1, ROCK[1:6])
        sc.bake()
    # Sterne
    for i in range(520):
        a, d = rng.random() * 6.283, 40 + math.sqrt(rng.random()) * 118
        x, z = int(C + d * math.cos(a)), int(C + d * math.sin(a))
        y = int(FY + 44 + rng.random() * 66)
        if v.inside(x, y, z) and v.empty(x, y, z) and v.empty(x, y - 1, z) and v.empty(x, y + 1, z):
            v.set(x, y, z, "end_rod", {"facing_direction": 1})
    underside_decor(v, C, C, 60, 14, chains=34, glow=None, count=0)
    # Nebelschwaden tief unten
    for i in range(44):
        a, d = rng.random() * 6.283, 46 + math.sqrt(rng.random()) * 110
        x, z = C + d * math.cos(a), C + d * math.sin(a)
        cloud(v, (min(W - 24, max(22, x)), 6 + rng.random() * 10, min(W - 24, max(22, z))),
              (10 + rng.random() * 14, 1.6 + rng.random() * 1.6, 8 + rng.random() * 12),
              "purple_wool", "black_wool", "pearlescent_froglight", seed=i)

    spawns = [(C + dx, FY + 1, C + 53) for dx in (-3, -1, 0, 1, 3)]
    lights = [polar(a, r, FY + h) for a, r, h in (
        (90, 50, 3), (60, 40, 4), (120, 40, 4), (0, 46, 4), (180, 46, 4), (30, 50, 6), (150, 50, 6), (270, 30, 8),
        (90, 20, 20), (270, 20, 20), (0, 12, 34), (180, 12, 34), (0, 0, 22), (0, 0, 80), (90, 75, 10), (0, 75, 10),
        (270, 75, 10), (90, 112, 8), (0, 112, 8), (270, 114, 12), (200, 90, 40), (270, 50, 40))]
    return v, {"spawns": spawns, "lights": lights}
