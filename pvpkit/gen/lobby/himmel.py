"""Himmels-Lobby: schwebendes Reich aus Marmor und Gold, goldener Drache um ein Riesenschwert."""
import math

import numpy as np

from common import *
import figures as F
from voxel import Sculpt, V, spline

MARBLE = ["polished_andesite", "polished_diorite", "diorite", "calcite", "calcite", "smooth_quartz", "white_concrete"]
ROCK = ["deepslate", "cobbled_deepslate", "tuff", "tuff", "andesite", "stone", "stone", "andesite", "diorite", "calcite"]
GOLD = ["brown_terracotta", "yellow_terracotta", "raw_gold_block", "gold_block", "gold_block"]


def monument(v):
    sc = Sculpt(v)
    # Felssockel
    for k in range(14):
        a = k * 2 * math.pi / 14
        r = 7.5 + (k % 3)
        sc.ellipsoid(V(C + r * math.cos(a), FY + 1, C + r * math.sin(a)), (4, 3 + (k % 4), 4), ROCK[3:9])
    sc.ellipsoid(V(C, FY + 1, C), (8, 5, 8), ROCK[3:9])
    sc.bake()
    top = FY + 66
    # Klinge: Rautenquerschnitt mit leuchtendem Kern
    for y in range(FY + 3, top):
        w = 6 if y > FY + 22 else max(1, round(6 * (y - FY - 3) / 19))
        for dx in range(-w, w + 1):
            th = max(0, round(2.4 * (1 - abs(dx) / (w + 0.5))))
            for dz in range(-th, th + 1):
                if dx == 0 and y > FY + 12:
                    name = "sea_lantern" if y % 3 else "light_blue_concrete"
                elif abs(dx) == w:
                    name = "white_concrete"
                elif abs(dx) == w - 1:
                    name = "smooth_quartz"
                else:
                    name = "light_blue_concrete" if (y + abs(dx) * 2) % 9 < 2 else "white_terracotta" if dx < 0 else "calcite"
                v.set(C + dx, y, C + dz, name)
    sc = Sculpt(v)
    for s in (-1, 1):
        sc.chain([V(C, top + 1, C), V(C + s * 10, top, C), V(C + s * 16, top + 3, C), V(C + s * 18, top + 8, C)],
                 [3.6, 2.6, 2.0, 1.0], GOLD)
        sc.ellipsoid(V(C + s * 18, top + 9, C), (1.8, 1.8, 1.8), ("flat", "sea_lantern"))
    sc.ellipsoid(V(C, top + 1, C), (5, 4, 4), GOLD)
    sc.octahedron(V(C, top + 1, C + 4), 2.6, 3.2, 2.0, ("flat", "sea_lantern"))
    sc.octahedron(V(C, top + 1, C - 4), 2.6, 3.2, 2.0, ("flat", "sea_lantern"))
    sc.capsule(V(C, top + 4, C), V(C, top + 16, C), 1.7, 1.6, ["brown_wool", "brown_terracotta", "orange_terracotta"])
    for y in range(top + 6, top + 15, 3):
        sc.torus(V(C, y, C), 1.7, 0.7, GOLD)
    sc.ellipsoid(V(C, top + 19, C), (3.4, 3.4, 3.4), GOLD)
    sc.ellipsoid(V(C, top + 19, C + 2.6), (1.4, 1.4, 1.4), ("flat", "sea_lantern"))
    sc.bake()


def coil_dragon(v):
    pts = []
    # Schwanz am Boden, zwei Windungen hinauf, Hals nach Sueden zum Spawn
    for i in range(19):
        t = i / 18
        a = math.radians(-90 + t * 680)
        r = 17 - 4 * math.sin(t * math.pi)
        pts.append(V(C + r * math.cos(a), FY + 4 + 40 * t, C + r * math.sin(a)))
    pts += [V(C - 9, FY + 44, C + 14), V(C - 3, FY + 45, C + 20), V(C, FY + 42, C + 26)]
    F.dragon(v, pts, 4.3, GOLD, ["sandstone", "end_stone", "smooth_sandstone"],
             ["polished_diorite", "calcite", "smooth_quartz"], ["red_terracotta", "red_concrete", "red_concrete", "orange_concrete"],
             ("flat", "verdant_froglight"), wing_t=0.66, wing_span=27.0, head_dir=(0, -0.25, 1))


