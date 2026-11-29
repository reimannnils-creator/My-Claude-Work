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

import os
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


EW, EH, ESP = 50, 60, 27

# =============================== MOOD ENGINE ================================================
import sys, json
W = '#FFFFFF'
MOODS = ['idle', 'blink', 'happy', 'cheer', 'sad', 'think', 'sleep', 'zap']


class G:
    def __init__(s, cls, tf=None, hidden=False):
        s.cls = cls; s.items = []; s.tf = tf; s.hidden = hidden

    def fill(s, shape, color):
        s.items.append(('f', shape, color, 0)); return s

    def stroke(s, shape, color, w=5):
        s.items.append(('s', shape, color, w)); return s

    def sub(s, cls, hidden=False, tf=None):
        g = G(cls, tf, hidden); s.items.append(('g', g, 0, 0)); return g


class Doc:
    def __init__(s, tf):
        s.tf = tf; s.groups = []

    def g(s, cls, tf=None, hidden=False):
        g = G(cls, tf, hidden); s.groups.append(g); return g

    def svg(s):
        out = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="240" height="240">']

        def rend(g, tf):
            tf = g.tf or tf
            out.append('<g class="%s"%s>' % (g.cls, ' opacity="0"' if g.hidden else ''))
            for kind, shape, color, w in g.items:
                if kind == 'g':
                    rend(shape, tf)
                elif kind == 'f':
                    out.append('<path d="%s" fill="%s"/>' % (shape.d(tf), color))
                else:
                    out.append('<path d="%s" fill="none" stroke="%s" stroke-width="%s" stroke-linecap="round" '
                               'stroke-linejoin="round"/>' % (shape.d(tf), color, w))
            out.append('</g>')
        for g in s.groups:
            rend(g, s.tf)
        out.append('</svg>')
        return '\n'.join(out)


class Mood:
    def __init__(s, name, eyes, mouth, near, far, fx, tilt, bristle=False):
        s.name, s.eyes, s.mouth, s.near, s.far, s.fx, s.tilt, s.bristle = name, eyes, mouth, near, far, fx, tilt, bristle


MD = {m.name: m for m in [
    Mood('idle', 'open', 'smile', 'wave', 'rest', None, 0),
    Mood('blink', 'blink', 'smile', 'wave', 'rest', None, 0),
    Mood('happy', 'happy', 'open', 'wave2', 'rest', None, 3),
    Mood('cheer', 'squeeze', 'cheer', 'up', 'up', 'spark', -3),
    Mood('sad', 'sad', 'frown', 'hang', 'hang', 'tear', 3),
    Mood('think', 'think', 'line', 'chin', 'rest', 'dots', 4),
    Mood('sleep', 'sleep', 'tiny', 'hang', 'hang', 'zzz', -4),
    Mood('zap', 'zap', 'o', 'spread', 'spread', 'bolts', 0, True)]}

LK = 0.5
NEAR = {'wave': (-130, 1), 'wave2': (-138, 1), 'up': (-112, 1), 'hang': (100, -1), 'chin': (-22, -1), 'spread': (-166, 1)}
FAR = {'rest': 66, 'up': -62, 'hang': 80, 'spread': -14}


class Ctx:
    def __init__(s, M, deg, dx=0, sc=0.94, neck=(120, 176), name='x'):
        s.M = M; s.neck = neck; s.name = name
        s.base = Tf(deg, 120, 205, sc, dx, -4)
        rot = Tf(M.tilt, neck[0], neck[1])
        s.htf = lambda p: s.base(rot(p))
        s.doc = Doc(s.base); s.rig = {}
        s.tip = None

    def bt(s, p):
        q = s.base(p); return [round(q[0], 1), round(q[1], 1)]

    def far_arm(s, g, color, bx=186, by=152, L=54, w=34):
        ang = FAR[s.M.far]
        if s.M.far == 'spread': L = L * 0.75
        paddle(g, color, bx, by, ang, L, w)

    def near_arm(s, g, color, edge, bx=52, by=154, L=58, w=36):
        ang, side = NEAR[s.M.near]
        if s.M.near == 'chin':
            by += 14; L *= 1.08
        if s.M.near == 'spread': L *= 0.68
        paddle(g, color, bx, by, ang, L, w, edge, side=side)
        s.tip = local(bx, by, ang)(L, 0); s.tdir = ang
        return s.tip

    def fx(s, color_tear_pos=None):
        M = s.M
        if not M.fx:
            s.doc.g('fx', tf=s.htf); return
        g = s.doc.g('fx', tf=s.htf)
        if M.fx == 'spark':
            for (x, y, r) in ((30, 58, 12), (210, 52, 14), (190, 16, 9)):
                g.fill(star(x, y, r), '#FFC800')
        elif M.fx == 'tear':
            x, y = color_tear_pos
            g.fill(blob([(x, y - 10), (x + 6.5, y + 1), (x, y + 8), (x - 6.5, y + 1)], k=1.0), '#84D8FF')
        elif M.fx == 'dots':
            for (x, y, r) in ((168, 60, 3.5), (182, 44, 5.5), (200, 24, 8)):
                g.fill(ell(x, y, r, r), '#AFAFAF')
        elif M.fx == 'zzz':
            for (x, y, w_) in ((172, 62, 20), (198, 34, 13)):
                g.stroke(line([(x, y), (x + w_, y), (x, y + w_), (x + w_, y + w_)]), '#AFAFAF', 5)
        elif M.fx == 'bolts':
            for (x, y, s_) in ((24, 66, 1.0), (206, 80, 1.0), (190, 22, 0.8)):
                g.fill(bolt(x, y, s_), '#3CFEFE')


def star(cx, cy, r):
    pts = []
    for i in range(8):
        a = math.radians(i * 45 - 90)
        rr = r if i % 2 == 0 else r * 0.3
        pts.append((cx + rr * math.cos(a), cy + rr * math.sin(a)))
    return blob(pts, k=0.3)


