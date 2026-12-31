"""Pharaonengrab: Sonnenplatz zwischen zwei Pyramiden, Sphinx, Schakalwaechtern, Obelisken und Oase."""
from arena import *
import figures2 as G


ROCK = ["brown_terracotta", "orange_terracotta", "hardened_clay", "red_sandstone", "sandstone", "smooth_sandstone"]
GOLD = ["brown_terracotta", "yellow_terracotta", "raw_gold_block", "gold_block", "gold_block"]
SAND = ["sandstone", "sandstone", "smooth_sandstone", "end_stone"]


def floor(d, a, x, z):
    ray = int(a // 11.25) % 2
    if d <= 5:
        return "gold_block" if d <= 3 else "lapis_block"
    if d <= 15:
        return "yellow_terracotta" if ray else "smooth_sandstone"
    if 15 < d <= 17 or 40 < d <= 42:
        return "lapis_block" if int(a // 5) % 2 else "gold_block"
    if 56 < d <= 58:
        return "cyan_terracotta"
    spoke = min(a % 45, 45 - a % 45) * math.pi / 180 * d
    if spoke < 1.5:
        return "chiseled_sandstone" if int(d) % 6 == 0 else "cut_sandstone"
    h = hash01(x, 0, z, 13)
    return "sandstone" if h < 0.5 else "smooth_sandstone" if h < 0.78 else "cut_sandstone" if h < 0.9 else "end_stone"


TH = {"seed": 71, "tops": ["sandstone", "end_stone", "sandstone"], "soil": ["sandstone", "smooth_sandstone"], "rock": ROCK,
      "floor": floor, "bridge": ("cut_sandstone", "sandstone_slab", "red_sandstone", "acacia_fence", "lantern")}


def obelisk(v, x, z, h, y=FY):
    for k in range(1, h + 1):
        r = 3 if k < 3 else 2 if k < h * 0.55 else 1
        for dx in range(-r, r + 1):
            for dz in range(-r, r + 1):
                name = "chiseled_sandstone" if (dx == 0 or dz == 0) and k % 5 == 0 else "cut_sandstone"
                if (abs(dx) == r or abs(dz) == r) and dx * dz == 0 and k % 5 in (2, 3) and k > 4:
                    name = "lapis_block" if k % 10 < 5 else "orange_terracotta"
                v.set(x + dx, y + k, z + dz, name)
    v.set(x, y + h + 1, z, "gold_block")
    for dx, dz in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        v.set(x + dx, y + h, z + dz, "gold_block")
    v.set(x, y + h + 2, z, "gold_block")
    v.set(x, y + h + 3, z, "sea_lantern")


def obelisk_court(v, x, z, i):
    v.pattern(x, z, FY, 17, lambda d, a, px, pz: "lapis_block" if 12 < d <= 13 else "cut_sandstone" if int(d) % 3 else None)
    obelisk(v, x, z, 40)
    for sx in (-12, 12):
        for sz in (-12, 12):
            obelisk(v, x + sx, z + sz, 18)


def guardians(v, x, z, i):
    """Tor aus zwei Pylonen mit zwei Schakalwaechtern."""
    v.pattern(x, z, FY, 20, lambda d, a, px, pz: "gold_block" if 15 < d <= 16 else "smooth_sandstone")
    ang = math.atan2(z - C, x - C)
    ux, uz = math.cos(ang), math.sin(ang)
    for side in (-1, 1):
        px, pz = x - uz * side * 13, z + ux * side * 13
        statue_base(v, int(px), int(pz), 6, 4, "cut_sandstone", "gold_block", "sea_lantern")
        G.jackal(v, (px, FY + 5, pz), (-ux, -uz), 34, ["black_concrete", "black_concrete", "gray_concrete", "blackstone"],
                 ["blue_concrete", "lapis_block", "cyan_concrete"], GOLD, ("flat", "ochre_froglight"))
    for side in (-1, 1):
        px, pz = int(x + ux * 14 - uz * side * 9), int(z + uz * 14 + ux * side * 9)
        obelisk(v, px, pz, 22)


def oasis(v, x, z, i):
    v.disc(x, z, FY, 11, "water", STILL)
    v.disc(x, z, FY - 1, 12, "sandstone")
    v.disc(x, z, FY, 13, "grass_block", r0=11)
    for k in range(9):
        a = k * 2 * math.pi / 9
        palm(v, int(x + (14 + k % 3 * 2) * math.cos(a)), FY + 1, int(z + (14 + k % 3 * 2) * math.sin(a)), 10 + k % 4, seed=i * 10 + k)
    v.set(x + 4, FY + 1, z + 2, "waterlily")
    v.set(x - 3, FY + 1, z - 5, "waterlily")


def inner(v, x, z, i):
    if i % 2:
        column(v, x, z, 9, "cut_sandstone", "chiseled_sandstone", broken=i % 4 == 1)
    else:
        crates(v, x, z, ["orange_terracotta", "brown_terracotta", "hardened_clay"], seed=i)


def outer(v, x, z, i):
    if i % 2:
        wall_piece(v, x, z, (i * 45 + 20), 9, 3, "cut_sandstone", "chiseled_sandstone")
    else:
        obelisk(v, x, z, 11)


def sphinx(v, x, z, facing):
    F.lion(v, (x, FY + 3, z), facing, 34, SAND, ["blue_concrete", "yellow_concrete", "blue_concrete", "gold_block"],
           ("flat", "lapis_block"), ("flat", "gold_block"))
    fr = F.Frame((x, FY + 3, z), facing, 34)
    sc = Sculpt(v)
    sc.ellipsoid(fr.p(0, 0.70, 0.27), (0.125 * 34, 0.15 * 34, 0.1 * 34), SAND, fr.axes())
    sc.box(fr.p(0, 0.50, 0.33), (0.035 * 34, 0.1 * 34, 0.035 * 34), ("flat", "gold_block"), fr.axes())
    for sx in (-1, 1):
        sc.ellipsoid(fr.p(0.05 * sx, 0.73, 0.37), (1.1,) * 3, ("flat", "black_concrete"))
    sc.chain([fr.p(-0.1, 0.83, 0.3), fr.p(0, 0.86, 0.33), fr.p(0.1, 0.83, 0.3)], [1.2, 1.2, 1.2], ("flat", "gold_block"))
    sc.bake()


def build():
    v = base(71)
    ground(v, TH)
    rim(v, "sandstone_wall", "acacia_fence", "lantern", None)
    platforms(v, "cut_sandstone", "sandstone_slab", "red_sandstone", "lantern")
    cover(v, inner, outer)
    satellites(v, TH, [obelisk_court, guardians, oasis, guardians])
    for ang, half in ((315, 33), (225, 27)):
        x, z = pos(ang, 124)
        x, z = min(W - 36, max(35, x)), min(W - 36, max(35, z))
        v.island(x, z, half + 8, FY, 40, TH["tops"], TH["soil"], ROCK, seed=ang, rough=0.08, flat=half + 3)
        pyramid(v, x, FY, z, half, ["sandstone", "sandstone", "smooth_sandstone"], trim="cut_sandstone")
        for k in range(1, 9):
            v.fill(x - 3, FY + k, z + half - k - 1, x + 3, FY + k, z + half + 1, "air")
        v.set(x, FY + 1, z + half - 10, "sea_lantern")
        for sx in (-5, 5):
            v.fill(x + sx, FY + 1, z + half + 1, x + sx, FY + 9, z + half + 1, "chiseled_sandstone")
            v.set(x + sx, FY + 10, z + half + 1, "gold_block")
    x, z = pos(135, 116)
    v.island(x, z, 33, FY, 34, TH["tops"], TH["soil"], ROCK, seed=93, rough=0.1, flat=28)
    sphinx(v, x, z, (C - x, C - z))
    x, z = pos(45, 118)
    v.island(x, z, 32, FY, 36, TH["tops"], TH["soil"], ROCK, seed=94, rough=0.1, flat=28)
    oasis(v, x, z, 5)
    # Sonnenscheibe im Norden
    sc = Sculpt(v)
    c = V(C, FY + 74, 22)
    sc.torus(c, 19, 2.2, GOLD, (0, 0, 1))
    sc.ellipsoid(c, (10, 10, 2.5), ("flat", "ochre_froglight"))
    for k in range(12):
        a = k * math.pi / 6
        sc.cone(c + V(math.cos(a) * 21, math.sin(a) * 21, 0), c + V(math.cos(a) * 33, math.sin(a) * 33, 0), 2.6, 0.3, GOLD)
    sc.bake()

    def deco(v, x, y, z, r, i):
        if i % 3 == 0:
            pyramid(v, x, y, z, r - 4, ["sandstone", "smooth_sandstone"])
        elif i % 3 == 1:
            obelisk(v, x, z, 20, y=y)
        else:
            for k in range(3):
                palm(v, x + k * 4 - 4, y + 1, z + (k * 5) % 7 - 3, 9 + k, seed=300 + i + k)
    backdrop(v, TH, deco)
    sea_of_clouds(v, "white_wool", "yellow_wool", None, n=40)
    underside_decor(v, C, C, R, 41, chains=16, glow=None, count=30)
    for a in (20, 110, 200, 290):                      # rieselnder Sand
        for k in range(R + 6, 20, -1):
            x, z = pos(a, k)
            if v.a[x, FY, z]:
                px, pz = pos(a, k + 1)
                for y in range(FY - 34, FY + 1):
                    v.set(px, y, pz, "sandstone" if y % 3 else "smooth_sandstone", keep=True)
                break
    flora(v, ["deadbush"], 20, 54, 40, on=("sandstone",))
    return done(v)
