#!/usr/bin/env python3
"""Tiny SVG toolkit (stdlib only): shapes are lists of absolute path ops, transforms are
baked into coordinates (no SVG transforms), groups carry animation classes."""
import math

K = 0.5522847498


class Tf:
    def __init__(s, deg=0.0, px=120.0, py=205.0, sc=1.0, dx=0.0, dy=0.0):
        s.a = math.radians(deg); s.px = px; s.py = py
        s.c = math.cos(s.a); s.s = math.sin(s.a); s.sc = sc; s.dx = dx; s.dy = dy

    def __call__(s, p):
        x, y = p[0] - s.px, p[1] - s.py
        return (s.px + s.dx + s.sc * (x * s.c - y * s.s), s.py + s.dy + s.sc * (x * s.s + y * s.c))


IDENT = Tf(0)


class Shape:
    def __init__(s, ops):
        s.ops = ops

    def rot(s, deg, cx, cy):
        t = Tf(deg, cx, cy)
        return Shape([(o[0],) + tuple(t(p) for p in o[1:]) for o in s.ops])

    def d(s, tf):
        out = []
        for o in s.ops:
            k = o[0]
            if k == 'Z':
                out.append('Z'); continue
            pts = [tf(p) for p in o[1:]]
            out.append(k + ' '.join('%.1f %.1f' % (x, y) for x, y in pts))
        return ''.join(out)


def ell(cx, cy, rx, ry, rot=0):
    k1, k2 = K * rx, K * ry
    sh = Shape([('M', (cx + rx, cy)),
                ('C', (cx + rx, cy + k2), (cx + k1, cy + ry), (cx, cy + ry)),
                ('C', (cx - k1, cy + ry), (cx - rx, cy + k2), (cx - rx, cy)),
                ('C', (cx - rx, cy - k2), (cx - k1, cy - ry), (cx, cy - ry)),
                ('C', (cx + k1, cy - ry), (cx + rx, cy - k2), (cx + rx, cy)), ('Z',)])
    return sh.rot(rot, cx, cy) if rot else sh


def rrect(cx, cy, w, h, r, rot=0):
    x0, y0, x1, y1 = cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2
    r = min(r, w / 2, h / 2); k = r * K
    sh = Shape([('M', (x0 + r, y0)), ('L', (x1 - r, y0)),
                ('C', (x1 - r + k, y0), (x1, y0 + r - k), (x1, y0 + r)), ('L', (x1, y1 - r)),
                ('C', (x1, y1 - r + k), (x1 - r + k, y1), (x1 - r, y1)), ('L', (x0 + r, y1)),
                ('C', (x0 + r - k, y1), (x0, y1 - r + k), (x0, y1 - r)), ('L', (x0, y0 + r)),
                ('C', (x0, y0 + r - k), (x0 + r - k, y0), (x0 + r, y0)), ('Z',)])
    return sh.rot(rot, cx, cy) if rot else sh


def capsule(x1, y1, x2, y2, r):
    L = math.hypot(x2 - x1, y2 - y1)
    ang = math.degrees(math.atan2(y2 - y1, x2 - x1))
    return rrect((x1 + x2) / 2, (y1 + y2) / 2, L + 2 * r, 2 * r, r, ang)


def blob(pts, k=1.0, closed=True):
    n = len(pts)
    if closed:
        ops = [('M', pts[0])]
        for i in range(n):
            p0, p1, p2, p3 = pts[i - 1], pts[i], pts[(i + 1) % n], pts[(i + 2) % n]
            c1 = (p1[0] + (p2[0] - p0[0]) / 6 * k, p1[1] + (p2[1] - p0[1]) / 6 * k)
            c2 = (p2[0] - (p3[0] - p1[0]) / 6 * k, p2[1] - (p3[1] - p1[1]) / 6 * k)
            ops.append(('C', c1, c2, p2))
        ops.append(('Z',))
        return Shape(ops)
    ext = [pts[0]] + list(pts) + [pts[-1]]
    ops = [('M', pts[0])]
    for i in range(1, len(ext) - 2):
        p0, p1, p2, p3 = ext[i - 1], ext[i], ext[i + 1], ext[i + 2]
        c1 = (p1[0] + (p2[0] - p0[0]) / 6 * k, p1[1] + (p2[1] - p0[1]) / 6 * k)
        c2 = (p2[0] - (p3[0] - p1[0]) / 6 * k, p2[1] - (p3[1] - p1[1]) / 6 * k)
        ops.append(('C', c1, c2, p2))
    return Shape(ops)


def poly(pts, closed=True):
    ops = [('M', pts[0])] + [('L', p) for p in pts[1:]]
    if closed:
        ops.append(('Z',))
    return Shape(ops)


def line(pts):
    return poly(pts, False)


def bean(cx, top, bot, hw, pear=0.10, n=2.7, flat=0.0, steps=24):
    cy = (top + bot) / 2; hh = (bot - top) / 2
    pts = []
    for i in range(steps):
        t = 2 * math.pi * i / steps
        c, s = math.cos(t), math.sin(t)
        e = 2.0 / n
        x = cx + hw * math.copysign(abs(c) ** e, c) * (1 + pear * s)
        y = cy + hh * math.copysign(abs(s) ** e, s)
        pts.append((x, y))
    return blob(pts)


def local(bx, by, ang):
    a = math.radians(ang); ca, sa = math.cos(a), math.sin(a)
    return lambda u, v: (bx + u * ca - v * sa, by + u * sa + v * ca)