def bolt(x, y, s):
    p = [(10, 0), (22, 0), (15, 13), (26, 13), (6, 40), (11, 21), (1, 21)]
    return poly([(x + a * s, y + b * s) for a, b in p])


def densify(pts, step=2.0):
    out = []
    n = len(pts)
    for i in range(n):
        a, b = pts[i], pts[(i + 1) % n]
        d = math.hypot(b[0] - a[0], b[1] - a[1])
        k = max(1, int(d / step))
        for j in range(k):
            t = j / k
            out.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
    return out


def eye_open(ge, gp, cx, cy, w, h, side, look, lid=None, ps=1.0, cheek=False):
    r = w * 0.46
    pts = densify(rr_pts(cx, cy, w, h, r, 12))
    pw, ph = w * 0.56 * ps, h * 0.64 * ps
    px = cx - side * w * 0.05 + look[0] * w * 0.17
    py = cy - h * 0.06 + look[1] * h * 0.14
    ppts = densify(rr_pts(px, py, pw, ph, pw * 0.48, 10))
    sr = w * 0.105 * (0.85 if ps < 1 else 1)
    sx, sy = px - pw * 0.16, py - ph * 0.22
    if lid:
        off, sl = lid
        t = math.tan(math.radians(sl))
        y0 = cy - h / 2 + off - t * cx
        pts = clip_below(pts, y0, t)
        ppts = clip_below(ppts, y0 + 1.5, t)
        if sy - sr < y0 + t * sx + 2:
            sy = y0 + t * sx + sr + 3
    if cheek:
        yb = lambda x: cy + h / 2 - 0.52 * h * max(0.0, 1 - ((x - cx) / (w / 2)) ** 2)
        pts = [(x, min(y, yb(x))) for x, y in pts]
        ppts = [(x, min(y, yb(x) - 1)) for x, y in ppts]
        sy = min(sy, yb(sx) - sr - 3)
    ge.fill(poly(pts), '#FFFFFF')
    gp.fill(poly(ppts), PUPIL)
    gp.fill(ell(sx, sy, sr, sr), '#FFFFFF')


def arc_eye(g, x, y, kind, col, w=5, s=1.0):
    if kind == 'down':
        pts = [(x - 14 * s, y - 2), (x, y + 4.5), (x + 14 * s, y - 2)]
    elif kind == 'deep':
        pts = [(x - 14 * s, y - 3), (x, y + 6), (x + 14 * s, y - 3)]
    else:
        pts = [(x - 13 * s, y + 5), (x, y - 6), (x + 13 * s, y + 5)]
        w = max(w, 6)
    g.stroke(blob(pts, closed=False), col, w)


def eyes_block(c, head, cx, cy, sp, w, h, arc=PUPIL, brow='#555555', pos=None):
    M = c.M; k = M.eyes
    ge = head.sub('eyes')
    isopen = k in ('open', 'sad', 'think', 'zap', 'happy')
    gp = head.sub('pupils') if isopen else None
    gc = head.sub('eyes-closed', hidden=True) if k in ('open', 'sad', 'think', 'zap') else None
    gb = head.sub('brows')
    for sd in (-1, 1):
        x = cx + sd * sp
        if k == 'open':
            eye_open(ge, gp, x, cy, w, h, sd, (LK, -0.1), (5, -sd * 4))
        elif k == 'happy':
            eye_open(ge, gp, x, cy, w, h, sd, (LK * 0.6, -0.3), None, cheek=True)
        elif k == 'sad':
            eye_open(ge, gp, x, cy, w, h, sd, (0.15, 1.0), (11, sd * 16))
        elif k == 'think':
            eye_open(ge, gp, x, cy, w, h, sd, (0.95, -1.0))
        elif k == 'zap':
            eye_open(ge, gp, x + sd * 2, cy - 2, w * 1.1, h * 1.08, sd, (0, 0), None, ps=0.5)
        elif k == 'blink':
            arc_eye(ge, x, cy, 'down', arc)
        elif k == 'squeeze':
            arc_eye(ge, x, cy, 'up', arc)
        elif k == 'sleep':
            arc_eye(ge, x, cy, 'deep', arc)
        if gc is not None:
            arc_eye(gc, x, cy, 'down', arc)
    if k == 'think':
        top = cy - h / 2
        xr, xl = cx + sp, cx - sp
        gb.stroke(blob([(xr - 13, top - 3), (xr, top - 11), (xr + 13, top - 6)], closed=False), brow, 5)
        gb.stroke(blob([(xl - 12, top - 1), (xl, top - 3), (xl + 12, top - 1)], closed=False), brow, 5)
    return ge


def open_mouth(g, cx, cy, w, h, teeth=None):
    g.fill(blob([(cx - w, cy), (cx, cy + 2), (cx + w, cy), (cx + w * 0.82, cy + h * 0.72), (cx, cy + h),
                 (cx - w * 0.82, cy + h * 0.72)], k=0.9), '#B03A3A')
    g.fill(ell(cx, cy + h - 6, w * 0.52, 5), '#F15A5A')
    if teeth:
        for (dx, tw, th) in teeth:
            g.fill(rrect(cx + dx, cy + th / 2 + 1, tw, th, 3), W)


