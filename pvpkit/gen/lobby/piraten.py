"""Piratenbucht: Deck im Sand, zwei Segelschiffe, Leuchtturm, Totenkopffels, Kraken und Goldschaetze."""
from arena import *
import figures2 as G

ROCK = ["stone", "andesite", "cobblestone", "tuff", "deepslate", "brown_terracotta", "sandstone"]
WOOD = ["dark_oak_planks", "spruce_planks", "stripped_oak_log", "oak_planks"]
WOOD2 = ["spruce_planks", "dark_oak_planks", "stripped_birch_log", "jungle_planks"]


def floor(d, a, x, z):
    spoke = min(a % 45, 45 - a % 45) * math.pi / 180 * d
    if d <= 2:
        return "gold_block"
    if d <= 27:                                        # Schiffsdeck mit Windrose
        point = d < 24 and spoke < (24 - d) * 0.22
        if point:
            return "stripped_birch_log" if int((a + 22.5) // 45) % 2 else "dark_oak_planks"
        if d > 25:
            return "dark_oak_planks"
        return "spruce_planks" if (x % 3) else "oak_planks"
    if d <= 29:
        return "stripped_oak_log"
    h = hash01(x, 0, z, 19)
    if d <= 54:
        return "sandstone" if h < 0.45 else "end_stone" if h < 0.6 else "smooth_sandstone" if h < 0.9 else "gravel"
    if d <= 58:
        return "spruce_planks" if int(a * 2) % 5 else "dark_oak_planks"
    return "cobblestone" if h < 0.5 else "andesite"


TH = {"seed": 91, "tops": ["grass_block", "sandstone", "grass_block"], "soil": ["dirt", "sandstone"], "rock": ROCK,
      "floor": floor, "bridge": ("spruce_planks", "spruce_slab", "dark_oak_log", "spruce_fence", "lantern")}
TH_SAND = {**TH, "tops": ["sandstone", "end_stone", "sandstone"], "soil": ["sandstone"]}


def gold_pile(v, x, z, r, seed=0):
    for dx in range(-r, r + 1):
        for dz in range(-r, r + 1):
            d = math.hypot(dx, dz)
            h = int((r - d) * 0.8 + hash01(x + dx, seed, z + dz, 5) * 1.6) if d <= r else 0
            for k in range(1, h + 1):
                n = hash01(x + dx, k, z + dz, 7)
                v.set(x + dx, FY + k, z + dz, "gold_block" if n < 0.55 else "raw_gold_block" if n < 0.9 else
                      "emerald_block" if n < 0.95 else "diamond_block")


def palms(v, x, z, i):
    for k in range(9):
        a, d = k * 2.4, 6 + (k * 4.1) % 15
        palm(v, int(x + d * math.cos(a)), FY + 1, int(z + d * math.sin(a)), 10 + k % 5, seed=i * 20 + k)
    crates(v, x, z, ["spruce_planks", "barrel", "oak_log"], seed=i)
    crates(v, x + 8, z - 5, ["barrel", "dark_oak_planks"], seed=i + 1)
    gold_pile(v, x - 7, z + 6, 4, i)


def treasure(v, x, z, i):
    v.disc(x, z, FY, 17, "sandstone")
    gold_pile(v, x, z, 10, i)
    for k in range(5):
        a = k * 2 * math.pi / 5 + 0.3
        gold_pile(v, int(x + 16 * math.cos(a)), int(z + 16 * math.sin(a)), 3, k)
    for k in range(6):
        a = k * math.pi / 3
        px, pz = int(x + 19 * math.cos(a)), int(z + 19 * math.sin(a))
        for y in range(1, 6):
            v.set(px, FY + y, pz, "spruce_fence")
        v.set(px, FY + 6, pz, "lantern", LANTERN)
    v.fill(x - 3, FY + 9, z - 2, x + 3, FY + 12, z + 2, "spruce_planks")
    v.fill(x - 3, FY + 13, z - 2, x + 3, FY + 13, z + 2, "dark_oak_planks")
    v.fill(x - 3, FY + 9, z + 3, x + 3, FY + 9, z + 3, "gold_block")
    v.set(x, FY + 12, z + 3, "gold_block")


def harbor(v, x, z, i):
    """Wachturm, Stege und Faesser."""
    for dx in (-8, 8):
        for dz in (-8, 8):
            for y in range(1, 19):
                v.set(x + dx, FY + y, z + dz, "dark_oak_log", LOG)
    v.fill(x - 10, FY + 19, z - 10, x + 10, FY + 19, z + 10, "spruce_planks")
    for k in range(-10, 11):
        for px, pz in ((x + k, z - 10), (x + k, z + 10), (x - 10, z + k), (x + 10, z + k)):
            v.set(px, FY + 20, pz, "spruce_fence")
    for y in range(20, 30):
        v.set(x, FY + y, z, "dark_oak_log", LOG)
    for k in range(10):
        v.disc(x, z, FY + 29 + k, 11 - k * 1.2, "red_wool" if k % 3 == 0 else "white_wool",
               r0=max(-1.0, 11 - k * 1.2 - 2.2))
    for k in range(5):
        crates(v, x + int(15 * math.cos(k * 1.4)), z + int(15 * math.sin(k * 1.4)),
               ["barrel", "spruce_planks"], seed=i * 7 + k)
    v.set(x, FY + 21, z + 9, "lantern", LANTERN)


def cannon(v, x, z, ang):
    ux, uz = math.cos(math.radians(ang)), math.sin(math.radians(ang))
    sc = Sculpt(v)
    sc.capsule(V(x - ux * 3, FY + 2.6, z - uz * 3), V(x + ux * 4, FY + 3.4, z + uz * 4), 1.6, 1.1,
               ("flat", "black_concrete"))
    sc.torus(V(x + ux * 4, FY + 3.4, z + uz * 4), 1.3, 0.5, ("flat", "coal_block"), (ux, 0.1, uz))
    for side in (-1, 1):
        sc.torus(V(x - uz * side * 2, FY + 1.6, z + ux * side * 2), 1.4, 0.6, ("flat", "dark_oak_planks"), (-uz, 0, ux))
    sc.bake()


def inner(v, x, z, i):
    if i % 2:
        crates(v, x, z, ["barrel", "spruce_planks", "oak_log"], seed=i)
    else:
        for y in range(1, 9):
            v.set(x, FY + y, z, "dark_oak_log", LOG)
        for dx in (-3, -2, -1, 1, 2, 3):
            v.set(x + dx, FY + 7, z, "dark_oak_fence")
            if abs(dx) < 3:
                for y in range(4, 7):
                    v.set(x + dx, FY + y, z, "white_wool" if (dx + y) % 4 else "red_wool")


def outer(v, x, z, i):
    if i % 2:
        cannon(v, x, z, i * 45 + 22)
    else:
        boulder(v, x, z, 3, ["sandstone", "stone", "andesite"], seed=i)


def lighthouse(v, x, z):
    for y in range(1, 45):
        r = 9 - y * 0.1
        band = "red_concrete" if (y // 7) % 2 else "white_concrete"
        v.disc(x, z, FY + y, r, band, r0=r - 1.8)
        if y % 9 == 4:
            for dx, dz in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                v.set(x + dx * round(r), FY + y, z + dz * round(r), "glowstone")
    v.disc(x, z, FY + 45, 8, "dark_oak_planks")
    v.disc(x, z, FY + 46, 8, "spruce_fence", r0=7)
    for y in range(46, 52):
        for k in range(8):
            a = k * math.pi / 4
            v.set(x + 4 * math.cos(a), FY + y, z + 4 * math.sin(a), "dark_oak_log", LOG)
        v.disc(x, z, FY + y, 4, "glass", r0=2.8)
        v.disc(x, z, FY + y, 2, "sea_lantern")
    for k in range(8):
        v.disc(x, z, FY + 52 + k, 6 - k * 0.8, "red_nether_brick")
    v.set(x, FY + 60, z, "gold_block")


def build():
    v = base(91)
    ground(v, TH)
    rim(v, "cobblestone_wall", "spruce_fence", "lantern", None)
    platforms(v, "spruce_planks", "spruce_slab", "dark_oak_log", "lantern")
    cover(v, inner, outer)
    satellites(v, TH_SAND, [palms, treasure, harbor, palms])
    # das grosse Piratenschiff und ein zweites Schiff
    sx, sz = pos(225, 112)
    G.ship(v, sx, FY + 14, sz, 325, 74, WOOD, ["black_wool", "gray_wool"], "red_wool")
    sx, sz = pos(48, 116)
    G.ship(v, sx, FY - 2, sz, 140, 54, WOOD2, ["white_wool", "light_gray_wool"], "blue_wool")
    # Leuchtturm
    x, z = pos(315, 120)
    v.island(x, z, 26, FY, 40, TH["tops"], TH["soil"], ROCK, seed=111, rough=0.16, flat=15, hills=3)
    lighthouse(v, x, z)
    for k in range(5):
        palm(v, int(x + 19 * math.cos(k * 1.3)), FY + 1, int(z + 19 * math.sin(k * 1.3)), 10 + k, seed=400 + k)
    # Totenkopffels mit leuchtenden Augen
    x, z = pos(135, 118)
    v.island(x, z, 30, FY, 36, TH["tops"], TH["soil"], ROCK, seed=112, rough=0.14, flat=22)
    G.mountain(v, x, z, 24, 30, ROCK[:5], "moss_block", cap_from=0.6)
    G.skull(v, (x + (C - x) * 0.06, FY + 27, z + (C - z) * 0.06), 19, (C - x, C - z),
            ["brown_terracotta", "light_gray_terracotta", "stone", "diorite", "calcite", "white_terracotta"],
            ("flat", "verdant_froglight"))
    # Kraken neben dem Hauptschiff
    for k in range(7):
        a = math.radians(150 + k * 30)
        x, z = int(C + 112 * math.cos(a)), int(C + 112 * math.sin(a))
        if k in (2, 3, 4):
            continue
        G.tentacle(v, (x, FY - 34, z), (-math.cos(a) * 0.4 + math.sin(a), -math.sin(a) * 0.4 - math.cos(a)),
                   46 + (k % 3) * 8, 5.0, ["purple_concrete", "purple_terracotta", "magenta_terracotta"],
                   ["pink_concrete", "magenta_concrete"])

    def deco(v, x, y, z, r, i):
        for k in range(4):
            palm(v, x + int(5 * math.cos(k * 1.6 + i)), y + 1, z + int(5 * math.sin(k * 1.6 + i)), 9 + k * 2,
                 seed=500 + i * 5 + k)
    backdrop(v, TH_SAND, deco)
    G.ship(v, C - 8, FY + 6, C - 143, 8, 34, WOOD2, ["white_wool", "light_gray_wool"], "black_wool")
    sea_of_clouds(v, "cyan_wool", "light_blue_wool", None, n=70)
    underside_decor(v, C, C, R, 61, chains=24, glow=None, count=60)
    for a in (25, 70, 160, 250, 290, 340):
        edge_waterfall(v, C, C, a, FY, 40, "sandstone", R + 8)
    flora(v, ["deadbush"], 34, 52, 26, on=("sandstone",))
    return done(v)
