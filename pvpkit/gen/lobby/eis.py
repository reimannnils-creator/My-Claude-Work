"""Frostreich: Schneeflocken-Kampfplatz, Eispalast, Eisengel, Mammutskelett, Berge und Polarlicht."""
from arena import *
import figures2 as G

ICE = ["blue_ice", "packed_ice", "packed_ice", "light_blue_concrete", "snow", "white_concrete"]
ROCK = ["deepslate", "tuff", "andesite", "stone", "diorite", "calcite", "packed_ice", "snow"]


def floor(d, a, x, z):
    arm = min(a % 60, 60 - a % 60) * math.pi / 180 * d
    if d <= 4:
        return "sea_lantern" if d <= 1.5 else "blue_ice"
    if arm < 1.2 and d < 52:
        return "blue_ice"
    for k, ring in ((0, 16), (1, 30), (2, 44)):
        branch = abs(d - ring - (min(a % 60, 60 - a % 60) * math.pi / 180 * d) * 0.9)
        if branch < 0.8 and arm < 7:
            return "blue_ice"
    if d > 58:
        return "quartz_bricks"
    if 55 < d <= 58:
        return "prismarine_bricks"
    h = hash01(x, 0, z, 5)
    return "snow" if h < 0.5 else "calcite" if h < 0.66 else "white_concrete" if h < 0.8 else "packed_ice"


TH = {"seed": 51, "tops": ["snow", "snow", "packed_ice"], "soil": ["snow", "packed_ice", "calcite"], "rock": ROCK,
      "floor": floor, "bridge": ("quartz_bricks", "smooth_quartz_slab", "packed_ice", "spruce_fence", "soul_lantern")}


def grove(v, x, z, i):
    rng = np.random.default_rng(70 + i)
    for k in range(11):
        a, d = k * 2.4, 6 + (k * 3.7) % 16
        px, pz = int(x + d * math.cos(a)), int(z + d * math.sin(a))
        pine(v, px, FY + 1, pz, int(11 + rng.integers(0, 9)), snow=True)
    v.disc(x, z, FY, 5, "packed_ice")
    for k in range(5):
        a = k * math.pi * 2 / 5
        spike(v, x + 3 * math.cos(a), FY + 1, z + 3 * math.sin(a), 8 + k, 2.0, ICE,
              (math.cos(a) * 3, math.sin(a) * 3))
    spike(v, x, FY + 1, z, 18, 3.0, ICE)


def ice_gate(v, x, z, i):
    """zwei Eisboegen ueber einem zugefrorenen Teich."""
    v.disc(x, z, FY, 14, "packed_ice")
    v.disc(x, z, FY, 9, "blue_ice")
    sc = Sculpt(v)
    for ang in (0.6, 2.2):
        dx, dz = math.cos(ang) * 17, math.sin(ang) * 17
        pts = spline([V(x - dx, FY, z - dz), V(x - dx * 0.8, FY + 16, z - dz * 0.8), V(x, FY + 24, z),
                      V(x + dx * 0.8, FY + 16, z + dz * 0.8), V(x + dx, FY, z + dz)], 1.6)
        sc.chain(pts, [2.2] * len(pts), ICE)
    sc.octahedron(V(x, FY + 14, z), 4, 7, 4, ["light_blue_concrete", "packed_ice", "sea_lantern"])
    sc.bake()
    for y in range(FY + 17, FY + 23):
        v.set(x, y, z, "iron_chain", LOG, keep=True)


def igloos(v, x, z, i):
    for dx, dz, r in ((-9, -6, 7), (9, 2, 6), (-3, 11, 5)):
        for ex in range(-r, r + 1):
            for ey in range(0, r + 1):
                for ez in range(-r, r + 1):
                    d = math.sqrt(ex * ex + ey * ey + ez * ez)
                    if r - 1.4 < d <= r + 0.2:
                        v.set(x + dx + ex, FY + 1 + ey, z + dz + ez, "snow" if (ey % 2) else "white_concrete")
        for k in (1, 2, 3):
            for ex in (-1, 0, 1):
                v.a[x + dx + ex, FY + k, z + dz + r - 1:z + dz + r + 1] = 0
        v.set(x + dx, FY + 2, z + dz, "soul_lantern", LANTERN)
        v.set(x + dx, FY + 1, z + dz, "packed_ice")
    for k in range(6):
        pine(v, x + int(19 * math.cos(k)), FY + 1, z + int(19 * math.sin(k)), 12 + k % 3 * 3, snow=True)


def inner(v, x, z, i):
    if i % 2:
        spike(v, x, FY + 1, z, 8 + i % 3 * 2, 2.6, ICE, (0.8, -0.6))
        spike(v, x + 2, FY + 1, z + 1, 5, 1.8, ICE, (1.5, 0.5))
    else:
        boulder(v, x, z, 2.6, ["packed_ice", "snow", "white_concrete"], seed=i)


def outer(v, x, z, i):
    if i % 2:
        wall_piece(v, x, z, (i * 45 + 20), 9, 3, "packed_ice", "snow")
    else:
        pine(v, x, FY + 1, z, 13, snow=True)


