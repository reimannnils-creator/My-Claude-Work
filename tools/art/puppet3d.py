"""puppet3d.py – 3D-Baukasten für die better/vok-Figuren (v9).

Idee: Jede Figur ist ein kleines 3D-Modell aus weichen Körpern (Kopf, Rumpf, Ohren, Arme, Schnauze, Schwanz …).
Flächen wie Augen, Gesichtsmaske, Bauch oder Streifen liegen als „Aufkleber“ auf der Oberfläche eines Körpers.
Aus jedem Blickwinkel (yaw = um die Hochachse, pitch = von oben/unten) wird daraus ein flaches Vektorbild berechnet:
  1. Körper als Dreiecksnetz, gedreht in die Blickrichtung
  2. verdeckte Teile abschneiden (Strahl zum Betrachter trifft einen anderen Körper)
  3. Aufkleber und Schatten als Teilflächen des Netzes ausschneiden (Schnitt entlang einer Feldfunktion)
  4. Dreiecke zu einer Fläche vereinigen (shapely), Umriss als Bezier-Pfad anpassen (Schneider-Verfahren)
Ergebnis: geschichtete, flache Vektorformen ohne Umrisslinien, vorn symmetrisch, aus jedem Winkel stimmig.

Koordinaten: x rechts, y oben, z zum Betrachter. Einheit: Kopfbreite ≈ 100. Boden bei y = 0.
"""
import math
import re
import numpy as np
import shapely
from scipy.interpolate import PchipInterpolator

# ============================================================================ Drehungen

def rot(rx=0.0, ry=0.0, rz=0.0):
    """Drehmatrix aus Grad. rz: in der Bildebene gegen den Uhrzeigersinn; rx: oben kippt zum Betrachter; ry: Front dreht nach rechts.
    Reihenfolge: erst rz, dann rx, dann ry."""
    a, b, c = (math.radians(v) for v in (rx, ry, rz))
    Rx = np.array([[1, 0, 0], [0, math.cos(a), -math.sin(a)], [0, math.sin(a), math.cos(a)]])
    Ry = np.array([[math.cos(b), 0, math.sin(b)], [0, 1, 0], [-math.sin(b), 0, math.cos(b)]])
    Rz = np.array([[math.cos(c), -math.sin(c), 0], [math.sin(c), math.cos(c), 0], [0, 0, 1]])
    return Ry @ Rx @ Rz


def view_matrix(yaw=0.0, pitch=0.0):
    """Blick: yaw > 0 dreht die Figur mit der Front nach rechts, pitch > 0 = Blick von oben."""
    return rot(pitch, 0, 0) @ rot(0, yaw, 0)


# ============================================================================ Profile (Querschnitt entlang der Hochachse)

def egg(H, W, D, y0=0.0, peak=0.45, pt=2.4, pb=2.2):
    """Ei-/Kissenform: Höhe H ab y0, größte Breite W (Tiefe D) bei y0 + peak·H. pt/pb = Rundheit oben/unten (2 = Ellipse, >2 kantiger)."""
    def f(v):
        y = y0 + H * v
        ym = y0 + peak * H
        a = np.where(y < ym, (ym - y) / (ym - y0), (y - ym) / (y0 + H - ym))
        p = np.where(y < ym, pb, pt)
        r = np.clip(1 - np.clip(a, 0, 1) ** p, 0, 1) ** (1 / p)
        return y, W / 2 * r, D / 2 * r, 0 * y, 0 * y
    return f


def limb(L, r0, r1, flat=1.0, bend=(0.0, 0.0), curl=1.6):
    """Arm/Schwanz/Ohr als Kapsel: Gelenk im Ursprung, zeigt nach +y, Länge L, Radius r0 (Gelenk) → r1 (Spitze).
    flat = Tiefe/Breite. bend = seitlicher (x) und vorderer (z) Versatz der Spitze, wächst mit (y/L)^curl."""
    def f(v):
        y = -r0 + (L + r0) * v
        t = np.clip(y / max(L - r1, 1e-6), 0, 1)
        r = r0 + (r1 - r0) * t
        r = np.where(y < 0, np.sqrt(np.clip(r0 * r0 - y * y, 0, None)), r)
        over = (y - (L - r1)) / max(r1, 1e-6)
        r = np.where(over > 0, r1 * np.sqrt(np.clip(1 - over * over, 0, None)), r)
        k = np.clip(y / L, 0, 1) ** curl
        return y, r, r * flat, bend[0] * k, bend[1] * k
    return f


