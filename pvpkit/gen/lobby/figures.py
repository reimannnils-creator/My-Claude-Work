"""Statuen und Figuren. Lokale Koordinaten: x = rechts, y = oben, z = nach vorn (Blickrichtung)."""
import math

import numpy as np

from voxel import Sculpt, V, spline, profile


class Frame:
    def __init__(self, base, facing, scale):
        """facing = Blickrichtung (dx, dz), scale = Hoehe in Bloecken."""
        f = np.array([facing[0], 0.0, facing[1]])
        f /= np.linalg.norm(f)
        self.f = f
        self.r = np.array([-f[2], 0.0, f[0]])
        self.u = V(0, 1, 0)
        self.o = np.asarray(base, float)
        self.s = float(scale)

    def p(self, x, y, z):
        return self.o + (self.r * x + self.u * y + self.f * z) * self.s

    def axes(self):
        return [self.r, self.u, self.f]


# ------------------------------------------------------------------ Mensch
def humanoid(sc, fr, body, limbs, skin, pose, head=True):
    s, p = fr.s, fr.p
    j = {k: p(*v) for k, v in pose.items()}
    for side in ("L", "R"):
        sc.chain([j["hip" + side], j["knee" + side], j["foot" + side]], [0.062 * s, 0.047 * s, 0.038 * s], limbs)
        sc.ellipsoid(j["foot" + side] + fr.f * 0.035 * s, (0.048 * s, 0.032 * s, 0.075 * s), limbs, fr.axes())
        sc.chain([j["sh" + side], j["el" + side], j["ha" + side]], [0.042 * s, 0.033 * s, 0.028 * s], limbs)
        sc.ellipsoid(j["ha" + side], (0.036 * s,) * 3, skin)
    sc.capsule(j["pelvis"], j["chest"], 0.082 * s, 0.105 * s, body)
    sc.capsule(j["shL"], j["shR"], 0.05 * s, 0.05 * s, body)
    sc.capsule(j["chest"], j["neck"], 0.075 * s, 0.035 * s, body)
    if head:
        sc.ellipsoid(j["head"], (0.062 * s, 0.072 * s, 0.064 * s), skin, fr.axes())
    return j


STAND = {
    "pelvis": (0, 0.50, 0), "chest": (0, 0.70, 0), "neck": (0, 0.81, 0), "head": (0, 0.89, 0),
    "hipL": (-0.075, 0.49, 0), "hipR": (0.075, 0.49, 0), "kneeL": (-0.09, 0.27, 0.01), "kneeR": (0.09, 0.27, 0.01),
    "footL": (-0.105, 0.035, 0), "footR": (0.105, 0.035, 0), "shL": (-0.15, 0.765, 0), "shR": (0.15, 0.765, 0),
    "elL": (-0.20, 0.61, 0.03), "elR": (0.20, 0.61, 0.03), "haL": (-0.21, 0.47, 0.07), "haR": (0.21, 0.47, 0.07),
}


def pose(**kw):
    d = dict(STAND)
    d.update(kw)
    return d


def sword(sc, fr, grip, tip, blade, edge, guard, width=0.035):
    """grip/tip in lokalen Koordinaten."""
    a, b = fr.p(*grip), fr.p(*tip)
    d = (b - a) / (np.linalg.norm(b - a) or 1)
    side = np.cross(d, fr.f)
    if np.linalg.norm(side) < 0.2:
        side = fr.r.copy()
    side /= np.linalg.norm(side)
    nrm = np.cross(side, d)
    s = fr.s
    ln = float(np.linalg.norm(b - a))
    mid = a + d * ln * 0.46
    sc.box(mid, (width * s, ln * 0.46, max(0.6, 0.012 * s)), blade, [side, d, nrm])
    sc.cone(a + d * ln * 0.9, b, width * s, 0.3, blade)
    sc.box(mid, (max(0.55, 0.008 * s), ln * 0.45, max(0.75, 0.016 * s)), edge, [side, d, nrm])
    sc.capsule(a - side * 0.085 * s, a + side * 0.085 * s, 0.018 * s, 0.018 * s, guard)
    sc.capsule(a, a - d * 0.085 * s, 0.016 * s, 0.016 * s, guard)
    sc.ellipsoid(a - d * 0.10 * s, (0.028 * s,) * 3, guard)


def cape(sc, fr, mat, flare=0.26, length=0.66):
    top = 0.79
    for i in range(5):
        t = i / 4
        x = -0.14 + 0.28 * t
        xb = -flare + 2 * flare * t
        wave = 0.035 * math.sin(t * math.pi * 3)
        sc.capsule(fr.p(x, top, -0.085), fr.p(xb, top - length, -0.19 - wave), 0.03 * fr.s, 0.036 * fr.s, mat)