def leaf(bx, by, ang, L, w, tipr=1.0, base=0.3):
    """paddle / feather / tuft: narrow base at (bx,by), rounded tip, points along ang (deg, screen)."""
    f = local(bx, by, ang)
    pts = [f(-0.04 * L, 0), f(0, -base * w), f(0.3 * L, -0.5 * w), f(0.68 * L, -0.55 * w),
           f(0.93 * L, -0.28 * w * tipr), f(L, 0), f(0.93 * L, 0.28 * w * tipr),
           f(0.68 * L, 0.55 * w), f(0.3 * L, 0.5 * w), f(0, base * w)]
    return blob(pts)


def tuft(bx, by, ang, L, w, bend=0.0):
    f = local(bx, by, ang)
    b = lambda u: bend * (u / L) ** 2 * L
    pts = [f(-0.25 * L, 0), f(0, -w), f(0.4 * L, -w * 0.95 + b(0.4 * L)), f(0.82 * L, -w * 0.5 + b(0.82 * L)),
           f(L, 0 + b(L)), f(0.82 * L, w * 0.5 + b(0.82 * L)), f(0.4 * L, w * 0.95 + b(0.4 * L)), f(0, w)]
    return blob(pts)


def edge(bx, by, ang, L, w, side, a=0.25, b=0.9):
    """detail stroke along the inner edge of a leaf()."""
    f = local(bx, by, ang)
    return blob([f(a * L, side * 0.30 * w), f((a + b) / 2 * L, side * 0.33 * w), f(b * L, side * 0.14 * w)],
                closed=False)


# ---- clipping for lids -------------------------------------------------------------------
def rr_pts(cx, cy, w, h, r, n=10):
    r = min(r, w / 2, h / 2)
    pts = []
    for (ox, oy, a0) in ((cx + w / 2 - r, cy - h / 2 + r, -90), (cx + w / 2 - r, cy + h / 2 - r, 0),
                         (cx - w / 2 + r, cy + h / 2 - r, 90), (cx - w / 2 + r, cy - h / 2 + r, 180)):
        for i in range(n + 1):
            a = math.radians(a0 + 90 * i / n)
            pts.append((ox + r * math.cos(a), oy + r * math.sin(a)))
    return pts


def clip_below(pts, y0, slope):
    """keep the part of polygon with y >= y0 + slope*(x-?)  (line given as y = y0 + slope*x)"""
    def inside(p): return p[1] - (y0 + slope * p[0]) >= 0
    out = []
    n = len(pts)
    for i in range(n):
        a, b = pts[i], pts[(i + 1) % n]
        ia, ib = inside(a), inside(b)
        if ia:
            out.append(a)
        if ia != ib:
            da = a[1] - (y0 + slope * a[0]); db = b[1] - (y0 + slope * b[0])
            t = da / (da - db)
            out.append((a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])))
    return out


# ---- groups & document ---------------------------------------------------------------------
class G:
    def __init__(s, cls, tf=None):
        s.cls = cls; s.items = []; s.tf = tf

    def fill(s, shape, color):
        s.items.append(('f', shape, color, 0)); return s

    def stroke(s, shape, color, w=5):
        s.items.append(('s', shape, color, w)); return s


class Doc:
    def __init__(s, tf):
        s.tf = tf; s.groups = []

    def g(s, cls, tf=None):
        g = G(cls, tf); s.groups.append(g); return g

    def svg(s):
        out = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="240" height="240">']
        for g in s.groups:
            tf = g.tf or s.tf
            out.append('<g class="%s">' % g.cls)
            for kind, shape, color, w in g.items:
                if kind == 'f':
                    out.append('<path d="%s" fill="%s"/>' % (shape.d(tf), color))
                else:
                    out.append('<path d="%s" fill="none" stroke="%s" stroke-width="%s" '
                               'stroke-linecap="round" stroke-linejoin="round"/>' % (shape.d(tf), color, w))
            out.append('</g>')
        out.append('</svg>')
        return '\n'.join(out)


# ---- Duo-style building blocks ------------------------------------------------------------
PUPIL = '#4B4B4B'


def eye(ge, gp, cx, cy, w, h, side, look=(0, 0), lid=None, r=None):
    """side: -1 left eye, +1 right eye. look in -1..1. lid=(y_offset_from_top, slope_deg) cut in mask colour."""
    r = r if r is not None else w * 0.46
    pts = rr_pts(cx, cy, w, h, r)
    pw, ph = w * 0.56, h * 0.64
    px = cx - side * w * 0.05 + look[0] * w * 0.17
    py = cy - h * 0.06 + look[1] * h * 0.14
    ppts = rr_pts(px, py, pw, ph, pw * 0.48)
    sx, sy = px - pw * 0.16, py - ph * 0.22
    sr = w * 0.105
    if lid:
        off, sl = lid
        top = cy - h / 2
        sl_t = math.tan(math.radians(sl))
        y0 = top + off - sl_t * cx
        pts = clip_below(pts, y0, sl_t)
        ppts = clip_below(ppts, y0 + 1.5, sl_t)
        if sy - sr < (y0 + sl_t * sx) + 2:
            sy = y0 + sl_t * sx + sr + 3
    ge.fill(poly(pts), '#FFFFFF')
    gp.fill(poly(ppts), PUPIL)
    gp.fill(ell(sx, sy, sr, sr), '#FFFFFF')


def eyes(ge, gp, cx, cy, spread, w, h, look=(0, 0), lids=(None, None), looks=None):
    lk = looks or (look, look)
    eye(ge, gp, cx - spread, cy, w, h, -1, lk[0], lids[0])
    eye(ge, gp, cx + spread, cy, w, h, +1, lk[1], lids[1])


