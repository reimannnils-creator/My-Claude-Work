"""Voxel-Leinwand (numpy) mit Rauschen, Gelaende und SDF-Skulpturen samt Blockschattierung."""
import math

import numpy as np

LIGHT = np.array([0.42, 0.78, 0.46])
LIGHT = LIGHT / np.linalg.norm(LIGHT)


def mc(n):
    return n if ":" in n else "minecraft:" + n


# ------------------------------------------------------------------ Rauschen
def _lerp_noise(coords, grid):
    """multilineare Interpolation (mit Smoothstep) in einem Zufallsgitter beliebiger Dimension."""
    base = [np.floor(c).astype(np.int64) for c in coords]
    frac = [c - b for c, b in zip(coords, base)]
    frac = [f * f * (3 - 2 * f) for f in frac]
    n = len(coords)
    out = 0.0
    for corner in range(1 << n):
        idx, w = [], 1.0
        for d in range(n):
            bit = (corner >> d) & 1
            idx.append((base[d] + bit) % grid.shape[d])
            w = w * (frac[d] if bit else (1 - frac[d]))
        out = out + grid[tuple(idx)] * w
    return out


class Noise:
    def __init__(self, seed):
        rng = np.random.default_rng(seed)
        self.g2 = rng.random((128, 128))
        self.g3 = rng.random((48, 48, 48))

    def n2(self, x, z, scale, octaves=3):
        out, amp, tot, s = 0.0, 1.0, 0.0, scale
        for o in range(octaves):
            out = out + amp * _lerp_noise([np.asarray(x, float) / s + o * 17.3, np.asarray(z, float) / s + o * 5.7], self.g2)
            tot += amp
            amp *= 0.5
            s *= 0.5
        return out / tot

    def n3(self, x, y, z, scale):
        return _lerp_noise([np.asarray(x, float) / scale, np.asarray(y, float) / scale,
                            np.asarray(z, float) / scale], self.g3)


def hash01(x, y, z, seed=0):
    h = (np.asarray(x, np.int64) * 374761393 + np.asarray(y, np.int64) * 668265263
         + np.asarray(z, np.int64) * 1274126177 + seed * 9781) & 0x7FFFFFFF
    h = ((h ^ (h >> 13)) * 1103515245) & 0x7FFFFFFF
    return ((h >> 8) % 10007) / 10007.0