def mouth_block(c, head, cx, cy, line, ms=1.0, idle_fn=None, teeth_open=None, teeth_idle=None, sx=0):
    M = c.M
    mo = head.sub('mo'); mt = head.sub('mo-talk', hidden=True)
    k = M.mouth
    if k == 'smile':
        if teeth_idle:
            for (x, y, w, h, r) in teeth_idle: mo.fill(rrect(x, y, w, h, r), W)
        if idle_fn: idle_fn(mo)
        else: smile(mo, line, cx, cy, wd=10 * ms, dp=5 * ms)
    elif k == 'open':
        open_mouth(mo, cx, cy - 2, 12 * ms, 13 * ms, teeth_open)
    elif k == 'cheer':
        open_mouth(mo, cx, cy - 3, 15 * ms, 19 * ms, teeth_open)
    elif k == 'frown':
        mo.stroke(blob([(cx - 9 * ms, cy + 6), (cx, cy), (cx + 9 * ms, cy + 6)], closed=False), line, 4.5)
    elif k == 'line':
        mo.stroke(line_(cx - 4 * ms + sx, cy + 2, cx + 10 * ms + sx, cy - 1), line, 4.5)
    elif k == 'tiny':
        mo.stroke(blob([(cx - 6 * ms, cy + 1), (cx, cy + 4), (cx + 6 * ms, cy + 1)], closed=False), line, 4)
    elif k == 'o':
        mo.fill(ell(cx, cy + 5, 6.5 * ms, 8 * ms), '#B03A3A')
    open_mouth(mt, cx, cy - 2, 9 * ms, 11 * ms, None)
    return mo


def line_(x1, y1, x2, y2):
    return line([(x1, y1), (x2, y2)])


def bristle(g, color):
    for (x, y, a) in ((46, 104, -160), (40, 128, -170), (44, 152, 175), (194, 104, -20), (200, 128, -10), (196, 152, 5)):
        g.fill(tuft(x, y, a, 17, 6), color)


# =============================== CHARACTERS =================================================
def finish_common(c, head_ey, ear_l=None, ear_r=None, tail=None, pivots=None):
    pass


def std_rig(c, ey, ear_l=None, ear_r=None, tail=None, sh_l=(52, 154), sh_r=(186, 152)):
    r = c.rig
    r['body'] = c.bt((120, 196)); r['head'] = c.bt(c.neck)
    r['arm-l'] = c.bt(sh_l); r['arm-r'] = c.bt(sh_r)
    r['feet'] = c.bt((120, 212)); r['pupils'] = c.bt((120, ey)); r['fx'] = c.bt((176, 60))
    if ear_l: r['ear-l'] = c.bt(ear_l)
    if ear_r: r['ear-r'] = c.bt(ear_r)
    if tail: r['tail'] = c.bt(tail)


def baer(M):
    B, BD, MC, MZ, CH = '#B26C3C', '#8F4F27', '#F0BE86', '#FFE3BD', '#DBA264'
    c = Ctx(M, 3, dx=8); d = c.doc
    c.far_arm(d.g('arm-r'), BD)
    feet(d.g('feet'), BD, dx=30)
    b = d.g('body')
    b.fill(bean(120, 62, 196, 80, pear=0.10, n=2.6), B)
    belly(b, MC, CH, top=152, bot=193, hw=60, ch_y=166)
    if M.bristle: bristle(b, B)
    h = d.g('head', tf=c.htf)
    s = 1.12 if M.bristle else 1
    for sd, nm in ((-1, 'ear-l'), (1, 'ear-r')):
        e = h.sub(nm)
        e.fill(ell(120 + sd * 70, 82, 22 * s, 22 * s), B)
        e.fill(ell(120 + sd * 70, 84, 12, 12), MC)
    f = h.sub('face')
    mask(f, MC, cy=112, sp=28, r=37, bumps=False)
    f.fill(ell(120, 144, 26, 17), MZ)
    shine_nose(f, 120, 137, 11, 8)
    eyes_block(c, h, 120, 110, ESP, EW, EH - 2, brow=BD)
    mouth_block(c, h, 120, 150, BD)
    cap = h.sub('cap')
    cap.fill(bean(120, 20, 74, 58, pear=0.0, n=2.4), '#2B70C9')
    cap.fill(rrect(120, 68, 124, 16, 8), '#1453A3')
    cap.fill(rrect(120, 42, 22, 17, 5), '#FFC800')
    cap.fill(rrect(120, 42, 10, 9, 3), '#FFE15A')
    c.near_arm(d.g('arm-l'), B, BD, bx=52, by=158, L=56)
    pp = d.g('paper')
    tx, ty = c.tip
    a = math.radians(c.tdir)
    px, py = tx + 7 * math.cos(a), ty + 7 * math.sin(a)
    pp.fill(rrect(px + 2, py + 3, 38, 27, 5, rot=-16), '#B9CCE0')
    pp.fill(rrect(px, py, 38, 27, 5, rot=-16), W)
    pp.stroke(blob([(px - 17, py - 6), (px, py + 6), (px + 17, py - 4)], closed=False, k=0.5), '#FF4B4B', 4.5)
    pp.fill(rrect(px + 12, py + 12, 8, 8, 2, rot=-16), '#FF4B4B')
    c.fx((120 - ESP - 10, 110 + EH / 2 - 4))
    std_rig(c, 110, (50, 82), (190, 82), None, sh_l=(52, 158))
    c.rig['paper'] = c.bt(c.tip)
    return c