def chevrons(g, color, cx, cy, s=1.0, w=5):
    for (dx, dy) in ((-13, 0), (13, 0), (0, 13)):
        x, y = cx + dx * s, cy + dy * s
        g.stroke(blob([(x - 9 * s, y - 3 * s), (x, y + 4 * s), (x + 9 * s, y - 3 * s)], closed=False, k=0.6), color, w)


def feet(g, color, cx=120, y=210, dx=30, w=28, h=15, gap_tilt=8):
    for sd in (-1, 1):
        g.fill(rrect(cx + sd * dx, y, w, h, h / 2, rot=sd * gap_tilt), color)


def smile(g, color, cx, cy, wd=11, dp=6, w=4.5):
    g.stroke(blob([(cx - wd, cy), (cx, cy + dp), (cx + wd, cy)], closed=False, k=1), color, w)


def shine_nose(g, cx, cy, rx, ry, color=PUPIL):
    g.fill(ell(cx, cy, rx, ry), color)
    g.fill(ell(cx - rx * 0.32, cy - ry * 0.35, rx * 0.26, rx * 0.26), '#FFFFFF')


def bean_pts(cx, top, bot, hw, pear=0.10, n=2.7, steps=96):
    cy = (top + bot) / 2; hh = (bot - top) / 2
    pts = []
    for i in range(steps):
        t = 2 * math.pi * i / steps
        c, s = math.cos(t), math.sin(t)
        e = 2.0 / n
        pts.append((cx + hw * math.copysign(abs(c) ** e, c) * (1 + pear * s),
                    cy + hh * math.copysign(abs(s) ** e, s)))
    return pts


def lower_cap(pts, ycut, sag=0.0, cx=120, hw=80):
    """part of a dense polygon below ycut; cut edge bulges upward by sag in the middle."""
    def edge_y(x): return ycut - sag * max(0.0, 1 - ((x - cx) / hw) ** 2)
    keep = [p for p in pts if p[1] >= edge_y(p[0])]
    # order: pts go clockwise starting at right (angle 0), lower half comes first (y>cy)
    # find contiguous run
    n = len(pts)
    idx = [i for i, p in enumerate(pts) if p[1] >= edge_y(p[0])]
    # rotate so run is contiguous
    start = next(i for i in idx if (i - 1) % n not in idx)
    run = []
    i = start
    while i in idx:
        run.append(pts[i]); i = (i + 1) % n
    a, b = run[-1], run[0]
    arc = []
    for k in range(1, 12):
        x = a[0] + (b[0] - a[0]) * k / 12
        arc.append((x, edge_y(x)))
    return poly(run + arc)


"""better/vok forest animals, round 2 (B2): Duo construction with attitude. stdlib only.
Writes piks flitz baer fuchs nuss bruno otti rocco tilda hoppel .svg next to this file."""
import os, re

OUT = os.path.dirname(os.path.abspath(__file__))
W = '#FFFFFF'


def save(name, doc):
    with open(os.path.join(OUT, name + '.svg'), 'w') as f:
        f.write(doc.svg())


# ---------- extra helpers -----------------------------------------------------------------
def hw_fur(u, W_):
    if u < 0.6:
        return W_ / 2 * (0.4 + 0.6 * math.sin(math.pi / 2 * u / 0.6))
    return W_ / 2 * math.sqrt(max(0, 1 - ((u - 0.6) / 0.4) ** 2))


def hw_taper(u, W_):
    if u < 0.12:
        return W_ / 2 * (0.7 + 0.3 * u / 0.12)
    r = (u - 0.12) / 0.88
    if r < 0.8:
        return W_ / 2 * (1 - 0.65 * r)
    return W_ / 2 * 0.48 * math.sqrt(max(0, 1 - ((r - 0.8) / 0.2) ** 2)) + 0.0


def tail_shape(axis, W_, prof, u0=0.0, u1=1.0, notch=0.0, n=9):
    """closed blob along axis(u)->(x,y), width profile prof(u,W)."""
    def at(u):
        e = 0.004
        a, b = axis(max(0, u - e)), axis(min(1, u + e))
        dx, dy = b[0] - a[0], b[1] - a[1]
        l = math.hypot(dx, dy) or 1
        return axis(u), (-dy / l, dx / l)
    us = [u0 + (u1 - u0) * i / n for i in range(n + 1)]
    if u1 >= 0.999:
        us = us[:-1] + [0.96, 0.995]
    top, bot = [], []
    for u in us:
        p, nv = at(u)
        h = prof(u, W_)
        top.append((p[0] + nv[0] * h, p[1] + nv[1] * h))
        bot.append((p[0] - nv[0] * h, p[1] - nv[1] * h))
    pts = top + bot[::-1]
    if notch:
        p, nv = at(u0 + notch)
        pts.append(p)
    return blob(pts)


