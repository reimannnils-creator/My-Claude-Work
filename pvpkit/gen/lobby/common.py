"""Bauteile, die alle Lobbys benutzen."""
import math

import numpy as np

from voxel import Vox, Sculpt, V, hash01

W, H = 321, 200
C = W // 2
FY = 70                      # Bodenblock der Hauptebene; man steht auf FY+1

SLAB = {"minecraft:vertical_half": "bottom"}
SLAB_TOP = {"minecraft:vertical_half": "top"}
LEAF = {"persistent_bit": True, "update_bit": False}
LOG = {"pillar_axis": "y"}
LANTERN = {"hanging": False}
HANGING = {"hanging": True}
FALL = {"liquid_depth": 8}
STILL = {"liquid_depth": 0}


def polar(ang, r, y=FY):
    """Winkel in Grad: 0 = Osten (+x), 90 = Sueden (+z)."""
    a = math.radians(ang)
    return (int(round(C + r * math.cos(a))), y, int(round(C + r * math.sin(a))))


def blob(v, c, r, name, st=None, hole=0.0, seed=3, keep=True):
    reg = v.region((c[0] - r[0], c[1] - r[1], c[2] - r[2]), (c[0] + r[0], c[1] + r[1], c[2] + r[2]))
    if reg is None:
        return
    sl, x, y, z = reg
    d = ((x - c[0]) / r[0]) ** 2 + ((y - c[1]) / r[1]) ** 2 + ((z - c[2]) / r[2]) ** 2
    d = d + (v.noise.n3(x + seed * 11, y, z, 3.0) - 0.5) * 0.7
    m = d <= 1.0
    if hole:
        m &= (d < 0.45) | (hash01(x.astype(np.int64), y.astype(np.int64), z.astype(np.int64), seed) > hole)
    view = v.a[sl]
    if keep:
        m &= view == 0
    view[m] = v.id(name, st)


def cloud(v, c, r, top="white_wool", low="light_gray_wool", light="glowstone", seed=1):
    reg = v.region((c[0] - r[0], c[1] - r[1], c[2] - r[2]), (c[0] + r[0], c[1] + r[1], c[2] + r[2]))
    if reg is None:
        return
    sl, x, y, z = reg
    d = ((x - c[0]) / r[0]) ** 2 + ((y - c[1]) / r[1]) ** 2 + ((z - c[2]) / r[2]) ** 2
    d = d + (v.noise.n3(x + seed * 7, y * 2, z, 6.0) - 0.5) * 1.5
    m = (d <= 1.0) & (v.a[sl] == 0)
    h = hash01(x.astype(np.int64), y.astype(np.int64), z.astype(np.int64), seed)
    low_part = y < c[1] - r[1] * 0.15 + (h - 0.5) * 2
    view = v.a[sl]
    view[m & ~low_part] = v.id(top)
    view[m & low_part] = v.id(low)
    if light:
        view[m & (h > 0.993)] = v.id(light)


def lamp(v, x, y, z, post="oak_fence", light="sea_lantern", cap=None, height=3, base=None):
    """y = Bodenblock."""
    if base:
        v.set(x, y + 1, z, base)
    for k in range(2 if base else 1, height + 1):
        v.set(x, y + k, z, post)
    st = LANTERN if light.endswith("lantern") and light != "sea_lantern" else None
    v.set(x, y + height + 1, z, light, st)
    if cap:
        v.set(x, y + height + 2, z, cap, SLAB)


