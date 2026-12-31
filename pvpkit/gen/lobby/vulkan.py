"""Feuerschlund: Kampfplatz aus Schwarzstein vor einem Riesenvulkan, Daemonenschaedel, Feuerwaechter, Drache."""
from arena import *
import figures2 as G

ROCK = ["blackstone", "blackstone", "basalt", "smooth_basalt", "deepslate", "cobbled_deepslate", "tuff"]
DARK = ["black_concrete", "blackstone", "polished_blackstone", "gray_concrete", "deepslate"]
GLOW = ["shroomlight", "orange_concrete", "ochre_froglight", "orange_terracotta"]
SKIN = ["black_wool", "red_terracotta", "red_concrete", "red_concrete", "orange_concrete"]


def floor(d, a, x, z):
    spoke = min(a % 45, 45 - a % 45) * math.pi / 180 * d
    if d <= 3:
        return "ochre_froglight"
    if d <= 8:
        return "gilded_blackstone" if d > 6.5 else "polished_blackstone_bricks"
    if spoke < 0.7 and 9 < d < 50:
        return "shroomlight" if int(d) % 5 == 0 else "orange_terracotta"
    for ring in (24, 44, 57):
        if ring - 1 < d <= ring:
            return "gilded_blackstone" if ring == 44 else "red_nether_brick"
    h = hash01(x, 0, z, 3)
    if d > 57:
        return "polished_blackstone_bricks"
    return "polished_blackstone" if h < 0.45 else "blackstone" if h < 0.7 else "polished_basalt" if h < 0.78 else "deepslate_tiles"


TH = {"seed": 41, "tops": ["blackstone", "basalt", "blackstone"], "soil": ["blackstone", "basalt"], "rock": ROCK,
      "floor": floor, "bridge": ("polished_blackstone_bricks", "polished_blackstone_brick_slab", "gilded_blackstone",
                                 "nether_brick_fence", "shroomlight")}


def shrine(v, x, z, i):
    """Obsidiandornen um eine Feuerschale."""
    v.pattern(x, z, FY, 16, lambda d, a, px, pz: "gilded_blackstone" if 12 < d < 13.5 else
              "polished_blackstone_bricks" if int(d) % 4 == 0 else None)
    for k in range(6):
        a = k * math.pi / 3 + 0.3
        px, pz = x + 17 * math.cos(a), z + 17 * math.sin(a)
        spike(v, px, FY + 1, pz, 22 + (k % 3) * 7, 3.4, ["black_concrete", "obsidian", "obsidian", "crying_obsidian"],
              (-math.cos(a) * 5, -math.sin(a) * 5))
    for y, r in ((1, 6), (2, 4), (3, 2)):
        v.disc(x, z, FY + y, r, "polished_blackstone_bricks")
    v.disc(x, z, FY + 4, 2.5, "gilded_blackstone", r0=1.2)
    v.set(x, FY + 4, z, "shroomlight")
    sc = Sculpt(v)
    sc.octahedron(V(x, FY + 14, z), 3, 6, 3, ["red_concrete", "orange_concrete", "shroomlight", "ochre_froglight"])
    sc.torus(V(x, FY + 14, z), 6, 0.7, ["blackstone", "polished_blackstone"], (0.4, 1, 0.1))
    sc.bake()


def keep(v, x, z, i):
    """Wachturm aus Schwarzstein."""
    v.disc(x, z, FY, 14, "polished_blackstone_bricks")
    tower(v, x, FY, z, 7, 30, "polished_blackstone_bricks", "gilded_blackstone", "red_nether_brick", "shroomlight")
    for a in (45, 135, 225, 315):
        px, pz = x + 14 * math.cos(math.radians(a)), z + 14 * math.sin(math.radians(a))
        tower(v, int(px), FY, int(pz), 3, 13, "blackstone", "gilded_blackstone", "red_nether_brick", "shroomlight")


def dragon_nest(v, x, z, i):
    for k in range(18):
        a = k * 2 * math.pi / 18
        G.tentacle(v, (x + 14 * math.cos(a), FY, z + 14 * math.sin(a)), (math.cos(a), math.sin(a)), 9 + k % 4 * 2, 2.2,
                   ["black_wool", "blackstone", "basalt"], ["basalt"], 0.8)
    for dx, dz, s in ((0, 0, 4.5), (-6, 3, 3.5), (5, 5, 3.2), (3, -6, 3.6)):
        sc = Sculpt(v)
        sc.ellipsoid(V(x + dx, FY + s, z + dz), (s * 0.8, s * 1.15, s * 0.8),
                     ["crimson_hyphae", "red_nether_brick", "red_concrete", "orange_concrete"])
        sc.bake()
        v.set(x + dx, FY + int(s), z + dz + int(s * 0.8), "shroomlight")


