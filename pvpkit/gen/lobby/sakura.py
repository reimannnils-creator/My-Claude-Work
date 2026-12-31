"""Sakura-Lobby: riesiger Kirschbaum, Koi-Fluss, Torii-Alleen, Pagoden, Kitsune und Samurai."""
import math

import numpy as np

from common import *
from voxel import profile
import figures as F
from voxel import Sculpt, V, spline, hash01

ROCK = ["deepslate", "cobbled_deepslate", "tuff", "andesite", "stone", "stone", "andesite", "polished_andesite"]
PINK = ["cherry_leaves"]
TRUNK = ["dark_oak_wood", "dark_oak_wood", "spruce_wood", "spruce_wood", "stripped_dark_oak_wood"]


def terrain(v):
    nz = v.noise
    R = 152
    x, z = np.meshgrid(np.arange(W, dtype=float), np.arange(W, dtype=float), indexing="ij")
    d = np.hypot(x - C, z - C)
    inside = d <= R * (1 + 0.05 * (nz.n2(x, z, 24.0) - 0.5) * 2)
    # flache Mitte, Huegel nach aussen, Gebirgskranz am Rand
    hills = np.clip((d - 92) / 20, 0, 1) * (nz.n2(x + 40, z, 26.0) - 0.35) * 12
    ring = np.clip(1 - np.abs(d - 134) / 17, 0, 1) ** 1.3 * (8 + 46 * nz.n2(x, z + 80, 15.0, 4) ** 2)
    gap = np.minimum(np.abs(x - C), np.abs(z - C))          # Taeler auf den Achsen
    ring *= np.clip((gap - 6) / 16, 0.0, 1)
    htop = np.floor(FY + np.maximum(hills, 0) + ring)
    t = np.clip(d / R, 0, 1)
    hbot = np.floor(FY - 3 - 34 * np.clip(1 - t ** 2, 0, 1) ** 0.8 * (0.5 + nz.n2(x + 9, z + 9, 18.0))
                    - np.clip(nz.n2(x, z, 6.0, 2) - 0.6, 0, 1) * 70)
    hbot = np.clip(hbot, 2, FY - 3)
    y = np.arange(0, H)[None, :, None]
    mask = inside[:, None, :] & (y >= hbot[:, None, :]) & (y <= htop[:, None, :])
    xs, ys, zs = np.nonzero(mask)
    top = htop[xs, zs]
    below = top - ys
    h = hash01(xs, ys, zs, 2)
    n3 = nz.n3(xs, ys, zs, 4.0)
    frac = np.clip((ys - 25) / 70.0 + (n3 - 0.5) * 0.4 + (h - 0.5) * 0.1, 0, 0.999)
    mat = v.shade(ROCK, frac)
    soil = (below >= 1) & (below <= 3)
    mat[soil] = v.id("dirt")
    surface = below == 0
    patch = nz.n2(xs, zs, 9.0)
    grass = np.where(patch > 0.62, v.id("moss_block"), v.id("grass_block"))
    mat[surface] = grass[surface]
    # Gebirge: Fels und Schnee mit Schattierung
    high = ys > FY + 14 + (n3 - 0.5) * 8
    rocky = high & (below <= 2)
    mat[rocky] = v.shade(["cobbled_deepslate", "tuff", "andesite", "stone", "polished_andesite", "diorite"],
                         np.clip((ys - FY - 10) / 34.0 + (h - 0.5) * 0.25, 0, 0.999))[rocky]
    snow = (ys > FY + 29 + (n3 - 0.5) * 10) & (below <= 1)
    mat[snow] = v.id("snow")
    v.a[xs, ys, zs] = mat


def river(v):
    for x in range(W):
        for z in range(W):
            d = math.hypot(x - C, z - C)
            wob = 4 * math.sin(math.atan2(z - C, x - C) * 6)
            off = d - (66 + wob)
            if abs(off) <= 6:
                v.a[x, FY + 1 :, z] = 0
                depth = 3 if abs(off) <= 4 else 2
                for k in range(depth):
                    v.set(x, FY - k, z, "water", STILL)
                v.set(x, FY - depth, z, "prismarine_bricks" if (x + z) % 7 else "sea_lantern")
                v.set(x, FY - depth - 1, z, "stone")
                if abs(off) > 4.5 and hash01(x, 0, z, 4) > 0.55:
                    v.set(x, FY, z, "mossy_cobblestone")
                    v.set(x, FY - 1, z, "stone")
                elif hash01(x, 1, z, 5) > 0.975:
                    v.set(x, FY + 1, z, "waterlily")