def shape(pts, line=None):
    """Freies Profil aus Stützpunkten [(y, Breite, Tiefe), …] (halbe Maße), Enden mit 0 = runde Kappe.
    line = [(y, cx, cz), …] verschiebt die Mittellinie (Biegung)."""
    ys = np.array([p[0] for p in pts], float)
    w2 = PchipInterpolator(ys, np.array([p[1] for p in pts], float) ** 2)
    d2 = PchipInterpolator(ys, np.array([p[2] for p in pts], float) ** 2)
    if line:
        ly = np.array([p[0] for p in line], float)
        cxi = PchipInterpolator(ly, [p[1] for p in line], extrapolate=True)
        czi = PchipInterpolator(ly, [p[2] for p in line], extrapolate=True)

    def f(v):
        y = ys[0] + (ys[-1] - ys[0]) * v
        w = np.sqrt(np.clip(w2(y), 0, None))
        d = np.sqrt(np.clip(d2(y), 0, None))
        if line:
            yc = np.clip(y, ly[0], ly[-1])
            return y, w, d, cxi(yc), czi(yc)
        return y, w, d, 0 * y, 0 * y
    return f


# ============================================================================ Feldfunktionen für Aufkleber (innen > 0)

def circle(cx, cy, r):
    return lambda x, y: r - np.hypot(x - cx, y - cy)


def ellipse(cx, cy, rx, ry, ang=0.0):
    c, s = math.cos(math.radians(ang)), math.sin(math.radians(ang))

    def f(x, y):
        dx, dy = x - cx, y - cy
        u, v = dx * c + dy * s, -dx * s + dy * c
        return (1 - np.sqrt((u / rx) ** 2 + (v / ry) ** 2)) * min(rx, ry)
    return f


def pill(cx, cy, hw, hh, r=None, ang=0.0):
    """Abgerundetes Rechteck (halbe Breite/Höhe), r = Eckenradius (Standard: voll rund)."""
    r = min(hw, hh) if r is None else r
    c, s = math.cos(math.radians(ang)), math.sin(math.radians(ang))

    def f(x, y):
        dx, dy = x - cx, y - cy
        u, v = np.abs(dx * c + dy * s) - (hw - r), np.abs(-dx * s + dy * c) - (hh - r)
        out = np.hypot(np.maximum(u, 0), np.maximum(v, 0)) + np.minimum(np.maximum(u, v), 0) - r
        return -out
    return f


def seg(x0, y0, x1, y1, t):
    """Kapsel um eine Strecke, Dicke t."""
    def f(x, y):
        px, py, bx, by = x - x0, y - y0, x1 - x0, y1 - y0
        h = np.clip((px * bx + py * by) / (bx * bx + by * by), 0, 1)
        return t / 2 - np.hypot(px - bx * h, py - by * h)
    return f


def arc(cx, cy, R, a0, a1, t):
    """Bogenstrich: Kreis um (cx, cy) mit Radius R von Winkel a0 bis a1 (Grad, 0 = rechts, 90 = oben), Dicke t."""
    m, hw = math.radians((a0 + a1) / 2), math.radians(abs(a1 - a0) / 2)

    def f(x, y):
        dx, dy = x - cx, y - cy
        ang = np.arctan2(dy, dx) - m
        ang = (ang + np.pi) % (2 * np.pi) - np.pi
        ac = np.clip(ang, -hw, hw) + m
        return t / 2 - np.hypot(dx - R * np.cos(ac), dy - R * np.sin(ac))
    return f


def half(nx, ny, c):
    """Halbebene: innen, wo nx·x + ny·y > c."""
    return lambda x, y: nx * x + ny * y - c


def poly(pts, r=0.0):
    """Konvexes Vieleck (Punkte gegen den Uhrzeigersinn), r rundet die Ecken nach außen."""
    P = np.array(pts, float)

    def f(x, y):
        out = None
        for i in range(len(P)):
            a, b = P[i], P[(i + 1) % len(P)]
            ex, ey = b - a
            n = math.hypot(ex, ey)
            dist = (-(ey) * (x - a[0]) + ex * (y - a[1])) / n
            out = dist if out is None else np.minimum(out, dist)
        return out + r
    return f


def U(*fs):
    return lambda x, y: np.maximum.reduce([f(x, y) for f in fs])


def I(*fs):
    return lambda x, y: np.minimum.reduce([f(x, y) for f in fs])


def sub(a, b):
    return lambda x, y: np.minimum(a(x, y), -b(x, y))


def smooth_u(a, b, k=6.0):
    """Weiche Vereinigung (verschmilzt zwei Formen mit Hohlkehle)."""
    def f(x, y):
        fa, fb = a(x, y), b(x, y)
        h = np.clip(0.5 + 0.5 * (fa - fb) / k, 0, 1)
        return fb + (fa - fb) * h + k * h * (1 - h)
    return f


def mirror(f):
    """Form und ihr Spiegelbild (links/rechts)."""
    return lambda x, y: np.maximum(f(x, y), f(-x, y))


def grow(f, d):
    return lambda x, y: f(x, y) + d


# ---- Aufkleber-Felder aus dem Kontext eines Körpers