def fuchs(M):
    O, OD, MC, WH, TIP = '#FF9600', '#E07A00', '#FFB84A', '#FFF3DE', '#B35400'
    c = Ctx(M, -3); d = c.doc
    t = d.g('tail')

    def ax(u):
        a, b, c_ = (148, 188), (224, 172), (204, 44)
        return ((1 - u) ** 2 * a[0] + 2 * u * (1 - u) * b[0] + u * u * c_[0],
                (1 - u) ** 2 * a[1] + 2 * u * (1 - u) * b[1] + u * u * c_[1])
    t.fill(tail_shape(ax, 62, hw_fur, n=12), O)
    t.fill(tail_shape(ax, 62, hw_fur, u0=0.68, notch=0.09), WH)
    c.far_arm(d.g('arm-r'), OD)
    feet(d.g('feet'), TIP, dx=30)
    b = d.g('body')
    b.fill(bean(120, 58, 196, 78, pear=0.10, n=2.6), O)
    belly(b, WH, '#FFDDA6', top=148, bot=193, hw=56, ch_y=163)
    if M.bristle: bristle(b, O)
    h = d.g('head', tf=c.htf)
    s = 1.12 if M.bristle else 1
    for sd, nm in ((-1, 'ear-l'), (1, 'ear-r')):
        e = h.sub(nm)
        bx = 120 + sd * 50; ang = -90 + sd * 22
        e.fill(tuft(bx, 78, ang, 58 * s, 27), O)
        f_ = local(bx, 78, ang)
        x, y = f_(0.56 * 58 * s, 0); e.fill(tuft(x, y, ang, 28, 18), TIP)
        x, y = f_(0.06 * 58, 0); e.fill(tuft(x, y, ang, 36, 15), WH)
    f = h.sub('face')
    mask(f, MC, cy=108, sp=28, r=37, bumps=False)
    for sd in (-1, 1):
        f.fill(tuft(120 + sd * 56, 140, 90 + sd * 64, 28, 12), WH)
        f.fill(tuft(120 + sd * 50, 148, 90 + sd * 38, 26, 11), WH)
    f.fill(ell(120, 144, 34, 19), WH)
    shine_nose(f, 120, 133, 9.5, 7.5)
    eyes_block(c, h, 120, 106, ESP, EW, EH, brow='#8A4A10')
    mouth_block(c, h, 120, 145, '#C7792A', ms=0.9)
    gl = h.sub('glasses')
    for sd in (-1, 1):
        gl.stroke(ell(120 + sd * ESP, 106, 29, 34), '#6B3A12', 4)
    gl.stroke(line([(118, 100), (122, 100)]), '#6B3A12', 4)
    c.near_arm(d.g('arm-l'), O, OD)
    d.g('prop')
    c.fx((120 - ESP - 12, 106 + EH / 2 + 2))
    std_rig(c, 106, (70, 78), (170, 78), (150, 186))
    return c


def nuss(M):
    R, RD, MC, CRM = '#CD7900', '#A55F00', '#F2B25C', '#FFE0B0'
    c = Ctx(M, 4); d = c.doc
    t = d.g('tail')

    def ax(u):
        a, b, c_ = (150, 188), (240, 132), (170, 24)
        return ((1 - u) ** 2 * a[0] + 2 * u * (1 - u) * b[0] + u * u * c_[0],
                (1 - u) ** 2 * a[1] + 2 * u * (1 - u) * b[1] + u * u * c_[1])
    t.fill(tail_shape(ax, 74, hw_fur, n=14), R)
    t.fill(tail_shape(ax, 36, hw_fur, u0=0.2, u1=0.92, n=10), '#DE8A00')
    t.stroke(blob([(204, 120), (210, 84), (194, 52), (170, 44)], closed=False), RD, 6)
    c.far_arm(d.g('arm-r'), RD)
    feet(d.g('feet'), '#8E4B00', dx=30)
    b = d.g('body')
    b.fill(bean(120, 58, 196, 78, pear=0.10, n=2.6), R)
    belly(b, CRM, '#EFC48C', top=150, bot=193, hw=56, ch_y=165)
    if M.bristle: bristle(b, R)
    h = d.g('head', tf=c.htf)
    s = 1.12 if M.bristle else 1
    for sd, nm in ((-1, 'ear-l'), (1, 'ear-r')):
        e = h.sub(nm)
        bx = 120 + sd * 50; ang = -90 + sd * 14
        e.fill(tuft(bx, 78, ang, 50 * s, 23), R)
        f_ = local(bx, 78, ang)
        x, y = f_(0.5 * 50, 0); e.fill(tuft(x, y, ang, 30, 12), RD)
        x, y = f_(0.92 * 50 * s, 0); e.fill(tuft(x, y, ang + sd * 10, 22, 7), RD)
    f = h.sub('face')
    mask(f, MC, cy=108, sp=28, r=37, bumps=False)
    f.fill(ell(120, 138, 24, 16), CRM)
    shine_nose(f, 120, 131, 9.5, 7.5, '#5A3A1A')
    eyes_block(c, h, 120, 106, ESP, EW, EH, brow=RD)
    mouth_block(c, h, 120, 145, RD, teeth_idle=[(120 - 5.5, 153.5, 9, 11, 3), (120 + 5.5, 153.5, 9, 11, 3)],
                teeth_open=[(-5, 9, 7), (5, 9, 7)])
    c.near_arm(d.g('arm-l'), R, RD, ang=None) if False else c.near_arm(d.g('arm-l'), R, RD)
    pr = d.g('prop')
    tx, ty = c.tip; a = math.radians(c.tdir)
    px, py = tx + 8 * math.cos(a), ty + 8 * math.sin(a)
    pr.fill(ell(px, py, 16, 19, rot=-14), '#E5A259')
    pr.fill(blob([(px - 14, py - 8), (px, py - 18), (px + 14, py - 11), (px + 12, py - 2), (px, py - 6), (px - 12, py)], k=1), '#A56644')
    c.fx((120 - ESP - 12, 106 + EH / 2 + 2))
    std_rig(c, 106, (70, 78), (170, 78), (150, 186))
    c.rig['prop'] = c.bt(c.tip)
    return c