def lattice(g, cx, cy, rx, ry, rot, sp, color, w=3.2):
    """cross-hatch inside an ellipse (local frame rotated by rot)."""
    t = Tf(rot, cx, cy)
    for sgn in (1, -1):
        c = -rx - ry
        while c < rx + ry:
            # line: x*sgn... param in local: points (x, y) with y = sgn*(x - c)
            # intersect with ellipse (x/rx)^2+(y/ry)^2=1
            a = 1 / rx ** 2 + 1 / ry ** 2
            b = -2 * c / ry ** 2
            cc = c * c / ry ** 2 - 1
            disc = b * b - 4 * a * cc
            if disc > 0:
                x1 = (-b - math.sqrt(disc)) / (2 * a)
                x2 = (-b + math.sqrt(disc)) / (2 * a)
                if x2 - x1 > 10:
                    k = 0.0
                    p1 = (cx + x1 * 0.85 + 0, cy + sgn * (x1 - c) * 0.85)
                    p2 = (cx + x2 * 0.85, cy + sgn * (x2 - c) * 0.85)
                    q1, q2 = t(p1), t(p2)
                    g.stroke(line([q1, q2]), color, w)
            c += sp
    return g


def paddle(g, color, bx, by, ang, L, w, edge_col=None, side=1, sw=5):
    g.fill(leaf(bx, by, ang, L, w), color)
    if edge_col:
        g.stroke(edge(bx, by, ang, L, w, side), edge_col, sw)


def mask(g, c, cx=120, cy=102, sp=28, r=38, low=1.0, bumps=True):
    if bumps:
        for sd in (-1, 1):
            g.fill(tuft(cx + sd * 44, cy - 30, -90 + sd * 12, 24, 10), c)
            g.fill(tuft(cx + sd * 66, cy - 14, -90 + sd * 40, 22, 9), c)
    g.fill(ell(cx - sp, cy, r, r * 1.04), c)
    g.fill(ell(cx + sp, cy, r, r * 1.04), c)
    g.fill(ell(cx, cy + 6, sp + 10, r * 0.92), c)
    g.fill(ell(cx, cy + 26, 50 * low, 22), c)


def belly(g, light, chev, cx=120, top=140, bot=193, hw=64, ch_y=None):
    g.fill(bean(cx, top, bot, hw, pear=0.05, n=2.5), light)
    chevrons(g, chev, cx, ch_y if ch_y else (top + bot) / 2 - 6, 0.95)


def muzzle_nose(g, mz, cx, cy, nose_rx=10, nose_ry=7.5, mrx=25, mry=18, nose=PUPIL):
    if mz:
        g.fill(ell(cx, cy + 6, mrx, mry), mz)
    shine_nose(g, cx, cy, nose_rx, nose_ry, nose)



EW, EH, ESP = 50, 60, 27


def new(deg, dx=0, sc=0.94):
    return Doc(Tf(deg, 120, 205, sc=sc, dx=dx))


def wave(g, color, edge, bx=52, by=154, ang=-130, L=58, w=36):
    paddle(g, color, bx, by, ang, L, w, edge, side=1)


def rest(g, color, bx=186, by=152, ang=66, L=54, w=34):
    paddle(g, color, bx, by, ang, L, w)


# =========================================================================================
# PIKS - side view facing right
# =========================================================================================
def piks():
    BR, BRD = '#A56644', '#8E5536'
    CR, MZ, FT = '#FFCBA3', '#F5B585', '#E99B5F'
    d = Doc(Tf(-1.5, 120, 205, sc=0.9, dx=12, dy=-2))
    cxb, cyb, rx, ry = 108, 140, 76, 56

    def on(phi, k=0.9):
        a = math.radians(phi)
        return (cxb + rx * k * math.cos(a), cyb + ry * k * math.sin(a))

    def norm(phi):
        a = math.radians(phi)
        return math.degrees(math.atan2(math.sin(a) / ry, math.cos(a) / rx))

    gb = d.g('spikes spikes-back')
    for phi, L, w in ((-84, 56, 22), (-110, 58, 22), (-136, 58, 22), (-164, 54, 21), (-194, 48, 20), (-224, 40, 19)):
        x, y = on(phi, 0.86)
        gb.fill(tuft(x, y, norm(phi) - 36, L, w, bend=-0.05), BRD)
    gr = d.g('arm-r')
    paddle(gr, FT, 168, 186, 15, 40, 26)
    gf = d.g('feet')
    gf.fill(rrect(86, 211, 30, 15, 7.5, rot=-5), FT)
    gf.fill(rrect(150, 212, 30, 15, 7.5, rot=5), FT)
    b = d.g('body')
    b.fill(bean(cxb, 80, 196, rx, pear=0.0, n=2.7), BR)
    gs = d.g('spikes spikes-front')
    for phi, L, w in ((-64, 44, 21), (-90, 48, 22), (-116, 48, 22), (-142, 48, 22), (-170, 44, 21), (-200, 38, 20)):
        x, y = on(phi, 0.88)
        gs.fill(tuft(x, y, norm(phi) - 28, L, w, bend=-0.06), BR)
    for phi in (-100, -134, -168):
        x, y = on(phi, 0.58)
        a = math.radians(norm(phi) - 28 + 180)
        gs.stroke(blob([(x, y), (x + 9 * math.cos(a + 0.5), y + 9 * math.sin(a + 0.5)),
                        (x + 17 * math.cos(a), y + 17 * math.sin(a))], closed=False), BRD, 5)
    h = d.g('head')
    face = [(136, 88), (162, 80), (188, 88), (206, 104), (224, 124), (237, 141), (226, 154), (204, 161),
            (190, 176), (168, 190), (134, 194), (106, 186), (96, 164), (100, 128), (114, 98)]
    h.fill(blob(face, k=1), CR)
    h.fill(ell(212, 143, 24, 15, rot=-18), MZ)
    shine_nose(h, 229, 136, 9, 7.5)
    smile(h, FT, 210, 154, wd=9, dp=4, w=4.4)
    h.fill(ell(122, 96, 16, 16), MZ)
    h.fill(ell(122, 97, 8.5, 8.5), FT)
    chevrons(h, FT, 130, 170, 0.9)
    ge = d.g('eyes'); gp = d.g('pupils')
    ge.fill(rrect(197, 118, 12, 34, 6), W)
    gp.fill(rrect(201, 119, 7, 19, 3.5), PUPIL)
    cx, cy, w, hh = 158, 120, 42, 52
    ge.fill(rrect(cx, cy, w, hh, 20), W)
    px, py = cx + 8, cy - 3
    gp.fill(rrect(px, py, 24, 33, 11.5), PUPIL)
    gp.fill(ell(px - 2.5, py - 8, 4.6, 4.6), W)
    ga = d.g('arm-l')
    paddle(ga, MZ, 142, 178, -30, 44, 30, FT, side=1)
    save('piks', d)