# ------------------------------------------------------------------ Leinwand
class Vox:
    def __init__(self, w, h, seed=1):
        self.w, self.h = w, h
        self.a = np.zeros((w, h, w), np.uint16)
        self.pal = [("minecraft:air", ())]
        self.lut = {self.pal[0]: 0}
        self.noise = Noise(seed)
        self.rng = np.random.default_rng(seed)

    def id(self, name, st=None):
        key = (mc(name), tuple(sorted((st or {}).items())))
        if key not in self.lut:
            self.lut[key] = len(self.pal)
            self.pal.append(key)
        return self.lut[key]

    def ids(self, names):
        return np.array([self.id(n) for n in names], np.uint16)

    def inside(self, x, y, z):
        return 0 <= x < self.w and 0 <= y < self.h and 0 <= z < self.w

    def set(self, x, y, z, name, st=None, keep=False):
        x, y, z = int(math.floor(x + 0.5)), int(math.floor(y + 0.5)), int(math.floor(z + 0.5))
        if not self.inside(x, y, z) or (keep and self.a[x, y, z]):
            return
        self.a[x, y, z] = self.id(name, st)

    def get(self, x, y, z):
        return self.pal[self.a[x, y, z]][0] if self.inside(x, y, z) else "minecraft:air"

    def empty(self, x, y, z):
        return self.inside(x, y, z) and self.a[x, y, z] == 0

    def fill(self, x0, y0, z0, x1, y1, z1, name, st=None, keep=False):
        lo = [max(0, int(min(a, b))) for a, b in ((x0, x1), (y0, y1), (z0, z1))]
        hi = [min(n - 1, int(max(a, b))) for (a, b), n in zip(((x0, x1), (y0, y1), (z0, z1)), self.a.shape)]
        if any(l > h for l, h in zip(lo, hi)):
            return
        view = self.a[lo[0]:hi[0] + 1, lo[1]:hi[1] + 1, lo[2]:hi[2] + 1]
        i = 0 if name == "air" else self.id(name, st)
        if keep:
            view[view == 0] = i
        else:
            view[...] = i

    def top_y(self, x, z, max_y=None):
        col = self.a[x, : (self.h if max_y is None else max_y + 1), z]
        nz = np.nonzero(col)[0]
        return int(nz[-1]) if len(nz) else None

    def region(self, lo, hi):
        lo = [max(0, int(math.floor(v))) for v in lo]
        hi = [min(n, int(math.ceil(v)) + 1) for v, n in zip(hi, self.a.shape)]
        if any(l >= h for l, h in zip(lo, hi)):
            return None
        sl = tuple(slice(l, h) for l, h in zip(lo, hi))
        x, y, z = np.meshgrid(*[np.arange(l, h, dtype=float) for l, h in zip(lo, hi)], indexing="ij")
        return sl, x, y, z

    # ------------------------------------------------------ Verlaeufe
    def shade(self, names, value):
        """value 0..1 -> Block aus dem Verlauf (dunkel -> hell)."""
        ids = self.ids(names)
        i = np.clip((value * len(ids)).astype(np.int64), 0, len(ids) - 1)
        return ids[i]

    # ------------------------------------------------------ Gelaende
    def island(self, cx, cz, r, top, depth, tops, soil, rock, seed=0, rough=0.16, hills=0.0,
               flat=0.0, keep=True, spikes=0.5):
        """schwebende Insel; tops/soil = Liste (Flecken), rock = Verlauf von TIEF nach OBEN."""
        reg = self.region((cx - r * 1.3, 0, cz - r * 1.3), (cx + r * 1.3, 0, cz + r * 1.3))
        if reg is None:
            return
        sl, x, _, z = reg
        x, z = x[:, 0, :], z[:, 0, :]
        d = np.hypot(x - cx, z - cz)
        nz = self.noise
        rr = r * (1 + rough * 2 * (nz.n2(x + seed * 31, z, max(6.0, r * 0.45)) - 0.5))
        inside = d <= rr
        t = np.clip(d / np.maximum(rr, 1), 0, 1)
        ramp = np.clip((d - flat) / max(1.0, r * 0.25), 0, 1)
        htop = np.floor(top + hills * 2 * (nz.n2(x, z + seed * 13, max(8.0, r * 0.3)) - 0.5) * ramp)
        body = np.power(np.clip(1 - t ** 2, 0, 1), 0.75)
        under = depth * body * (0.55 + 0.9 * nz.n2(x + 99, z + seed, max(5.0, r * 0.22)))
        sp = np.clip(nz.n2(x + 7, z + 301 + seed, 5.0, 2) - 0.62, 0, 1) * depth * spikes * 2.4
        hbot = np.floor(top - 2 - under - sp * body)
        y0, y1 = int(max(0, hbot[inside].min())), int(min(self.h - 1, htop[inside].max()))
        X = x[:, None, :].astype(np.int64)
        Z = z[:, None, :].astype(np.int64)
        Y = np.arange(y0, y1 + 1)[None, :, None]
        mask = inside[:, None, :] & (Y >= hbot[:, None, :]) & (Y <= htop[:, None, :])
        below = htop[:, None, :] - Y
        h = hash01(X, Y, Z, seed)
        n3 = nz.n3(X, Y, Z, 4.0)
        frac = 1 - np.clip(below / max(1.0, depth * 1.15), 0, 1)
        mat = self.shade(rock, np.clip(frac + (n3 - 0.5) * 0.45 + (h - 0.5) * 0.12, 0, 0.999))
        soil_ids = self.ids(soil)
        soil_mat = soil_ids[(n3 * 1.7 * len(soil_ids)).astype(np.int64) % len(soil_ids)]
        mat = np.where(below <= 2 + (h > 0.5), soil_mat, mat)
        top_ids = self.ids(tops)
        patch = nz.n2(x + 500, z + seed * 7, 7.0)
        pick = np.clip(((patch - 0.5) * 2.6 + 0.5) * len(top_ids), 0, len(top_ids) - 1).astype(np.int64)
        mat = np.where(below == 0, top_ids[pick][:, None, :], mat)
        view = self.a[sl[0], y0:y1 + 1, sl[2]]
        m = mask & (view == 0) if keep else mask
        view[m] = mat[m]

    def disc(self, cx, cz, y, r, name, st=None, r0=-1.0, keep=False):
        reg = self.region((cx - r, y, cz - r), (cx + r, y, cz + r))
        if reg is None:
            return
        sl, x, _, z = reg
        d = np.hypot(x - cx, z - cz)
        m = (d <= r + 0.35) & (d > r0 + 0.35)
        view = self.a[sl]
        if keep:
            m &= view == 0
        view[m] = 0 if name == "air" else self.id(name, st)

    def pattern(self, cx, cz, y, r, fn):
        """fn(dist, winkel_in_grad, x, z) -> Blockname oder None, je Feld einer Kreisflaeche."""
        for x in range(max(0, int(cx - r)), min(self.w, int(cx + r) + 1)):
            for z in range(max(0, int(cz - r)), min(self.w, int(cz + r) + 1)):
                d = math.hypot(x - cx, z - cz)
                if d > r + 0.35:
                    continue
                name = fn(d, math.degrees(math.atan2(z - cz, x - cx)) % 360, x, z)
                if name:
                    self.a[x, y, z] = self.id(name)

    def hollow(self):
        """unsichtbare Innenbloecke entfernen (alle 6 Nachbarn deckend)."""
        clear = np.array([is_see_through(n) for n, _ in self.pal])
        solid = ~clear[self.a]
        inner = solid.copy()
        for ax in range(3):
            for sh in (1, -1):
                nb = np.roll(solid, sh, axis=ax)
                edge = [slice(None)] * 3
                edge[ax] = 0 if sh == 1 else -1
                nb[tuple(edge)] = False
                inner &= nb
        self.a[inner] = 0
        return int(inner.sum())