def front(f, soft=40.0):
    """Form von vorn auf den Körper projiziert (nur auf der Vorderseite)."""
    return lambda c: np.minimum(f(c['x'], c['y']), c['nz'] * soft)


def face(f, limit=-0.42):
    """Gesichtsform: um den Kopf gewickelt (Zylinder-Abwicklung um die Hochachse) und beim Drehen „gemogelt“
    (das Gesicht dreht langsamer als der Kopf, damit man es auch von der Seite sieht – wie bei gezeichneten Figuren)."""
    return lambda c: np.minimum(f(c['fa'], c['y']), (c['fcos'] - limit) * 60)


def back(f, soft=40.0):
    return lambda c: np.minimum(f(-c['x'], c['y']), -c['nz'] * soft)


def top(f, soft=40.0):
    """Form von oben projiziert (x, z)."""
    return lambda c: np.minimum(f(c['x'], c['z']), c['ny'] * soft)


def side(f, soft=40.0):
    """Form von beiden Seiten projiziert (z, y), gespiegelt."""
    return lambda c: np.minimum(f(c['z'], c['y']), np.abs(c['nx']) * soft)


def band(v0, v1):
    """Streifen rund um den Körper zwischen den Höhen v0 und v1 (0 = unten, 1 = oben)."""
    return lambda c: np.minimum(c['v'] - v0, v1 - c['v']) * 100


def where(expr):
    """Beliebiges Feld aus dem Kontext (x, y, z, nx, ny, nz, u, v)."""
    return expr


class Decal:
    """Aufkleber auf einem Körper: Klasse (für die App), Farbe, Feld. shade=True: Schattenfläche (abhängig vom Licht)."""
    def __init__(self, cls, color, field, group=None, opacity=None):
        self.cls, self.color, self.field, self.group, self.opacity = cls, color, field, group, opacity


# ============================================================================ Körper

FACE_R = [None]          # Mogel-Drehung des Gesichts für die laufende Ansicht


def face_angle(yaw):
    """Wie weit das Gesicht bei Kopfdrehung yaw wirklich mitdreht: bis 35° voll, danach langsamer, hinten wieder ganz."""
    a = abs(((yaw + 180) % 360) - 180)
    f = float(np.interp(a, [0, 35, 110, 150, 180], [0, 35, 60, 150, 180]))
    return math.copysign(f, ((yaw + 180) % 360) - 180)


LIGHT = np.array([-0.30, 0.86, 0.42])
LIGHT = LIGHT / np.linalg.norm(LIGHT)


class Solid:
    """Basisklasse: Netz in lokalen Koordinaten + Lage (R, t) relativ zum Elternteil."""
    def __init__(self, name, color, cls=None, group=None, parent=None, pos=(0, 0, 0), R=None, occluders=(), decals=(),
                 shade=None, shade_thr=0.0, anim=True, order=0.0, mode=None, rig_mode=None, face=False):
        self.face = face            # Gesichtsteil: macht die „Mogel-Drehung“ des Gesichts mit
        self.name, self.color = name, color
        self.cls = cls or name
        self.group = group
        self.parent = parent
        self.pos = np.array(pos, float)
        self.R = np.eye(3) if R is None else R
        self.occluders = list(occluders)
        self.decals = list(decals)
        self.shade, self.shade_thr = shade, shade_thr
        self.anim = anim
        self.order = order
        self.mode, self.rig_mode = mode, rig_mode     # 'under' / 'over' / 'clip' erzwingen (sonst automatisch); rig_mode nur für App-Dateien
        self.local = None           # (N, 3, 8): Position, Normale, u, v
        self.r0 = 48.0              # Radius der Zylinder-Abwicklung für Gesichts-Aufkleber

    def world(self):
        R, t, p, node = self.R, self.pos, self.parent, self
        while p is not None:
            if node.face and not p.face and FACE_R[0] is not None:      # Gesichtsteil → Kopf: Mogel-Drehung um die Hochachse des Kopfes
                R, t = FACE_R[0] @ R, FACE_R[0] @ t
            R, t = p.R @ R, p.R @ t + p.pos
            node, p = p, p.parent
        return R, t

    def implicit(self, P):
        return None

    @property
    def center(self):
        return self.local[..., 0:3].reshape(-1, 3).mean(0)

    @property
    def radius(self):
        return float(np.linalg.norm(self.local[..., 0:3].reshape(-1, 3) - self.center, axis=1).max()) * 1.02