# =========================================================================================
def flitz():
    B, BD, BDD = '#1CB0F6', '#1899D6', '#1453A3'
    Y, YD = '#FFC800', '#EDA400'
    CH = '#DDF4FF'
    d = new(-4)
    t = d.g('tail')
    t.fill(leaf(146, 188, 22, 60, 28), BDD)
    rest(d.g('arm-r'), BD, 184, 138, 56, 62, 40)
    feet(d.g('feet'), '#FF9600', dx=28)
    b = d.g('body')
    b.fill(bean(120, 56, 196, 78, pear=0.04, n=2.3), B)
    b.fill(lower_cap(bean_pts(120, 56, 196, 78, pear=0.04, n=2.3), 148, sag=14, cx=120, hw=78), Y)
    chevrons(b, YD, 120, 170, 0.95)
    h = d.g('head')
    h.fill(tuft(104, 66, -104, 40, 13, bend=0.14), BD)
    h.fill(tuft(128, 64, -78, 34, 12, bend=-0.14), BD)
    h.fill(bean(120, 52, 120, 74, pear=0.0, n=2.3), BD)
    mask(h, CH, cy=106, sp=28, r=37, bumps=False)
    h.stroke(blob([(62, 134), (88, 153), (120, 160), (152, 153), (178, 134)], closed=False), BDD, 6)
    ge = d.g('eyes'); gp = d.g('pupils')
    eyes(ge, gp, 120, 100, ESP, EW, EH, look=(0.8, -0.1), lids=((5, 4), (5, -4)))
    mo = d.g('mo')
    mo.fill(blob([(108, 122), (120, 119), (132, 122), (126, 130), (120, 137), (114, 130)], k=0.8), PUPIL)
    mo.fill(ell(118, 123, 3.5, 2.2), '#8A8A8A')
    wave(d.g('arm-l'), BD, BDD)
    save('flitz', d)


# =========================================================================================
def baer():
    B, BD, M, MZ, CH = '#B26C3C', '#8F4F27', '#F0BE86', '#FFE3BD', '#DBA264'
    d = new(3, dx=8)
    rest(d.g('arm-r'), BD)
    feet(d.g('feet'), BD, dx=30)
    b = d.g('body')
    b.fill(bean(120, 62, 196, 80, pear=0.10, n=2.6), B)
    belly(b, M, CH, top=152, bot=193, hw=60, ch_y=166)
    h = d.g('head')
    for sd in (-1, 1):
        h.fill(ell(120 + sd * 70, 82, 22, 22), B)
        h.fill(ell(120 + sd * 70, 84, 12, 12), M)
    mask(h, M, cy=112, sp=28, r=37, bumps=False)
    ge = d.g('eyes'); gp = d.g('pupils')
    eyes(ge, gp, 120, 110, ESP, EW, EH - 2, look=(-0.7, 0.0), lids=((5, 4), (5, -4)))
    mo = d.g('mo')
    mo.fill(ell(120, 144, 26, 17), MZ)
    shine_nose(mo, 120, 137, 11, 8)
    smile(mo, '#8F4F27', 120, 150, wd=10, dp=5)
    hat = d.g('prop-cap')
    hat.fill(bean(120, 20, 74, 58, pear=0.0, n=2.4), '#2B70C9')
    hat.fill(rrect(120, 68, 124, 16, 8), '#1453A3')
    hat.fill(rrect(120, 42, 22, 17, 5), '#FFC800')
    hat.fill(rrect(120, 42, 10, 9, 3), '#FFE15A')
    wave(d.g('arm-l'), B, BD, bx=52, by=158, ang=-128, L=56)
    pr = d.g('prop')
    pr.fill(rrect(28, 104, 38, 27, 5, rot=-16), W)
    pr.stroke(blob([(11, 98), (28, 110), (45, 100)], closed=False, k=0.5), '#FF4B4B', 4.5)
    pr.fill(rrect(40, 116, 8, 8, 2, rot=-16), '#FF4B4B')
    save('baer', d)