def plates(sc, fr, j, metal, trim):
    s = fr.s
    for side, sx in (("L", -1), ("R", 1)):
        sc.ellipsoid(j["sh" + side] + fr.r * 0.025 * s * sx + fr.u * 0.012 * s, (0.078 * s, 0.056 * s, 0.072 * s), metal, fr.axes())
        sc.torus(j["sh" + side] + fr.r * 0.03 * s * sx - fr.u * 0.012 * s, 0.062 * s, max(0.55, 0.009 * s), trim,
                 fr.u * 1.0 + fr.r * 0.35 * sx)
        sc.ellipsoid(j["knee" + side] + fr.f * 0.02 * s, (0.05 * s, 0.05 * s, 0.045 * s), metal, fr.axes())
    sc.torus(fr.p(0, 0.515, 0), 0.092 * s, max(0.8, 0.018 * s), trim)
    sc.cone(fr.p(0, 0.51, 0), fr.p(0, 0.34, 0), 0.098 * s, 0.155 * s, metal)
    sc.torus(fr.p(0, 0.345, 0), 0.152 * s, max(0.55, 0.01 * s), trim)
    sc.ellipsoid(fr.p(0, 0.70, 0.075), (0.028 * s, 0.033 * s, 0.028 * s), trim, fr.axes())


def helmet(sc, fr, metal, trim, crest, eyes):
    s = fr.s
    sc.ellipsoid(fr.p(0, 0.905, -0.004), (0.074 * s, 0.078 * s, 0.078 * s), metal, fr.axes())
    sc.torus(fr.p(0, 0.90, 0), 0.072 * s, max(0.55, 0.009 * s), trim)
    sc.chain([fr.p(0, 0.95, 0.07), fr.p(0, 1.035, 0), fr.p(0, 0.985, -0.09), fr.p(0, 0.90, -0.13)],
             [0.015 * s, 0.026 * s, 0.026 * s, 0.012 * s], crest)
    sc.box(fr.p(0, 0.882, 0.066), (0.046 * s, max(0.5, 0.008 * s), 0.02 * s), ("flat", "black_concrete"), fr.axes())
    for x in (-0.024, 0.024):
        sc.ellipsoid(fr.p(x, 0.882, 0.078), (max(0.6, 0.010 * s),) * 3, eyes)


def knight(v, base, facing, h, metal, trim, capem, blade, glow):
    fr = Frame(base, facing, h)
    sc = Sculpt(v)
    ps = pose(elL=(-0.17, 0.60, 0.13), elR=(0.17, 0.60, 0.13), haL=(-0.028, 0.565, 0.215), haR=(0.028, 0.565, 0.215),
              footL=(-0.13, 0.035, 0.02), footR=(0.13, 0.035, -0.02))
    j = humanoid(sc, fr, metal, metal, metal, ps)
    plates(sc, fr, j, metal, trim)
    helmet(sc, fr, metal, trim, trim, glow)
    cape(sc, fr, capem)
    sword(sc, fr, (0, 0.555, 0.235), (0, 0.0, 0.235), blade, glow, trim, width=0.048)
    sc.bake()


def archer(v, base, facing, h, body, cloth, skin, wood, glow):
    fr = Frame(base, facing, h)
    sc = Sculpt(v)
    s = fr.s
    ps = pose(shL=(-0.11, 0.765, 0.07), shR=(0.11, 0.765, -0.07), elL=(-0.10, 0.78, 0.23), haL=(-0.06, 0.80, 0.40),
              elR=(0.30, 0.80, -0.10), haR=(0.07, 0.82, 0.02), footL=(-0.07, 0.035, 0.17), footR=(0.12, 0.035, -0.17),
              kneeL=(-0.08, 0.27, 0.11), kneeR=(0.11, 0.27, -0.07))
    j = humanoid(sc, fr, body, body, skin, ps)
    sc.cone(fr.p(0, 0.54, 0), fr.p(0, 0.30, -0.01), 0.095 * s, 0.16 * s, cloth)
    sc.torus(fr.p(0, 0.525, 0), 0.092 * s, max(0.7, 0.016 * s), wood)
    sc.ellipsoid(fr.p(0, 0.915, -0.02), (0.078 * s, 0.08 * s, 0.085 * s), cloth, fr.axes())      # Kapuze
    sc.ellipsoid(fr.p(0, 0.885, 0.035), (0.048 * s, 0.056 * s, 0.045 * s), skin, fr.axes())
    for x in (-0.02, 0.02):
        sc.ellipsoid(fr.p(x, 0.895, 0.078), (max(0.55, 0.009 * s),) * 3, glow)
    cape(sc, fr, cloth, 0.20, 0.55)
    bow = [fr.p(-0.06, 0.80 + y, 0.40 - 0.16 * (y / 0.36) ** 2) for y in np.linspace(-0.36, 0.36, 13)]
    sc.chain(bow, profile(len(bow), [(0, 0.008 * s), (0.5, 0.022 * s), (1, 0.008 * s)]), wood)
    for end in (bow[0], bow[-1]):
        sc.capsule(end, j["haR"], 0.55, 0.55, ("flat", "white_wool"))
    sc.capsule(j["haR"], fr.p(-0.06, 0.805, 0.56), 0.6, 0.6, wood)
    sc.cone(fr.p(-0.06, 0.805, 0.55), fr.p(-0.06, 0.805, 0.63), 0.032 * s, 0.2, glow)
    sc.capsule(fr.p(0.07, 0.62, -0.12), fr.p(-0.09, 0.85, -0.12), 0.035 * s, 0.04 * s, wood)     # Koecher
    for dx in (-0.015, 0.0, 0.015):
        sc.capsule(fr.p(-0.09 + dx, 0.85, -0.12), fr.p(-0.13 + dx, 0.93, -0.12), 0.55, 0.55, glow)
    sc.bake()