def tree(v, x, y, z, log, leaves, height, radius, seed=1, lean=0.0):
    rng = np.random.default_rng(seed)
    a = rng.random() * 6.28
    sc = Sculpt(v)
    top = V(x + math.cos(a) * lean, y + height, z + math.sin(a) * lean)
    mid = V(x, y + height * 0.55, z) + (top - V(x, y + height, z)) * 0.35
    sc.chain([V(x, y, z), mid, top], [max(0.7, height * 0.09), max(0.6, height * 0.06), 0.5], ("flat", log))
    for k in range(3):
        an = a + k * 2.1
        end = top + V(math.cos(an) * radius * 0.7, rng.random() * 2 - 1, math.sin(an) * radius * 0.7)
        sc.capsule(mid + (top - mid) * 0.5, end, 0.6, 0.5, ("flat", log))
        blob(v, end + V(0, 1, 0), (radius * 0.65, radius * 0.5, radius * 0.65), leaves, LEAF, 0.2, seed + k)
    sc.bake()
    blob(v, top + V(0, 1.5, 0), (radius * 0.8, radius * 0.6, radius * 0.8), leaves, LEAF, 0.22, seed + 9)
    for k in range(3):                                   # unregelmaessige Krone
        an = a + 1.0 + k * 2.1
        off = V(math.cos(an) * radius * 0.6, rng.random() * radius * 0.6 - radius * 0.3, math.sin(an) * radius * 0.6)
        blob(v, top + off + V(0, 1, 0), (radius * 0.5, radius * 0.38, radius * 0.5), leaves, LEAF, 0.28, seed + 20 + k)


def waterfall(v, x, y, z, length, rim):
    """Quelle in einer Kerbe am Rand, nach unten fallend."""
    for dx, dz in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        if v.empty(x + dx, y, z + dz):
            continue
        v.set(x + dx, y, z + dz, rim)
    v.set(x, y - 1, z, rim)
    v.set(x, y, z, "water", STILL)
    # Ausfluss nach aussen (weg von der Kartenmitte bzw. vom Fels)
    for dx, dz in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        if v.empty(x + dx, y - 1, z + dz) and v.empty(x + dx, y - 2, z + dz):
            v.set(x + dx, y, z + dz, "flowing_water", {"liquid_depth": 1})
            for k in range(1, length):
                if not v.empty(x + dx, y - k, z + dz):
                    break
                v.set(x + dx, y - k, z + dz, "flowing_water", FALL)
            return True
    v.set(x, y, z, rim)
    return False


def edge_waterfall(v, cx, cz, ang, y, length, rim, max_r):
    """sucht vom Rand nach innen die erste Bodenzelle in Richtung ang und setzt dort einen Wasserfall."""
    a = math.radians(ang)
    for k in range(int(max_r), 4, -1):
        x, z = int(round(cx + k * math.cos(a))), int(round(cz + k * math.sin(a)))
        if v.inside(x, y, z) and v.a[x, y, z] != 0:
            return waterfall(v, x, y, z, length, rim)
    return False


def hang_chain(v, x, z, length, light="lantern"):
    """Kette mit Laterne unter der Unterseite bei (x, z)."""
    col = np.nonzero(v.a[x, : FY, z])[0]
    if not len(col):
        return
    y = int(col[0])
    for k in range(1, length + 1):
        v.set(x, y - k, z, "iron_chain", LOG, keep=True)
    v.set(x, y - length - 1, z, light, HANGING, keep=True)


def underside_decor(v, cx, cz, r, seed, chains=10, glow="cave_vines_body_with_berries", count=60):
    rng = np.random.default_rng(seed)
    for i in range(count + chains):
        a, d = rng.random() * 6.283, math.sqrt(rng.random()) * r * 0.9
        x, z = int(cx + d * math.cos(a)), int(cz + d * math.sin(a))
        if not (0 <= x < W and 0 <= z < W):
            continue
        col = np.nonzero(v.a[x, : FY + 2, z])[0]
        if not len(col):
            continue
        y = int(col[0])
        if i < chains:
            hang_chain(v, x, z, int(rng.integers(4, 12)))
        elif glow:
            n = int(rng.integers(1, 5))
            for k in range(1, n + 1):
                name = "cave_vines_head_with_berries" if k == n and "cave" in glow else glow
                st = {"growing_plant_age": 0} if "cave" in glow else None
                v.set(x, y - k, z, name, st, keep=True)