# =========================================================================================
def fuchs():
    O, OD, M, WH, TIP = '#FF9600', '#E07A00', '#FFB84A', '#FFF3DE', '#B35400'
    d = new(-3)
    t = d.g('tail')
    def ax(u):
        a, b, c_ = (148, 188), (224, 172), (204, 44)
        return ((1 - u) ** 2 * a[0] + 2 * u * (1 - u) * b[0] + u * u * c_[0],
                (1 - u) ** 2 * a[1] + 2 * u * (1 - u) * b[1] + u * u * c_[1])
    t.fill(tail_shape(ax, 62, hw_fur, n=12), O)
    t.fill(tail_shape(ax, 62, hw_fur, u0=0.68, notch=0.09), WH)
    rest(d.g('arm-r'), OD)
    feet(d.g('feet'), TIP, dx=30)
    b = d.g('body')
    b.fill(bean(120, 58, 196, 78, pear=0.10, n=2.6), O)
    belly(b, WH, '#FFDDA6', top=148, bot=193, hw=56, ch_y=163)
    h = d.g('head')
    for sd in (-1, 1):
        bx = 120 + sd * 50
        ang = -90 + sd * 22
        h.fill(tuft(bx, 78, ang, 58, 27), O)
        f = local(bx, 78, ang)
        x, y = f(0.56 * 58, 0)
        h.fill(tuft(x, y, ang, 28, 18), TIP)
        x, y = f(0.06 * 58, 0)
        h.fill(tuft(x, y, ang, 36, 15), WH)
    mask(h, M, cy=108, sp=28, r=37, bumps=False)
    for sd in (-1, 1):
        h.fill(tuft(120 + sd * 56, 140, 90 + sd * 64, 28, 12), WH)
        h.fill(tuft(120 + sd * 50, 148, 90 + sd * 38, 26, 11), WH)
    h.fill(ell(120, 144, 34, 19), WH)
    ge = d.g('eyes'); gp = d.g('pupils')
    eyes(ge, gp, 120, 106, ESP, EW, EH, look=(0.7, -0.15), lids=((5, 4), (5, -4)))
    gl = d.g('prop-glasses')
    for sd in (-1, 1):
        gl.stroke(ell(120 + sd * ESP, 106, 29, 34), '#6B3A12', 4)
    gl.stroke(line([(118, 100), (122, 100)]), '#6B3A12', 4)
    mo = d.g('mo')
    shine_nose(mo, 120, 133, 9.5, 7.5)
    smile(mo, '#C7792A', 120, 145, wd=9, dp=5)
    wave(d.g('arm-l'), O, OD)
    save('fuchs', d)


# =========================================================================================
def nuss():
    R, RD, M, CRM = '#CD7900', '#A55F00', '#F2B25C', '#FFE0B0'
    d = new(4)
    t = d.g('tail')
    def ax(u):
        a, b, c = (150, 188), (240, 132), (170, 24)
        return ((1 - u) ** 2 * a[0] + 2 * u * (1 - u) * b[0] + u * u * c[0],
                (1 - u) ** 2 * a[1] + 2 * u * (1 - u) * b[1] + u * u * c[1])
    t.fill(tail_shape(ax, 74, hw_fur, n=14), R)
    t.fill(tail_shape(ax, 36, hw_fur, u0=0.2, u1=0.92, n=10), '#DE8A00')
    t.stroke(blob([(204, 120), (210, 84), (194, 52), (170, 44)], closed=False), RD, 6)
    rest(d.g('arm-r'), RD)
    feet(d.g('feet'), '#8E4B00', dx=30)
    b = d.g('body')
    b.fill(bean(120, 58, 196, 78, pear=0.10, n=2.6), R)
    belly(b, CRM, '#EFC48C', top=150, bot=193, hw=56, ch_y=165)
    h = d.g('head')
    for sd in (-1, 1):
        bx = 120 + sd * 50
        ang = -90 + sd * 14
        h.fill(tuft(bx, 78, ang, 50, 23), R)
        f = local(bx, 78, ang)
        x, y = f(0.5 * 50, 0)
        h.fill(tuft(x, y, ang, 30, 12), RD)
        x, y = f(0.92 * 50, 0)
        h.fill(tuft(x, y, ang + sd * 10, 22, 7), RD)
    mask(h, M, cy=108, sp=28, r=37, bumps=False)
    ge = d.g('eyes'); gp = d.g('pupils')
    eyes(ge, gp, 120, 106, ESP, EW, EH, look=(-0.7, -0.2), lids=((5, 4), (5, -4)))
    mo = d.g('mo')
    mo.fill(ell(120, 138, 24, 16), CRM)
    shine_nose(mo, 120, 131, 9.5, 7.5, '#5A3A1A')
    mo.fill(rrect(114.5, 148, 9, 11, 3), W); mo.fill(rrect(125.5, 148, 9, 11, 3), W)
    smile(mo, RD, 120, 145, wd=11, dp=4)
    wave(d.g('arm-l'), R, RD, ang=-126)
    pr = d.g('prop')
    pr.fill(ell(26, 104, 16, 19, rot=-14), '#E5A259')
    pr.fill(blob([(12, 96), (26, 86), (40, 93), (38, 102), (26, 98), (14, 104)], k=1), '#A56644')
    save('nuss', d)