class Blob(Solid):
    """Weicher Körper: Querschnitt = Superellipse (Exponent n), Breite/Tiefe/Mittellinie aus dem Profil."""
    def __init__(self, name, color, prof, n=2.0, nu=40, nv=26, **kw):
        super().__init__(name, color, **kw)
        self.prof, self.n = prof, n
        vs = (1 - np.cos(np.pi * np.arange(nv + 1) / nv)) / 2
        us = 2 * np.pi * np.arange(nu) / nu
        y, w, d, cx, cz = prof(vs)
        e = 2.0 / n
        C, S = np.cos(us), np.sin(us)
        C, S = np.sign(C) * np.abs(C) ** e, np.sign(S) * np.abs(S) ** e
        P = np.stack([cx[:, None] + w[:, None] * C[None, :], y[:, None] + 0 * C[None, :], cz[:, None] + d[:, None] * S[None, :]], -1)
        UV = np.stack([np.broadcast_to(us[None, :], (nv + 1, nu)), np.broadcast_to(vs[:, None], (nv + 1, nu))], -1)
        j, i = np.meshgrid(np.arange(nv), np.arange(nu), indexing='ij')
        i2 = (i + 1) % nu
        a, b, c, dd = (j, i), (j, i2), (j + 1, i2), (j + 1, i)
        tri = np.concatenate([np.stack([np.stack(q, -1) for q in (a, c, b)], -2).reshape(-1, 3, 2),
                              np.stack([np.stack(q, -1) for q in (a, dd, c)], -2).reshape(-1, 3, 2)])
        Pt = P[tri[..., 0], tri[..., 1]]
        fn = np.cross(Pt[:, 1] - Pt[:, 0], Pt[:, 2] - Pt[:, 0])
        cen = P.reshape(-1, 3).mean(0)
        if (fn * (Pt.mean(1) - cen)).sum() < 0:
            tri = tri[:, ::-1]
            Pt = P[tri[..., 0], tri[..., 1]]
            fn = -fn
        VN = np.zeros_like(P)
        for k in range(3):
            np.add.at(VN, (tri[:, k, 0], tri[:, k, 1]), fn)
        VN[0] = VN[0].sum(0)
        VN[-1] = VN[-1].sum(0)
        VN /= np.linalg.norm(VN, axis=-1, keepdims=True) + 1e-12
        uvt = UV[tri[..., 0], tri[..., 1]].copy()
        # u am Umlauf-Saum: Sprung von 2π auf 0 ausgleichen
        du = uvt[:, :, 0].max(1) - uvt[:, :, 0].min(1)
        wrap = du > np.pi
        uvt[wrap, :, 0] = np.where(uvt[wrap, :, 0] < np.pi, uvt[wrap, :, 0] + 2 * np.pi, uvt[wrap, :, 0])
        area = np.linalg.norm(fn, axis=1)
        keep = area > 1e-9
        self.local = np.concatenate([Pt, VN[tri[..., 0], tri[..., 1]], uvt], -1)[keep]
        # Tabelle für die Innen-Prüfung
        vv = np.linspace(0, 1, 500)
        self._tab = [np.asarray(q, float) for q in prof(vv)]

    def implicit(self, P):
        """> 0 außen, < 0 innen (lokale Punkte, (..., 3))."""
        y, w, d, cx, cz = self._tab
        py = P[..., 1]
        wv = np.interp(py, y, w)
        dv = np.interp(py, y, d)
        cxv = np.interp(py, y, cx)
        czv = np.interp(py, y, cz)
        q = (np.abs((P[..., 0] - cxv) / np.maximum(wv, 1e-6)) ** self.n + np.abs((P[..., 2] - czv) / np.maximum(dv, 1e-6)) ** self.n) ** (1 / self.n) - 1
        q = np.where((py < y[0]) | (py > y[-1]), 2.0, q)
        return np.clip(q, -1, 2)


class Multi(Solid):
    """Mehrere Körper als eine Schicht (z. B. eine Reihe Stacheln)."""
    def __init__(self, name, color, parts, **kw):
        super().__init__(name, color, **kw)
        out = []
        for b in parts:
            A = b.local.copy()
            A[..., 0:3] = A[..., 0:3] @ b.R.T + b.pos
            A[..., 3:6] = A[..., 3:6] @ b.R.T
            out.append(A)
        self.local = np.concatenate(out)


# ============================================================================ Netz schneiden

def clip_soup(A, f):
    """Behält den Teil der Dreiecke, in dem das Feld f > 0 ist (f je Ecke, linear dazwischen)."""
    pos = f > 0
    cnt = pos.sum(1)
    out = [A[cnt == 3]]
    for i in range(3):
        j, k = (i + 1) % 3, (i + 2) % 3
        m = (cnt == 1) & pos[:, i]
        if m.any():
            a, b, c = A[m, i], A[m, j], A[m, k]
            fa, fb, fc = f[m, i], f[m, j], f[m, k]
            ab = a + (b - a) * (fa / (fa - fb))[:, None]
            ac = a + (c - a) * (fa / (fa - fc))[:, None]
            out.append(np.stack([a, ab, ac], 1))
        m = (cnt == 2) & ~pos[:, i]
        if m.any():
            a, b, c = A[m, i], A[m, j], A[m, k]
            fa, fb, fc = f[m, i], f[m, j], f[m, k]
            ba = b + (a - b) * (fb / (fb - fa))[:, None]
            ca = c + (a - c) * (fc / (fc - fa))[:, None]
            out.append(np.stack([b, c, ca], 1))
            out.append(np.stack([b, ca, ba], 1))
    return np.concatenate(out) if out else A[:0]