def inner(v, x, z, i):
    if i % 2:
        boulder(v, x, z, 2.6, ["blackstone", "basalt", "smooth_basalt"], seed=i)
    else:
        column(v, x, z, 9, "polished_basalt", "gilded_blackstone", {"pillar_axis": "y"}, broken=i % 4 == 2)


def outer(v, x, z, i):
    if i % 2:
        wall_piece(v, x, z, (i * 45 + 20), 8, 3, "polished_blackstone_bricks", "gilded_blackstone")
    else:
        spike(v, x, FY + 1, z, 11 + i, 3.2, ["blackstone", "obsidian", "crying_obsidian"], (1.5, -1.5))


def build():
    v = base(41)
    ground(v, TH)
    rim(v, "polished_blackstone_brick_wall", "nether_brick_fence", "shroomlight", "polished_blackstone_brick_slab")
    platforms(v, "polished_blackstone_bricks", "polished_blackstone_brick_slab", "polished_basalt", "shroomlight")
    cover(v, inner, outer)
    satellites(v, TH, [shrine, keep, shrine, dragon_nest])
    # Vulkan im Nordosten
    vx, vz = pos(315, 124)
    v.island(vx, vz, 40, FY, 42, TH["tops"], TH["soil"], ROCK, seed=60, rough=0.1, flat=34)
    G.volcano(v, vx, vz, 38, 88, ["blackstone", "basalt", "blackstone", "deepslate", "cobbled_deepslate", "basalt"], GLOW)
    # Daemonenschaedel, Feuerwaechter, Riesengerippe
    for ang, kind in ((135, "skull"), (225, "golem"), (45, "ribs")):
        x, z = pos(ang, 118)
        v.island(x, z, 28, FY, 32, TH["tops"], TH["soil"], ROCK, seed=61 + ang, rough=0.14, flat=20)
        face = (C - x, C - z)
        if kind == "skull":
            G.skull(v, (x, FY + 20, z), 17, face, G.BONE, ("flat", "shroomlight"),
                    ["black_wool", "blackstone", "basalt", "gray_concrete"])
        elif kind == "golem":
            statue_base(v, x, z, 11, 7, "polished_blackstone_bricks", "gilded_blackstone", "shroomlight")
            F.knight(v, (x, FY + 8, z), face, 46, DARK, ["orange_terracotta", "orange_concrete", "shroomlight"],
                     SKIN, ["orange_concrete", "shroomlight", "ochre_froglight"], ("flat", "shroomlight"))
        else:
            G.ribcage(v, x, z, ang + 90, 44, 17, G.BONE)
    # roter Drache kreist ueber dem Platz
    pts = []
    for k in range(20):
        t = k / 19
        a = math.radians(70 + t * 250)
        rr = 78 - 10 * math.sin(t * math.pi)
        pts.append(V(C + rr * math.cos(a), FY + 54 + 16 * math.sin(t * 5.5), C + rr * math.sin(a)))
    F.dragon(v, pts, 4.4, SKIN, ["orange_terracotta", "yellow_terracotta"], ["gray_concrete", "black_wool"],
             ["black_wool", "red_terracotta", "red_concrete"], ("flat", "shroomlight"), wing_t=0.62, wing_span=30.0)

    def deco(v, x, y, z, r, i):
        for k in range(3 + i % 3):
            spike(v, x + (k * 5 - 6), y, z + ((k * 7) % 11 - 5), 16 + (k * 9 + i * 5) % 18, 3.2,
                  ["black_concrete", "blackstone", "basalt", "crying_obsidian"], (k - 2, 2 - k))
        v.set(x, y + 1, z, "shroomlight")
    backdrop(v, TH, deco)
    sea_of_clouds(v, "gray_wool", "black_wool", "shroomlight", n=55)
    underside_decor(v, C, C, R, 11, chains=18, glow=None, count=40)
    rng = np.random.default_rng(8)
    for _ in range(260):                      # Funkenflug
        a, d = rng.random() * 6.283, 68 + rng.random() * 80
        x, y, z = int(C + d * math.cos(a)), int(FY - 20 + rng.random() * 90), int(C + d * math.sin(a))
        if v.inside(x, y, z) and v.empty(x, y, z):
            v.set(x, y, z, "end_rod", UP)
    return done(v)