# =========================================================================================
def bruno():
    B, BD, M, MZ = '#9C633C', '#7A4A2B', '#E2A869', '#F5D3A3'
    d = new(-3)
    t = d.g('tail')
    t.fill(ell(184, 174, 38, 24, rot=-24), '#5E3A21')
    lattice(t, 184, 174, 38, 24, -24, 11, '#8A5A39', 3)
    rest(d.g('arm-r'), BD)
    feet(d.g('feet'), BD, dx=30)
    b = d.g('body')
    b.fill(bean(120, 62, 196, 80, pear=0.10, n=2.6), B)
    belly(b, M, '#C98A4C', top=152, bot=193, hw=58, ch_y=166)
    h = d.g('head')
    for sd in (-1, 1):
        h.fill(ell(120 + sd * 68, 84, 18, 18), B)
        h.fill(ell(120 + sd * 68, 86, 9, 9), BD)
    mask(h, M, cy=112, sp=28, r=37, bumps=False)
    ge = d.g('eyes'); gp = d.g('pupils')
    eyes(ge, gp, 120, 110, ESP, EW, EH - 2, look=(0.7, -0.1), lids=((5, 4), (5, -4)))
    mo = d.g('mo')
    mo.fill(ell(120, 144, 28, 19), MZ)
    shine_nose(mo, 120, 135, 11, 8)
    mo.fill(rrect(113, 161, 15, 20, 4.5), W)
    mo.fill(rrect(127, 161, 15, 20, 4.5), W)
    mo.stroke(blob([(103, 149), (120, 156), (137, 149)], closed=False), '#7A4A2B', 4.5)
    mo.stroke(line([(120, 156), (120, 168)]), '#C98A4C', 3)
    hat = d.g('prop-helmet')
    hat.fill(bean(120, 22, 76, 60, pear=0.0, n=2.3), '#FFC800')
    hat.fill(rrect(120, 68, 128, 14, 7), '#E5A800')
    hat.fill(rrect(120, 36, 16, 26, 7), '#FFDE55')
    wave(d.g('arm-l'), B, BD, ang=-134)
    save('bruno', d)


# =========================================================================================
def otti():
    B, BD, M, MZ = '#A06A4A', '#7E4E33', '#F0C9A0', '#FFE5C8'
    d = new(4)
    t = d.g('tail')
    ax = lambda u: (152 + 62 * u, 188 - 14 * u - 56 * u * u)
    t.fill(tail_shape(ax, 40, hw_taper, n=10), BD)
    rest(d.g('arm-r'), BD)
    feet(d.g('feet'), BD, dx=30)
    b = d.g('body')
    b.fill(bean(120, 58, 196, 80, pear=0.10, n=2.5), B)
    belly(b, M, '#DDAA7B', top=150, bot=193, hw=58, ch_y=170)
    h = d.g('head')
    for sd in (-1, 1):
        h.fill(ell(120 + sd * 76, 102, 14, 15), B)
        h.fill(ell(120 + sd * 76, 103, 7, 8), M)
    mask(h, M, cy=108, sp=28, r=37, bumps=False)
    ge = d.g('eyes'); gp = d.g('pupils')
    eyes(ge, gp, 120, 104, ESP, EW, EH, look=(-0.7, -0.1), lids=((5, 4), (5, -4)))
    mo = d.g('mo')
    mo.fill(ell(120, 142, 27, 18), MZ)
    shine_nose(mo, 120, 134, 11, 8)
    smile(mo, BD, 120, 147, wd=10, dp=6)
    for sd in (-1, 1):
        for (dx, dy) in ((0, 0), (8, 6), (0, 11)):
            mo.fill(ell(120 + sd * (40 + dx), 136 + dy, 2.6, 2.6), BD)
    sc = d.g('prop-scarf')
    sc.stroke(blob([(64, 150), (92, 166), (120, 171), (148, 166), (176, 150)], closed=False), '#FF4B4B', 17)
    sc.fill(rrect(150, 178, 18, 36, 9, rot=-8), '#FF4B4B')
    sc.stroke(line([(144, 167), (156, 171)]), '#D63A3A', 4)
    sc.stroke(line([(145, 184), (159, 188)]), '#D63A3A', 4)
    wave(d.g('arm-l'), B, BD, ang=-130)
    save('otti', d)


# =========================================================================================
def rocco():
    B, BD, M, MZ, DK = '#8EA2C4', '#6A7FA6', '#D9E2F0', '#F1F5FB', '#3F4C6B'
    d = new(-4)
    t = d.g('tail')
    ax = lambda u: (150 + 48 * u ** 0.85, 186 - 16 * u - 90 * u * u)
    t.fill(tail_shape(ax, 54, hw_fur, n=11), B)
    for a, b_ in ((0.22, 0.4), (0.55, 0.72), (0.84, 1.0)):
        t.fill(tail_shape(ax, 54, hw_fur, u0=a, u1=b_, n=3), DK)
    rest(d.g('arm-r'), BD)
    feet(d.g('feet'), DK, dx=30)
    b = d.g('body')
    b.fill(bean(120, 58, 196, 78, pear=0.10, n=2.6), B)
    belly(b, M, '#B7C5DD', top=150, bot=193, hw=58, ch_y=166)
    h = d.g('head')
    for sd in (-1, 1):
        bx = 120 + sd * 54
        ang = -90 + sd * 28
        h.fill(tuft(bx, 80, ang, 48, 25), B)
        f = local(bx, 80, ang)
        x, y = f(8, 0)
        h.fill(tuft(x, y, ang, 34, 14), DK)
    mask(h, M, cy=108, sp=28, r=37, bumps=False)
    h.fill(blob([(54, 102), (72, 86), (120, 96), (168, 86), (186, 102), (180, 132), (150, 136), (120, 128),
                 (90, 136), (60, 132)], k=1), DK)
    h.fill(ell(120, 138, 34, 21), MZ)
    ge = d.g('eyes'); gp = d.g('pupils')
    eyes(ge, gp, 120, 106, ESP, EW, EH, look=(0.7, -0.05), lids=((5, 4), (5, -4)))
    mo = d.g('mo')
    shine_nose(mo, 120, 133, 10.5, 8)
    smile(mo, BD, 120, 146, wd=10, dp=5)
    hp = d.g('prop-headphones')
    hp.stroke(blob([(56, 104), (60, 62), (120, 40), (180, 62), (184, 104)], closed=False), '#CE82FF', 11)
    for sd in (-1, 1):
        hp.fill(rrect(120 + sd * 70, 106, 20, 38, 9), '#9069CD')
        hp.fill(rrect(120 + sd * 72, 106, 10, 26, 5), '#CE82FF')
    wave(d.g('arm-l'), B, BD, ang=-132)
    save('rocco', d)