def feather_wing(sc, fr, side, mat, tipm, span=0.85, lift=0.30):
    s = fr.s
    root = fr.p(0.06 * side, 0.73, -0.09)
    elbow = fr.p(0.30 * side, 0.90, -0.18)
    wrist = fr.p(span * 0.66 * side, 0.93 + lift * 0.4, -0.22)
    sc.chain([root, elbow, wrist], [0.042 * s, 0.032 * s, 0.022 * s], mat)
    bone = spline([root, elbow, wrist], 0.05 * s)
    n = 11
    for i in range(n):
        t = i / (n - 1)
        a = bone[int(t * (len(bone) - 1))]
        tip = fr.p(side * (0.10 + span * 0.86 * t), 0.34 + 0.34 * t * t + lift * t ** 3, -0.20 - 0.06 * t)
        mid = a * 0.5 + tip * 0.5
        sc.capsule(a, mid, 0.034 * s, 0.031 * s, mat)
        sc.capsule(mid, tip, 0.031 * s, 0.008 * s, tipm if i % 3 == 2 or t > 0.8 else mat)


def angel(v, base, facing, h, body, trim, wing, wingtip, blade, glow):
    fr = Frame(base, facing, h)
    sc = Sculpt(v)
    s = fr.s
    ps = pose(elR=(0.25, 0.80, 0.08), haR=(0.20, 0.96, 0.12), elL=(-0.21, 0.62, 0.06), haL=(-0.19, 0.53, 0.17))
    j = humanoid(sc, fr, body, body, body, ps)
    plates(sc, fr, j, body, trim)
    sc.cone(fr.p(0, 0.52, 0), fr.p(0, 0.02, 0), 0.10 * s, 0.19 * s, body)          # Gewand
    sc.torus(fr.p(0, 0.035, 0), 0.185 * s, max(0.55, 0.012 * s), trim)
    sc.ellipsoid(fr.p(0, 0.915, -0.025), (0.074 * s, 0.085 * s, 0.08 * s), trim, fr.axes())  # Haar
    sc.ellipsoid(fr.p(0, 0.885, 0.022), (0.052 * s, 0.062 * s, 0.052 * s), body, fr.axes())
    for x in (-0.022, 0.022):
        sc.ellipsoid(fr.p(x, 0.892, 0.072), (max(0.55, 0.008 * s),) * 3, glow)
    sc.torus(fr.p(0, 1.04, -0.02), 0.085 * s, max(0.7, 0.012 * s), glow, fr.u + fr.f * 0.25)
    for side in (-1, 1):
        feather_wing(sc, fr, side, wing, wingtip)
    sword(sc, fr, (0.20, 0.975, 0.12), (0.30, 1.38, 0.12), blade, glow, trim)
    sc.ellipsoid(fr.p(-0.19, 0.52, 0.215), (0.12 * s, 0.15 * s, 0.028 * s), trim, fr.axes())        # Schild
    sc.ellipsoid(fr.p(-0.19, 0.52, 0.232), (0.095 * s, 0.122 * s, 0.028 * s), body, fr.axes())
    sc.octahedron(fr.p(-0.19, 0.52, 0.255), 0.04 * s, 0.055 * s, max(1.2, 0.02 * s), glow)
    sc.bake()