def bruno(M):
    B, BD, MC, MZ = '#9C633C', '#7A4A2B', '#E2A869', '#F5D3A3'
    c = Ctx(M, -3); d = c.doc
    t = d.g('tail')
    t.fill(ell(184, 174, 38, 24, rot=-24), '#5E3A21')
    lattice(t, 184, 174, 38, 24, -24, 11, '#8A5A39', 3)
    c.far_arm(d.g('arm-r'), BD)
    feet(d.g('feet'), BD, dx=30)
    b = d.g('body')
    b.fill(bean(120, 62, 196, 80, pear=0.10, n=2.6), B)
    belly(b, MC, '#C98A4C', top=152, bot=193, hw=58, ch_y=166)
    if M.bristle: bristle(b, B)
    h = d.g('head', tf=c.htf)
    s = 1.12 if M.bristle else 1
    for sd, nm in ((-1, 'ear-l'), (1, 'ear-r')):
        e = h.sub(nm)
        e.fill(ell(120 + sd * 68, 84, 18 * s, 18 * s), B)
        e.fill(ell(120 + sd * 68, 86, 9, 9), BD)
    f = h.sub('face')
    mask(f, MC, cy=112, sp=28, r=37, bumps=False)
    f.fill(ell(120, 144, 28, 19), MZ)
    shine_nose(f, 120, 135, 11, 8)
    eyes_block(c, h, 120, 110, ESP, EW, EH - 2, brow=BD)

    def idle(mo):
        mo.stroke(blob([(103, 149), (120, 156), (137, 149)], closed=False), BD, 4.5)
        mo.stroke(line([(120, 156), (120, 168)]), '#C98A4C', 3)
    mouth_block(c, h, 120, 152, BD, idle_fn=idle,
                teeth_idle=[(113, 161, 15, 20, 4.5), (127, 161, 15, 20, 4.5)],
                teeth_open=[(-7.5, 14, 15), (7.5, 14, 15)])
    hat = h.sub('helmet')
    hat.fill(bean(120, 22, 76, 60, pear=0.0, n=2.3), '#FFC800')
    hat.fill(rrect(120, 68, 128, 14, 7), '#E5A800')
    hat.fill(rrect(120, 36, 16, 26, 7), '#FFDE55')
    c.near_arm(d.g('arm-l'), B, BD)
    d.g('prop')
    c.fx((120 - ESP - 12, 110 + EH / 2))
    std_rig(c, 110, (52, 84), (188, 84), (170, 172))
    return c


def otti(M):
    B, BD, MC, MZ = '#A06A4A', '#7E4E33', '#F0C9A0', '#FFE5C8'
    c = Ctx(M, 4); d = c.doc
    t = d.g('tail')
    ax = lambda u: (152 + 62 * u, 188 - 14 * u - 56 * u * u)
    t.fill(tail_shape(ax, 40, hw_taper, n=10), BD)
    c.far_arm(d.g('arm-r'), BD)
    feet(d.g('feet'), BD, dx=30)
    b = d.g('body')
    b.fill(bean(120, 58, 196, 80, pear=0.10, n=2.5), B)
    belly(b, MC, '#DDAA7B', top=150, bot=193, hw=58, ch_y=170)
    if M.bristle: bristle(b, B)
    sc = b.sub('scarf') if False else b
    sc.stroke(blob([(64, 150), (92, 166), (120, 171), (148, 166), (176, 150)], closed=False), '#FF4B4B', 17)
    sc.fill(rrect(150, 178, 18, 36, 9, rot=-8), '#FF4B4B')
    sc.stroke(line([(144, 167), (156, 171)]), '#D63A3A', 4)
    sc.stroke(line([(145, 184), (159, 188)]), '#D63A3A', 4)
    h = d.g('head', tf=c.htf)
    s = 1.12 if M.bristle else 1
    for sd, nm in ((-1, 'ear-l'), (1, 'ear-r')):
        e = h.sub(nm)
        e.fill(ell(120 + sd * 76, 102, 14 * s, 15 * s), B)
        e.fill(ell(120 + sd * 76, 103, 7, 8), MC)
    f = h.sub('face')
    mask(f, MC, cy=108, sp=28, r=37, bumps=False)
    f.fill(ell(120, 142, 27, 18), MZ)
    shine_nose(f, 120, 134, 11, 8)
    for sd in (-1, 1):
        for (dx, dy) in ((0, 0), (8, 6), (0, 11)):
            f.fill(ell(120 + sd * (40 + dx), 136 + dy, 2.6, 2.6), BD)
    eyes_block(c, h, 120, 104, ESP, EW, EH, brow=BD)
    mouth_block(c, h, 120, 147, BD)
    c.near_arm(d.g('arm-l'), B, BD)
    d.g('prop')
    c.fx((120 - ESP - 12, 104 + EH / 2 + 2))
    std_rig(c, 104, (44, 102), (196, 102), (152, 186))
    return c


def rocco(M):
    B, BD, MC, MZ, DK = '#8EA2C4', '#6A7FA6', '#D9E2F0', '#F1F5FB', '#3F4C6B'
    c = Ctx(M, -4); d = c.doc
    t = d.g('tail')
    ax = lambda u: (150 + 48 * u ** 0.85, 186 - 16 * u - 90 * u * u)
    t.fill(tail_shape(ax, 54, hw_fur, n=11), B)
    for a, b_ in ((0.22, 0.4), (0.55, 0.72), (0.84, 1.0)):
        t.fill(tail_shape(ax, 54, hw_fur, u0=a, u1=b_, n=3), DK)
    c.far_arm(d.g('arm-r'), BD)
    feet(d.g('feet'), DK, dx=30)
    b = d.g('body')
    b.fill(bean(120, 58, 196, 78, pear=0.10, n=2.6), B)
    belly(b, MC, '#B7C5DD', top=150, bot=193, hw=58, ch_y=166)
    if M.bristle: bristle(b, B)
    h = d.g('head', tf=c.htf)
    s = 1.12 if M.bristle else 1
    for sd, nm in ((-1, 'ear-l'), (1, 'ear-r')):
        e = h.sub(nm)
        bx = 120 + sd * 54; ang = -90 + sd * 28
        e.fill(tuft(bx, 80, ang, 48 * s, 25), B)
        f_ = local(bx, 80, ang); x, y = f_(8, 0)
        e.fill(tuft(x, y, ang, 34, 14), DK)
    f = h.sub('face')
    mask(f, MC, cy=108, sp=28, r=37, bumps=False)
    f.fill(blob([(54, 102), (72, 86), (120, 96), (168, 86), (186, 102), (180, 132), (150, 136), (120, 128),
                 (90, 136), (60, 132)], k=1), DK)
    f.fill(ell(120, 138, 34, 21), MZ)
    shine_nose(f, 120, 133, 10.5, 8)
    eyes_block(c, h, 120, 106, ESP, EW, EH, arc='#E8EEF8', brow='#E8EEF8')
    mouth_block(c, h, 120, 146, BD)
    hp = h.sub('phones')
    hp.stroke(blob([(56, 104), (60, 62), (120, 40), (180, 62), (184, 104)], closed=False), '#CE82FF', 11)
    for sd in (-1, 1):
        hp.fill(rrect(120 + sd * 70, 106, 20, 38, 9), '#9069CD')
        hp.fill(rrect(120 + sd * 72, 106, 10, 26, 5), '#CE82FF')
    c.near_arm(d.g('arm-l'), B, BD)
    d.g('prop')
    c.fx((120 - ESP - 12, 106 + EH / 2 + 2))
    std_rig(c, 106, (66, 80), (174, 80), (150, 184))
    return c