# =========================================================================================
def tilda():
    SH, SHL, RIM = '#1F9E8E', '#4FD0B8', '#8CEBD6'
    G_, GD, M = '#92E352', '#58A700', '#CDF7A4'
    d = new(3)
    sh = d.g('tail')
    sh.fill(bean(120, 20, 198, 102, pear=0.0, n=2.4), RIM)
    sh.fill(bean(120, 20, 188, 97, pear=0.0, n=2.4), SH)

    def hexa(cx, cy, r, rot=0):
        pts = [(cx + r * math.cos(math.radians(60 * i + rot)), cy + r * math.sin(math.radians(60 * i + rot))) for i in range(6)]
        return blob(pts, k=0.45)
    sh.fill(hexa(120, 42, 19, 0), SHL)
    sh.fill(hexa(50, 72, 17, 0), SHL)
    sh.fill(hexa(190, 72, 17, 0), SHL)
    sh.fill(hexa(34, 124, 14, 0), SHL)
    sh.fill(hexa(206, 124, 14, 0), SHL)
    rest(d.g('arm-r'), GD)
    feet(d.g('feet'), GD, dx=30)
    b = d.g('body')
    b.fill(bean(120, 62, 196, 70, pear=0.08, n=2.6), G_)
    b.fill(bean(120, 148, 193, 54, pear=0.0, n=2.4), '#FFF1C9')
    b.stroke(line([(98, 162), (142, 162)]), '#F0D58F', 5)
    b.stroke(line([(102, 176), (138, 176)]), '#F0D58F', 5)
    h = d.g('head')
    mask(h, M, cy=108, sp=26, r=35, low=0.9, bumps=False)
    ge = d.g('eyes'); gp = d.g('pupils')
    eyes(ge, gp, 120, 106, 26, 46, 54, look=(0.5, -0.1), lids=((5, 4), (5, -4)))
    gl = d.g('prop-glasses')
    for sd in (-1, 1):
        gl.stroke(ell(120 + sd * 26, 106, 27, 31), '#2F6B1E', 4)
    gl.stroke(line([(118, 102), (122, 102)]), '#2F6B1E', 4)
    mo = d.g('mo')
    shine_nose(mo, 120, 134, 6, 4.5, '#3E8A1E')
    smile(mo, '#3E8A1E', 120, 144, wd=11, dp=6)
    wave(d.g('arm-l'), G_, GD, bx=60, by=154, ang=-128)
    save('tilda', d)


# =========================================================================================
def hoppel():
    B, BD, M, MZ, PK = '#E8C79D', '#CFA574', '#FFF3E2', '#FBE6CC', '#FFB2B2'
    d = new(4)
    t = d.g('tail')
    t.fill(ell(178, 184, 22, 20), '#FFFFFF')
    rest(d.g('arm-r'), BD)
    feet(d.g('feet'), BD, dx=30, w=30)
    b = d.g('body')
    b.fill(bean(120, 70, 196, 76, pear=0.10, n=2.6), B)
    belly(b, M, '#EAD7BC', top=152, bot=193, hw=58, ch_y=168)
    h = d.g('head')
    for sd, ang in ((-1, -99), (1, -80)):
        bx = 120 + sd * 28
        f = local(bx, 100, ang)
        cx_, cy_ = f(40, 0)
        h.fill(rrect(cx_, cy_, 98, 44, 22, rot=ang), B)
        cx_, cy_ = f(42, 0)
        h.fill(rrect(cx_, cy_, 72, 24, 12, rot=ang), PK)
    mask(h, M, cy=114, sp=28, r=37, bumps=False)
    ge = d.g('eyes'); gp = d.g('pupils')
    eyes(ge, gp, 120, 112, ESP, EW, EH - 2, look=(-0.7, -0.1), lids=((5, 4), (5, -4)))
    mo = d.g('mo')
    mo.fill(ell(120, 146, 26, 18), MZ)
    mo.fill(blob([(110, 133), (120, 130), (130, 133), (125, 142), (115, 142)], k=0.7), '#FF8FA3')
    mo.stroke(blob([(106, 151), (113, 156), (120, 149)], closed=False), BD, 4)
    mo.stroke(blob([(120, 149), (127, 156), (134, 151)], closed=False), BD, 4)
    mo.fill(rrect(114.5, 164, 12, 16, 4), W)
    mo.fill(rrect(125.5, 164, 12, 16, 4), W)
    mo.stroke(line([(120, 155), (120, 160)]), BD, 3)
    wave(d.g('arm-l'), B, BD, ang=-128)
    save('hoppel', d)


if __name__ == '__main__':
    import re
    for fn in (piks, flitz, baer, fuchs, nuss, bruno, otti, rocco, tilda, hoppel):
        fn()
    for n in 'piks flitz baer fuchs nuss bruno otti rocco tilda hoppel'.split():
        t = open(os.path.join(OUT, n + '.svg')).read()
        xs, ys = [], []
        for dd in re.findall(r' d="([^"]+)"', t):
            v = [float(x) for x in re.findall(r'-?\d+\.?\d*', dd)]
            xs += v[0::2]; ys += v[1::2]
        print(n, 'x %.0f..%.0f y %.0f..%.0f' % (min(xs), max(xs), min(ys), max(ys)))