def wizard(v, base, facing, h, robe, trim, skin, beard, wood, orb, eyes):
    fr = Frame(base, facing, h)
    sc = Sculpt(v)
    s = fr.s
    ps = pose(elR=(0.24, 0.67, 0.10), haR=(0.24, 0.66, 0.23), elL=(-0.22, 0.66, 0.11), haL=(-0.14, 0.73, 0.24))
    j = humanoid(sc, fr, robe, robe, skin, ps)
    sc.cone(fr.p(0, 0.72, 0), fr.p(0, 0.0, 0), 0.10 * s, 0.24 * s, robe)
    sc.torus(fr.p(0, 0.02, 0), 0.232 * s, max(0.7, 0.014 * s), trim)
    sc.torus(fr.p(0, 0.52, 0), 0.138 * s, max(0.7, 0.014 * s), trim)
    sc.capsule(fr.p(0, 0.70, 0.11), fr.p(0, 0.03, 0.245), 0.6, max(0.9, 0.02 * s), trim)
    for side in ("L", "R"):
        sc.cone(j["el" + side], j["ha" + side], 0.04 * s, 0.078 * s, robe)
    sc.cone(fr.p(0, 0.87, 0.05), fr.p(0, 0.58, 0.14), 0.055 * s, 0.01 * s, beard)
    for x in (-0.024, 0.024):
        sc.ellipsoid(fr.p(x, 0.905, 0.066), (max(0.6, 0.011 * s),) * 3, eyes)
    sc.cone(fr.p(0, 0.928, -0.01), fr.p(0, 0.952, -0.01), 0.15 * s, 0.13 * s, robe)          # Hutkrempe
    sc.chain([fr.p(0, 0.945, -0.01), fr.p(0, 1.08, -0.03), fr.p(0.01, 1.17, -0.09), fr.p(0.02, 1.16, -0.16)],
             [0.082 * s, 0.048 * s, 0.024 * s, 0.008 * s], robe)
    sc.torus(fr.p(0, 0.966, -0.012), 0.077 * s, max(0.7, 0.012 * s), trim)
    sc.capsule(fr.p(0.25, 0.0, 0.25), fr.p(0.24, 1.02, 0.24), 0.018 * s, 0.021 * s, wood)
    for a in range(3):
        an = a * 2 * math.pi / 3
        sc.chain([fr.p(0.24, 1.0, 0.24), fr.p(0.24 + 0.08 * math.cos(an), 1.07, 0.24 + 0.08 * math.sin(an)),
                  fr.p(0.24 + 0.04 * math.cos(an), 1.16, 0.24 + 0.04 * math.sin(an))],
                 [0.016 * s, 0.012 * s, 0.006 * s], wood)
    sc.ellipsoid(fr.p(0.24, 1.10, 0.24), (0.055 * s,) * 3, orb)
    sc.ellipsoid(fr.p(-0.13, 0.80, 0.27), (0.038 * s,) * 3, orb)
    sc.torus(fr.p(-0.13, 0.80, 0.27), 0.062 * s, 0.6, trim, fr.u + fr.r)
    sc.bake()


def samurai(v, base, facing, h, armor, lace, cloth, skin, blade, glow):
    fr = Frame(base, facing, h)
    sc = Sculpt(v)
    s = fr.s
    ps = pose(footL=(-0.19, 0.035, 0.08), footR=(0.19, 0.035, -0.08), kneeL=(-0.15, 0.27, 0.07),
              kneeR=(0.15, 0.27, -0.05), elR=(0.26, 0.70, 0.12), haR=(0.13, 0.66, 0.28),
              elL=(-0.20, 0.60, 0.14), haL=(0.02, 0.60, 0.26))
    j = humanoid(sc, fr, armor, armor, skin, ps)
    for side, sx in (("L", -1), ("R", 1)):
        sc.cone(j["hip" + side], (j["knee" + side] + j["foot" + side]) / 2, 0.075 * s, 0.115 * s, cloth)
        c = j["sh" + side] + fr.r * 0.06 * s * sx - fr.u * 0.055 * s
        ax = [fr.r * 1.0 + fr.u * 0.35 * sx, fr.u * 1.0 - fr.r * 0.35 * sx, fr.f]
        ax = [a / np.linalg.norm(a) for a in ax]
        for k in range(3):
            off = -ax[1] * (k * 0.045 * s) + ax[0] * (k * 0.008 * s * sx)
            sc.box(c + off + ax[1] * 0.04 * s, (0.035 * s, 0.019 * s, 0.09 * s), armor, ax)
            sc.box(c + off + ax[1] * 0.02 * s, (0.037 * s, max(0.5, 0.006 * s), 0.092 * s), lace, ax)
    for y, r in ((0.55, 0.105), (0.60, 0.112), (0.65, 0.118), (0.70, 0.12)):
        sc.torus(fr.p(0, y, 0), r * s * 0.93, max(0.55, 0.007 * s), lace)
    for k in range(7):
        a = k * 2 * math.pi / 7 + 0.3
        sc.box(fr.p(0.125 * math.cos(a), 0.45, 0.11 * math.sin(a)), (0.045 * s, 0.085 * s, 0.018 * s), armor,
               [fr.r * math.sin(a) - fr.f * math.cos(a), fr.u, fr.r * math.cos(a) + fr.f * math.sin(a)])
    sc.ellipsoid(fr.p(0, 0.92, -0.008), (0.083 * s, 0.072 * s, 0.088 * s), armor, fr.axes())     # Kabuto
    sc.cone(fr.p(0, 0.90, -0.02), fr.p(0, 0.845, -0.05), 0.092 * s, 0.14 * s, armor)
    for sx in (-1, 1):
        sc.chain([fr.p(0.025 * sx, 0.955, 0.078), fr.p(0.11 * sx, 1.02, 0.085), fr.p(0.135 * sx, 1.11, 0.075)],
                 [0.019 * s, 0.014 * s, 0.005 * s], lace)
    sc.ellipsoid(fr.p(0, 0.955, 0.082), (0.028 * s, 0.028 * s, 0.015 * s), lace, fr.axes())
    sc.ellipsoid(fr.p(0, 0.855, 0.048), (0.048 * s, 0.038 * s, 0.035 * s), armor, fr.axes())      # Maske
    for x in (-0.023, 0.023):
        sc.ellipsoid(fr.p(x, 0.897, 0.066), (max(0.55, 0.009 * s),) * 3, glow)
    a, b = V(0.10, 0.655, 0.29), V(-0.45, 1.13, 0.24)
    pts = [fr.p(*(a + (b - a) * t + V(0.05, 0.06, 0) * math.sin(t * math.pi))) for t in np.linspace(0, 1, 14)]
    sc.chain(pts, profile(14, [(0, 0.019 * s), (0.85, 0.016 * s), (1, 0.004 * s)]), blade)
    sc.torus(fr.p(0.10, 0.655, 0.29), 0.03 * s, max(0.6, 0.01 * s), lace, (b - a) @ np.array([fr.r, fr.u, fr.f]))
    sc.capsule(fr.p(0.10, 0.655, 0.29), fr.p(0.20, 0.575, 0.30), 0.016 * s, 0.016 * s, cloth)
    sc.bake()


