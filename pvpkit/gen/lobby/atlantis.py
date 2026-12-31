"""Atlantis: Prismarin-Kampfplatz mit Saeulenhallen, Meeresgott, Kraken, Riesenmuschel, Walen und Quallen."""
from arena import *
import figures2 as G

ROCK = ["prismarine", "dark_prismarine", "prismarine_bricks", "tuff", "stone", "andesite"]
CORAL = ["brain_coral_block", "tube_coral_block", "fire_coral_block", "horn_coral_block", "bubble_coral_block"]
MARBLE = ["prismarine_bricks", "quartz_block", "smooth_quartz", "quartz_bricks", "white_concrete"]


def floor(d, a, x, z):
    wave = abs(d - (34 + 5 * math.sin(math.radians(a * 8))))
    if d <= 3:
        return "sea_lantern" if d <= 1.5 else "gold_block"
    if wave < 1.2:
        return "gold_block" if int(a // 6) % 2 else "dark_prismarine"
    if 9 < d <= 11 or 22 < d <= 23:
        return "dark_prismarine"
    spiral = (a / 360 * 6 + d / 16) % 1
    if d > 56:
        return "quartz_bricks"
    if d > 41:
        return "prismarine_bricks" if spiral < 0.5 else "dark_prismarine"
    if 11 < d < 22 and spiral < 0.16:
        return "sea_lantern" if int(d) % 4 == 0 else "quartz_bricks"
    h = hash01(x, 0, z, 17)
    return "prismarine_bricks" if h < 0.55 else "prismarine" if h < 0.72 else "smooth_quartz" if h < 0.9 else "quartz_block"


TH = {"seed": 81, "tops": ["sandstone", "end_stone", "sandstone"], "soil": ["sandstone", "prismarine"], "rock": ROCK,
      "floor": floor, "bridge": ("prismarine_bricks", "prismarine_brick_slab", "dark_prismarine", "prismarine_wall",
                                 "sea_lantern")}


def reef(v, x, z, i):
    """Korallengarten."""
    rng = np.random.default_rng(90 + i)
    for k in range(16):
        a, d = k * 2.4, 4 + (k * 3.9) % 18
        px, pz = int(x + d * math.cos(a)), int(z + d * math.sin(a))
        col = CORAL[k % 5]
        h = int(5 + rng.integers(0, 10))
        sc = Sculpt(v)
        sc.capsule(V(px, FY, pz), V(px, FY + h, pz), 1.5, 1.0, ("flat", col))
        for side in range(3):
            b = side * 2.1 + k
            y0 = FY + h * (0.35 + 0.2 * side)
            sc.chain([V(px, y0, pz), V(px + 3 * math.cos(b), y0 + 2, pz + 3 * math.sin(b)),
                      V(px + 4 * math.cos(b), y0 + 5, pz + 4 * math.sin(b))], [1.0, 0.9, 0.7], ("flat", col))
        sc.bake()
        if k % 4 == 0:
            v.set(px, FY + h + 2, pz, "sea_lantern")
    for k in range(14):
        a = k * 0.45
        px, pz = int(x + 21 * math.cos(a)), int(z + 21 * math.sin(a))
        for y in range(1, 4 + k % 7):
            v.set(px, FY + y, pz, "dried_kelp_block" if y % 3 else "green_wool")


def colonnade(v, x, z, i):
    """Saeulenrund mit Kuppel."""
    v.pattern(x, z, FY, 19, lambda d, a, px, pz: "quartz_bricks" if int(d) % 5 else "dark_prismarine")
    for k in range(10):
        a = k * math.pi / 5
        column(v, int(x + 15 * math.cos(a)), int(z + 15 * math.sin(a)), 18, "quartz_block", "prismarine_bricks")
    for ex in range(-17, 18):
        for ez in range(-17, 18):
            for ey in range(0, 16):
                d = math.sqrt(ex * ex + (ey * 1.2) ** 2 + ez * ez)
                if 15.4 < d <= 16.9:
                    rib = int(math.degrees(math.atan2(ez, ex)) + 360) % 45 < 7
                    v.set(x + ex, FY + 19 + ey, z + ez, "gold_block" if rib else "cyan_stained_glass", keep=True)
    v.set(x, FY + 34, z, "sea_lantern")
    v.disc(x, z, FY + 1, 4, "prismarine_bricks")
    sc = Sculpt(v)
    sc.octahedron(V(x, FY + 9, z), 3.5, 7, 3.5, ["light_blue_concrete", "cyan_concrete", "sea_lantern"])
    sc.bake()


def ruins(v, x, z, i):
    """versunkene Tempelruine."""
    for k in range(12):
        px, pz = x + (k % 4) * 9 - 14, z + (k // 4) * 11 - 11
        column(v, px, pz, 6 + (k * 5) % 13, "quartz_block", "prismarine_bricks", broken=k % 3 != 0)
    wall_piece(v, x, z - 19, 0, 22, 8, "prismarine_bricks", "dark_prismarine")
    for k in range(6):
        boulder(v, x + int(17 * math.cos(k * 1.9)), z + int(17 * math.sin(k * 1.9)), 2.5,
                ["prismarine", "dark_prismarine"], seed=k)
    for k in range(5):
        v.set(x + k * 3 - 6, FY + 1, z + (k % 3) * 4, CORAL[k])


def inner(v, x, z, i):
    if i % 2:
        column(v, x, z, 10, "quartz_block", "prismarine_bricks", broken=i % 4 == 3)
    else:
        boulder(v, x, z, 2.6, ["prismarine", "prismarine_bricks", "dark_prismarine"], seed=i)


def outer(v, x, z, i):
    if i % 2:
        wall_piece(v, x, z, (i * 45 + 20), 9, 3, "prismarine_bricks", "dark_prismarine")
    else:
        sc = Sculpt(v)
        col = CORAL[i % 5]
        for k in range(5):
            a = k * 1.3 + i
            sc.chain([V(x, FY, z), V(x + 2 * math.cos(a), FY + 6, z + 2 * math.sin(a)),
                      V(x + 4 * math.cos(a), FY + 9 + k, z + 4 * math.sin(a))], [1.4, 1.0, 0.7], ("flat", col))
        sc.bake()


def clam(v, x, z, facing):
    """offene Riesenmuschel mit Perle."""
    fx, fz = facing
    n = math.hypot(fx, fz)
    fx, fz = fx / n, fz / n
    px, pz = -fz, fx
    R = 22
    for u in range(-R, R + 1):
        for w in range(-R, R + 1):
            d = math.hypot(u, w)
            if d > R:
                continue
            rib = int((math.atan2(w + R * 1.1, u) * 14)) % 2
            bulge = (d / R) ** 2 * 9
            name = "white_concrete" if rib else "pink_terracotta"
            if d > R - 1.6:
                name = "purpur_block"
            # untere Schale
            gx, gz = x + px * u + fx * w, z + pz * u + fz * w
            for k in range(2):
                v.set(gx, FY + 1 + bulge + k, gz, name)
            # obere Schale, hinten aufgeklappt
            t = (w + R) / (2 * R)
            yy = FY + 8 + (1 - t) * 6 + t * 2
            bx = w * 0.45 - R * 0.72
            gx, gz = x + px * u + fx * bx, z + pz * u + fz * bx
            yy = FY + 10 + (w + R) * 0.8 - bulge * 0.25
            for k in range(2):
                v.set(gx, yy + k, gz, name)
    sc = Sculpt(v)
    sc.ellipsoid(V(x, FY + 10, z), (6, 6, 6), ["light_gray_concrete", "white_concrete", "smooth_quartz", "pearlescent_froglight"])
    sc.bake()
    v.set(x, FY + 17, z, "sea_lantern")


def build():
    v = base(81)
    ground(v, TH)
    rim(v, "prismarine_wall", "prismarine_wall", "sea_lantern", "prismarine_brick_slab", height=4)
    platforms(v, "prismarine_bricks", "prismarine_brick_slab", "dark_prismarine", "sea_lantern")
    cover(v, inner, outer)
    satellites(v, TH, [colonnade, reef, ruins, reef])
    # Tempel des Meeresgottes im Norden
    x, z = pos(225, 118)
    v.island(x, z, 30, FY, 36, TH["tops"], TH["soil"], ROCK, seed=101, rough=0.1, flat=22)
    statue_base(v, x, z, 12, 9, "quartz_bricks", "gold_block", "sea_lantern")
    G.trident_god(v, (x, FY + 10, z), (C - x, C - z), 46, ["cyan_terracotta", "prismarine", "cyan_concrete"],
                  ["prismarine_bricks", "dark_prismarine", "prismarine_bricks"], ["yellow_terracotta", "gold_block"],
                  ["white_wool", "white_concrete", "light_gray_concrete"], ("flat", "sea_lantern"),
                  ["sea_lantern", "light_blue_concrete"])
    # Riesenmuschel
    x, z = pos(45, 118)
    v.island(x, z, 30, FY, 34, TH["tops"], TH["soil"], ROCK, seed=102, rough=0.1, flat=25)
    clam(v, x, z, (C - x, C - z))
    # Kraken greift aus der Tiefe
    x, z = pos(315, 122)
    x, z = min(x, W - 34), max(z, 34)
    v.island(x, z, 24, FY - 14, 26, ["dark_prismarine", "prismarine"], ["prismarine"], ROCK, seed=103, rough=0.3,
             hills=3)
    sc = Sculpt(v)
    purple = ["purple_concrete", "purple_terracotta", "purple_concrete", "magenta_concrete"]
    head = V(x, FY + 8, z)
    sc.ellipsoid(head + V(0, 8, 0), (13, 17, 13), purple)
    sc.ellipsoid(head, (15, 9, 15), purple)
    ang = math.atan2(C - z, C - x)
    for side in (-1, 1):
        e = head + V(13 * math.cos(ang + side * 0.5), 3, 13 * math.sin(ang + side * 0.5))
        sc.ellipsoid(e, (3.6, 3.6, 3.6), ("flat", "ochre_froglight"))
        sc.ellipsoid(e + V(2.6 * math.cos(ang), 0, 2.6 * math.sin(ang)), (1.0, 2.6, 1.0), ("flat", "black_concrete"))
    sc.bake()
    for k in range(8):
        a = k * math.pi / 4 + 0.2
        G.tentacle(v, (x + 11 * math.cos(a), FY - 6, z + 11 * math.sin(a)), (math.cos(a), math.sin(a)),
                   30 + (k % 3) * 9, 4.6, purple, ["pink_concrete", "magenta_concrete"], 1.0 if k % 2 else 0.7)
    # grosses Korallenriff
    x, z = pos(135, 120)
    v.island(x, z, 32, FY, 36, TH["tops"], TH["soil"], ROCK, seed=104, rough=0.14, flat=20, hills=4)
    reef(v, x, z, 7)
    sc = Sculpt(v)
    sc.chain([V(x, FY, z), V(x + 4, FY + 18, z - 3), V(x, FY + 32, z)], [7, 5, 3], ("flat", "brain_coral_block"))
    for k in range(6):
        a = k * 1.05
        col = CORAL[k % 5]
        y0 = FY + 12 + k * 3
        sc.chain([V(x, y0, z), V(x + 12 * math.cos(a), y0 + 8, z + 12 * math.sin(a)),
                  V(x + 17 * math.cos(a), y0 + 19, z + 17 * math.sin(a))], [3.4, 2.4, 1.2], ("flat", col))
    sc.bake()
    for k, (a, d, h, s) in enumerate(((95, 92, 66, 24), (250, 108, 80, 17), (20, 96, 74, 13))):
        wx, wz = pos(a, d)
        G.whale(v, wx, FY + h, wz, a + 90, s, ["blue_terracotta", "blue_concrete", "cyan_terracotta"],
                ["light_gray_concrete", "white_concrete"])
    for k in range(9):
        a, d = k * 40 + 13, 66 + (k * 23) % 40
        jx, jz = pos(a, d)
        G.jellyfish(v, jx, FY + 34 + (k * 17) % 36, jz, 5 + k % 3,
                    ["pink_stained_glass", "light_blue_stained_glass", "magenta_stained_glass"][k % 3],
                    "pearlescent_froglight", seed=k)

    def deco(v, x, y, z, r, i):
        if i % 2:
            column(v, x, z, 14, "quartz_block", "prismarine_bricks", broken=True, y=y)
            for k in range(3):
                column(v, x + k * 6 - 6, z + 5, 7 + k * 3, "quartz_block", "prismarine_bricks", broken=True, y=y)
        else:
            sc = Sculpt(v)
            for k in range(6):
                a = k * 1.1 + i
                sc.chain([V(x, y, z), V(x + 4 * math.cos(a), y + 9, z + 4 * math.sin(a)),
                          V(x + 7 * math.cos(a), y + 15 + k, z + 7 * math.sin(a))], [2.2, 1.6, 0.8],
                         ("flat", CORAL[(i + k) % 5]))
            sc.bake()
    backdrop(v, TH, deco)
    sea_of_clouds(v, "cyan_wool", "light_blue_wool", "sea_lantern", n=60)
    underside_decor(v, C, C, R, 51, chains=20, glow=None, count=40)
    rng = np.random.default_rng(12)
    for _ in range(240):                      # Luftblasen
        a, d = rng.random() * 6.283, 66 + rng.random() * 85
        x, y, z = int(C + d * math.cos(a)), int(FY - 20 + rng.random() * 100), int(C + d * math.sin(a))
        if v.inside(x, y, z) and v.empty(x, y, z):
            v.set(x, y, z, "white_stained_glass")
    flora(v, ["short_grass"], 44, 55, 1, on=("moss_block",))
    return done(v)