def build():
    v = base(51)
    ground(v, TH)
    rim(v, "packed_ice", "spruce_fence", "soul_lantern", None)
    platforms(v, "quartz_bricks", "smooth_quartz_slab", "packed_ice", "sea_lantern")
    cover(v, inner, outer)
    satellites(v, TH, [grove, ice_gate, igloos, ice_gate])
    # Eispalast im Nordosten
    x, z = pos(315, 120)
    v.island(x, z, 36, FY, 42, TH["tops"], TH["soil"], ROCK, seed=72, rough=0.08, flat=30)
    v.pattern(x, z, FY, 26, lambda d, a, px, pz: "blue_ice" if int(d) % 6 == 0 else "quartz_bricks")
    tower(v, x, FY, z, 10, 48, "packed_ice", "quartz_bricks", "blue_ice", "sea_lantern", roof_h=28)
    for k, a in enumerate((45, 135, 225, 315)):
        px, pz = int(x + 19 * math.cos(math.radians(a))), int(z + 19 * math.sin(math.radians(a)))
        tower(v, px, FY, pz, 5, 28 + k % 2 * 8, "packed_ice", "quartz_bricks", "blue_ice", "sea_lantern", roof_h=17)
    for a in range(0, 360, 90):
        px, pz = x + 19 * math.cos(math.radians(a)), z + 19 * math.sin(math.radians(a))
        v.fill(px - (6 if a % 180 else 1), FY + 1, pz - (1 if a % 180 else 6),
               px + (6 if a % 180 else 1), FY + 14, pz + (1 if a % 180 else 6), "packed_ice", keep=True)
    # Eisengel, Mammut, Gletscherberg
    x, z = pos(225, 118)
    v.island(x, z, 28, FY, 32, TH["tops"], TH["soil"], ROCK, seed=73, rough=0.12, flat=20)
    statue_base(v, x, z, 11, 8, "quartz_bricks", "packed_ice", "sea_lantern")
    F.angel(v, (x, FY + 9, z), (C - x, C - z), 46, ["light_blue_concrete", "packed_ice", "white_concrete", "white_concrete"],
            ["blue_ice", "light_blue_concrete"], ["light_blue_concrete", "packed_ice", "white_wool", "white_concrete"],
            ["blue_ice", "packed_ice"], ["blue_ice", "packed_ice", "white_concrete"], ("flat", "sea_lantern"))
    x, z = pos(135, 118)
    v.island(x, z, 31, FY, 34, TH["tops"], TH["soil"], ROCK, seed=74, rough=0.12, flat=26)
    G.mammoth(v, x, z, 315, 22, G.BONE)
    x, z = pos(45, 120)
    v.island(x, z, 36, FY, 36, TH["tops"], TH["soil"], ROCK, seed=75, rough=0.1, flat=30)
    G.mountain(v, x, z, 34, 76, ROCK[:6], "snow", cap_from=0.42)
    for k in range(9):
        a = math.radians(200 + k * 8)
        px, pz = int(x + 30 * math.cos(a)), int(z + 30 * math.sin(a))
        yy = v.top_y(px, pz)
        if yy:
            for y in range(FY - 24, yy):
                v.set(px, y, pz, "blue_ice" if (y + k) % 7 else "packed_ice", keep=True)

    def deco(v, x, y, z, r, i):
        if i % 2:
            G.mountain(v, x, z, r - 2, 1, ROCK[:6], "snow")
            for k in range(4):
                spike(v, x + (k * 5 - 7), y, z + ((k * 7) % 11 - 5), 14 + (k * 7) % 16, 3.0, ICE, (k - 2, 1))
        else:
            for k in range(5):
                pine(v, x + int(6 * math.cos(k * 1.3)), y + 1, z + int(6 * math.sin(k * 1.3)), 9 + k % 3 * 3, snow=True)
    backdrop(v, TH, deco)
    G.aurora(v, 118, FY + 72, 20, ["lime_stained_glass", "green_stained_glass", "cyan_stained_glass",
                                   "light_blue_stained_glass", "purple_stained_glass"], seed=3, start=170, span=200)
    G.aurora(v, 140, FY + 88, 14, ["cyan_stained_glass", "blue_stained_glass", "purple_stained_glass",
                                   "magenta_stained_glass"], seed=9, start=200, span=130)
    sea_of_clouds(v, "white_wool", "light_gray_wool", None, n=65)
    underside_decor(v, C, C, R, 21, chains=20, glow=None, count=20)
    for k in range(110):                     # Eiszapfen unter der Insel
        a, d = k * 2.399, 8 + (k * 7.3) % 52
        x, z = int(C + d * math.cos(a)), int(C + d * math.sin(a))
        col = np.nonzero(v.a[x, : FY, z])[0]
        if len(col):
            for n in range(1, 3 + k % 6):
                v.set(x, int(col[0]) - n, z, "packed_ice" if n % 3 else "blue_ice", keep=True)
    return done(v)