# ------------------------------------------------------------------ Tiere
def dragon(v, spine_pts, rad, body, belly, horn, membrane, eye, wing_t=0.62, wing_span=26.0, head_dir=None):
    """spine_pts von der Schwanzspitze bis zum Halsende."""
    sc = Sculpt(v)
    pts = spline(spine_pts, max(1.0, rad * 0.45))
    n = len(pts)
    rr = profile(n, [(0, 0.5), (0.18, rad * 0.45), (0.48, rad * 0.92), (0.64, rad), (0.82, rad * 0.62), (1, rad * 0.58)])
    sc.chain(pts, rr, body)
    for i in range(0, n - 1, 1):
        sc.capsule(pts[i] - V(0, rr[i] * 0.55, 0), pts[i + 1] - V(0, rr[i + 1] * 0.55, 0),
                   rr[i] * 0.55, rr[i + 1] * 0.55, belly)
    for i in range(3, n - 2, 4):
        d = pts[i + 1] - pts[i - 1]
        d /= np.linalg.norm(d)
        up = V(0, 1, 0) - d * d[1]
        up /= np.linalg.norm(up) or 1
        base = pts[i] + up * rr[i] * 0.8
        sc.cone(base, base + up * (rr[i] * 0.95 + 0.8) - d * rr[i] * 0.7, max(0.8, rr[i] * 0.34), 0.2, horn)
    # Kopf
    end = pts[-1]
    d = np.asarray(head_dir if head_dir is not None else pts[-1] - pts[-4], float)
    d /= np.linalg.norm(d)
    side = np.cross(d, V(0, 1, 0))
    side /= np.linalg.norm(side) or 1
    up = np.cross(side, d)
    ax = [side, up, d]
    R = rad
    skull = end + d * R * 0.55
    sc.ellipsoid(skull, (R * 0.85, R * 0.72, R * 0.95), body, ax)
    sc.chain([skull + d * R * 0.6 + up * R * 0.05, skull + d * R * 1.7, skull + d * R * 2.35 + up * R * 0.08],
             [R * 0.55, R * 0.40, R * 0.34], body)
    sc.chain([skull + d * R * 0.2 - up * R * 0.55, skull + d * R * 1.1 - up * R * 1.05,
              skull + d * R * 1.95 - up * R * 1.2], [R * 0.42, R * 0.3, R * 0.2], belly)
    for k in (0.9, 1.35, 1.8, 2.2):
        for s_ in (-1, 1):
            t = skull + d * R * k + side * s_ * R * 0.3 - up * R * 0.25
            sc.cone(t, t - up * R * 0.45, max(0.7, R * 0.14), 0.2, ("flat", "smooth_quartz"))
    for s_ in (-1, 1):
        sc.ellipsoid(skull + d * R * 0.55 + side * s_ * R * 0.66 + up * R * 0.22, (max(1.0, R * 0.24),) * 3, eye)
        sc.capsule(skull + d * R * 0.35 + side * s_ * R * 0.6 + up * R * 0.45,
                   skull + d * R * 0.95 + side * s_ * R * 0.55 + up * R * 0.45, R * 0.18, R * 0.12, horn)
        sc.chain([skull + side * s_ * R * 0.55 + up * R * 0.5, skull - d * R * 1.0 + side * s_ * R * 0.95 + up * R * 1.35,
                  skull - d * R * 2.2 + side * s_ * R * 1.0 + up * R * 1.55],
                 [R * 0.32, R * 0.2, 0.4], horn)
        sc.ellipsoid(skull + d * R * 2.5 + side * s_ * R * 0.18 + up * R * 0.2, (max(0.6, R * 0.1),) * 3,
                     ("flat", "black_concrete"))
        sc.chain([skull + d * R * 2.1 + side * s_ * R * 0.35, skull + d * R * 2.6 + side * s_ * R * 1.3 - up * R * 0.6,
                  skull + d * R * 2.0 + side * s_ * R * 2.0 - up * R * 1.5], [0.9, 0.7, 0.3], horn)
    # Beine
    for t, spread in ((0.44, 1.25), (0.70, 1.15)):
        i = int(t * (n - 1))
        d2 = pts[min(n - 1, i + 2)] - pts[max(0, i - 2)]
        d2 /= np.linalg.norm(d2)
        sd = np.cross(d2, V(0, 1, 0))
        sd /= np.linalg.norm(sd) or 1
        for s_ in (-1, 1):
            hip = pts[i] + sd * s_ * rr[i] * 0.7
            knee = hip + sd * s_ * rad * spread - V(0, rad * 0.7, 0) + d2 * rad * 0.6
            foot = knee - V(0, rad * 1.2, 0) - d2 * rad * 0.2
            sc.chain([hip, knee, foot], [rad * 0.55, rad * 0.34, rad * 0.26], body)
            for k in (-0.5, 0.0, 0.5):
                toe = foot + d2 * rad * 0.8 + sd * s_ * k * rad * 0.8 - V(0, rad * 0.35, 0)
                sc.capsule(foot, toe, rad * 0.2, 0.3, horn)
    # Fluegel
    if wing_span <= 0:
        sc.bake()
        return
    i = int(wing_t * (n - 1))
    d2 = pts[min(n - 1, i + 3)] - pts[max(0, i - 3)]
    d2 /= np.linalg.norm(d2)
    sd = np.cross(d2, V(0, 1, 0))
    sd /= np.linalg.norm(sd) or 1
    for s_ in (-1, 1):
        root = pts[i] + sd * s_ * rr[i] * 0.6 + V(0, rr[i] * 0.6, 0)
        out = sd * s_
        elbow = root + out * wing_span * 0.36 + V(0, wing_span * 0.36, 0) - d2 * wing_span * 0.05
        wrist = root + out * wing_span * 0.62 + V(0, wing_span * 0.52, 0) + d2 * wing_span * 0.08
        tips = [wrist + out * wing_span * 0.42 + V(0, wing_span * 0.06, 0) - d2 * wing_span * 0.04,
                root + out * wing_span * 0.92 + V(0, wing_span * 0.06, 0) - d2 * wing_span * 0.30,
                root + out * wing_span * 0.58 - V(0, wing_span * 0.04, 0) - d2 * wing_span * 0.48,
                root + out * wing_span * 0.14 - V(0, wing_span * 0.02, 0) - d2 * wing_span * 0.44]
        sc.chain([root, elbow, wrist], [rad * 0.46, rad * 0.32, rad * 0.24], body)
        sc.cone(wrist, wrist + V(0, rad * 1.1, 0) + out * rad * 0.3, rad * 0.22, 0.2, horn)
        for tip in tips:
            sc.capsule(wrist, tip, rad * 0.19, 0.35, body)
        fan = tips + [root]
        for a, b in zip(fan[:-1], fan[1:]):
            mid = (a + b) / 2 * 0.86 + wrist * 0.14
            sc.triangle(wrist, a, mid, 0.55, membrane)
            sc.triangle(wrist, mid, b, 0.55, membrane)
        sc.triangle(wrist, root, elbow, 0.55, membrane)
    sc.bake()