SEE_THROUGH_WORDS = ("air", "glass", "leaves", "slab", "stairs", "fence", "wall", "lantern", "chain", "rod",
                     "water", "petals", "grass_plant", "short_grass", "fern", "poppy", "dandelion", "allium",
                     "bluet", "cornflower", "lily", "daisy", "tulip", "roots", "vines", "cluster", "bud",
                     "bamboo", "carpet", "light_block", "azalea")


def is_see_through(name):
    n = name.split(":")[-1]
    if n in ("air", "grass_block", "moss_block", "sea_lantern", "dirt_with_roots"):
        return n == "air"
    return any(w in n for w in SEE_THROUGH_WORDS)


# ------------------------------------------------------------------ SDF
def V(*p):
    return np.array(p, float)


def sd_capsule(x, y, z, a, b, ra, rb):
    ab = b - a
    l2 = float(ab @ ab) or 1e-9
    t = np.clip(((x - a[0]) * ab[0] + (y - a[1]) * ab[1] + (z - a[2]) * ab[2]) / l2, 0, 1)
    dx, dy, dz = x - a[0] - t * ab[0], y - a[1] - t * ab[1], z - a[2] - t * ab[2]
    return np.sqrt(dx * dx + dy * dy + dz * dz) - (ra + (rb - ra) * t)


