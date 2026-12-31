"""Koenigsburg: Turnierhof mit Wappen, Bergfried, Ringmauern, Ritterstatuen, Markt, Muehle und Drache."""
from arena import *
import figures2 as G

ROCK = ["deepslate", "tuff", "andesite", "stone", "cobblestone", "mossy_cobblestone"]
STONE = ("stone_bricks", "cracked_stone_bricks", "stone_bricks", "andesite")


def floor(d, a, x, z):
    spoke = min(a % 45, 45 - a % 45) * math.pi / 180 * d
    dx, dz = x - C, z - C
    # Wappen: Schild mit Kreuz
    if abs(dx) <= 12 and -13 <= dz <= 14:
        edge = 12 if dz < 2 else 12 * max(0.0, 1 - ((dz - 2) / 13) ** 2)
        if abs(dx) <= edge:
            if abs(dx) > edge - 1.6 or dz <= -12:
                return "gold_block"
            if abs(dx) <= 2 or abs(dz + 3) <= 2:
                return "gold_block" if abs(dx) <= 1 and abs(dz + 3) <= 1 else "white_concrete"
            return "red_concrete" if (dx > 0) == (dz > -3) else "blue_concrete"
    if 22 < d <= 24 or 42 < d <= 43:
        return "polished_andesite"
    if 24 < d <= 42 and spoke < 2.5:
        return "brick_block" if (int(d) + int(spoke)) % 2 else "granite"
    h = hash01(x, 0, z, 23)
    if d > 57:
        return "stone_bricks"
    return "cobblestone" if h < 0.34 else "stone" if h < 0.54 else "andesite" if h < 0.78 else \
        "gravel" if h < 0.0 else "polished_andesite" if h < 0.86 else "mossy_cobblestone"


TH = {"seed": 95, "tops": ["grass_block", "grass_block", "moss_block"], "soil": ["dirt"], "rock": ROCK,
      "floor": floor, "bridge": ("oak_planks", "oak_slab", "stripped_oak_log", "oak_fence", "lantern")}


def banner(v, x, y, z, along_x, color, trim="gold_block"):
    """haengendes Banner, 5 breit."""
    for dx in range(-3, 4):
        px, pz = (x + dx, z) if along_x else (x, z + dx)
        v.set(px, y + 1, pz, "dark_oak_planks")
    for k in range(10):
        for dx in range(-2, 3):
            if k > 7 and abs(dx) < k - 7:
                continue
            px, pz = (x + dx, z) if along_x else (x, z + dx)
            v.set(px, y - k, pz, trim if (k == 4 and dx == 0) or (3 <= k <= 5 and dx == 0) or (k == 4 and abs(dx) == 1)
                  else color)


def battlement(v, x, y, z):
    v.disc(x, z, y, 9, "stone_bricks", r0=6.5)
    for k in range(16):
        a = k * math.pi / 8
        if k % 2 == 0:
            for h in (1, 2):
                v.set(x + 8.4 * math.cos(a), y + h, z + 8.4 * math.sin(a), "stone_bricks")