def fox(v, base, facing, h, fur, white, dark, eye, tip):
    """sitzender Fuchsgeist mit neun Schwaenzen."""
    fr = Frame(base, facing, h)
    sc = Sculpt(v)
    s, p = fr.s, fr.p
    sc.ellipsoid(p(0, 0.20, -0.12), (0.19 * s, 0.20 * s, 0.22 * s), fur, fr.axes())
    sc.capsule(p(0, 0.24, -0.06), p(0, 0.52, 0.06), 0.17 * s, 0.12 * s, fur)
    sc.capsule(p(0, 0.30, 0.04), p(0, 0.52, 0.12), 0.11 * s, 0.085 * s, white)
    sc.capsule(p(0, 0.50, 0.07), p(0, 0.67, 0.12), 0.10 * s, 0.08 * s, fur)
    sc.ellipsoid(p(0, 0.72, 0.15), (0.125 * s, 0.105 * s, 0.115 * s), fur, fr.axes())
    for sx in (-1, 1):
        sc.ellipsoid(p(0.075 * sx, 0.695, 0.175), (0.07 * s, 0.05 * s, 0.065 * s), white, fr.axes())
        sc.cone(p(0.07 * sx, 0.78, 0.12), p(0.14 * sx, 0.99, 0.08), 0.06 * s, 0.3, fur)
        sc.cone(p(0.078 * sx, 0.80, 0.148), p(0.125 * sx, 0.93, 0.125), 0.028 * s, 0.3, dark)
        sc.ellipsoid(p(0.056 * sx, 0.745, 0.253), (0.026 * s, max(0.6, 0.015 * s), 0.02 * s), eye, fr.axes())
        sc.capsule(p(0.11 * sx, 0.23, -0.02), p(0.13 * sx, 0.04, 0.10), 0.085 * s, 0.05 * s, fur)
        sc.chain([p(0.075 * sx, 0.42, 0.09), p(0.078 * sx, 0.22, 0.16), p(0.08 * sx, 0.035, 0.18)],
                 [0.058 * s, 0.042 * s, 0.040 * s], fur)
        sc.ellipsoid(p(0.08 * sx, 0.03, 0.215), (0.05 * s, 0.033 * s, 0.065 * s), white, fr.axes())
    sc.chain([p(0, 0.70, 0.22), p(0, 0.675, 0.33)], [0.062 * s, 0.026 * s], white)
    sc.ellipsoid(p(0, 0.69, 0.345), (0.026 * s,) * 3, dark)
    sc.ellipsoid(p(0, 0.80, 0.245), (0.018 * s, 0.035 * s, 0.015 * s), tip, fr.axes())
    for k in range(9):
        a = math.radians(-100 + k * 25)
        reach = 0.62 + 0.08 * (k % 2)
        ctrl = [p(0, 0.18, -0.27), p(0.30 * math.sin(a), 0.20 + 0.20 * math.cos(a), -0.45 - 0.05 * (k % 2)),
                p(reach * math.sin(a), 0.30 + 0.55 * math.cos(a) ** 2 + 0.10, -0.46 - 0.05 * (k % 2)),
                p(reach * 1.08 * math.sin(a), 0.46 + 0.62 * math.cos(a) ** 2 + 0.10, -0.33)]
        pts = spline(ctrl, 0.035 * s)
        rr = profile(len(pts), [(0, 0.03 * s), (0.6, 0.088 * s), (0.82, 0.07 * s), (1, 0.008 * s)])
        cut = int(len(pts) * 0.74)
        sc.chain(pts[:cut + 1], rr[:cut + 1], fur)
        sc.chain(pts[cut:], rr[cut:], white)
    sc.ellipsoid(p(0, 0.56, 0.20), (0.035 * s,) * 3, tip)
    sc.torus(p(0, 0.585, 0.09), 0.095 * s, max(0.7, 0.016 * s), dark, fr.u + fr.f * 0.55)
    sc.bake()