def region(xy):
    """Vereinigung projizierter Dreiecke (N, 3, 2) → shapely-Fläche."""
    if len(xy) == 0:
        return shapely.Polygon()
    e1, e2 = xy[:, 1] - xy[:, 0], xy[:, 2] - xy[:, 0]
    ar = np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0])
    xy = xy[ar > 1e-7]
    if len(xy) == 0:
        return shapely.Polygon()
    ring = np.concatenate([xy, xy[:, :1]], 1)
    g = shapely.union_all(shapely.polygons(ring), grid_size=2e-3)
    return g


def clean(g, min_area=0.6, min_hole=0.5, round_=0.0):
    """Kleinstflächen und Kleinstlöcher entfernen; round_ rundet Ecken (auf-/zuziehen)."""
    if g.is_empty:
        return []
    if round_ > 0:
        g = g.buffer(-round_, join_style='round').buffer(round_, join_style='round')
    geoms = [g] if g.geom_type == 'Polygon' else [q for q in getattr(g, 'geoms', []) if q.geom_type == 'Polygon']
    out = []
    for p in geoms:
        if p.area < min_area:
            continue
        holes = [h for h in p.interiors if shapely.Polygon(h).area >= min_hole]
        out.append(shapely.Polygon(p.exterior, holes))
    return out


# ============================================================================ Bezier-Anpassung (Schneider 1990)

def _bez(c, t):
    t = np.asarray(t)[:, None]
    return ((1 - t) ** 3) * c[0] + 3 * ((1 - t) ** 2) * t * c[1] + 3 * (1 - t) * t * t * c[2] + (t ** 3) * c[3]


def _fit_one(P, u, t1, t2):
    b0, b1, b2, b3 = (1 - u) ** 3, 3 * (1 - u) ** 2 * u, 3 * (1 - u) * u * u, u ** 3
    A1, A2 = t1[None, :] * b1[:, None], t2[None, :] * b2[:, None]
    c00, c01, c11 = (A1 * A1).sum(), (A1 * A2).sum(), (A2 * A2).sum()
    tmp = P - (P[0][None, :] * (b0 + b1)[:, None] + P[-1][None, :] * (b2 + b3)[:, None])
    x0, x1 = (A1 * tmp).sum(), (A2 * tmp).sum()
    det = c00 * c11 - c01 * c01
    seglen = np.linalg.norm(P[-1] - P[0])
    if abs(det) > 1e-12:
        a1, a2 = (x0 * c11 - x1 * c01) / det, (c00 * x1 - c01 * x0) / det
    else:
        a1 = a2 = 0
    eps = 1e-6 * seglen
    if a1 < eps or a2 < eps:
        a1 = a2 = seglen / 3
    return np.array([P[0], P[0] + t1 * a1, P[-1] + t2 * a2, P[-1]])


def _reparam(c, P, u):
    d1 = 3 * (c[1:] - c[:-1])
    d2 = 2 * (d1[1:] - d1[:-1])
    t = u[:, None]
    q = _bez(c, u)
    q1 = ((1 - t) ** 2) * d1[0] + 2 * (1 - t) * t * d1[1] + t * t * d1[2]
    q2 = (1 - t) * d2[0] + t * d2[1]
    num = ((q - P) * q1).sum(1)
    den = (q1 * q1).sum(1) + ((q - P) * q2).sum(1)
    return np.clip(np.where(np.abs(den) > 1e-12, u - num / np.where(np.abs(den) > 1e-12, den, 1), u), 0, 1)


def fit_cubic(P, t1, t2, err, depth=0):
    """Punkte P (n, 2) → Liste von Bezier-Kontrollpunkten (4, 2). t1/t2 = Einheits-Tangenten an den Enden (t2 zeigt zurück)."""
    n = len(P)
    if n == 2:
        d = np.linalg.norm(P[1] - P[0]) / 3
        return [np.array([P[0], P[0] + t1 * d, P[1] + t2 * d, P[1]])]
    dist = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    if dist[-1] < 1e-9:
        return []
    u = dist / dist[-1]
    c = _fit_one(P, u, t1, t2)
    e = ((_bez(c, u) - P) ** 2).sum(1)
    k = int(e.argmax())
    if e[k] < err:
        return [c]
    if e[k] < err * 16 and depth < 30:
        for _ in range(5):
            u = _reparam(c, P, u)
            c = _fit_one(P, u, t1, t2)
            e = ((_bez(c, u) - P) ** 2).sum(1)
            k = int(e.argmax())
            if e[k] < err:
                return [c]
    k = min(max(k, 1), n - 2)
    tc = P[k - 1] - P[k + 1]
    nn = np.linalg.norm(tc)
    tc = tc / nn if nn > 1e-9 else t2
    return fit_cubic(P[:k + 1], t1, tc, err, depth + 1) + fit_cubic(P[k:], -tc, t2, err, depth + 1)