def curtain_wall(v, x0, z0, x1, z1, h=14):
    n = int(math.hypot(x1 - x0, z1 - z0))
    for i in range(n + 1):
        x, z = int(round(x0 + (x1 - x0) * i / n)), int(round(z0 + (z1 - z0) * i / n))
        for dx in (-1, 0, 1):
            for dz in (-1, 0, 1):
                for k in range(1, h + 1):
                    v.set(x + dx, FY + k, z + dz, STONE[(x + dx + k * 3 + z) % 4] if k > 2 else "cobblestone")
        if (i // 2) % 2 == 0:
            v.set(x, FY + h + 1, z, "stone_bricks")
            v.set(x, FY + h + 2, z, "stone_brick_slab")


def market(v, x, z, i):
    G.stall(v, x - 10, z - 8, "red_wool", "white_wool", ["melon_block", "pumpkin", "hay_block"])
    G.stall(v, x + 9, z - 6, "blue_wool", "white_wool", ["honeycomb_block", "melon_block", "bookshelf"])
    G.stall(v, x - 5, z + 10, "yellow_wool", "white_wool", ["pumpkin", "hay_block", "barrel"])
    # Brunnen
    v.disc(x + 8, z + 9, FY + 1, 5, "stone_bricks", r0=3.4)
    v.disc(x + 8, z + 9, FY + 1, 3.4, "water", STILL)
    for y in range(1, 6):
        v.set(x + 8, FY + y, z + 9, "stone_brick_wall")
    v.set(x + 8, FY + 6, z + 9, "lantern", {"hanging": False})
    crates(v, x + 14, z - 12, ["barrel", "oak_log", "hay_block"], seed=i)
    for k in range(4):
        tree(v, x + int(19 * math.cos(k * 1.57 + 0.7)), FY + 1, z + int(19 * math.sin(k * 1.57 + 0.7)),
             "oak_log", "oak_leaves", 8 + k % 3, 4.5, seed=130 + i * 5 + k, lean=1)


def village(v, x, z, i):
    house(v, x - 11, FY, z - 8, 5, 4, 6, "white_terracotta", "dark_oak_log", "red_nether_brick", "red_nether_brick_slab")
    house(v, x + 10, FY, z - 4, 4, 6, 7, "white_terracotta", "dark_oak_log", "spruce_planks", "spruce_slab")
    house(v, x - 3, FY, z + 12, 6, 4, 5, "sandstone", "oak_log", "dark_oak_planks", "dark_oak_slab")
    for k in range(5):
        v.set(x - 14 + k * 2, FY + 1, z + 3, "hay_block")


def mill(v, x, z, i):
    G.windmill(v, x, z, 1 if z < C else -1, ["cobblestone", "stone_bricks"], "dark_oak_planks")
    for dx in range(-15, 16):
        for dz in range(8, 17):
            zz = z + dz * (1 if z >= C else -1)
            if (dx * dx + dz * dz) < 19 * 19 and dx % 4:
                v.set(x + dx, FY + 1, zz, "hay_block")


def inner(v, x, z, i):
    if i % 2:
        crates(v, x, z, ["barrel", "spruce_planks", "hay_block"], seed=i)
    else:
        wall_piece(v, x, z, i * 45 + 70, 7, 4, "stone_bricks", "polished_andesite")


def outer(v, x, z, i):
    if i % 2:
        wall_piece(v, x, z, (i * 45 + 20), 10, 3, "cobblestone", "stone_bricks")
    else:
        for y in range(1, 13):
            v.set(x, FY + y, z, "dark_oak_fence")
        banner(v, x, FY + 12, z + 1, True, ["red_wool", "blue_wool"][(i // 2) % 2])


def castle(v, x, z):
    """Bergfried mit vier Ecktuermen und Mauern; Tor zeigt nach Sueden."""
    half = 26
    for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        px, pz = x + a * half, z + b * half
        tower(v, px, FY, pz, 7, 30, "stone_bricks", "polished_andesite", "blue_wool", "sea_lantern", roof_h=17)
    curtain_wall(v, x - half, z - half, x + half, z - half)
    curtain_wall(v, x - half, z - half, x - half, z + half)
    curtain_wall(v, x + half, z - half, x + half, z + half)
    curtain_wall(v, x - half, z + half, x - 6, z + half)
    curtain_wall(v, x + 6, z + half, x + half, z + half)
    v.fill(x - 7, FY + 10, z + half - 1, x + 7, FY + 16, z + half + 1, "stone_bricks")
    v.fill(x - 4, FY + 1, z + half - 2, x + 4, FY + 8, z + half + 2, "air")
    for dx in range(-4, 5, 2):
        for k in (8, 7):
            v.set(x + dx, FY + k, z + half + 1, "iron_bars")
    for dx in (-7, 7):
        tower(v, x + dx, FY, z + half, 4, 20, "stone_bricks", "polished_andesite", "red_nether_brick", "sea_lantern",
              roof_h=10)
    banner(v, x, FY + 16, z + half + 2, True, "red_wool")
    # Bergfried
    tower(v, x, FY, z - 4, 12, 46, "stone_bricks", "polished_andesite", "red_nether_brick", "sea_lantern", roof_h=26)
    for dx in (-13, 13):
        tower(v, x + dx, FY, z - 4, 4, 52, "stone_bricks", "polished_andesite", "blue_wool", "sea_lantern", roof_h=13)
    banner(v, x, FY + 36, z + 9, True, "blue_wool")
    for dx in (-18, 18):
        banner(v, x + dx, FY + 13, z + half + 2, True, "blue_wool")


def build():
    v = base(95)
    ground(v, TH)
    rim(v, "stone_brick_wall", "oak_fence", "lantern", None)
    platforms(v, "stone_bricks", "stone_brick_slab", "stripped_spruce_log", "lantern")
    cover(v, inner, outer)
    satellites(v, TH, [village, market, mill, village])
    # Burg im Norden
    x, z = C, 46
    v.island(x, z, 44, FY, 46, TH["tops"], TH["soil"], ROCK, seed=121, rough=0.06, flat=40)
    castle(v, x, z)
    # zwei Ritterstatuen und ein Koenigsbaum
    for ang, color in ((135, ["red_wool", "red_concrete", "red_concrete"]), (45, ["blue_wool", "blue_concrete", "blue_concrete"])):
        x, z = pos(ang, 116)
        v.island(x, z, 27, FY, 32, TH["tops"], TH["soil"], ROCK, seed=122 + ang, rough=0.12, flat=19)
        statue_base(v, x, z, 11, 8, "stone_bricks", "polished_andesite", "sea_lantern")
        F.knight(v, (x, FY + 9, z), (C - x, C - z), 44,
                 ["gray_concrete", "stone", "light_gray_concrete", "iron_block"],
                 ["brown_terracotta", "raw_gold_block", "gold_block"], color,
                 ["light_gray_concrete", "white_concrete", "smooth_quartz"], ("flat", "sea_lantern"))
    # Drache ueber der Burg
    pts = []
    for k in range(18):
        t = k / 17
        a = math.radians(200 + t * 170)
        rr = 56 - 8 * math.sin(t * math.pi)
        pts.append(V(C + rr * math.cos(a), FY + 70 + 14 * math.sin(t * 5), 62 + rr * math.sin(a) * 0.8))
    F.dragon(v, pts, 3.8, ["green_terracotta", "green_concrete", "green_concrete", "lime_terracotta"],
             ["yellow_terracotta", "yellow_concrete"], ["white_concrete", "smooth_quartz"],
             ["green_wool", "lime_terracotta", "lime_concrete"], ("flat", "ochre_froglight"), wing_t=0.62,
             wing_span=28.0)

    def deco(v, x, y, z, r, i):
        if i % 2:
            tower(v, x, y, z, 5, 16, "cobblestone", "stone_bricks", "red_nether_brick", "sea_lantern", roof_h=11)
        else:
            for k in range(3):
                tree(v, x + k * 6 - 6, y + 1, z + (k * 5) % 9 - 4, "oak_log", "oak_leaves", 10 + k * 2, 5.5,
                     seed=600 + i + k, lean=1)
    backdrop(v, TH, deco)
    sea_of_clouds(v, "white_wool", "light_gray_wool", None, n=70)
    underside_decor(v, C, C, R, 71, chains=14, count=90)
    for a in (30, 150, 270):
        edge_waterfall(v, C, C, a + 12, FY, 42, "mossy_cobblestone", R + 8)
    flora(v, ["short_grass", "poppy", "dandelion", "cornflower"], 12, 54, 1, on=("moss_block",))
    return done(v)