def paths(v):
    def put(x, z, edge):
        y = FY
        name = "polished_andesite" if edge else ("stone_bricks" if hash01(x, 0, z, 8) > 0.25 else "mossy_stone_bricks")
        v.set(x, y, z, name)
        v.fill(x, y + 1, z, x, y + 3, z, "air")
    for k in range(20, 146):
        for off in range(-4, 5):
            for x, z in ((C + off, C + k), (C + off, C - k), (C + k, C + off), (C - k, C + off)):
                if v.get(x, FY, z) != "minecraft:water" and v.get(x, FY + 1, z) != "minecraft:waterlily":
                    put(x, z, abs(off) == 4)
    for r in (30, 98):
        for x in range(C - r - 4, C + r + 5):
            for z in range(C - r - 4, C + r + 5):
                off = math.hypot(x - C, z - C) - r
                if abs(off) <= 3 and v.get(x, FY, z) != "minecraft:water":
                    put(x, z, abs(off) > 2)

    def court(d, a, x, z):
        if d <= 19:
            return None
        if d <= 20.5:
            return "polished_blackstone_bricks"
        if d <= 27:
            return "polished_diorite" if (int(d) + int(a // 10)) % 2 else "calcite"
        return "polished_andesite" if d <= 28.5 else None
    v.pattern(C, C, FY, 28.5, court)


def great_tree(v):
    rng = np.random.default_rng(77)
    sc = Sculpt(v)
    trunk = [V(C, FY, C), V(C - 2, FY + 12, C + 1), V(C + 2, FY + 23, C - 1), V(C, FY + 34, C)]
    sc.chain(trunk, [8.5, 5.5, 4.6, 3.6], TRUNK)
    for i in range(9):                                        # Wurzeln
        a = i * 2 * math.pi / 9 + 0.2
        sc.chain([V(C + 4 * math.cos(a), FY + 6, C + 4 * math.sin(a)),
                  V(C + 10 * math.cos(a), FY + 1.5, C + 10 * math.sin(a)),
                  V(C + 17 * math.cos(a + 0.2), FY, C + 17 * math.sin(a + 0.2))], [3.0, 1.9, 0.6], TRUNK)
    crowns = []
    for i in range(11):
        a = i * 2 * math.pi / 11 + rng.random() * 0.4
        start = trunk[1 + i % 3]
        reach = 20 + rng.random() * 17
        end = V(C + reach * math.cos(a), FY + 26 + rng.random() * 20, C + reach * math.sin(a))
        mid = start * 0.45 + end * 0.55 + V(0, 8, 0)
        pts = spline([start, mid, end], 2.0)
        sc.chain(pts, profile(len(pts), [(0, 3.2), (1, 0.8)]), TRUNK)
        crowns.append(end)
        crowns.append(mid + V(0, 4, 0))
    top = V(C, FY + 49, C)
    sc.chain([trunk[-1], V(C + 1, FY + 42, C + 1), top], [3.6, 2.4, 1.0], TRUNK)
    crowns += [top, V(C + 9, FY + 46, C - 6), V(C - 10, FY + 45, C + 7)]
    sc.bake()
    for i, c in enumerate(crowns):
        r = 8 + rng.random() * 6
        blob(v, c + V(0, 2, 0), (r, r * 0.55, r), "cherry_leaves", LEAF, 0.16, 100 + i)
    # haengende Bluetenstraehnen und Laternen
    done = 0
    for _ in range(4000):
        x, z = int(C + rng.integers(-40, 41)), int(C + rng.integers(-40, 41))
        col = np.nonzero(v.a[x, FY + 16: FY + 70, z])[0]
        if not len(col):
            continue
        y = FY + 16 + int(col[0])
        if v.get(x, y, z) != "minecraft:cherry_leaves":
            continue
        if done % 9 == 0:
            n = int(rng.integers(3, 9))
            for k in range(1, n + 1):
                v.set(x, y - k, z, "iron_chain", LOG, keep=True)
            v.set(x, y - n - 1, z, "lantern", HANGING, keep=True)
        else:
            for k in range(1, int(rng.integers(2, 6))):
                v.set(x, y - k, z, "cherry_leaves", LEAF, keep=True)
        done += 1
        if done >= 330:
            break
    v.disc(C, C, FY + 1, 19, "polished_andesite", r0=16.5, keep=True)
    v.disc(C, C, FY + 2, 19, "stone_brick_slab", SLAB, r0=17.5, keep=True)
    for k in range(4):                                        # Durchgaenge
        for off in range(-3, 4):
            for d in range(16, 21):
                for x, z in ((C + off, C + d), (C + off, C - d), (C + d, C + off), (C - d, C + off)):
                    v.set(x, FY + 1, z, "air")
                    v.set(x, FY + 2, z, "air")


def torii(v, cx, cz, along_x, width=7, height=13):
    """Tor quer zum Weg; along_x = der Weg laeuft entlang x."""
    def at(off, y, depth, name, st=None):
        x, z = (cx + depth, cz + off) if along_x else (cx + off, cz + depth)
        v.set(x, y, z, name, st)
    for s in (-1, 1):
        for y in range(FY + 1, FY + height + 1):
            for a in (0, 1):
                for b in (0, 1):
                    at(s * width + a * -s, y, b, "polished_blackstone" if y == FY + 1 else "stripped_mangrove_wood")
    for off in range(-width - 3, width + 4):
        lift = 1 if abs(off) > width + 1 else 0
        for b in (0, 1):
            at(off, FY + height + 1 + lift, b, "red_nether_brick")
            at(off, FY + height + 2 + lift, b, "blackstone")
        if abs(off) <= width + 1:
            for b in (0, 1):
                at(off, FY + height - 3, b, "mangrove_planks")
    for y in range(FY + height - 2, FY + height + 1):
        at(0, y, 0, "gold_block" if y == FY + height - 1 else "mangrove_planks")
    for off in (-width + 3, width - 3):
        at(off, FY + height - 4, 0, "iron_chain", LOG)
        at(off, FY + height - 5, 0, "lantern", HANGING)


def stone_lantern(v, x, z):
    y = v.top_y(x, z, FY + 6)
    if y is None or v.get(x, y, z) == "minecraft:water":
        return
    v.set(x, y + 1, z, "polished_andesite")
    v.set(x, y + 2, z, "andesite_wall")
    v.set(x, y + 3, z, "ochre_froglight", {"pillar_axis": "y"})
    v.set(x, y + 4, z, "stone_brick_slab", SLAB)


def pagoda(v, cx, cz, tiers=5, base=13):
    y = FY
    v.fill(cx - base - 3, y + 1, cz - base - 3, cx + base + 3, y + 40, cz + base + 3, "air")
    v.fill(cx - base - 2, y, cz - base - 2, cx + base + 2, y + 1, cz + base + 2, "stone_bricks")
    y += 2
    for k in range(tiers):
        h = base - 2 - k * 2
        height = 7 if k == 0 else 5
        for dy in range(height):
            for i in range(-h, h + 1):
                for x, z in ((cx + i, cz - h), (cx + i, cz + h), (cx - h, cz + i), (cx + h, cz + i)):
                    post = abs(i) == h or (abs(i) == h // 2)
                    door = k == 0 and abs(i) <= 2 and dy < 4
                    window = 1 <= dy <= height - 3 and 1 < abs(i) < h - 1 and abs(i) != h // 2
                    if door:
                        continue
                    v.set(x, y + dy, z, "stripped_mangrove_wood" if post else
                          "ochre_froglight" if window and k % 2 == 0 and i % 2 == 0 else
                          "shroomlight" if window and i % 4 == 1 else "white_concrete")
        y += height
        for ring, (ext, lift, name) in enumerate(((4, 0, "deepslate_tiles"), (2, 1, "deepslate_tiles"), (0, 2, "deepslate_bricks"))):
            e = h + ext
            for x in range(cx - e, cx + e + 1):
                for z in range(cz - e, cz + e + 1):
                    if max(abs(x - cx), abs(z - cz)) >= e - 2:
                        v.set(x, y + lift, z, name)
        e = h + 4
        for sx in (-1, 1):
            for sz in (-1, 1):
                v.set(cx + sx * e, y + 1, cz + sz * e, "deepslate_tiles")
                v.set(cx + sx * (e + 1), y + 1, cz + sz * (e + 1), "deepslate_tiles")
                v.set(cx + sx * (e + 1), y + 2, cz + sz * (e + 1), "gold_block")
                v.set(cx + sx * e, y - 1, cz + sz * e, "iron_chain", LOG)
                v.set(cx + sx * e, y - 2, cz + sz * e, "lantern", HANGING)
        for i in range(-h - 4, h + 5):
            for x, z in ((cx + i, cz - h - 4), (cx + i, cz + h + 4), (cx - h - 4, cz + i), (cx + h + 4, cz + i)):
                v.set(x, y, z, "mangrove_planks")
        y += 3
    v.fill(cx - 1, y, cz - 1, cx + 1, y, cz + 1, "gold_block")
    v.fill(cx, y + 1, cz, cx, y + 7, cz, "gold_block")
    for k in (2, 4, 6):
        for dx, dz in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            v.set(cx + dx, y + k, cz + dz, "gold_block")
    v.set(cx, y + 8, cz, "sea_lantern")
    v.set(cx, y + 9, cz, "end_rod", {"facing_direction": 1})


def pedestal(v, x, z, r, height):
    for y in range(FY + 1, FY + height + 1):
        rr = r - (0 if y in (FY + 1, FY + height) else 1)
        name = "polished_blackstone_bricks" if y == FY + 1 else "gold_block" if y == FY + height - 1 else "stone_bricks"
        v.disc(x, z, y, rr, name)
    v.disc(x, z, FY + height, r - 1, "polished_andesite")
    for i in range(8):
        a = i * math.pi / 4
        v.set(x + (r - 0.5) * math.cos(a), FY + height + 1, z + (r - 0.5) * math.sin(a), "ochre_froglight", LOG)


def koi_pond(v, cx, cz, r):
    v.fill(cx - r - 3, FY + 1, cz - r - 3, cx + r + 3, FY + 45, cz + r + 3, "air")
    v.disc(cx, cz, FY, r + 2, "mossy_cobblestone", r0=r)
    v.disc(cx, cz, FY + 1, r + 2, "mossy_stone_brick_slab", SLAB, r0=r + 0.5)
    for k in range(3):
        v.disc(cx, cz, FY - k, r - k, "water", STILL)
    v.disc(cx, cz, FY - 3, r - 1, "prismarine_bricks")
    v.disc(cx, cz, FY - 4, r - 1, "stone")
    for i in range(9):
        a = i * 0.7
        v.set(cx + (r - 3) * math.cos(a), FY - 3, cz + (r - 3) * math.sin(a), "sea_lantern")
        v.set(cx + (r - 5) * math.cos(a + 0.35), FY + 1, cz + (r - 5) * math.sin(a + 0.35), "waterlily", keep=True)


def bamboo_grove(v, cx, cz, r, seed):
    rng = np.random.default_rng(seed)
    for _ in range(int(r * r * 0.35)):
        a, d = rng.random() * 6.283, math.sqrt(rng.random()) * r
        x, z = int(cx + d * math.cos(a)), int(cz + d * math.sin(a))
        y = v.top_y(x, z, FY + 30)
        if y is None or v.get(x, y, z) not in ("minecraft:grass_block", "minecraft:moss_block"):
            continue
        h = int(rng.integers(8, 17))
        for k in range(1, h + 1):
            leaf = "large_leaves" if k > h - 2 else "small_leaves" if k > h - 4 else "no_leaves"
            v.set(x, y + k, z, "bamboo", {"age_bit": False, "bamboo_leaf_size": leaf, "bamboo_stalk_thickness": "thin"})


def build():
    v = Vox(W, H, seed=23)
    terrain(v)
    river(v)
    paths(v)
    for ang in (0, 90, 180, 270):
        a = math.radians(ang)
        p0 = polar(ang, 54)
        p1 = polar(ang, 79)
        bridge(v, p0, p1, 9, 5, "mangrove_planks", "mangrove_slab", "stripped_mangrove_wood",
               "mangrove_slab", "dark_oak_planks", "mangrove_fence", "lantern")
    great_tree(v)
    # Torii-Alleen
    for d in (36, 44, 52, 86, 106):
        torii(v, C, C + d, False)
        torii(v, C, C - d, False)
        torii(v, C + d, C, True)
        torii(v, C - d, C, True)
    # Waechterloewen
    STONE = ["deepslate", "tuff", "andesite", "stone", "polished_andesite", "diorite"]
    for ang in (0, 90, 180, 270):
        a = math.radians(ang)
        ux, uz = math.cos(a), math.sin(a)
        for s in (-1, 1):
            x, z = int(round(C + ux * 114 - uz * s * 9)), int(round(C + uz * 114 + ux * s * 9))
            pedestal(v, x, z, 5, 3)
            F.lion(v, (x, FY + 4, z), (-ux, -uz), 15, STONE, ["cobbled_deepslate", "tuff", "polished_tuff", "stone"],
                   ("flat", "shroomlight"), ["yellow_terracotta", "gold_block"])
    # Pagoden und grosse Figuren im aeusseren Garten
    pagoda(v, *polar(315, 92)[0::2])
    pagoda(v, *polar(225, 92)[0::2])
    x, _, z = polar(248, 46)
    pedestal(v, x, z, 10, 4)
    F.fox(v, (x, FY + 5, z), (C - x, C - z + 40), 32, ["brown_terracotta", "orange_terracotta", "orange_concrete", "orange_wool", "yellow_terracotta"],
          ["light_gray_concrete", "white_wool", "white_concrete"], ["black_concrete", "brown_concrete"],
          ("flat", "verdant_froglight"), ("flat", "ochre_froglight"))
    x, _, z = polar(292, 46)
    pedestal(v, x, z, 10, 4)
    F.samurai(v, (x, FY + 5, z), (C - x, C - z + 40), 36, ["black_concrete", "deepslate_tiles", "red_nether_brick", "red_terracotta", "red_concrete"],
              ["yellow_terracotta", "gold_block"], ["black_wool", "gray_terracotta", "gray_concrete"],
              ["brown_terracotta", "packed_mud", "sandstone"], ["light_gray_concrete", "smooth_stone", "white_concrete"],
              ("flat", "sea_lantern"))
    # Koi-Teiche mit springenden Kois
    for ang, col, patch in ((45, ["light_gray_concrete", "white_wool", "white_concrete"], ["orange_terracotta", "orange_concrete", "orange_wool"]),
                            (135, ["yellow_terracotta", "raw_gold_block", "gold_block"], ["red_terracotta", "red_concrete", "red_wool"])):
        x, _, z = polar(ang, 90)
        koi_pond(v, x, z, 18)
        s = 1 if ang == 45 else -1
        ra = math.radians(ang)
        out = V(math.cos(ra), 0, math.sin(ra))
        tan = V(-math.sin(ra), 0, math.cos(ra)) * s          # Sprung quer zur Blickrichtung

        def at(u, y, w=0.0):
            return V(x, FY + y, z) + tan * u + out * w
        F.koi(v, [at(12, 23), at(8, 30), at(1, 31), at(-6, 24), at(-9, 14), at(-8, 7)], 6.0, col, patch,
              ["black_concrete", "gray_concrete"], seed=ang)
        for k in range(1, 9):                                # Wasserfontaene unter dem Schwanz
            r = 4.5 * (1 - k / 9) + 0.6
            c = at(-8, k)
            blob(v, (int(c[0]), int(c[1]), int(c[2])), (r, 1.2, r), "light_blue_stained_glass", None, 0.35, k)
        F.koi(v, [at(-13, 8, -8), at(-8, 14, -9), at(-2, 12, -9), at(1, 6, -9), at(1, 2, -9)], 2.8, col, patch,
              ["black_concrete", "gray_concrete"], seed=ang + 1)
    # roter Himmelsdrache
    pts = []
    for i in range(22):
        t = i / 21
        a = math.radians(20 + t * 290)
        r = 62 - 10 * t
        pts.append(V(C + r * math.cos(a), FY + 56 + 17 * math.sin(t * math.pi * 3) + 6 * t, C + r * math.sin(a)))
    F.dragon(v, pts, 3.9, ["red_nether_brick", "red_terracotta", "red_concrete", "red_concrete", "orange_concrete"],
             ["yellow_terracotta", "gold_block"], ["yellow_terracotta", "gold_block"], None,
             ("flat", "sea_lantern"), wing_span=0)

    # Laternen entlang der Wege
    for k in range(34, 134, 10):
        if 56 <= k <= 78:
            continue
        for s in (-6, 6):
            for x, z in ((C + s, C + k), (C + s, C - k), (C + k, C + s), (C - k, C + s)):
                stone_lantern(v, x, z)
    for i in range(28):
        x, _, z = polar(i * 360 / 28 + 4, 25)
        if min(abs(x - C), abs(z - C)) > 6:
            stone_lantern(v, x, z)
    # Kirschbaeume, Bambus, Blumen, Blueten
    rng = np.random.default_rng(31)
    placed = []
    for _ in range(900):
        a, d = rng.random() * 6.283, 34 + math.sqrt(rng.random()) * 92
        x, z = int(C + d * math.cos(a)), int(C + d * math.sin(a))
        if min(abs(x - C), abs(z - C)) < 14 or abs(d - 66) < 13 or abs(d - 98) < 7:
            continue
        if any(math.hypot(x - px, z - pz) < 15 for px, pz in placed):
            continue
        if any(math.hypot(x - q[0], z - q[2]) < r for q, r in ((polar(315, 92), 26), (polar(225, 92), 26),
               (polar(248, 46), 18), (polar(292, 46), 18), (polar(45, 90), 27), (polar(135, 90), 27))):
            continue
        y = v.top_y(x, z, FY + 20)
        if y is None or v.get(x, y, z) not in ("minecraft:grass_block", "minecraft:moss_block"):
            continue
        placed.append((x, z))
        tree(v, x, y + 1, z, "cherry_log", "cherry_leaves", 8 + int(rng.integers(5)), 5 + rng.random() * 2.5,
             seed=500 + len(placed), lean=2.5)
        if len(placed) >= 46:
            break
    for ang in (68, 112, 158, 22, 202, 338):
        x, _, z = polar(ang, 108)
        bamboo_grove(v, x, z, 11, ang)
    flowers = ["pink_petals", "pink_petals", "pink_petals", "short_grass", "short_grass", "fern", "allium", "pink_tulip",
               "lily_of_the_valley"]
    scatter(v, FY, C, C, 30, 125, flowers, 2600, 4,
            states={"pink_petals": {"growth": 3, "minecraft:cardinal_direction": "north"}})
    underside_decor(v, C, C, 140, 12, chains=40, count=420)
    for i in range(10):
        edge_waterfall(v, C, C, 18 + i * 36, FY, 40, "stone", 165)

    # schwebende Felsen, Papierlaternen, Wolken
    for i, (ang, rad, dy, r) in enumerate(((30, 178, 24, 10), (58, 190, -10, 13), (122, 184, 36, 9), (150, 196, -22, 11),
                                           (214, 186, 14, 12), (240, 198, 40, 8), (300, 188, 30, 11), (334, 194, -16, 10))):
        x, _, z = polar(ang, rad)
        x, z = min(W - 16, max(15, x)), min(W - 16, max(15, z))
        v.island(x, z, r, FY + dy, r * 1.8, ["grass_block", "moss_block"], ["dirt", "stone"], ROCK, seed=600 + i, rough=0.25, hills=2)
        yy = v.top_y(x, z, FY + dy + 8) or FY + dy
        tree(v, x, yy + 1, z, "cherry_log", "cherry_leaves", int(r), r * 0.7, seed=700 + i, lean=2)
    for i in range(170):
        a, d = rng.random() * 6.283, 26 + math.sqrt(rng.random()) * 100
        x, z = int(C + d * math.cos(a)), int(C + d * math.sin(a))
        y = int(FY + 20 + rng.random() * 40)
        if v.inside(x, y + 1, z) and v.empty(x, y, z) and v.empty(x, y + 1, z) and v.empty(x, y - 1, z):
            v.set(x, y, z, "ochre_froglight" if i % 3 else "shroomlight", LOG if i % 3 else None)
            v.set(x, y + 1, z, "mangrove_slab", SLAB)
            v.set(x, y - 1, z, "mangrove_slab", SLAB_TOP)
    for i in range(46):
        a, d = rng.random() * 6.283, 70 + math.sqrt(rng.random()) * 100
        x, z = C + d * math.cos(a), C + d * math.sin(a)
        cloud(v, (min(W - 24, max(22, x)), 8 + rng.random() * 12, min(W - 24, max(22, z))),
              (10 + rng.random() * 13, 2.2 + rng.random() * 2, 8 + rng.random() * 11),
              "white_wool", "pink_wool", "ochre_froglight", seed=i)

    spawns = [(C + dx, FY + 1, C + 48) for dx in (-3, -1, 0, 1, 3)]
    lights = [polar(a, r, FY + h) for a, r, h in (
        (90, 28, 3), (60, 24, 4), (120, 24, 4), (0, 26, 4), (180, 26, 4), (270, 26, 4), (90, 8, 30), (270, 8, 30),
        (45, 90, 3), (135, 90, 3), (248, 40, 8), (292, 40, 8), (90, 66, 3), (0, 66, 3), (180, 66, 3), (270, 66, 3),
        (90, 92, 5), (0, 92, 5), (180, 92, 5), (315, 76, 6), (225, 76, 6), (90, 120, 6))]
    return v, {"spawns": spawns, "lights": lights}