def rim_cells(v, y, cx, cz, r):
    """Bodenzellen am Aussenrand einer Insel."""
    occ = v.a[:, y, :] != 0
    inner = occ.copy()
    for ax in (0, 1):
        for sh in (1, -1):
            inner &= np.roll(occ, sh, axis=ax)
    xs, zs = np.nonzero(occ & ~inner)
    return [(int(x), int(z)) for x, z in zip(xs, zs) if math.hypot(x - cx, z - cz) <= r * 1.35]


def scatter(v, y, cx, cz, r0, r1, names, count, seed, on=("grass_block", "moss_block"), states=None):
    rng = np.random.default_rng(seed)
    done = 0
    for _ in range(count * 6):
        if done >= count:
            break
        a, d = rng.random() * 6.283, math.sqrt(rng.random() * (r1 * r1 - r0 * r0) + r0 * r0)
        x, z = int(cx + d * math.cos(a)), int(cz + d * math.sin(a))
        if not (1 <= x < W - 1 and 1 <= z < W - 1):
            continue
        yy = v.top_y(x, z, y + 40)
        if yy is None or v.get(x, yy, z).split(":")[1] not in on:
            continue
        n = names[int(rng.integers(len(names)))]
        v.set(x, yy + 1, z, n, states.get(n) if states else None)
        done += 1


def bridge(v, p0, p1, width, arch, deck, deck_slab, edge, edge_slab, under, post, light):
    """gewoelbte Bruecke zwischen zwei achsenparallelen Punkten (y = Bodenblock)."""
    x0, y0, z0 = p0
    x1, y1, z1 = p1
    ln = math.hypot(x1 - x0, z1 - z0)
    ux, uz = (x1 - x0) / ln, (z1 - z0) / ln
    px, pz = -uz, ux
    half = width // 2
    for i in range(int(ln * 2) + 1):
        t = i / (ln * 2)
        cx, cz = x0 + (x1 - x0) * t, z0 + (z1 - z0) * t
        s = round((y0 + (y1 - y0) * t + arch * math.sin(math.pi * t) + 1) * 2) / 2
        base = int(math.floor(s))
        for k in range(-half, half + 1):
            x, z = int(round(cx + px * k)), int(round(cz + pz * k))
            top = base - 1 if s == base else base
            for yy in range(base, base + 4):        # Weg freiraeumen
                if yy > top and v.inside(x, yy, z) and abs(k) < half:
                    v.a[x, yy, z] = 0
            if s == base:
                v.set(x, base - 1, z, deck)
            else:
                v.set(x, base, z, deck_slab, SLAB)
                v.set(x, base - 1, z, deck)
            v.set(x, base - 2, z, under, keep=True)
            if abs(k) == half:
                ye = int(math.ceil(s))
                v.set(x, ye - 1, z, edge)
                v.set(x, ye, z, edge)
                v.set(x, ye - 2, z, edge)
        along = i / 2
        if i % 2 == 0 and int(along) % 12 == 6:
            ye = int(math.ceil(s))
            for k in (-half, half):
                x, z = int(round(cx + px * k)), int(round(cz + pz * k))
                v.set(x, ye + 1, z, post)
                v.set(x, ye + 2, z, post)
                v.set(x, ye + 3, z, light, LANTERN if light.endswith("lantern") and light != "sea_lantern" else None)
    # Stuetzboegen darunter
    for i in range(int(ln * 2) + 1):
        t = i / (ln * 2)
        cx, cz = x0 + (x1 - x0) * t, z0 + (z1 - z0) * t
        base = int(math.floor(y0 + (y1 - y0) * t + arch * math.sin(math.pi * t)))
        drop = int(round(10 * (1 - math.sin(math.pi * t)) ** 2))
        for k in (-half, half):
            x, z = int(round(cx + px * k)), int(round(cz + pz * k))
            for d in range(2, 2 + drop):
                v.set(x, base - d, z, under, keep=True)