def _unit(v):
    n = np.linalg.norm(v)
    return v / n if n > 1e-12 else np.array([1.0, 0.0])


def ring_to_path(pts, err=0.02, step=0.8, corner=44.0):
    """Geschlossener Polygonzug → SVG-Pfad aus kubischen Kurven. Ecken (Knick > corner Grad) bleiben Ecken."""
    P = np.asarray(pts, float)
    if len(P) > 1 and np.allclose(P[0], P[-1]):
        P = P[:-1]
    if len(P) < 3:
        return ''
    Q = np.concatenate([P, P[:1]])
    seglen = np.linalg.norm(np.diff(Q, axis=0), axis=1)
    L = seglen.sum()
    if L < 1e-6:
        return ''
    m = max(12, int(round(L / step)))
    s = np.concatenate([[0], np.cumsum(seglen)])
    t = np.linspace(0, L, m, endpoint=False)
    R = np.stack([np.interp(t, s, Q[:, 0]), np.interp(t, s, Q[:, 1])], 1)
    # Ecken suchen
    k = 3
    a = R - np.roll(R, k, 0)
    b = np.roll(R, -k, 0) - R
    ang = np.degrees(np.abs(np.arctan2(a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0], (a * b).sum(1))))
    cand = np.where(ang > corner)[0]
    corners = []
    for i in cand:
        win = [(i + o) % m for o in range(-k, k + 1)]
        if ang[i] >= ang[win].max() - 1e-9 and (not corners or min((i - corners[-1]) % m, (corners[-1] - i) % m) > k):
            corners.append(int(i))
    if len(corners) >= 2 and min((corners[0] - corners[-1]) % m, (corners[-1] - corners[0]) % m) <= k:
        corners.pop()
    sm = R.copy()
    if not corners:
        for _ in range(2):
            sm = (np.roll(sm, 1, 0) + 2 * sm + np.roll(sm, -1, 0)) / 4
        cuts = [0, m // 3, 2 * m // 3]
    else:
        cuts = corners
    segs = []
    for ci, c0 in enumerate(cuts):
        c1 = cuts[(ci + 1) % len(cuts)]
        idx = [(c0 + o) % m for o in range(((c1 - c0) % m or m) + 1)]
        run = sm[idx].copy()
        if corners:
            for _ in range(2):
                run[1:-1] = (run[:-2] + 2 * run[1:-1] + run[2:]) / 4
            j = min(3, len(run) - 1)
            t1, t2 = _unit(run[j] - run[0]), _unit(run[-1 - j] - run[-1])
        else:
            t1 = _unit(sm[(c0 + 2) % m] - sm[(c0 - 2) % m])
            t2 = -_unit(sm[(c1 + 2) % m] - sm[(c1 - 2) % m])
        segs += fit_cubic(run, t1, t2, err)
    if not segs:
        return ''
    f = lambda p: f'{p[0]:.2f} {p[1]:.2f}'
    d = 'M' + f(segs[0][0])
    for c in segs:
        d += 'C' + f(c[1]) + ' ' + f(c[2]) + ' ' + f(c[3])
    return d + 'Z'


def geom_to_d(polys, err=0.02):
    d = ''
    for p in polys:
        p = shapely.geometry.polygon.orient(p, 1.0)
        d += ring_to_path(np.asarray(p.exterior.coords), err)
        for h in p.interiors:
            d += ring_to_path(np.asarray(h.coords), err)
    return d


# ============================================================================ Modell und Darstellung

class Layer:
    def __init__(self, group, cls, fill, polys, opacity=None, solid=None):
        self.group, self.cls, self.fill, self.polys, self.opacity, self.solid = group, cls, fill, polys, opacity, solid


class Model:
    def __init__(self, solids, scale=1.15, floor=226.0, cx=120.0):
        self.solids = solids
        self.by = {s.name: s for s in solids}
        self.scale, self.floor, self.cx = scale, floor, cx

    def to_screen(self, P, Rv):
        v = P @ Rv.T
        return np.stack([self.cx + self.scale * v[..., 0], self.floor - self.scale * v[..., 1]], -1), v[..., 2]

    def pivot(self, name, Rv=None):
        """Bildpunkt des Gelenks (lokaler Ursprung) eines Körpers."""
        Rv = np.eye(3) if Rv is None else Rv
        _, t = self.by[name].world()
        xy, _ = self.to_screen(t[None, :], Rv)
        return [round(float(xy[0, 0]), 1), round(float(xy[0, 1]), 1)]

    def render(self, yaw=0.0, pitch=0.0, rig=False, err=0.02, cheat=True):
        """Liefert die Schichten (hinten → vorn). rig=True: bewegliche Teile werden nie beschnitten (für die App-Animation)."""
        Rv = view_matrix(yaw, pitch)
        vdir = Rv[2]                                   # Richtung zum Betrachter im Modellraum
        yn = ((yaw + 180) % 360) - 180
        delta = face_angle(yaw) - yn if cheat else 0.0
        FACE_R[0] = rot(0, delta, 0) if abs(delta) > 1e-9 else None
        Fd = rot(0, delta, 0)
        info = {}
        for s in self.solids:
            R, t = s.world()
            A = s.local
            W = np.concatenate([A[..., 0:3] @ R.T + t, A[..., 3:6] @ R.T, A[..., 0:3], A[..., 3:6], A[..., 6:8]], -1)
            sv = W[..., 0:3] @ Rv.T
            e1, e2 = sv[:, 1] - sv[:, 0], sv[:, 2] - sv[:, 0]
            W = W[(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]) > 0]          # nur dem Betrachter zugewandt
            depth = float((W[..., 0:3] @ vdir).mean()) if len(W) else -1e9
            mode, first_occ = 'over', None
            occs = [self.by[o] for o in s.occluders if o in self.by]
            forced = s.rig_mode if (rig and s.rig_mode) else s.mode
            if occs and len(W):
                P = W[..., 0:3]
                g_all = np.full(P.shape[:2], 9.0)
                h_all = np.full(P.shape[:2], 9.0)
                hit = []
                for o in occs:
                    Ro, to = o.world()
                    base = (P - to) @ Ro                                      # in lokale Koordinaten des Verdeckers
                    dl = vdir @ Ro
                    tc = ((o.center - base) * dl).sum(-1)                     # Strahl-Parameter am nächsten Punkt zur Mitte
                    tt = tc[..., None] + np.linspace(-o.radius, o.radius, 36)[None, None, :]
                    F = o.implicit(base[:, :, None, :] + tt[..., None] * dl)
                    g = np.minimum(np.where(tt >= 0, F, 9.0).min(-1), o.implicit(base))
                    h = np.where(tt <= 0, F, 9.0).min(-1)
                    if (g < 0).any():
                        hit.append(o.name)
                    g_all, h_all = np.minimum(g_all, g), np.minimum(h_all, h)
                occluded = g_all < 0
                infront = (h_all < 0) & ~occluded
                if forced:
                    mode = forced
                elif not occluded.any() or (rig and s.anim and infront.any()):
                    mode = 'over'
                elif not infront.any():
                    mode = 'under'
                else:
                    mode = 'over'
                    W = clip_soup(W, g_all)
                if mode == 'clip':
                    mode = 'over'
                    W = clip_soup(W, g_all)
                if mode == 'under':
                    first_occ = hit or [o.name for o in occs]
            info[s.name] = dict(W=W, depth=depth, mode=mode, first=first_occ)

        # Reihenfolge
        key = {}
        mains = [s for s in self.solids if not s.occluders]
        for i, s in enumerate(mains):
            key[s.name] = 1000.0 * i
        base_over = 1000.0 * len(mains) + 1000
        pending = [s for s in self.solids if s.occluders]
        dmin = min((info[s.name]['depth'] for s in pending), default=0)
        dmax = max((info[s.name]['depth'] for s in pending), default=1)
        nd = lambda d: (d - dmin) / (dmax - dmin + 1e-9)
        for s in pending:
            inf = info[s.name]
            if inf['mode'] == 'under':
                ks = [key[o] for o in (inf['first'] or []) if o in key]
                key[s.name] = (min(ks) if ks else 0) - 300 + 100 * nd(inf['depth']) + s.order
            else:
                k = base_over + 500 * nd(inf['depth']) + s.order
                ks = [key[o] for o in s.occluders if o in key]
                key[s.name] = max([k] + [q + 1 for q in ks])
        order = sorted(self.solids, key=lambda s: key[s.name])

        layers = []
        for s in order:
            W = info[s.name]['W']
            if len(W) == 0:
                continue
            xy, _ = self.to_screen(W[..., 0:3], Rv)
            gpath = [s.group, s.cls] if s.group else [s.cls]
            polys = clean(region(xy), round_=0.12)
            if polys:
                layers.append(Layer(gpath, s.cls, s.color, polys, solid=s.name))
            def make_ctx(W):
                nl = W[..., 9:12]
                nl = nl / (np.linalg.norm(nl, axis=-1, keepdims=True) + 1e-12)
                nv = W[..., 3:6] @ Rv.T
                nv = nv / (np.linalg.norm(nv, axis=-1, keepdims=True) + 1e-12)
                fx = W[..., 6] * Fd[0, 0] + W[..., 8] * Fd[2, 0]            # lokale Punkte in das gedrehte Gesichts-System (Fd^T · p)
                fz = W[..., 6] * Fd[0, 2] + W[..., 8] * Fd[2, 2]
                fr = np.hypot(fx, fz) + 1e-9
                return dict(x=W[..., 6], y=W[..., 7], z=W[..., 8], nx=nl[..., 0], ny=nl[..., 1], nz=nl[..., 2], u=W[..., 12], v=W[..., 13],
                            lit=nv @ LIGHT, vnz=nv[..., 2], fa=np.arctan2(fx, fz) * s.r0, fcos=fz / fr)

            decs = list(s.decals)
            if s.shade:
                decs.insert(0, Decal(s.cls, s.shade, lambda c, thr=s.shade_thr: thr - c['lit']))
            for dcl in decs:
                Wd = W
                f = dcl.field(make_ctx(Wd))
                for margin in (5.0, 2.5):                                   # Dreiecke am Rand der Form verfeinern (scharfe, genaue Kanten)
                    fmin, fmax = f.min(1), f.max(1)
                    near = (fmin < 0) & (fmax > -margin)                    # auch knapp außen liegende: die Kante kann durch ihr Inneres laufen
                    if not near.any():
                        break
                    T = Wd[near]
                    m01, m12, m20 = (T[:, 0] + T[:, 1]) / 2, (T[:, 1] + T[:, 2]) / 2, (T[:, 2] + T[:, 0]) / 2
                    sub = np.concatenate([np.stack([T[:, 0], m01, m20], 1), np.stack([m01, T[:, 1], m12], 1),
                                          np.stack([m20, m12, T[:, 2]], 1), np.stack([m01, m12, m20], 1)])
                    Wd = np.concatenate([Wd[fmin >= 0], sub])
                    f = dcl.field(make_ctx(Wd))
                Wd = clip_soup(Wd, f)
                if len(Wd) == 0:
                    continue
                xyd, _ = self.to_screen(Wd[..., 0:3], Rv)
                gd = region(xyd)
                if not gd.is_empty:
                    gd = gd.buffer(-0.1).buffer(0.4, join_style='round')    # Splitter weg; deckt die Haarnaht zum Körperrand ab
                pd = clean(gd, min_area=0.25, min_hole=0.3)
                if pd:
                    g2 = dcl.group if dcl.group is not None else ([s.group, dcl.cls] if s.group else [dcl.cls])
                    layers.append(Layer(g2, dcl.cls, dcl.color, pd, dcl.opacity, solid=s.name))
        FACE_R[0] = None
        return layers


