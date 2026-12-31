"""Weitere Grossfiguren und Bauwerke fuer die neuen Arenen."""
import math

import numpy as np

from common import *
from figures import Frame, humanoid, pose, cape
from voxel import Sculpt, V, spline, hash01

BONE = ["brown_terracotta", "white_terracotta", "bone_block", "bone_block", "smooth_quartz", "white_concrete"]


def skull(v, c, s, facing, bone, eye, horn=None):
    """Riesenschaedel; c = Mitte, s = Radius, facing = (dx, dz)."""
    fr = Frame(c, facing, s)
    sc = Sculpt(v)
    p = fr.p
    sc.ellipsoid(p(0, 0.25, -0.15), (0.95 * s, 0.82 * s, 1.0 * s), bone, fr.axes())
    sc.ellipsoid(p(0, -0.15, 0.55), (0.62 * s, 0.5 * s, 0.55 * s), bone, fr.axes())
    sc.ellipsoid(p(0, -0.72, 0.38), (0.55 * s, 0.2 * s, 0.6 * s), bone, fr.axes())
    for sx in (-1, 1):
        sc.ellipsoid(p(0.55 * sx, -0.18, 0.35), (0.3 * s, 0.28 * s, 0.4 * s), bone, fr.axes())
        sc.ellipsoid(p(0.34 * sx, 0.12, 0.83), (0.24 * s, 0.22 * s, 0.22 * s), ("flat", "black_concrete"), fr.axes())
        sc.ellipsoid(p(0.33 * sx, 0.11, 0.96), (0.09 * s, 0.09 * s, 0.09 * s), eye, fr.axes())
        if horn:
            sc.chain([p(0.7 * sx, 0.55, -0.1), p(1.35 * sx, 0.9, -0.2), p(1.55 * sx, 1.55, 0.15), p(1.3 * sx, 2.0, 0.55)],
                     [0.24 * s, 0.18 * s, 0.11 * s, 0.03 * s], horn)
    sc.ellipsoid(p(0, -0.22, 1.05), (0.09 * s, 0.13 * s, 0.09 * s), ("flat", "black_concrete"), fr.axes())
    for k in range(-3, 4):
        sc.cone(p(k * 0.13, -0.46, 0.93 - 0.02 * k * k), p(k * 0.13, -0.72, 0.95 - 0.02 * k * k), 0.075 * s, 0.3,
                ("flat", "smooth_quartz"))
    sc.bake()


