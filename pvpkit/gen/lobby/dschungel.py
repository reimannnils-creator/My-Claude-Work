"""Dschungeltempel: Runenplatz vor einer Stufenpyramide mit Riesenschlange, Steinkopf, Urwaldbaum, Wasserfaelle."""
from arena import *
import figures2 as G

ROCK = ["deepslate", "cobbled_deepslate", "tuff", "mossy_cobblestone", "cobblestone", "stone", "andesite"]
STONE = ["mossy_cobblestone", "cobblestone", "mossy_stone_bricks", "stone_bricks", "andesite", "stone"]
LEAVES = ["jungle_leaves", "azalea_leaves", "azalea_leaves_flowered"]


def floor(d, a, x, z):
    spoke = min(a % 90, 90 - a % 90) * math.pi / 180 * d
    h = hash01(x, 0, z, 9)
    if d <= 3:
        return "gold_block" if d <= 1 else "chiseled_stone_bricks"
    if 11 < d <= 13 or 27 < d <= 29 or 46 < d <= 48:
        return "chiseled_stone_bricks" if int(a // 6) % 3 == 0 else "stone_bricks"
    if 19 < d <= 20:
        return "emerald_block" if int(a // 15) % 4 == 0 else "dark_prismarine"
    if spoke < 2.5:
        return "stone_bricks" if h < 0.7 else "cracked_stone_bricks"
    if d > 56:
        return "mossy_stone_bricks"
    return "mossy_stone_bricks" if h < 0.3 else "mossy_cobblestone" if h < 0.48 else "moss_block" if h < 0.62 else \
        "stone_bricks" if h < 0.85 else "andesite"


TH = {"seed": 61, "tops": ["grass_block", "moss_block", "grass_block"], "soil": ["dirt", "dirt_with_roots"], "rock": ROCK,
      "floor": floor, "bridge": ("jungle_planks", "jungle_slab", "stripped_jungle_log", "jungle_fence", "lantern")}


def canopy(v, x, z, y, r, seed):
    blob(v, (x, y, z), (r, r * 0.55, r), LEAVES[seed % 3], LEAF, hole=0.12, seed=seed)


def shrine(v, x, z, i):
    v.pattern(x, z, FY, 14, lambda d, a, px, pz: "mossy_stone_bricks" if int(d) % 4 else "chiseled_stone_bricks")
    for k in range(8):
        a = k * math.pi / 4 + 0.39
        px, pz = int(x + 11 * math.cos(a)), int(z + 11 * math.sin(a))
        column(v, px, pz, 14, "stone_bricks", "mossy_stone_bricks", broken=k % 3 == 0)
    for k in range(12):
        v.disc(x, z, FY + 16 + k, 14 - k * 1.2, "dark_oak_planks" if k % 3 else "mossy_stone_bricks",
               r0=max(-1.0, 14 - k * 1.2 - 2.4))
    v.set(x, FY + 28, z, "gold_block")
    v.disc(x, z, FY + 1, 3, "chiseled_stone_bricks")
    v.set(x, FY + 2, z, "emerald_block")
    for y in range(FY + 9, FY + 27):
        if y < FY + 12:
            v.set(x, y, z, "sea_lantern" if y == FY + 9 else "iron_chain", None if y == FY + 9 else LOG)
        else:
            v.set(x, y, z, "iron_chain", LOG, keep=True)


def grove(v, x, z, i):
    for k in range(9):
        a, d = k * 2.4, 5 + (k * 5.3) % 17
        px, pz = int(x + d * math.cos(a)), int(z + d * math.sin(a))
        tree(v, px, FY + 1, pz, "jungle_log", LEAVES[k % 3], 10 + k % 4 * 2, 5.5, seed=80 + i * 9 + k, lean=2.5)
    v.disc(x, z, FY, 6, "water", STILL)
    v.disc(x, z, FY - 1, 7, "mossy_cobblestone")
    v.set(x + 2, FY + 1, z + 1, "waterlily")
    v.set(x - 2, FY + 1, z - 3, "waterlily")
    for k in range(3):
        edge_waterfall(v, x, z, 40 + k * 120 + i * 30, FY, 36, "mossy_cobblestone", 30)


def inner(v, x, z, i):
    if i % 2:
        column(v, x, z, 8, "mossy_stone_bricks", "stone_bricks", broken=True)
    else:
        boulder(v, x, z, 2.6, ["mossy_cobblestone", "cobblestone", "moss_block"], seed=i)


def outer(v, x, z, i):
    if i % 2:
        wall_piece(v, x, z, (i * 45 + 20), 9, 3, "mossy_cobblestone", "mossy_stone_bricks")
    else:
        tree(v, x, FY + 1, z, "jungle_log", "jungle_leaves", 11, 6, seed=60 + i, lean=2)


def temple(v, x, z):
    h = 34
    k, half = 0, 30
    while half > 8:
        for y in range(3):
            v.fill(x - half, FY + k * 3 + y + 1, z - half, x + half, FY + k * 3 + y + 1, z + half,
                   "stone_bricks" if y == 2 else "mossy_stone_bricks" if (y + k) % 2 else "mossy_cobblestone")
        for dx in range(-half, half + 1, 6):
            v.set(x + dx, FY + k * 3 + 2, z + half, "chiseled_stone_bricks")
        k += 1
        half -= 4
    top = FY + k * 3
    # Treppe nach Sueden
    for i in range(top - FY):
        y = FY + 1 + i
        zz = z + 31 - i
        v.fill(x - 4, FY + 1, zz, x + 4, y, zz, "stone_bricks")
        for dx in (-5, 5):
            v.fill(x + dx, FY + 1, zz, x + dx, y + 1, zz, "chiseled_stone_bricks")
    # Tempelhaus oben
    v.fill(x - 7, top + 1, z - 7, x + 7, top + 10, z + 7, "mossy_stone_bricks")
    v.fill(x - 5, top + 1, z - 5, x + 5, top + 8, z + 5, "air")
    v.fill(x - 3, top + 1, z + 5, x + 3, top + 7, z + 7, "air")
    for dx in (-6, 6):
        v.fill(x + dx, top + 1, z + 7, x + dx, top + 9, z + 7, "gold_block")
    v.fill(x - 8, top + 11, z - 8, x + 8, top + 11, z + 8, "dark_prismarine")
    for dx in range(-6, 7, 3):
        v.fill(x + dx, top + 12, z - 1, x + dx, top + 15, z + 1, "mossy_stone_bricks")
    v.set(x, top + 3, z, "emerald_block")
    v.set(x, top + 2, z, "sea_lantern")
    for dx in (-9, 9):
        for dz in (-9, 9):
            v.set(x + dx, top + 1, z + dz, "sea_lantern")


def stone_head(v, x, z, facing, s):
    """Riesenkopf aus Stein mit Federschmuck."""
    fr = F.Frame((x, FY + s * 0.95, z), facing, s)
    sc = Sculpt(v)
    p = fr.p
    sc.box(p(0, 0, 0), (0.72 * s, 0.9 * s, 0.6 * s), STONE, fr.axes(), round_=0.3 * s)
    sc.box(p(0, 0.34, 0.58), (0.66 * s, 0.13 * s, 0.14 * s), STONE, fr.axes(), round_=1.5)
    sc.box(p(0, -0.02, 0.66), (0.15 * s, 0.34 * s, 0.13 * s), STONE, fr.axes(), round_=2.0)
    sc.box(p(0, -0.48, 0.6), (0.36 * s, 0.11 * s, 0.11 * s), STONE, fr.axes(), round_=1.5)
    sc.box(p(0, -0.48, 0.72), (0.28 * s, 0.035 * s, 0.03 * s), ("flat", "black_concrete"), fr.axes())
    for sx in (-1, 1):
        sc.box(p(0.34 * sx, 0.14, 0.63), (0.17 * s, 0.085 * s, 0.05 * s), ("flat", "black_concrete"), fr.axes())
        sc.ellipsoid(p(0.34 * sx, 0.14, 0.70), (0.07 * s, 0.06 * s, 0.05 * s), ("flat", "verdant_froglight"), fr.axes())
        sc.box(p(0.80 * sx, 0.0, 0.0), (0.1 * s, 0.34 * s, 0.2 * s), STONE, fr.axes(), round_=1.5)
        sc.torus(p(0.92 * sx, -0.34, 0.0), 0.17 * s, 1.3, ("flat", "gold_block"), fr.r)
    sc.box(p(0, 0.90, 0.05), (0.84 * s, 0.14 * s, 0.68 * s), STONE, fr.axes(), round_=1.5)
    sc.box(p(0, 0.90, 0.72), (0.7 * s, 0.05 * s, 0.04 * s), ("flat", "gold_block"), fr.axes())
    for k in range(-4, 5):
        a = k * 0.27
        sc.chain([p(math.sin(a) * 0.55, 1.0, 0.1), p(math.sin(a) * 1.15, 1.0 + math.cos(a) * 0.55, -0.05)],
                 [0.09 * s, 0.05 * s], ["green_concrete", "lime_concrete", "lime_terracotta"] if k % 2 else
                 ["cyan_terracotta", "cyan_concrete", "light_blue_concrete"])
    sc.bake()


def build():
    v = base(61)
    ground(v, TH)
    rim(v, "mossy_cobblestone_wall", "jungle_fence", "lantern", None)
    platforms(v, "mossy_stone_bricks", "mossy_stone_brick_slab", "stripped_jungle_log", "lantern")
    cover(v, inner, outer)
    satellites(v, TH, [grove, shrine, grove, shrine])
    # Stufenpyramide mit Schlange im Nordosten
    x, z = pos(315, 124)
    x, z = min(x, W - 38), max(z, 37)
    v.island(x, z, 42, FY, 44, TH["tops"], TH["soil"], ROCK, seed=82, rough=0.06, flat=38)
    temple(v, x, z)
    pts = []
    for i in range(22):
        t = i / 21
        a = math.radians(100 + t * 560)
        r = 36 - 24 * t
        pts.append(V(x + r * math.cos(a), FY + 4 + 36 * t, z + r * math.sin(a)))
    pts += [V(x - 8, FY + 48, z + 12), V(x - 12, FY + 46, z + 22)]
    F.dragon(v, pts, 3.6, ["green_terracotta", "green_concrete", "lime_terracotta", "lime_concrete"],
             ["yellow_terracotta", "yellow_concrete"], ["orange_concrete", "yellow_concrete"],
             ["red_concrete", "orange_concrete"], ("flat", "ochre_froglight"), wing_t=0.6, wing_span=0.0,
             head_dir=(-0.3, -0.1, 1))
    # Steinkopf, Urwaldriese, Wasserfallfels
    x, z = pos(225, 118)
    v.island(x, z, 29, FY, 34, TH["tops"], TH["soil"], ROCK, seed=83, rough=0.12, flat=22)
    stone_head(v, x, z, (C - x, C - z), 19)
    x, z = pos(135, 118)
    v.island(x, z, 30, FY, 36, TH["tops"], TH["soil"], ROCK, seed=84, rough=0.12, flat=22)
    sc = Sculpt(v)
    bark = ["dark_oak_wood", "jungle_wood", "jungle_wood", "stripped_jungle_wood"]
    sc.chain([V(x, FY, z), V(x + 3, FY + 18, z - 2), V(x - 1, FY + 36, z), V(x + 2, FY + 52, z + 1)],
             [8, 6, 5, 3.5], bark)
    for k in range(7):
        a = k * 2 * math.pi / 7
        sc.chain([V(x, FY + 9, z), V(x + 9 * math.cos(a), FY + 3, z + 9 * math.sin(a)),
                  V(x + 17 * math.cos(a), FY, z + 17 * math.sin(a))], [3.5, 2.5, 1.2], bark)
    ends = []
    for k in range(6):
        a = k * math.pi / 3 + 0.3
        e = V(x + 19 * math.cos(a), FY + 40 + (k % 3) * 7, z + 19 * math.sin(a))
        sc.chain([V(x, FY + 30 + k * 3, z), e], [3.0, 1.2], bark)
        ends.append(e)
    sc.bake()
    for k, e in enumerate(ends):
        canopy(v, int(e[0]), int(e[2]), int(e[1]) + 3, 13, 90 + k)
    canopy(v, x + 2, z + 1, FY + 58, 18, 97)
    x, z = pos(45, 120)
    v.island(x, z, 32, FY, 36, TH["tops"], TH["soil"], ROCK, seed=85, rough=0.1, flat=26)
    G.mountain(v, x, z, 30, 56, ROCK[2:], "moss_block", cap_from=0.3)
    for k in range(10):
        a = math.radians(196 + k * 6.5)
        for rr in range(30, 3, -1):
            px, pz = int(x + rr * math.cos(a)), int(z + rr * math.sin(a))
            yy = v.top_y(px, pz)
            if yy and yy > FY + 22:
                waterfall(v, px, yy, pz, 46, "mossy_cobblestone")
                break

    def deco(v, x, y, z, r, i):
        for k in range(3):
            px, pz = x + int(5 * math.cos(k * 2.1 + i)), z + int(5 * math.sin(k * 2.1 + i))
            tree(v, px, y + 1, pz, "jungle_log", LEAVES[k % 3], 9 + k * 3, 6, seed=200 + i * 5 + k, lean=2)
        if i % 3 == 0:
            column(v, x, z, 12, "mossy_stone_bricks", "stone_bricks", broken=True, y=y)
    backdrop(v, TH, deco)
    sea_of_clouds(v, "white_wool", "light_gray_wool", None, n=50)
    underside_decor(v, C, C, R, 31, chains=12, count=170)
    for k, a in enumerate((45, 135, 225, 315)):
        edge_waterfall(v, C, C, a + 20, FY, 44, "mossy_cobblestone", R + 8)
    flora(v, ["short_grass", "short_grass", "fern", "poppy", "allium"], 14, 54, 260, on=("moss_block",))
    return done(v)