def transform_layers(layers, k, cx, cy, tx, ty):
    """Alle Flächen um (cx, cy) mit k skalieren und nach (tx, ty) verschieben."""
    from shapely import affinity
    for l in layers:
        l.polys = [affinity.affine_transform(p, [k, 0, 0, k, tx - k * cx, ty - k * cy]) for p in l.polys]
    return layers


def bbox(layers):
    b = None
    for l in layers:
        for p in l.polys:
            x0, y0, x1, y1 = p.bounds
            b = [x0, y0, x1, y1] if b is None else [min(b[0], x0), min(b[1], y0), max(b[2], x1), max(b[3], y1)]
    return b


def layers_to_svg(layers, vb=(0, 0, 240, 240), extra='', hidden=(), err=0.02, size=None, ids=False):
    """Schichten → SVG. Aufeinanderfolgende Schichten derselben Gruppe werden in <g class="…"> zusammengefasst.
    hidden: Klassen, deren Gruppen opacity="0" bekommen (z. B. eyes-closed, mo-talk)."""
    out, stack = [], []

    def close_to(n):
        while len(stack) > n:
            out.append('</g>')
            stack.pop()

    seen = {}
    for l in layers:
        g = [q for q in l.group if q]
        n = 0
        while n < len(stack) and n < len(g) and stack[n] == g[n]:
            n += 1
        close_to(n)
        for q in g[n:]:
            op = ' opacity="0"' if q in hidden else ''
            out.append(f'<g class="{q}"{op}>')
            stack.append(q)
        d = geom_to_d(l.polys, err)
        if d:
            op = f' opacity="{l.opacity}"' if l.opacity is not None else ''
            pid = ''
            if ids:                                   # Ebenen-Namen für Grafikprogramme (Teil-Fläche-Nr.)
                base = re.sub(r'[^a-z0-9-]', '-', f"{getattr(l.solid, 'name', 'ebene')}-{l.cls}".lower())
                seen[base] = seen.get(base, 0) + 1
                pid = f' id="{base}-{seen[base]}"'
            out.append(f'<path{pid} d="{d}" fill="{l.fill}"{op}/>')
    close_to(0)
    w, h = size or (vb[2], vb[3])
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb[0]} {vb[1]} {vb[2]} {vb[3]}" width="{w}" height="{h}">'
            + ''.join(out) + extra + '</svg>')