def ribcage(v, x, z, ang, length, r, bone, y=FY):
    """Wirbelsaeule mit Rippenboegen am Boden."""
    ux, uz = math.cos(math.radians(ang)), math.sin(math.radians(ang))
    sc = Sculpt(v)
    spine = []
    n = int(length // 6)
    for i in range(n + 1):
        d = -length / 2 + i * length / n
        h = r * (0.75 + 0.35 * math.sin(math.pi * i / n))
        q = V(x + ux * d, y + h, z + uz * d)
        spine.append(q)
        for side in (-1, 1):
            w = r * (0.6 + 0.4 * math.sin(math.pi * i / n))
            mid = q + V(-uz * side * w, -h * 0.25, ux * side * w)
            end = V(x + ux * (d + 1.5) - uz * side * w * 0.65, y + 1, z + uz * (d + 1.5) + ux * side * w * 0.65)
            sc.chain([q, q + V(-uz * side * w * 0.6, 1.0, ux * side * w * 0.6), mid, end], [1.5, 1.3, 1.1, 0.6], bone)
    sc.chain(spine, [1.9] * len(spine), bone)
    for q in spine:
        sc.ellipsoid(q + V(0, 1.6, 0), (1.3, 1.7, 1.3), bone)
    sc.bake()


def mammoth(v, x, z, ang, s, bone):
    """Mammutskelett: Rippen, Schaedel mit Stosszaehnen, Beine."""
    ux, uz = math.cos(math.radians(ang)), math.sin(math.radians(ang))
    px, pz = -uz, ux
    ribcage(v, x, z, ang, s * 1.5, s * 0.55, bone, y=FY + int(s * 0.45))
    sc = Sculpt(v)
    for d in (-0.6, 0.6):
        for side in (-1, 1):
            hip = V(x + ux * d * s + px * side * s * 0.3, FY + s * 0.95, z + uz * d * s + pz * side * s * 0.3)
            foot = V(x + ux * d * s + px * side * s * 0.45, FY + 1, z + uz * d * s + pz * side * s * 0.45)
            sc.chain([hip, (hip + foot) / 2 + V(ux * 2, 0, uz * 2), foot], [2.6, 2.0, 2.4], bone)
    head = V(x + ux * s * 1.15, FY + s * 1.05, z + uz * s * 1.15)
    sc.ellipsoid(head, (s * 0.34, s * 0.4, s * 0.34), bone)
    for side in (-1, 1):
        sc.ellipsoid(head + V(px * side * s * 0.16 + ux * s * 0.28, 1, pz * side * s * 0.16 + uz * s * 0.28),
                     (2.2, 2.2, 2.2), ("flat", "black_concrete"))
        a = head + V(px * side * s * 0.2 + ux * s * 0.25, -s * 0.3, pz * side * s * 0.2 + uz * s * 0.25)
        sc.chain([a, a + V(ux * s * 0.35 + px * side * s * 0.25, -s * 0.5, uz * s * 0.35 + pz * side * s * 0.25),
                  a + V(ux * s * 0.85 + px * side * s * 0.3, -s * 0.45, uz * s * 0.85 + pz * side * s * 0.3),
                  a + V(ux * s * 1.0 + px * side * s * 0.05, -s * 0.05, uz * s * 1.0 + pz * side * s * 0.05)],
                 [2.6, 2.3, 1.6, 0.5], ["white_terracotta", "smooth_quartz", "white_concrete"])
    sc.chain([head + V(ux * s * 0.3, -2, uz * s * 0.3), head + V(ux * s * 0.6, -s * 0.5, uz * s * 0.6),
              V(x + ux * s * 1.85, FY + 2, z + uz * s * 1.85)], [2.6, 1.8, 1.0], bone)
    sc.bake()


def trident_god(v, basepos, facing, h, skin, robe, trim, beard, eyes, glow):
    """Meeresgott mit Dreizack und Zackenkrone."""
    fr = Frame(basepos, facing, h)
    sc = Sculpt(v)
    s, p = fr.s, fr.p
    ps = pose(elR=(0.27, 0.70, 0.08), haR=(0.30, 0.72, 0.18), elL=(-0.24, 0.63, 0.06), haL=(-0.28, 0.55, 0.20),
              footL=(-0.13, 0.035, 0.03), footR=(0.13, 0.035, -0.03))
    j = humanoid(sc, fr, skin, skin, skin, ps)
    sc.cone(p(0, 0.55, 0), p(0, 0.02, 0), 0.09 * s, 0.19 * s, robe)
    sc.torus(p(0, 0.55, 0), 0.098 * s, max(0.8, 0.018 * s), trim)
    sc.torus(p(0, 0.03, 0), 0.185 * s, max(0.8, 0.016 * s), trim)
    sc.chain([p(-0.14, 0.79, 0.0), p(0.0, 0.66, 0.11), p(0.11, 0.56, 0.07)], [0.028 * s, 0.028 * s, 0.028 * s], robe)
    cape(sc, fr, robe, flare=0.3, length=0.74)
    sc.cone(p(0, 0.87, 0.05), p(0, 0.66, 0.17), 0.062 * s, 0.012 * s, beard)
    sc.ellipsoid(p(0, 0.93, -0.03), (0.076 * s, 0.07 * s, 0.072 * s), beard, fr.axes())
    for x in (-0.024, 0.024):
        sc.ellipsoid(p(x, 0.895, 0.068), (max(0.6, 0.011 * s),) * 3, eyes)
    sc.torus(p(0, 0.955, 0), 0.066 * s, max(0.7, 0.012 * s), trim)
    for k in range(7):
        a = k * 2 * math.pi / 7
        sc.cone(p(0.066 * math.cos(a), 0.96, 0.066 * math.sin(a)), p(0.082 * math.cos(a), 1.04, 0.082 * math.sin(a)),
                0.016 * s, 0.4, trim)
    staff = (0.31, 0.18)
    sc.capsule(p(staff[0], 0.0, staff[1]), p(staff[0], 1.16, staff[1]), 0.015 * s, 0.015 * s, trim)
    sc.capsule(p(staff[0] - 0.1, 1.14, staff[1]), p(staff[0] + 0.1, 1.14, staff[1]), 0.015 * s, 0.015 * s, trim)
    for dx in (-0.1, 0.0, 0.1):
        top = 1.34 if dx == 0 else 1.29
        sc.capsule(p(staff[0] + dx, 1.14, staff[1]), p(staff[0] + dx, top, staff[1]), 0.012 * s, 0.01 * s, trim)
        sc.octahedron(p(staff[0] + dx, top, staff[1]), 0.028 * s, 0.05 * s, 0.028 * s, glow)
    sc.bake()


def jackal(v, basepos, facing, h, body, cloth, trim, eyes):
    """Waechter mit Schakalkopf und Stab."""
    fr = Frame(basepos, facing, h)
    sc = Sculpt(v)
    s, p = fr.s, fr.p
    ps = pose(elR=(0.25, 0.66, 0.10), haR=(0.25, 0.62, 0.22), footL=(-0.09, 0.035, 0.09), footR=(0.09, 0.035, -0.06))
    j = humanoid(sc, fr, body, body, body, ps, head=False)
    sc.cone(p(0, 0.53, 0), p(0, 0.28, 0), 0.095 * s, 0.135 * s, cloth)
    sc.torus(p(0, 0.53, 0), 0.098 * s, max(0.8, 0.02 * s), trim)
    sc.box(p(0, 0.40, 0.125), (0.032 * s, 0.12 * s, max(0.6, 0.012 * s)), trim, fr.axes())
    sc.torus(p(0, 0.77, 0.01), 0.095 * s, max(1.0, 0.026 * s), trim, fr.u * 1.0 + fr.f * 0.35)
    sc.ellipsoid(p(0, 0.90, 0), (0.066 * s, 0.072 * s, 0.072 * s), body, fr.axes())
    sc.chain([p(0, 0.89, 0.04), p(0, 0.865, 0.17)], [0.045 * s, 0.022 * s], body)
    for sx in (-1, 1):
        sc.cone(p(0.04 * sx, 0.94, -0.01), p(0.07 * sx, 1.10, -0.02), 0.03 * s, 0.4, body)
        sc.ellipsoid(p(0.03 * sx, 0.92, 0.062), (max(0.6, 0.011 * s),) * 3, eyes)
        sc.chain([p(0.055 * sx, 0.93, -0.02), p(0.09 * sx, 0.80, -0.02), p(0.09 * sx, 0.70, 0.04)],
                 [0.03 * s, 0.032 * s, 0.028 * s], cloth)
    sc.capsule(p(0.26, 0.0, 0.24), p(0.26, 1.05, 0.24), 0.013 * s, 0.013 * s, trim)
    sc.torus(p(0.26, 1.10, 0.24), 0.04 * s, max(0.7, 0.011 * s), trim, fr.f)
    sc.bake()


def ship(v, x, y, z, ang, length, wood, sail, flag="black_wool"):
    """Segelschiff; (x, y, z) = Mitte der Wasserlinie, ang = Bugrichtung."""
    ux, uz = math.cos(math.radians(ang)), math.sin(math.radians(ang))
    px, pz = -uz, ux
    half = length / 2
    beam = length * 0.17
    depth = length * 0.16

    def at(a, b, h):
        return int(round(x + ux * a + px * b)), int(round(y + h)), int(round(z + uz * a + pz * b))

    n = int(length * 2)
    for i in range(n + 1):
        a = -half + i * length / n
        t = a / half
        w = beam * math.sqrt(max(0.0, 1 - abs(t) ** 2.4)) * (1.0 if t > -0.6 else 0.92)
        sheer = int(round(3.5 * t * t + (2 if t < -0.6 else 0)))
        for k in range(-int(depth), 3 + sheer):
            f = 1.0 if k >= 0 else math.sqrt(max(0.0, 1 - (k / -depth) ** 2))
            ww = w * f
            m = int(round(ww * 2))
            for s_ in range(-m, m + 1):
                b = s_ / 2
                shell = abs(b) > ww - 1.3 or k <= -depth + 2
                if shell:
                    name = wood[2] if k == 2 + sheer else wood[1] if k % 3 == 0 else wood[0]
                    v.set(*at(a, b, k), name)
                elif k == 0:
                    v.set(*at(a, b, k), wood[3])
        if i % 14 == 7 and abs(t) < 0.7:
            for s_ in (-1, 1):
                v.set(*at(a, s_ * w, -2), "glowstone")
    # Masten und Segel
    for a, mh, sw in ((half * 0.42, length * 0.62, beam * 1.25), (-half * 0.05, length * 0.78, beam * 1.55),
                      (-half * 0.52, length * 0.55, beam * 1.1)):
        for k in range(1, int(mh)):
            v.set(*at(a, 0, k), wood[0])
        for lo, hi, scale in ((0.28, 0.58, 1.0), (0.64, 0.90, 0.72)):
            y0, y1 = int(mh * lo), int(mh * hi)
            span = int(sw * scale)
            for b in range(-span, span + 1):
                v.set(*at(a, b, y1 + 1), wood[1])
                for k in range(y0, y1 + 1):
                    bulge = 3.2 * math.sin(math.pi * (k - y0) / max(1, y1 - y0)) * (1 - (b / (span + 1)) ** 2)
                    stripe = sail[1] if abs(b) % 6 == 0 else sail[0]
                    v.set(*at(a + 1 + bulge, b, k), stripe)
        for d in range(0, 7):
            for k in range(0, 4 - d // 2):
                v.set(*at(a - 1 - d, 0, mh - 1 - k), flag)
    # Bugspriet und Heckaufbau mit Laternen
    for k in range(1, int(length * 0.2)):
        v.set(*at(half + k, 0, 4 + k * 0.45), wood[1])
    for a in range(int(-half), int(-half * 0.62)):
        t = a / half
        w = beam * math.sqrt(max(0.0, 1 - abs(t) ** 2.4)) * 0.9
        for b in range(-int(w), int(w) + 1):
            v.set(*at(a, b, 6 + 2), wood[3])
        for b in (-int(w), int(w)):
            for k in range(3, 8):
                v.set(*at(a, b, k), "glowstone" if k == 5 and a % 4 == 0 else wood[0])
    for b in (-int(beam * 0.5), int(beam * 0.5)):
        v.set(*at(-half + 1, b, 10), "sea_lantern")


def tentacle(v, root, direction, height, r, skin, belly, curl=1.0):
    """Fangarm, der aus der Tiefe aufsteigt und sich einrollt."""
    dx, dz = direction
    pts = [V(*root)]
    pts.append(pts[-1] + V(dx * height * 0.10, height * 0.35, dz * height * 0.10))
    pts.append(pts[-1] + V(dx * height * 0.02, height * 0.35, dz * height * 0.02))
    pts.append(pts[-1] + V(dx * height * 0.22 * curl, height * 0.22, dz * height * 0.22 * curl))
    pts.append(pts[-1] + V(dx * height * 0.24 * curl, -height * 0.02, dz * height * 0.24 * curl))
    pts.append(pts[-1] + V(dx * height * 0.04 * curl, -height * 0.18, dz * height * 0.04 * curl))
    pts.append(pts[-1] + V(-dx * height * 0.12 * curl, -height * 0.02, -dz * height * 0.12 * curl))
    path = spline(pts, 2.0)
    n = len(path)
    radii = [max(0.6, r * (1 - 0.92 * (i / (n - 1)) ** 0.9)) for i in range(n)]
    sc = Sculpt(v)
    sc.chain(path, radii, skin)
    for i in range(3, n - 2, 2):
        q = path[i] + V(dx * radii[i] * 0.85, -radii[i] * 0.25, dz * radii[i] * 0.85)
        sc.ellipsoid(q, (max(0.8, radii[i] * 0.32),) * 3, belly)
    sc.bake()


def whale(v, x, y, z, ang, s, back, belly, eye="black_concrete"):
    """schwebender Wal."""
    ux, uz = math.cos(math.radians(ang)), math.sin(math.radians(ang))
    px, pz = -uz, ux

    def at(a, b, h):
        return V(x + (ux * a + px * b) * s, y + h * s, z + (uz * a + pz * b) * s)

    sc = Sculpt(v)
    sc.chain([at(1.0, 0, 0), at(0.55, 0, 0.02), at(0, 0, 0), at(-0.55, 0, 0.06), at(-1.0, 0, 0.16), at(-1.35, 0, 0.3)],
             [0.2 * s, 0.34 * s, 0.34 * s, 0.22 * s, 0.11 * s, 0.06 * s], back)
    sc.chain([at(0.85, 0, -0.1), at(0.35, 0, -0.16), at(-0.3, 0, -0.1)], [0.17 * s, 0.25 * s, 0.14 * s], belly)
    for side in (-1, 1):
        sc.triangle(at(0.35, side * 0.28, -0.1), at(-0.25, side * 0.85, -0.3), at(0.0, side * 0.22, -0.14), 1.0, back)
        sc.triangle(at(-1.28, 0, 0.3), at(-1.75, side * 0.55, 0.36), at(-1.52, 0, 0.3), 1.0, back)
        sc.ellipsoid(at(0.78, side * 0.235, 0.02), (max(0.8, 0.04 * s),) * 3, ("flat", eye))
    sc.triangle(at(-0.35, 0, 0.3), at(-0.68, 0, 0.55), at(-0.7, 0, 0.2), 1.0, back)
    sc.bake()


def jellyfish(v, x, y, z, r, dome, core, seed=0):
    rng = np.random.default_rng(seed)
    for dx in range(-r, r + 1):
        for dy in range(0, r + 1):
            for dz in range(-r, r + 1):
                d = math.sqrt(dx * dx + (dy * 1.25) ** 2 + dz * dz)
                if r - 1.1 < d <= r + 0.2:
                    v.set(x + dx, y + dy, z + dz, dome)
    v.set(x, y + 1, z, core)
    v.set(x, y + 2, z, core)
    for i in range(8):
        a = i * math.pi / 4
        tx, tz = x + (r - 2) * math.cos(a), z + (r - 2) * math.sin(a)
        for k in range(1, int(r * 2 + rng.integers(0, r))):
            w = math.sin(k * 0.6 + i) * 1.2
            v.set(tx + w * math.cos(a + 1.57), y - k, tz + w * math.sin(a + 1.57), dome)


def volcano(v, x, z, r, h, rock, crust, seed=4):
    """Vulkankegel mit Kratersee und gluehenden Rinnen; steht auf y = FY."""
    reg = v.region((x - r, FY - 6, z - r), (x + r, FY + h + 4, z + r))
    sl, X, Y, Z = reg
    d = np.hypot(X - x, Z - z)
    ang = np.arctan2(Z - z, X - x)
    n = v.noise.n3(X, Y * 0.5, Z, 7.0)
    top = FY + h * np.clip(1 - d / r, 0, 1) ** 1.35 + (n - 0.5) * 7
    crater = d < r * 0.22
    rim_y = FY + h * (1 - 0.22) ** 1.35
    top = np.where(crater, rim_y - 7 - (1 - d / (r * 0.22)) * 4, top)
    mask = (Y <= top) & (Y >= FY - 5) & (d <= r)
    val = np.clip((Y - FY) / max(1, h * 0.8) + (n - 0.5) * 0.9, 0, 0.999)
    mat = v.shade(rock, val)
    flow = (np.abs(np.sin(ang * 3.5 + n * 5.0 + d * 0.06)) < 0.13) & (Y >= top - 1.6) & ~crater
    glow = v.ids(crust)[(hash01(X.astype(np.int64), Y.astype(np.int64), Z.astype(np.int64), seed) * len(crust)).astype(int) % len(crust)]
    mat = np.where(flow, glow, mat)
    view = v.a[sl]
    view[mask] = mat[mask]
    lava_y = int(rim_y - 6)
    v.disc(x, z, lava_y - 1, r * 0.2, "shroomlight")
    v.disc(x, z, lava_y, r * 0.19, "lava", STILL)
    # gluehender Kraterrand
    for i in range(int(2 * math.pi * r * 0.22)):
        a = i / (r * 0.22)
        yy = v.top_y(int(x + r * 0.23 * math.cos(a)), int(z + r * 0.23 * math.sin(a)))
        if yy is not None and i % 3 == 0:
            v.set(x + r * 0.23 * math.cos(a), yy, z + r * 0.23 * math.sin(a), crust[0])
    return rim_y


def mountain(v, x, z, r, h, rock, cap, seed=2, cap_from=0.55):
    reg = v.region((x - r, FY - 4, z - r), (x + r, FY + h + 4, z + r))
    sl, X, Y, Z = reg
    d = np.hypot(X - x, Z - z)
    n = v.noise.n3(X + seed * 13, Y * 0.6, Z, 8.0)
    top = FY + h * np.clip(1 - d / r, 0, 1) ** 1.25 + (n - 0.5) * 12
    mask = (Y <= top) & (Y >= FY - 4) & (d <= r)
    val = np.clip((Y - FY) / h + (n - 0.5) * 0.6, 0, 0.999)
    mat = v.shade(rock, val)
    snowline = FY + h * cap_from + (v.noise.n3(X, Y, Z, 4.0) - 0.5) * 14
    capped = (Y >= snowline) & (Y >= top - 2.5)
    mat = np.where(capped, v.id(cap), mat)
    view = v.a[sl]
    view[mask] = mat[mask]


def aurora(v, radius, y, height, colors, seed=1, start=180, span=180):
    """wellige Lichtvorhaenge aus gefaerbtem Glas am Himmel."""
    rng = np.random.default_rng(seed)
    phase = rng.random() * 6.28
    for i in range(int(math.radians(span) * radius * 1.2)):
        a = math.radians(start) + i / (radius * 1.2)
        rr = radius + 9 * math.sin(a * 7 + phase)
        x, z = C + rr * math.cos(a), C + rr * math.sin(a)
        base_y = y + 6 * math.sin(a * 5 + phase * 2)
        hh = int(height * (0.7 + 0.3 * math.sin(a * 11 + phase)))
        for k in range(hh):
            c = colors[min(len(colors) - 1, int(k / hh * len(colors)))]
            if k < hh - 3 or i % 3 == 0:
                v.set(x, base_y + k, z, c)


def windmill(v, x, z, facing_z, wall, roof, sail="white_wool"):
    for k in range(1, 22):
        r = 6.5 - k * 0.14
        v.disc(x, z, FY + k, r, wall[0] if k % 7 else wall[1], r0=r - 1.6)
        if k in (5, 12, 17):
            v.set(x, FY + k, z + round(r) * facing_z, "glowstone")
    for k in range(9):
        rr = 5.0 * (1 - k / 9)
        v.disc(x, z, FY + 22 + k, rr, roof)
    hub = V(x, FY + 19, z + 6 * facing_z)
    sc = Sculpt(v)
    sc.capsule(V(x, FY + 19, z), hub, 1.0, 1.0, ("flat", "dark_oak_planks"))
    sc.bake()
    for a in (45, 135, 225, 315):
        cx, cy = math.cos(math.radians(a)), math.sin(math.radians(a))
        for i in range(2, 17):
            v.set(hub[0] + cx * i, hub[1] + cy * i, hub[2], "dark_oak_planks")
            for w in range(1, 4):
                if i > 4:
                    v.set(hub[0] + cx * i - cy * w, hub[1] + cy * i + cx * w, hub[2], sail)


def stall(v, x, z, cloth_a, cloth_b, goods):
    for sx in (-2, 2):
        for sz in (-1, 1):
            for k in range(1, 4):
                v.set(x + sx, FY + k, z + sz, "oak_fence")
    for dx in range(-3, 4):
        for dz in range(-2, 3):
            v.set(x + dx, FY + 4 + (1 if dz == 0 else 0), z + dz, cloth_a if dx % 2 else cloth_b)
    for dx in (-1, 0, 1):
        v.set(x + dx, FY + 1, z - 1, "spruce_planks")
        v.set(x + dx, FY + 2, z - 1, goods[(dx + 1) % len(goods)])