class Sculpt:
    """sammelt Koerper (SDF) und schreibt sie schattiert in die Leinwand."""

    def __init__(self, vox):
        self.v = vox
        self.prims = []          # (lo, hi, fn, material)

    def add(self, lo, hi, fn, mat):
        self.prims.append((np.floor(lo) - 1, np.ceil(hi) + 1, fn, mat))

    def capsule(self, a, b, ra, rb, mat):
        a, b = np.asarray(a, float), np.asarray(b, float)
        r = max(ra, rb)
        self.add(np.minimum(a, b) - r, np.maximum(a, b) + r,
                 lambda x, y, z: sd_capsule(x, y, z, a, b, ra, rb), mat)

    def chain(self, pts, radii, mat):
        for i in range(len(pts) - 1):
            self.capsule(pts[i], pts[i + 1], radii[i], radii[i + 1], mat)

    def ellipsoid(self, c, r, mat, axes=None):
        c, r = np.asarray(c, float), np.asarray(r, float)
        ax = np.eye(3) if axes is None else np.asarray(axes, float)

        def fn(x, y, z):
            p = [x - c[0], y - c[1], z - c[2]]
            q = [(p[0] * ax[i][0] + p[1] * ax[i][1] + p[2] * ax[i][2]) / r[i] for i in range(3)]
            return (np.sqrt(q[0] ** 2 + q[1] ** 2 + q[2] ** 2) - 1) * r.min()
        m = r.max()
        self.add(c - m, c + m, fn, mat)

    def box(self, c, half, mat, axes=None, round_=0.0):
        c, half = np.asarray(c, float), np.asarray(half, float)
        ax = np.eye(3) if axes is None else np.asarray(axes, float)

        def fn(x, y, z):
            p = [x - c[0], y - c[1], z - c[2]]
            q = [np.abs(p[0] * ax[i][0] + p[1] * ax[i][1] + p[2] * ax[i][2]) - (half[i] - round_) for i in range(3)]
            out = np.sqrt(sum(np.maximum(v, 0) ** 2 for v in q))
            return out + np.minimum(np.maximum(q[0], np.maximum(q[1], q[2])), 0) - round_
        m = float(np.linalg.norm(half))
        self.add(c - m, c + m, fn, mat)

    def cone(self, base, tip, r0, r1, mat):
        """Kegelstumpf mit flachen Enden."""
        a, b = np.asarray(base, float), np.asarray(tip, float)
        ab = b - a
        ln = float(np.linalg.norm(ab)) or 1e-9
        u = ab / ln

        def fn(x, y, z):
            t = (x - a[0]) * u[0] + (y - a[1]) * u[1] + (z - a[2]) * u[2]
            dx, dy, dz = x - a[0] - t * u[0], y - a[1] - t * u[1], z - a[2] - t * u[2]
            rad = r0 + (r1 - r0) * np.clip(t / ln, 0, 1)
            return np.maximum(np.sqrt(dx * dx + dy * dy + dz * dz) - rad, np.maximum(-t, t - ln))
        r = max(r0, r1)
        self.add(np.minimum(a, b) - r, np.maximum(a, b) + r, fn, mat)

    def triangle(self, a, b, c, thick, mat):
        a, b, c = (np.asarray(p, float) for p in (a, b, c))
        e0, e1 = b - a, c - a
        n = np.cross(e0, e1)
        n = n / (np.linalg.norm(n) or 1e-9)
        d00, d01, d11 = e0 @ e0, e0 @ e1, e1 @ e1
        den = (d00 * d11 - d01 * d01) or 1e-9

        def fn(x, y, z):
            px, py, pz = x - a[0], y - a[1], z - a[2]
            d20 = px * e0[0] + py * e0[1] + pz * e0[2]
            d21 = px * e1[0] + py * e1[1] + pz * e1[2]
            v = (d11 * d20 - d01 * d21) / den
            w = (d00 * d21 - d01 * d20) / den
            inside = (v >= 0) & (w >= 0) & (v + w <= 1)
            plane = np.abs(px * n[0] + py * n[1] + pz * n[2])
            edge = np.minimum(np.minimum(sd_capsule(x, y, z, a, b, 0, 0), sd_capsule(x, y, z, b, c, 0, 0)),
                              sd_capsule(x, y, z, c, a, 0, 0))
            return np.where(inside, plane, edge) - thick
        self.add(np.minimum(np.minimum(a, b), c) - thick, np.maximum(np.maximum(a, b), c) + thick, fn, mat)

    def torus(self, c, R, r, mat, normal=(0, 1, 0)):
        c = np.asarray(c, float)
        n = np.asarray(normal, float)
        n = n / np.linalg.norm(n)

        def fn(x, y, z):
            px, py, pz = x - c[0], y - c[1], z - c[2]
            h = px * n[0] + py * n[1] + pz * n[2]
            q = np.sqrt(np.maximum(px * px + py * py + pz * pz - h * h, 0)) - R
            return np.sqrt(q * q + h * h) - r
        self.add(c - R - r, c + R + r, fn, mat)

    def octahedron(self, c, rx, ry, rz, mat):
        c = np.asarray(c, float)

        def fn(x, y, z):
            return (np.abs(x - c[0]) / rx + np.abs(y - c[1]) / ry + np.abs(z - c[2]) / rz - 1) * min(rx, ry, rz) * 0.7
        self.add(c - (rx, ry, rz), c + (rx, ry, rz), fn, mat)

    def bake(self, keep=False, noise_amt=0.2, contrast=1.0):
        """mat = Liste (Verlauf dunkel->hell) oder ('flat', Block)."""
        if not self.prims:
            return
        lo = np.min([p[0] for p in self.prims], axis=0)
        hi = np.max([p[1] for p in self.prims], axis=0)
        reg = self.v.region(lo - 2, hi + 2)
        if reg is None:
            return
        sl, x, y, z = reg
        dist = np.full(x.shape, 8.0)
        who = np.full(x.shape, -1, np.int32)
        for i, (plo, phi, fn, _) in enumerate(self.prims):
            sub = tuple(slice(max(0, int(plo[k]) - s.start), max(0, int(phi[k]) + 1 - s.start))
                        for k, s in enumerate(sl))
            if x[sub].size == 0:
                continue
            d = fn(x[sub], y[sub], z[sub])
            view = dist[sub]
            better = d < view
            # flache Materialien (Details) gewinnen auch gegen tiefer liegende Koerper
            flat = isinstance(self.prims[i][3], tuple)
            if flat:
                better = better | (d <= 0)
            view[better] = d[better]
            who[sub][better] = i
        occ = dist <= 0.15
        if not occ.any() or min(dist.shape) < 2:
            return
        g = np.gradient(np.clip(dist, -4, 4))
        ln = np.sqrt(g[0] ** 2 + g[1] ** 2 + g[2] ** 2) + 1e-9
        ndl = (g[0] * LIGHT[0] + g[1] * LIGHT[1] + g[2] * LIGHT[2]) / ln
        ao = box_blur(occ.astype(np.float32), 3)
        h = hash01(x.astype(np.int64), y.astype(np.int64), z.astype(np.int64), 7)
        val = 0.56 + contrast * (0.34 * ndl - 0.75 * np.clip(ao - 0.45, -0.3, 0.5))
        val = val + noise_amt * (self.v.noise.n3(x, y, z, 3.0) - 0.5) + 0.1 * (h - 0.5)
        val = np.clip(val, 0, 0.999)
        out = np.zeros(x.shape, np.uint16)
        for i, (_, _, _, mat) in enumerate(self.prims):
            m = occ & (who == i)
            if not m.any():
                continue
            if isinstance(mat, tuple):
                out[m] = self.v.id(mat[1])
            else:
                out[m] = self.v.shade(mat, val[m])
        view = self.v.a[sl]
        m = out > 0
        if keep:
            m &= view == 0
        view[m] = out[m]
        self.prims = []