def tilda(M):
    SH, SHL, RIM = '#1F9E8E', '#4FD0B8', '#8CEBD6'
    G_, GD, MC = '#92E352', '#58A700', '#CDF7A4'
    c = Ctx(M, 3); d = c.doc
    sh = d.g('shell')
    sh.fill(bean(120, 20, 198, 102, pear=0.0, n=2.4), RIM)
    sh.fill(bean(120, 20, 188, 97, pear=0.0, n=2.4), SH)

    def hexa(cx, cy, r):
        return blob([(cx + r * math.cos(math.radians(60 * i)), cy + r * math.sin(math.radians(60 * i))) for i in range(6)], k=0.45)
    for (x, y, r) in ((120, 42, 19), (50, 72, 17), (190, 72, 17), (34, 124, 14), (206, 124, 14)):
        sh.fill(hexa(x, y, r), SHL)
    c.far_arm(d.g('arm-r'), GD)
    feet(d.g('feet'), GD, dx=30)
    b = d.g('body')
    b.fill(bean(120, 62, 196, 70, pear=0.08, n=2.6), G_)
    b.fill(bean(120, 148, 193, 54, pear=0.0, n=2.4), '#FFF1C9')
    b.stroke(line([(98, 162), (142, 162)]), '#F0D58F', 5)
    b.stroke(line([(102, 176), (138, 176)]), '#F0D58F', 5)
    h = d.g('head', tf=c.htf)
    f = h.sub('face')
    mask(f, MC, cy=108, sp=26, r=35, low=0.9, bumps=False)
    shine_nose(f, 120, 134, 6, 4.5, '#3E8A1E')
    eyes_block(c, h, 120, 106, 26, 46, 54, brow='#2F6B1E')
    mouth_block(c, h, 120, 144, '#3E8A1E', ms=1.0)
    gl = h.sub('glasses')
    for sd in (-1, 1):
        gl.stroke(ell(120 + sd * 26, 106, 27, 31), '#2F6B1E', 4)
    gl.stroke(line([(118, 102), (122, 102)]), '#2F6B1E', 4)
    c.near_arm(d.g('arm-l'), G_, GD, bx=60, by=154)
    d.g('prop')
    c.fx((120 - 26 - 12, 106 + 27 + 2))
    std_rig(c, 106, None, None, None, sh_l=(60, 154))
    return c


def hoppel(M):
    B, BD, MC, MZ, PK = '#E8C79D', '#CFA574', '#FFF3E2', '#FBE6CC', '#FFB2B2'
    c = Ctx(M, 4); d = c.doc
    t = d.g('tail')
    t.fill(ell(178, 184, 22, 20), '#FFFFFF')
    c.far_arm(d.g('arm-r'), BD)
    feet(d.g('feet'), BD, dx=30, w=30)
    b = d.g('body')
    b.fill(bean(120, 70, 196, 76, pear=0.10, n=2.6), B)
    belly(b, MC, '#EAD7BC', top=152, bot=193, hw=58, ch_y=168)
    if M.bristle: bristle(b, B)
    h = d.g('head', tf=c.htf)
    s = 1.1 if M.bristle else 1
    for sd, nm, ang in ((-1, 'ear-l', -99), (1, 'ear-r', -80)):
        e = h.sub(nm)
        bx = 120 + sd * 28
        f_ = local(bx, 100, ang)
        cx_, cy_ = f_(40 * s, 0); e.fill(rrect(cx_, cy_, 98 * s, 44, 22, rot=ang), B)
        cx_, cy_ = f_(42 * s, 0); e.fill(rrect(cx_, cy_, 72 * s, 24, 12, rot=ang), PK)
    f = h.sub('face')
    mask(f, MC, cy=114, sp=28, r=37, bumps=False)
    f.fill(ell(120, 146, 26, 18), MZ)
    f.fill(blob([(110, 133), (120, 130), (130, 133), (125, 142), (115, 142)], k=0.7), '#FF8FA3')
    eyes_block(c, h, 120, 112, ESP, EW, EH - 2, brow=BD)

    def idle(mo):
        mo.stroke(blob([(106, 151), (113, 156), (120, 149)], closed=False), BD, 4)
        mo.stroke(blob([(120, 149), (127, 156), (134, 151)], closed=False), BD, 4)
        mo.stroke(line([(120, 155), (120, 160)]), BD, 3)
    mouth_block(c, h, 120, 152, BD, idle_fn=idle,
                teeth_idle=[(114.5, 164, 12, 16, 4), (125.5, 164, 12, 16, 4)],
                teeth_open=[(-6, 11, 12), (6, 11, 12)])
    c.near_arm(d.g('arm-l'), B, BD)
    d.g('prop')
    c.fx((120 - ESP - 12, 112 + EH / 2))
    std_rig(c, 112, (92, 100), (148, 100), (178, 184))
    return c