def lion(v, base, facing, h, stone, mane, eye, ball):
    """sitzender Waechterloewe."""
    fr = Frame(base, facing, h)
    sc = Sculpt(v)
    s, p = fr.s, fr.p
    sc.ellipsoid(p(0, 0.22, -0.14), (0.22 * s, 0.22 * s, 0.25 * s), stone, fr.axes())
    sc.capsule(p(0, 0.28, -0.08), p(0, 0.55, 0.06), 0.20 * s, 0.17 * s, stone)
    sc.ellipsoid(p(0, 0.66, 0.08), (0.25 * s, 0.24 * s, 0.19 * s), mane, fr.axes())
    sc.ellipsoid(p(0, 0.69, 0.21), (0.17 * s, 0.16 * s, 0.14 * s), stone, fr.axes())
    sc.ellipsoid(p(0, 0.63, 0.33), (0.10 * s, 0.075 * s, 0.09 * s), stone, fr.axes())
    for k in range(10):
        a = k * 2 * math.pi / 10
        sc.ellipsoid(p(0.215 * math.cos(a), 0.66 + 0.21 * math.sin(a), 0.14), (0.065 * s,) * 3, mane)
    for sx in (-1, 1):
        sc.ellipsoid(p(0.07 * sx, 0.74, 0.335), (max(0.7, 0.035 * s),) * 3, eye)
        sc.ellipsoid(p(0.13 * sx, 0.86, 0.16), (0.06 * s, 0.07 * s, 0.035 * s), stone, fr.axes())
        sc.chain([p(0.13 * sx, 0.45, 0.14), p(0.14 * sx, 0.20, 0.23), p(0.14 * sx, 0.05, 0.24)],
                 [0.095 * s, 0.072 * s, 0.07 * s], stone)
        sc.ellipsoid(p(0.14 * sx, 0.04, 0.29), (0.085 * s, 0.055 * s, 0.10 * s), stone, fr.axes())
        sc.capsule(p(0.17 * sx, 0.20, -0.12), p(0.20 * sx, 0.05, 0.08), 0.11 * s, 0.07 * s, stone)
    sc.chain([p(0, 0.14, -0.35), p(0.02, 0.35, -0.48), p(0, 0.58, -0.38)], [0.06 * s, 0.055 * s, 0.11 * s], mane)
    sc.ellipsoid(p(0.14, 0.14, 0.33), (0.10 * s,) * 3, ball)
    sc.bake()