def pedestal(v, x, z, half, height):
    for y in range(FY + 1, FY + height + 1):
        h = half - (1 if 1 < y - FY < height else 0)
        for dx in range(-h, h + 1):
            for dz in range(-h, h + 1):
                edge = max(abs(dx), abs(dz)) == h
                if y == FY + height:
                    name = "gold_block" if edge else "smooth_quartz"
                elif y == FY + 1:
                    name = "polished_andesite" if edge else "stone"
                elif abs(dx) == h and abs(dz) == h:
                    name = "quartz_pillar"
                else:
                    name = "quartz_bricks" if (dx + dz + y) % 5 else "chiseled_quartz_block"
                v.set(x + dx, y, z + dz, name)
    for sx in (-1, 1):
        for sz in (-1, 1):
            v.set(x + sx * half, FY + height + 1, z + sz * half, "sea_lantern")


def plaza(v):
    def floor(d, ang, x, z):
        star = abs(((ang + 22.5) % 45) - 22.5)          # 0 auf den acht Strahlen
        if d <= 11:
            return "polished_diorite" if int(d) % 3 else "calcite"
        if d <= 12.5:
            return "gold_block"
        if d < 29 and star < max(0.0, (29 - d) * 0.55):
            return "blue_concrete" if star < max(0.0, (29 - d) * 0.22) else "light_blue_concrete"
        if 29 <= d <= 30.5:
            return "gold_block"
        if 30.5 < d <= 34:
            return "prismarine_bricks" if int(ang // 3) % 2 else "dark_prismarine"
        if 34 < d <= 35:
            return "quartz_bricks"
        if 35 < d <= 40:
            return "chiseled_quartz_block" if int(ang // 5) % 3 == 0 else "smooth_quartz"
        if 12.5 < d < 29:
            return "smooth_quartz" if int(d) % 4 else "quartz_bricks"
        return None
    v.pattern(C, C, FY, 40, floor)
    # Wege zu den vier Bruecken
    for k in range(36, 60):
        for off in range(-5, 6):
            name = "gold_block" if abs(off) == 4 else "quartz_bricks" if abs(off) == 5 else "smooth_quartz"
            for x, z in ((C + off, C + k), (C + off, C - k), (C + k, C + off), (C - k, C + off)):
                v.set(x, FY, z, name)


def gazebo(v, cx, cz, y, r, h, cols):
    for i in range(cols):
        a = math.radians(i * 360 / cols + 180 / cols)
        x, z = int(round(cx + r * math.cos(a))), int(round(cz + r * math.sin(a)))
        for dx in (0, 1):
            for dz in (0, 1):
                v.fill(x + dx, y + 1, z + dz, x + dx, y + h, z + dz, "quartz_pillar", LOG)
        v.fill(x - 1, y + 1, z - 1, x + 2, y + 1, z + 2, "quartz_bricks", keep=True)
        v.fill(x - 1, y + h, z - 1, x + 2, y + h, z + 2, "chiseled_quartz_block", keep=True)
    v.disc(cx, cz, y + h + 1, r + 2, "quartz_bricks", r0=r - 2)
    v.disc(cx, cz, y + h + 2, r + 3, "gold_block", r0=r + 1)
    rise = int(r * 0.8)
    for k in range(rise + 1):
        rr = (r + 1) * math.cos(k / (rise + 1) * math.pi / 2)
        inner = (r + 1) * math.cos(min(1.0, (k + 1) / (rise + 1)) * math.pi / 2) - 1.2
        v.disc(cx, cz, y + h + 2 + k, rr, "light_blue_concrete", r0=inner, keep=True)
        if k < rise:
            for i in range(cols):
                a = math.radians(i * 360 / cols)
                v.set(cx + rr * math.cos(a), y + h + 2 + k, cz + rr * math.sin(a), "smooth_quartz")
    top = y + h + 2 + rise
    v.disc(cx, cz, top + 1, 3, "gold_block")
    v.fill(cx, top + 2, cz, cx, top + 5, cz, "quartz_pillar", LOG)
    v.set(cx, top + 6, cz, "sea_lantern")
    for k in range(7, 10):
        v.set(cx, top + k, cz, "end_rod", {"facing_direction": 1})
    for k in range(1, 7):
        v.set(cx, top - k, cz, "iron_chain", LOG)
    v.set(cx, top - 7, cz, "sea_lantern")


def temple(v, cx, cz):
    v.pattern(cx, cz, FY, 24, lambda d, a, x, z: "gold_block" if 20 < d <= 21 or 7 < d <= 8 else
              "quartz_bricks" if d > 21 else ("light_blue_concrete" if int(a // 22.5) % 2 and 8 < d < 20 else "smooth_quartz"))
    gazebo(v, cx, cz, FY, 18, 17, 12)
    sc = Sculpt(v)
    sc.octahedron(V(cx, FY + 11, cz), 3.5, 6.5, 3.5, ["light_blue_concrete", "packed_ice", "blue_ice", "sea_lantern"])
    sc.torus(V(cx, FY + 11, cz), 7, 0.8, GOLD, (0.3, 1, 0.2))
    sc.bake()
    v.disc(cx, cz, FY + 1, 4, "quartz_block")
    v.disc(cx, cz, FY + 2, 2, "gold_block")


def fountain(v, cx, cz):
    v.pattern(cx, cz, FY, 17, lambda d, a, x, z: "calcite" if int(d) % 3 else "polished_diorite")
    for y, r in ((FY + 1, 11), (FY + 6, 6), (FY + 10, 3)):
        v.disc(cx, cz, y - 1 if y > FY + 1 else y - 1, r, "quartz_bricks")
        v.disc(cx, cz, y, r, "smooth_quartz", r0=r - 1.2)
        v.disc(cx, cz, y, r - 1.2, "water", STILL)
    v.fill(cx - 1, FY + 1, cz - 1, cx + 1, FY + 10, cz + 1, "quartz_block")
    v.fill(cx, FY + 11, cz, cx, FY + 13, cz, "quartz_pillar", LOG)
    v.set(cx, FY + 14, cz, "sea_lantern")
    for dx, dz in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        v.set(cx + dx, FY + 14, cz + dz, "gold_block")
    for i in range(8):
        x, _, z = (int(cx + 14 * math.cos(i * math.pi / 4 + 0.39)), 0, int(cz + 14 * math.sin(i * math.pi / 4 + 0.39)))
        lamp(v, x, FY, z, "nether_brick_fence", "sea_lantern", "quartz_slab", 4, "quartz_block")


def grove(v, cx, cz):
    v.disc(cx, cz, FY, 9, "quartz_bricks", r0=7.5)
    v.disc(cx, cz, FY, 7.5, "water", STILL)
    v.disc(cx, cz, FY - 1, 8, "prismarine_bricks")
    v.set(cx, FY - 1, cz, "sea_lantern")
    for i, (a, r) in enumerate(((20, 18), (80, 20), (140, 17), (200, 19), (260, 21), (320, 18))):
        x, z = int(cx + r * math.cos(math.radians(a))), int(cz + r * math.sin(math.radians(a)))
        tree(v, x, FY + 1, z, "cherry_log" if i % 2 else "oak_log",
             "cherry_leaves" if i % 2 else "azalea_leaves_flowered", 11 + i % 3, 6, seed=40 + i, lean=2)


def gate(v, cx, cz):
    """Triumphbogen quer zur Bruecke (Achse Sued)."""
    v.pattern(cx, cz, FY, 20, lambda d, a, x, z: "gold_block" if abs(x - cx) == 6 else
              "smooth_quartz" if abs(x - cx) < 6 else ("calcite" if (x + z) % 4 else "quartz_bricks"))
    for s in (-1, 1):
        x = cx + s * 12
        for y in range(FY + 1, FY + 27):
            h = 4 if y < FY + 3 or y > FY + 23 else 3
            for dx in range(-h, h + 1):
                for dz in range(-h, h + 1):
                    edge = abs(dx) == h and abs(dz) == h
                    v.set(x + dx, y, cz + dz, "quartz_pillar" if edge else
                          "gold_block" if y in (FY + 3, FY + 23) else "quartz_bricks")
        for k in range(8):
            h = max(0, 4 - k // 2)
            v.fill(x - h, FY + 27 + k, cz - h, x + h, FY + 27 + k, cz + h, "light_blue_concrete" if k % 2 == 0 else "blue_concrete")
        v.fill(x, FY + 35, cz, x, FY + 38, cz, "gold_block")
        v.set(x, FY + 39, cz, "sea_lantern")
        for y in range(FY + 8, FY + 20):
            for dz in (-4, 4):
                v.set(x, y, cz + dz, "blue_wool" if y > FY + 9 else "gold_block")
    for dx in range(-9, 10):
        curve = int(round(6 * math.sqrt(max(0.0, 1 - (dx / 9.5) ** 2))))
        for y in range(FY + 14 + curve, FY + 25):
            for dz in range(-2, 3):
                v.set(cx + dx, y, cz + dz, "gold_block" if y == FY + 14 + curve else
                      "chiseled_quartz_block" if y == FY + 22 else "smooth_quartz")
        if dx % 3 == 0:
            v.set(cx + dx, FY + 25, cz, "quartz_block")
            v.set(cx + dx, FY + 26, cz, "sea_lantern" if dx == 0 else "gold_block")


def distant(v, x, y, z, r, seed, what):
    v.island(x, z, r, y, r * 1.6, ["grass_block", "grass_block", "moss_block"], ["dirt", "stone"], ROCK, seed=seed,
             rough=0.25, hills=2)
    top = v.top_y(x, z, y + 8) or y
    if what == "tree":
        tree(v, x, top + 1, z, "oak_log", "azalea_leaves", int(r * 0.9), r * 0.55, seed=seed, lean=2)
    else:
        for i in range(6):
            a = i * math.pi / 3
            px, pz = int(x + r * 0.55 * math.cos(a)), int(z + r * 0.55 * math.sin(a))
            v.fill(px, top - 1, pz, px, top + 3 + (i * 5) % 8, pz, "quartz_pillar", LOG)
        v.disc(x, z, top, r * 0.65, "quartz_bricks")
        v.disc(x, z, top + 1, 2, "chiseled_quartz_block")
        v.set(x, top + 2, z, "sea_lantern")
    edge_waterfall(v, x, z, (seed * 67) % 360, y, 30, "stone", r * 1.3)
    underside_decor(v, x, z, r, seed, chains=2, count=14)


def build():
    v = Vox(W, H, seed=11)
    v.island(C, C, 60, FY, 50, ["grass_block", "grass_block", "moss_block"], ["dirt", "stone", "andesite"], ROCK,
             seed=1, rough=0.07, flat=60)
    plaza(v)
    outer = [(90, "gate"), (270, "temple"), (0, "fountain"), (180, "grove")]
    centres = {}
    for i, (ang, kind) in enumerate(outer):
        x, _, z = polar(ang, 118)
        centres[kind] = (x, z)
        v.island(x, z, 34, FY, 40, ["grass_block", "grass_block", "moss_block"], ["dirt", "stone", "andesite"], ROCK,
                 seed=5 + i, rough=0.08, flat=34)
    temple(v, *centres["temple"])
    fountain(v, *centres["fountain"])
    grove(v, *centres["grove"])
    gate(v, *centres["gate"])
    for ang in (0, 90, 180, 270):
        bridge(v, polar(ang, 54), polar(ang, 90), 9, 5, "smooth_quartz", "smooth_quartz_slab", "quartz_bricks",
               "quartz_slab", "quartz_block", "nether_brick_fence", "sea_lantern")

    # Balustraden
    for cx, cz, r in [(C, C, 60)] + [(x, z, 34) for x, z in centres.values()]:
        for x, z in rim_cells(v, FY, cx, cz, r):
            if min(abs(x - C), abs(z - C)) <= 5 and 40 < max(abs(x - C), abs(z - C)) < 100:
                continue
            if v.get(x, FY + 1, z) != "minecraft:air":
                continue
            ang = int(math.degrees(math.atan2(z - cz, x - cx)) % 360)
            v.set(x, FY + 1, z, "quartz_block" if (x + z) % 5 == 0 else "quartz_slab", None if (x + z) % 5 == 0 else SLAB)
            if ang % 30 == 0 and (x + z) % 2 == 0:
                v.set(x, FY + 1, z, "quartz_pillar", LOG)
                v.set(x, FY + 2, z, "quartz_pillar", LOG)
                v.set(x, FY + 3, z, "sea_lantern")

    monument(v)
    coil_dragon(v)

    # vier grosse Statuen auf den Diagonalen
    ST = ["andesite", "polished_andesite", "polished_diorite", "diorite", "calcite", "smooth_quartz", "white_concrete"]
    TRIM = GOLD
    GLOW = ("flat", "sea_lantern")
    for ang, kind in ((225, "knight"), (315, "angel"), (135, "archer"), (45, "wizard")):
        x, _, z = polar(ang, 45)
        face = (C - x, C - z + 26)
        if kind == "archer":                             # im Profil lesbar
            face = (C - x + 62, C - z + 10)
        pedestal(v, x, z, 8, 6)
        base = (x, FY + 7, z)
        if kind == "knight":
            F.knight(v, base, face, 34, ST, TRIM, ["blue_terracotta", "blue_concrete", "blue_concrete", "light_blue_concrete"],
                     ["light_gray_concrete", "smooth_stone", "white_concrete"], GLOW)
        elif kind == "angel":
            F.angel(v, base, face, 31, ST, TRIM, ["light_gray_concrete", "calcite", "white_wool", "white_concrete"],
                    GOLD, ["light_blue_concrete", "packed_ice", "white_concrete"], GLOW)
        elif kind == "archer":
            F.archer(v, base, face, 35, ["brown_terracotta", "packed_mud", "brown_terracotta", "stripped_oak_wood"],
                     ["green_terracotta", "green_concrete", "lime_terracotta", "moss_block"], ST,
                     ["dark_oak_wood", "stripped_dark_oak_wood", "spruce_planks"], GLOW)
        else:
            F.wizard(v, base, face, 30, ["blue_terracotta", "blue_concrete", "cyan_terracotta", "light_blue_terracotta"],
                     TRIM, ST, ["light_gray_wool", "white_wool"], ["spruce_wood", "stripped_spruce_wood"],
                     ("flat", "pearlescent_froglight"), GLOW)

    # Gaerten: Baeume, Hecken, Blumen, Laternen
    for i, ang in enumerate((22, 68, 112, 158, 202, 248, 292, 338)):
        x, _, z = polar(ang, 51)
        tree(v, x, FY + 1, z, "oak_log", "azalea_leaves_flowered" if i % 2 else "azalea_leaves", 9, 5, seed=100 + i, lean=1.5)
    for i in range(32):
        ang = i * 11.25 + 5.6
        if min(abs((ang % 90) - 0), abs((ang % 90) - 90)) > 9:
            x, _, z = polar(ang, 41)
            if v.empty(x, FY + 1, z):
                lamp(v, x, FY, z, "nether_brick_fence", "sea_lantern", "quartz_slab", 3, "quartz_block")
    flowers = ["poppy", "dandelion", "cornflower", "oxeye_daisy", "azure_bluet", "allium", "short_grass", "short_grass", "fern"]
    scatter(v, FY, C, C, 42, 58, flowers, 420, 3)
    for k, (x, z) in enumerate(centres.values()):
        scatter(v, FY, x, z, 20, 32, flowers, 170, 30 + k)
        underside_decor(v, x, z, 34, 60 + k, chains=8, count=55)
        for j, a in enumerate((45, 135, 225, 315)):
            px, pz = int(x + 26 * math.cos(math.radians(a))), int(z + 26 * math.sin(math.radians(a)))
            if v.empty(px, FY + 1, pz):
                tree(v, px, FY + 1, pz, "oak_log", "azalea_leaves", 8, 4.5, seed=200 + k * 4 + j, lean=1)
        for j in range(3):
            edge_waterfall(v, x, z, 30 + j * 115 + k * 47, FY, 34, "stone", 46)
    underside_decor(v, C, C, 58, 9, chains=20, count=140)
    for i in range(4):
        edge_waterfall(v, C, C, 30 + i * 90, FY, 40, "stone", 76)

    # ferne Inseln (Tiefe)
    for i, (ang, rad, dy, r, what) in enumerate((
            (42, 158, 22, 15, "ruin"), (55, 176, -18, 11, "tree"), (134, 150, -6, 17, "tree"),
            (150, 180, 30, 9, "ruin"), (222, 148, 30, 16, "tree"), (238, 182, -26, 12, "ruin"),
            (316, 154, 6, 18, "ruin"), (303, 182, 38, 10, "tree"), (37, 200, 46, 8, "tree"), (205, 185, -38, 10, "tree"))):
        x, _, z = polar(ang, rad)
        x, z = min(W - 18, max(17, x)), min(W - 18, max(17, z))
        distant(v, x, FY + dy, z, r, 300 + i, what)

    # Wolkenmeer mit Lichtern
    rng = np.random.default_rng(5)
    for i in range(70):
        a, d = rng.random() * 6.283, 40 + math.sqrt(rng.random()) * 120
        x, z = C + d * math.cos(a), C + d * math.sin(a)
        y = 12 + rng.random() * 14
        cloud(v, (min(W - 24, max(22, x)), y, min(W - 24, max(22, z))),
              (10 + rng.random() * 13, 2.2 + rng.random() * 2, 8 + rng.random() * 11), seed=i)
    for i in range(130):
        a, d = rng.random() * 6.283, 70 + rng.random() * 85
        x, y, z = C + d * math.cos(a), FY - 30 + rng.random() * 80, C + d * math.sin(a)
        if v.inside(int(x), int(y), int(z)) and v.empty(int(x), int(y), int(z)) and abs(y - FY - 8) > 12:
            v.set(x, y, z, "end_rod", {"facing_direction": 1})

    spawns = [(C + dx, FY + 1, C + 53) for dx in (-3, -1, 0, 1, 3)]
    lights = [polar(a, r, FY + h) for a, r, h in (
        (90, 34, 4), (60, 30, 8), (120, 30, 8), (0, 36, 5), (180, 36, 5), (270, 36, 5), (45, 46, 40), (135, 46, 40),
        (225, 46, 40), (315, 46, 40), (90, 22, 56), (270, 20, 30), (0, 20, 30), (180, 20, 30), (90, 72, 9),
        (270, 72, 9), (0, 72, 9), (180, 72, 9), (90, 118, 10), (270, 118, 16), (0, 118, 16), (180, 118, 8))]
    return v, {"spawns": spawns, "lights": lights}