def flitz(M):
    B, BD, BDD = '#1CB0F6', '#1899D6', '#1453A3'
    Y, YD = '#FFC800', '#EDA400'
    CH = '#FFFFFF'
    c = Ctx(M, -4); d = c.doc
    t = d.g('tail')
    t.fill(leaf(146, 188, 22, 60, 28), BDD)
    c.far_arm(d.g('wing-r'), BD, bx=184, by=138, L=62, w=40)
    feet(d.g('feet'), '#7A9CC6', dx=28)
    b = d.g('body')
    b.fill(bean(120, 56, 196, 78, pear=0.04, n=2.3), BD)
    b.fill(lower_cap(bean_pts(120, 56, 196, 78, pear=0.04, n=2.3), 148, sag=14, cx=120, hw=78), Y)
    chevrons(b, YD, 120, 170, 0.95)
    if M.bristle: bristle(b, BD)
    h = d.g('head', tf=c.htf)
    s = 1.12 if M.bristle else 1
    cr = h.sub('crest')
    cr.fill(tuft(104, 66, -104, 40 * s, 13, bend=0.14), B)
    cr.fill(tuft(128, 64, -78, 34 * s, 12, bend=-0.14), B)
    f = h.sub('face')
    f.fill(bean(120, 50, 124, 76, pear=0.0, n=2.3), B)            # bright blue cap
    mask(f, CH, cy=112, sp=28, r=37, bumps=False)                  # white cheeks
    for sd in (-1, 1):                                              # eye stripe: beak -> eye -> nape
        f.stroke(blob([(120 + sd * 8, 122), (120 + sd * 34, 112), (120 + sd * 58, 106), (120 + sd * 72, 100)], closed=False), BDD, 6)
    f.stroke(blob([(62, 138), (86, 154), (120, 162), (154, 154), (178, 138)], closed=False), BDD, 6)   # collar
    f.fill(blob([(108, 120), (120, 117), (132, 120), (126, 128), (120, 136), (114, 128)], k=0.8), '#4B4B4B')
    f.fill(ell(118, 121, 3.5, 2.2), '#8A8A8A')
    eyes_block(c, h, 120, 106, ESP, EW, EH, brow=BDD)
    mouth_block(c, h, 120, 145, '#4B4B4B', ms=0.85)
    c.near_arm(d.g('wing-l'), B, BDD, bx=56, by=150, ang=None, L=66) if False else c.near_arm(d.g('wing-l'), B, BDD, bx=56, by=150, L=66, w=40)
    c.fx((120 - ESP - 12, 106 + EH / 2 + 2))
    std_rig(c, 106, None, None, (146, 188), sh_l=(56, 150), sh_r=(184, 138))
    c.rig['wing-l'] = c.rig.pop('arm-l'); c.rig['wing-r'] = c.rig.pop('arm-r')
    c.rig['crest'] = c.bt((116, 70))
    return c