def koi(v, pts, rad, base_col, patch, dark, seed=0):
    """springender Koi: pts von der Schnauze bis zur Schwanzwurzel."""
    sc = Sculpt(v)
    line = spline(pts, max(0.9, rad * 0.35))
    n = len(line)
    rr = profile(n, [(0, rad * 0.45), (0.1, rad * 0.82), (0.3, rad), (0.6, rad * 0.78), (0.85, rad * 0.4), (1, rad * 0.26)])
    nrm = np.cross(line[n // 2] - line[0], line[-1] - line[n // 2])      # Normale der Sprungebene
    nrm = nrm / np.linalg.norm(nrm) if np.linalg.norm(nrm) > 1e-3 else V(0, 0, 1)
    frames = []
    for i in range(n):
        d = line[max(0, i - 1)] - line[min(n - 1, i + 1)]                # zeigt nach vorn
        d = d / np.linalg.norm(d)
        up = np.cross(nrm, d)
        up = up / np.linalg.norm(up)
        if up[1] < 0 and i == 0:
            nrm = -nrm
            up = -up
        frames.append((d, up))
    for i in range(n):
        d, up = frames[i]
        side = np.cross(d, up)
        u = i / (n - 1)
        k = v.noise.n2(u * 9.0 + seed * 3.1, seed * 1.7, 2.2, 2)
        mat = patch if (k > 0.52 or u < 0.09) else (dark if k < 0.24 and u > 0.2 else base_col)
        sc.ellipsoid(line[i], (rr[i] * 0.68, rr[i], max(1.2, rad * 0.55)), mat, [side, up, d])
        if i % 2 == 0 and 0.12 < u < 0.8:                                # heller Bauch
            sc.ellipsoid(line[i] - up * rr[i] * 0.45, (rr[i] * 0.55, rr[i] * 0.55, max(1.0, rad * 0.4)), base_col, [side, up, d])
    head = line[0]
    d, up = frames[0]
    side = np.cross(d, up)
    sc.torus(head + d * rad * 0.42, rad * 0.34, max(0.7, rad * 0.13), ("flat", "red_terracotta"), d)
    for s_ in (-1, 1):
        eye = head - d * rad * 0.15 + side * s_ * rad * 0.55 + up * rad * 0.28
        sc.ellipsoid(eye, (max(1.0, rad * 0.27),) * 3, ("flat", "white_concrete"))
        sc.ellipsoid(eye + side * s_ * rad * 0.17 + d * rad * 0.05, (max(0.8, rad * 0.16),) * 3, ("flat", "black_concrete"))
        sc.chain([head + d * rad * 0.2 + side * s_ * rad * 0.35 - up * rad * 0.25,
                  head + d * rad * 0.8 + side * s_ * rad * 0.9 - up * rad * 0.7,
                  head + d * rad * 0.5 + side * s_ * rad * 1.4 - up * rad * 1.3], [0.75, 0.6, 0.45], patch)
        i = int(n * 0.28)
        dm, um = frames[i]
        sm = np.cross(dm, um)
        root = line[i] + sm * s_ * rad * 0.55 - um * rad * 0.35
        sc.triangle(root + dm * rad * 0.35, root + sm * s_ * rad * 1.5 - dm * rad * 0.7 - um * rad * 0.9,
                    root - dm * rad * 0.8, 0.75, patch)
    tail = line[-1]
    td, tu = frames[-1]
    td = -td
    for s_ in (-1, 1):
        sc.triangle(tail - td * rad * 0.35, tail + td * rad * 2.1 + tu * s_ * rad * 1.55, tail + td * rad * 0.9, 0.9, patch)
        sc.triangle(tail - td * rad * 0.35, tail + td * rad * 1.5 + tu * s_ * rad * 0.5, tail + td * rad * 0.9, 0.9, base_col)
    i, j = int(n * 0.22), int(n * 0.6)
    (di, ui), (dj, uj) = frames[i], frames[j]
    sc.triangle(line[i] + ui * rad * 0.85, (line[i] + line[j]) / 2 + (ui + uj) * rad * 0.95 - (di + dj) * rad * 0.35,
                line[j] + uj * rr[j] * 0.8, 0.8, patch)
    sc.bake()


def hand(v, wrist, palm_dir, finger_dir, size, mat, thumb_side=1):
    """riesige offene Hand: palm_dir = Richtung der Handflaeche, finger_dir = Richtung der Finger."""
    sc = Sculpt(v)
    w = np.asarray(wrist, float)
    f = np.asarray(finger_dir, float)
    f /= np.linalg.norm(f)
    n = np.asarray(palm_dir, float)
    n = n - f * (n @ f)
    n /= np.linalg.norm(n)
    side = np.cross(f, n) * thumb_side
    s = size
    palm = w + f * s * 0.42
    sc.ellipsoid(palm, (s * 0.34, s * 0.42, s * 0.16), mat, [side, f, n])
    sc.capsule(w - f * s * 0.45, w + f * s * 0.12, s * 0.20, s * 0.23, mat)
    for i, (off, ln) in enumerate(((0.23, 0.56), (0.075, 0.66), (-0.085, 0.62), (-0.235, 0.46))):
        a = w + f * s * 0.72 + side * s * off
        b = a + (f * 0.85 + n * 0.28 + side * off * 0.28) * s * ln * 0.45
        c = b + (f * 0.45 + n * 0.75 + side * off * 0.1) * s * ln * 0.36
        d = c + (-f * 0.05 + n * 0.8) * s * ln * 0.30
        sc.chain([a, b, c, d], [s * 0.095, s * 0.082, s * 0.068, s * 0.045], mat)
    a = w + f * s * 0.22 + side * s * 0.28
    b = a + (side * 0.6 + f * 0.6 + n * 0.35) * s * 0.30
    c = b + (side * 0.1 + f * 0.6 + n * 0.7) * s * 0.24
    sc.chain([a, b, c], [s * 0.13, s * 0.095, s * 0.055], mat)
    sc.bake()