def box_blur(a, r):
    for ax in range(3):
        pad = [(r + 1, r) if i == ax else (0, 0) for i in range(3)]
        c = np.cumsum(np.pad(a, pad, mode="edge"), axis=ax)
        n = 2 * r + 1
        hi = [slice(None)] * 3
        lo = [slice(None)] * 3
        hi[ax] = slice(n, None)
        lo[ax] = slice(0, -n)
        a = (c[tuple(hi)] - c[tuple(lo)]) / n
    return a


def spline(ctrl, step=1.2):
    """Catmull-Rom durch die Kontrollpunkte, gleichmaessig abgetastet."""
    p = [np.asarray(c, float) for c in ctrl]
    p = [2 * p[0] - p[1]] + p + [2 * p[-1] - p[-2]]
    out = []
    for i in range(1, len(p) - 2):
        seg = np.linalg.norm(p[i + 1] - p[i])
        n = max(2, int(seg / step))
        for k in range(n):
            t = k / n
            a, b, c, d = p[i - 1], p[i], p[i + 1], p[i + 2]
            out.append(0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t
                              + (-a + 3 * b - 3 * c + d) * t ** 3))
    out.append(p[-2])
    return out


def profile(n, stops):
    """Radienverlauf: stops = [(t0, r0), (t1, r1), ...]."""
    ts, rs = zip(*stops)
    return list(np.interp(np.linspace(0, 1, n), ts, rs))