def piks(M):
    BR, BRD = '#A56644', '#8E5536'
    CR, MZ, FT, FTD = '#FFCBA3', '#F5B585', '#E99B5F', '#C9743B'
    NK = (140, 172)
    c = Ctx(M, -1.5, neck=NK)
    c.base = Tf(-1.5, 120, 205, 0.9, 12, -5)
    rot = Tf(M.tilt, NK[0], NK[1])
    c.htf = lambda p: c.base(rot(p))
    d = c.doc = Doc(c.base)
    cxb, cyb, rx, ry = 108, 140, 76, 56
    z = 1.12 if M.bristle else 1.0

    def on(phi, k=0.9):
        a = math.radians(phi); return (cxb + rx * k * math.cos(a), cyb + ry * k * math.sin(a))

    def norm(phi):
        a = math.radians(phi); return math.degrees(math.atan2(math.sin(a) / ry, math.cos(a) / rx))
    gb = d.g('spikes spikes-back')
    for phi, L, w in ((-84, 56, 22), (-110, 58, 22), (-136, 58, 22), (-164, 54, 21), (-194, 48, 20), (-224, 40, 19)):
        x, y = on(phi, 0.86); gb.fill(tuft(x, y, norm(phi) - 36, L * z, w, bend=-0.05), BRD)
    # far paw
    gr = d.g('arm-r')
    far = {'rest': (168, 186, 15), 'up': (150, 168, -50), 'hang': (166, 186, 40), 'spread': (160, 180, -5)}[M.far]
    paddle(gr, FT, far[0], far[1], far[2], 40, 26)
    gf = d.g('feet')
    gf.fill(rrect(86, 211, 30, 15, 7.5, rot=-5), FT)
    gf.fill(rrect(150, 212, 30, 15, 7.5, rot=5), FT)
    b = d.g('body')
    b.fill(bean(cxb, 80, 196, rx, pear=0.0, n=2.7), BR)
    b.fill(blob([(100, 140), (150, 150), (188, 162), (190, 176), (168, 190), (134, 194), (106, 186), (94, 166)], k=1), CR)
    chevrons(b, FT, 130, 172, 0.9)
    gs = d.g('spikes spikes-front')
    for phi, L, w in ((-64, 44, 21), (-90, 48, 22), (-116, 48, 22), (-142, 48, 22), (-170, 44, 21), (-200, 38, 20)):
        x, y = on(phi, 0.88); gs.fill(tuft(x, y, norm(phi) - 28, L * z, w, bend=-0.06), BR)
    for phi in (-100, -134, -168):
        x, y = on(phi, 0.58)
        a = math.radians(norm(phi) - 28 + 180)
        gs.stroke(blob([(x, y), (x + 9 * math.cos(a + 0.5), y + 9 * math.sin(a + 0.5)),
                        (x + 17 * math.cos(a), y + 17 * math.sin(a))], closed=False), BRD, 5)
    h = d.g('head', tf=c.htf)
    e = h.sub('ear')
    e.fill(ell(122, 96, 16, 16), MZ); e.fill(ell(122, 97, 8.5, 8.5), FT)
    f = h.sub('face')
    face = [(136, 88), (162, 80), (188, 88), (206, 104), (224, 124), (237, 141), (226, 154), (204, 161),
            (192, 172), (160, 178), (122, 180), (98, 166), (99, 128), (114, 98)]
    f.fill(blob(face, k=1), CR)
    f.fill(ell(212, 143, 24, 15, rot=-18), MZ)
    shine_nose(f, 229, 136, 9, 7.5)
    # eyes: near eye via eye_open-style helpers
    k = M.eyes
    ge = h.sub('eyes')
    isopen = k in ('open', 'sad', 'think', 'zap', 'happy')
    gp = h.sub('pupils') if isopen else None
    gc = h.sub('eyes-closed', hidden=True) if k in ('open', 'sad', 'think', 'zap') else None
    gbr = h.sub('brows')
    cx, cy, w_, hh = 158, 120, 42, 52
    fx_, fy_ = 197, 118
    if k == 'open':
        ge.fill(rrect(fx_, fy_, 12, 34, 6), W); gp.fill(rrect(fx_ + 4, fy_ + 1, 7, 19, 3.5), PUPIL)
        eye_open(ge, gp, cx, cy, w_, hh, -1, (1.0, 0.0), None)
    elif k == 'happy':
        ge.fill(rrect(fx_, fy_ - 2, 12, 28, 6), W); gp.fill(rrect(fx_ + 4, fy_ - 2, 7, 15, 3.5), PUPIL)
        eye_open(ge, gp, cx, cy, w_, hh, -1, (0.8, -0.3), None, cheek=True)
    elif k == 'sad':
        ge.fill(rrect(fx_, fy_ + 2, 12, 30, 6), W); gp.fill(rrect(fx_ + 4, fy_ + 8, 7, 15, 3.5), PUPIL)
        eye_open(ge, gp, cx, cy, w_, hh, -1, (0.4, 1.0), (11, 16))
    elif k == 'think':
        ge.fill(rrect(fx_, fy_, 12, 34, 6), W); gp.fill(rrect(fx_ + 4, fy_ - 6, 7, 17, 3.5), PUPIL)
        eye_open(ge, gp, cx, cy, w_, hh, -1, (0.9, -1.0), None)
        gbr.stroke(blob([(cx - 14, cy - 36), (cx, cy - 44), (cx + 16, cy - 40)], closed=False), BRD, 5)
    elif k == 'zap':
        ge.fill(rrect(fx_, fy_, 15, 40, 7.5), W); gp.fill(rrect(fx_ + 1, fy_, 7, 12, 3.5), PUPIL)
        eye_open(ge, gp, cx, cy - 2, w_ * 1.12, hh * 1.1, -1, (0.0, 0.0), None, ps=0.5)
    else:
        kind = {'blink': 'down', 'squeeze': 'up', 'sleep': 'deep'}[k]
        arc_eye(ge, cx, cy, kind, PUPIL, 5, 1.1)
        arc_eye(ge, fx_, fy_, kind, PUPIL, 5, 0.5)
    if gc is not None:
        arc_eye(gc, cx, cy, 'down', PUPIL, 5, 1.1)
        arc_eye(gc, fx_, fy_, 'down', PUPIL, 5, 0.5)
    mouth_block(c, h, 210, 154, FT, ms=0.8)
    # paw (near)
    ga = d.g('arm-l')
    pose = {'wave': ((152, 188), (167, 166)), 'wave2': ((152, 188), (170, 162)), 'up': ((160, 188), (180, 158)),
            'hang': ((150, 176), (154, 193)), 'chin': ((156, 190), (182, 174)),
            'spread': ((152, 178), (180, 178))}[M.near]
    (bx, by), (tx, ty) = pose
    ga.fill(capsule(bx, by, tx, ty, 9), FT)
    L = math.hypot(tx - bx, ty - by); ux, uy = (tx - bx) / L, (ty - by) / L
    nx, ny = -uy, ux            # perpendicular
    side = -1 if nx > 0 else 1   # towards the belly/left-back side
    ox, oy = nx * 4 * side, ny * 4 * side
    ga.stroke(line([(bx + ux * 3 + ox, by + uy * 3 + oy), (tx - ux * 1 + ox, ty - uy * 1 + oy)]), FTD, 3.5)
    for k_ in (-1, 0, 1):
        ga.fill(ell(tx + ux * 9 + nx * 5.4 * k_, ty + uy * 9 + ny * 5.4 * k_, 3.5, 3.5), FT)
    c.tip = (tx, ty)
    c.fx((120 - 32, 120 - 22) if False else (148, 150))
    r = c.rig
    r['body'] = c.bt((cxb, 196)); r['head'] = c.bt(NK); r['arm-l'] = c.bt((148, 184)); r['arm-r'] = c.bt((168, 186))
    r['feet'] = c.bt((120, 212)); r['spikes'] = c.bt((cxb, 140)); r['ear'] = c.bt((122, 96))
    r['pupils'] = c.bt((165, 118)); r['fx'] = c.bt((176, 60))
    return c


CHARS = {'piks': piks, 'flitz': flitz, 'baer': baer, 'fuchs': fuchs, 'nuss': nuss, 'bruno': bruno,
         'otti': otti, 'rocco': rocco, 'tilda': tilda, 'hoppel': hoppel}

if __name__ == '__main__':
    outdir = sys.argv[1] if len(sys.argv) > 1 else '.'
    os.makedirs(outdir, exist_ok=True)
    rig = {}
    for name, fn in CHARS.items():
        for m in MOODS:
            c = fn(MD[m])
            pre = name if name in ('piks', 'flitz') else 'char-' + name
            with open(os.path.join(outdir, '%s-%s.svg' % (pre, m)), 'w') as f:
                f.write(c.doc.svg())
            if m == 'idle':
                rig[name] = c.rig
    with open(os.path.join(outdir, 'rig_v6.json'), 'w') as f:
        json.dump(rig, f, indent=1)
    print('ok', len(CHARS) * len(MOODS))
