"""anim_previews.py – bewegte Vorschauen der App-Animationen für die Übersichts-SVG.
Jede Vorschau rechnet mit denselben Formeln und Zeiten wie der Swift-Code (anim_curves.py ↔ Motion.swift) und
schreibt die Bewegung als CSS-@keyframes (abgetastet). Aufbau: preview(kind, x, y, s) -> (svg, css).
"""
import os, re, math
from anim_curves import *

ART = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', 'BetterVok', 'Resources', 'Art'))
_n = [0]

TONE = {  # FlameTone: Datei, Funken, Hitze, Zahl-Verlauf
    'orange': ('flame', '#FFD45A', '#FFC731', ('#FFC731', '#F28E1D')),
    'red': ('flame-red', '#FFB36B', '#F07E39', ('#F07E39', '#E03B5D')),
    'magic': ('flame-magic', '#B9F3FF', '#B07BFF', ('#FF7AD9', '#5B8CFF')),
}


def art(name, x, y, w, h, parts=None, mono=False):
    """Grafik einbetten; parts = {klasse: style} hängt CSS-Animationen an benannte Teile (fl-o, ch-lid …)."""
    s = open(os.path.join(ART, name + '.svg')).read()
    m = re.search(r'<svg[^>]*>', s)
    vb = re.search(r'viewBox="([^"]+)"', m.group(0)).group(1)
    inner = s[m.end():s.rindex('</svg>')]
    _n[0] += 1
    p = f'p{_n[0]}-'
    for i in sorted(set(re.findall(r'\bid="([^"]+)"', inner)), key=len, reverse=True):
        inner = inner.replace(f'id="{i}"', f'id="{p}{i}"').replace(f'url(#{i})', f'url(#{p}{i})').replace(f'href="#{i}"', f'href="#{p}{i}"')
    if mono:
        inner = inner.replace('currentColor', '#FFFFFF')
    for cls, style in (parts or {}).items():
        inner = wrap_part(inner, cls, f'transform-box:fill-box;{style}')
    return f'<svg x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" viewBox="{vb}" overflow="visible">{inner}</svg>'


def wrap_part(svg, cls, style):
    """Legt eine Gruppe mit der Animation UM das Teil (eine CSS-transform direkt am Teil würde dessen eigenes transform-Attribut ersetzen)."""
    m = re.search(rf'<(\w+)[^>]*\bclass="{cls}"[^>]*>', svg)
    if not m:
        return svg
    a, tag = m.start(), m.group(1)
    if m.group(0).endswith('/>'):
        b = m.end()
    else:
        depth, i = 0, a
        pat = re.compile(rf'<{tag}\b[^>]*?(/?)>|</{tag}>')
        for mm in pat.finditer(svg, a):
            if mm.group(0).startswith('</'):
                depth -= 1
            elif mm.group(1) != '/':
                depth += 1
            if depth == 0:
                b = mm.end(); break
    return svg[:a] + f'<g style="{style}">' + svg[a:b] + '</g>' + svg[b:]


def anim(name, period, origin=None, extra=''):
    o = f'transform-origin:{origin};' if origin else ''
    return f'{o}animation:{name} {period}s linear infinite;{extra}'


def pivot(x, y, inner, name, period, extra=''):
    """Element um den Punkt (x, y) bewegen: äußere Gruppe verschiebt, innere trägt die CSS-Animation (Ursprung 0 0)."""
    return (f'<g transform="translate({x:.2f} {y:.2f})"><g style="transform-box:view-box;transform-origin:0 0;'
            f'animation:{name} {period}s linear infinite;{extra}">{inner}</g></g>')


def part_tf(sx=1, sy=1, skew=0, dy=0, op=None):
    s = f'transform:translateY({dy:.2f}px) skewX({skew:.2f}deg) scale({max(sx, 1e-4):.4f},{max(sy, 1e-4):.4f})'
    if op is not None:
        s += f';opacity:{clamp01(op):.3f}'
    return s


# ------------------------------------------------------------------ Flamme (FlameView.flicker / FlameIgnition)

def flare(t):
    p = 5.3
    u = t % p
    if u >= 0.45:
        return 0.0
    k = u / 0.45
    return math.sin(k * math.pi) * (1 - 0.35 * k)


def flicker(t, amp=1.0):
    f = flare(t) * amp
    n1, n2, n3 = noise(t * 1.1, 1) * amp, noise(t * 1.45, 5) * amp, noise(t * 1.9, 9) * amp
    return {
        'fl-o': dict(sx=1 - 0.018 * n1 + 0.02 * f, sy=1 + 0.032 * n1 + 0.07 * f, skew=2.4 * noise(t * 0.85, 3) * amp),
        'fl-m': dict(sx=1 - 0.03 * n2 + 0.02 * f, sy=1 + 0.055 * n2 + 0.09 * f, skew=3.4 * noise(t * 1.15, 7) * amp),
        'fl-i': dict(sx=1 - 0.04 * n3, sy=1 + 0.07 * n3 + 0.06 * f, op=0.9 + 0.1 * noise(t * 2.6, 11) * amp),
        'fl-g': dict(dy=-1.2 * n1, op=0.85 + 0.15 * noise(t * 1.3, 13) * amp),
        'fl-s': dict(sx=1 + 0.035 * n1 + 0.06 * f, op=1 - 0.15 * f),
    }


ORIG = {'fl-o': '45% 100%', 'fl-m': '45% 100%', 'fl-i': '50% 75%', 'fl-g': '50% 50%', 'fl-s': '50% 50%'}


def sparks_css(t0, period, cx, cy, size, color, count=6, tmap=lambda t: t):
    """FlameSparks: Kreise mit abgetasteter Lage. Rückgabe (svg, css)."""
    svg, css = [], []
    for i in range(count):
        def fn(tt, i=i):
            t = tmap(tt)
            if t < 0:
                return 'opacity:0'
            per = 1.6 + (i % 3) * 0.45 + i * 0.07
            sh = t + i * 0.83
            cyc = math.floor(sh / per)
            u = (sh - cyc * per) / per
            r = Rand(1000 + i * 97 + int(max(0, cyc)) * 7919)
            x0, y0 = size * r.range(0.36, 0.62), size * r.range(0.22, 0.38)
            rise = size * r.range(0.28, 0.45)
            x = x0 + size * 0.07 * noise(sh * 1.7, i) + size * 0.04 * u
            y = y0 - rise * ease_out(u)
            rad = 0.028 * (1 - 0.75 * u) * r.range(0.7, 1.15) / 0.028
            a = u / 0.12 if u < 0.12 else (1 - (u - 0.12) / 0.88) ** 1.6
            return f'transform:translate({x:.1f}px,{y:.1f}px) scale({rad:.3f});opacity:{a:.3f}'
        name, c = kf(fn, period)
        css.append(c)
        svg.append(f'<g transform="translate({cx - size / 2:.1f} {cy - size:.1f})"><circle r="{size * 0.028:.2f}" fill="{color}" '
                   f'style="transform-box:view-box;transform-origin:0 0;animation:{name} {period}s linear infinite"/></g>')
    return ''.join(svg), ''.join(css)


def flame_card(x, y, s, tone='red'):
    file, spark, heat, _ = TONE[tone]
    P = 6.0
    size = s * 0.8
    cx, base = x + s / 2, y + s * 0.9
    parts, css = {}, []
    for cls, org in ORIG.items():
        name, c = kf(lambda t, cls=cls: part_tf(**flicker(t)[cls]), P)
        css.append(c)
        parts[cls] = anim(name, P, org)
    fy = (440 - 36) / 460
    g = art(file, -size / 2, -size * fy, size, size, parts)
    svg = f'<g transform="translate({cx:.1f} {base:.1f})">{g}</g>'
    sp, c2 = sparks_css(0, P, cx, base - size * (1 - fy) + size * 0.0, size, spark)
    return svg + sp, ''.join(css) + c2


IGN_SPARK, IGN, SHOOT = 0.45, 0.80, 0.95


def ignite_state(t):
    s = spring(t - SHOOT, 0.46, 0.36)
    v = spring_vel(t - SHOOT, 0.46, 0.36)
    pre = ease_out(window(t, IGN, SHOOT))
    k = -0.13 * pre if t < SHOOT else -0.13 * (1 - s) + 0.024 * v
    sx, sy = squash(k)
    grow = 0.9 if t < SHOOT else 0.9 + 0.1 * s
    return grow * sx, grow * sy


def ignite_parts(t):
    p = flicker(t, window(t, 1.5, 2.4))
    m = spring(t - SHOOT - 0.06, 0.42, 0.42)
    c = spring(t - SHOOT - 0.14, 0.38, 0.5)
    p['fl-m']['sy'] *= 0.55 + 0.45 * m
    p['fl-m']['sx'] *= 0.8 + 0.2 * m
    p['fl-i']['sx'] *= max(0.001, c)
    p['fl-i']['sy'] *= max(0.001, c)
    p['fl-g']['op'] = p['fl-g'].get('op', 1) * window(t, 1.05, 1.35)
    return p


def ignite_card(x, y, s, tone='magic', number=(4, 5)):
    """Serie entzündet: FlameIgnition + Zählwerk, Durchlauf 5 s (−0,3 s Ruhe davor)."""
    file, spark, heat, grad = TONE[tone]
    P, T0 = 5.0, -0.3
    tm = lambda tt: tt + T0
    size = s * 0.62
    cx, base = x + s / 2, y + s * 0.66
    fy = (440 - 36) / 460
    css = []
    # ganze Flamme: Ausholen, Hochschießen
    nm, c = kf(lambda tt: tf(sx=ignite_state(tm(tt))[0], sy=ignite_state(tm(tt))[1]), P); css.append(c)
    # farbige Teile
    parts = {}
    for cls, org in ORIG.items():
        n2, c = kf(lambda tt, cls=cls: part_tf(**ignite_parts(tm(tt))[cls]), P); css.append(c)
        parts[cls] = anim(n2, P, org)
    # Füllmaske: wellige Kante steigt
    cid = f'clip{_n[0]}x'
    wave = 'M-200 0 ' + ' '.join(f'L{xx} {6 * math.sin(xx / 22) + 4 * math.sin(xx / 9):.1f}' for xx in range(-200, 201, 6)) + ' L200 600 L-200 600 Z'
    nmask, c = kf(lambda tt: f'transform:translate({8 * math.sin(tm(tt) * 9):.1f}px,{size * 1.02 - size * 1.15 * ease_in_out(window(tm(tt), IGN, IGN + 0.28)):.1f}px)', P); css.append(c)
    clip = (f'<clipPath id="{cid}"><path d="{wave}" style="transform-box:view-box;transform-origin:0 0;animation:{nmask} {P}s linear infinite"/></clipPath>')
    gray = art('flame-off', -size / 2, -size * fy, size, size)
    lit = art(file, -size / 2, -size * fy, size, size, parts)
    flame = pivot(cx, base, f'{gray}<g transform="translate(0 {-size * fy:.1f})"><g clip-path="url(#{cid})"><g transform="translate(0 {size * fy:.1f})">{lit}</g></g></g>', nm, P)
    # Hitzering
    nh, c = kf(lambda tt: (lambda u: f'transform:scale({0.4 + 1.3 * ease_out(u):.3f});opacity:{(0 if u <= 0 else 1 - u):.3f}')(window(tm(tt), SHOOT, SHOOT + 0.9)), P); css.append(c)
    gid = f'heat{_n[0]}'
    ring = (f'<radialGradient id="{gid}"><stop offset="0" stop-color="{heat}" stop-opacity=".5"/><stop offset="1" stop-color="{heat}" stop-opacity="0"/></radialGradient>'
            + pivot(cx, base - size * 0.38, f'<circle r="{size * 0.6:.1f}" fill="url(#{gid})"/>', nh, P))
    # Funke im Bogen
    fly = []
    for j in range(4):
        def fn(tt, j=j):
            u0 = window(tm(tt), IGN_SPARK, IGN)
            if u0 <= 0 or u0 >= 1:
                return 'opacity:0'
            u = max(0, u0 - j * 0.05)
            e = ease_in(u) * 0.6 + u * 0.4
            px = size * (0.98 - 0.5 * e) - size / 2
            py = size * (0.05 + 0.85 * e) - arc(u, size * 0.22) - size * fy
            return f'transform:translate({px:.1f}px,{py:.1f}px);opacity:{1 if j == 0 else 0.5 - 0.12 * j:.2f}'
        n3, c = kf(fn, P, 120); css.append(c)
        fly.append(pivot(cx, base, f'<circle r="{size * (0.035 - 0.007 * j):.2f}" fill="{spark}"/>', n3, P))
    # Glut
    emb = []
    r = Rand(4242)
    for i in range(12):
        ang = math.pi * (-0.5 + r.range(-0.42, 0.42)); sp = size * r.range(0.9, 1.6); life = r.range(0.7, 1.25)
        def fn(tt, ang=ang, sp=sp, life=life, i=i):
            t2 = tm(tt) - SHOOT - 0.1
            if t2 <= 0 or t2 >= life:
                return 'opacity:0'
            u = t2 / life
            tr = (1 - math.exp(-3.2 * t2)) / 3.2
            px = size * 0.5 + math.cos(ang) * sp * tr + size * 0.03 * noise(t2 * 3, i) - size / 2
            py = size * 0.24 + math.sin(ang) * sp * tr - size * 0.12 * t2 - size * fy
            return f'transform:translate({px:.1f}px,{py:.1f}px) scale({1 - 0.7 * u:.3f});opacity:{(1 - u) ** 1.3:.3f}'
        n4, c = kf(fn, P, 120); css.append(c)
        emb.append(pivot(cx, base, f'<circle r="{size * 0.022:.2f}" fill="{spark}"/>', n4, P))
    sp_svg, c = sparks_css(0, P, cx, base - size * 0.0 + size * (fy - 1) + size * 0.0, size, spark, tmap=lambda tt: tm(tt) - 1.5)
    css.append(c)
    # Zählwerk
    num = rolling(x + s / 2, y + s * 0.93, s * 0.2, number[0], number[1], lambda tt: tm(tt) - 1.0, P, grad, css)
    clipdef = f'<defs>{clip}</defs>'
    return clipdef + ring + flame + ''.join(emb) + sp_svg + ''.join(fly) + num, ''.join(css)


def rolling(cx, base, fs, a, b, tfun, P, grad, css):
    """RollingNumber: geänderte Ziffern rollen (Einer zuerst, 0,06 s Versatz), gleiche Ziffern wechseln nur die Farbe."""
    sa, sb = str(a), str(b)
    n = max(len(sa), len(sb))
    sa, sb = sa.rjust(n), sb.rjust(n)
    w = fs * 0.62
    x0 = cx - w * n / 2
    gid = f'g{_n[0]}n'
    _n[0] += 1
    out = [f'<linearGradient id="{gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{grad[0]}"/><stop offset="1" stop-color="{grad[1]}"/></linearGradient>']
    h = fs * 1.08
    for i in range(n):
        order = n - 1 - i
        xx = x0 + w * (i + 0.5)
        cid = f'c{_n[0]}d{i}'
        out.append(f'<clipPath id="{cid}"><rect x="{xx - w / 2:.1f}" y="{base - fs * 0.95:.1f}" width="{w:.1f}" height="{h:.1f}"/></clipPath>')
        txt = lambda ch, fill: f'<text x="0" y="0" font-size="{fs:.1f}" font-weight="900" text-anchor="middle" fill="{fill}">{ch.strip()}</text>'
        if sa[i] == sb[i]:
            nm, c = kf(lambda tt, o=order: f'opacity:{window(tfun(tt), o * 0.06, o * 0.06 + 0.22):.3f}', P); css.append(c)
            out.append(f'<g transform="translate({xx:.1f} {base:.1f})">{txt(sa[i], "#E5E5E5")}<g style="animation:{nm} {P}s linear infinite">{txt(sb[i], f"url(#{gid})")}</g></g>')
        else:
            n1, c = kf(lambda tt, o=order: f'transform:translateY({-h * spring(tfun(tt) - o * 0.06, 0.46, 0.62):.2f}px)', P); css.append(c)
            n2, c = kf(lambda tt, o=order: f'transform:translateY({h * (1 - spring(tfun(tt) - o * 0.06, 0.46, 0.62)):.2f}px)', P); css.append(c)
            out.append(f'<g clip-path="url(#{cid})"><g transform="translate({xx:.1f} {base:.1f})">'
                       f'<g style="animation:{n1} {P}s linear infinite">{txt(sa[i], "#E5E5E5")}</g>'
                       f'<g style="animation:{n2} {P}s linear infinite">{txt(sb[i], f"url(#{gid})")}</g></g></g>')
    return ''.join(out)


BUILDERS = {'flame': flame_card, 'ignite': ignite_card}


# ------------------------------------------------------------------ Combo-Blitz (ComboStrikeOverlay)

def bolt_lines(a, b, seed, scale=1.0):
    r = Rand(seed)
    def jag(p, q, rough, depth):
        pts = [p, q]; amp = rough
        for _ in range(depth):
            nx = [pts[0]]
            for i in range(1, len(pts)):
                u, v = pts[i - 1], pts[i]
                dx, dy = v[0] - u[0], v[1] - u[1]
                ln = max(1, math.hypot(dx, dy))
                off = r.range(-1, 1) * amp
                nx.append(((u[0] + v[0]) / 2 - dy / ln * off, (u[1] + v[1]) / 2 + dx / ln * off))
                nx.append(v)
            pts = nx; amp *= 0.55
        return pts
    main = jag(a, b, 130 * scale, 6)
    out = [main]
    for k in range(4):
        i = int(len(main) * (0.22 + 0.17 * k))
        pp = main[min(len(main) - 1, i)]
        side = 1 if k % 2 == 0 else -1
        q = (pp[0] + side * r.range(40, 80) * scale, pp[1] + r.range(40, 90) * scale)
        out.append(jag(pp, q, 26 * scale, 4))
    return out


LEADER = [(0.0, 0.08), (0.035, 0.2), (0.07, 0.27), (0.11, 0.45), (0.15, 0.52), (0.18, 0.7), (0.215, 0.86), (0.235, 1)]
HIT = 0.24


def leader_reach(t):
    r = 0.0
    for tt, f in LEADER:
        if t >= tt:
            r = f
    return r


def strike_alpha(t):
    if t < HIT: return 0
    if t < 0.30: return 1
    if t < 0.34: return 0.18
    if t < 0.42: return 1
    if t < 0.46: return 0.35
    return 1


def poly(pts):
    return 'M' + ' L'.join(f'{x:.1f} {y:.1f}' for x, y in pts)


def combo_card(x, y, s, combo=12):
    P, T0 = 2.4, -0.25
    tm = lambda tt: tt + T0
    css, out = [], []
    sc = s / 600
    bar_y = y + s * 0.1
    tip = (x + s * 0.62, bar_y)
    end = (x + s * 0.42, y + s * 1.02)
    # Leiste
    nb, c = kf(lambda tt: f'opacity:{((1 - window(tm(tt), HIT, HIT + 0.3)) if tm(tt) >= HIT else 0):.2f}', P, 240); css.append(c)
    out.append(f'<rect x="{x + s * 0.08:.1f}" y="{bar_y - 6:.1f}" width="{s * 0.84:.1f}" height="12" rx="6" fill="#E5E5E5"/>'
               f'<rect x="{x + s * 0.08:.1f}" y="{bar_y - 6:.1f}" width="{tip[0] - x - s * 0.08:.1f}" height="12" rx="6" fill="#1CB0F6"/>'
               f'<rect x="{x + s * 0.08:.1f}" y="{bar_y - 6:.1f}" width="{tip[0] - x - s * 0.08:.1f}" height="12" rx="6" fill="#FFFFFF" style="animation:{nb} {P}s linear infinite;opacity:0"/>')
    lines = bolt_lines(tip, end, combo + 11, sc)
    main = lines[0]
    # Leitblitz: Stufen = getrennte Elemente, die zu ihrer Zeit sichtbar werden
    for k, (tt0, f) in enumerate(LEADER):
        n = max(2, int(len(main) * f))
        nm, c = kf(lambda tt, tt0=tt0: f'opacity:{0.55 if tt0 <= tm(tt) < HIT else 0}', P, 240); css.append(c)
        d = poly(main[:n])
        out.append(f'<g style="opacity:0;animation:{nm} {P}s linear infinite"><path d="{d}" fill="none" stroke="#1CB0F6" stroke-opacity=".5" stroke-width="{5 * sc * 2:.1f}" stroke-linecap="round" stroke-linejoin="round"/>'
                   f'<path d="{d}" fill="none" stroke="#84D8FF" stroke-width="{1.6 * sc * 2:.1f}" stroke-linecap="round" stroke-linejoin="round"/></g>')
    # Hauptschlag
    for k, l in enumerate(lines):
        def fn(tt, k=k):
            t = tm(tt)
            if t < HIT: return 'opacity:0'
            fade = (1 - window(t, 0.62, 1.0)) if k == 0 else (1 - window(t, 0.5, 0.7))
            return f'opacity:{strike_alpha(t) * fade:.3f}'
        nm, c = kf(fn, P, 240); css.append(c)
        w = (1 if k == 0 else 0.6) * sc * 2
        d = poly(l)
        out.append(f'<g style="opacity:0;animation:{nm} {P}s linear infinite" fill="none" stroke-linecap="round" stroke-linejoin="round">'
                   f'<path d="{d}" stroke="#1899D6" stroke-width="{9 * w:.1f}"/><path d="{d}" stroke="#1CB0F6" stroke-width="{5.5 * w:.1f}"/>'
                   f'<path d="{d}" stroke="#84D8FF" stroke-width="{2 * w:.1f}"/></g>')
    # Blitzlicht
    nf, c = kf(lambda tt: f'opacity:{(0.5 * (1 - window(tm(tt), HIT, HIT + 0.12)) if tm(tt) >= HIT else 0):.3f}', P, 240); css.append(c)
    out.append(f'<rect x="{x}" y="{y}" width="{s}" height="{s}" fill="#FFFFFF" style="opacity:0;animation:{nf} {P}s linear infinite"/>')
    # Ring + Funken
    nr, c = kf(lambda tt: (lambda t: 'opacity:0' if t < 0 or t > 0.9 else f'r:{(10 + 46 * ease_out(window(t, 0, 0.45))) * sc * 2:.2f}px;stroke-width:{(4 * (1 - window(t, 0, 0.45)) + 0.5) * sc * 2:.2f}px;opacity:{1 - window(t, 0, 0.45):.3f}')(tm(tt) - HIT), P, 240); css.append(c)
    out.append(f'<circle cx="{tip[0]:.1f}" cy="{tip[1]:.1f}" r="1" fill="none" stroke="#1CB0F6" style="opacity:0;animation:{nr} {P}s linear infinite"/>')
    r = Rand(77)
    for i in range(8):
        ang = i / 8 * 2 * math.pi + r.range(-0.3, 0.3); sp = r.range(140, 260) * sc * 2
        def fn(tt, ang=ang, sp=sp):
            t = tm(tt) - HIT
            if t < 0 or t > 0.9: return 'opacity:0'
            t2 = min(t, 0.6)
            px = math.cos(ang) * sp * (1 - math.exp(-4 * t2)) / 4
            py = math.sin(ang) * sp * (1 - math.exp(-4 * t2)) / 4 + 260 * sc * 2 * t2 * t2
            return f'transform:translate({px:.1f}px,{py:.1f}px);opacity:{1 - window(t, 0.15, 0.6):.3f}'
        nm, c = kf(fn, P, 240); css.append(c)
        out.append(pivot(tip[0], tip[1], '<circle r="2.6" fill="#84D8FF"/>', nm, P))
    # Schriftzug
    home = (x + s / 2, y + s * 0.5)
    def lab(tt):
        t = tm(tt)
        t0 = t - (HIT + 0.02)
        if t0 < 0: return 'opacity:0'
        e = spring(t0, 0.42, 0.62); v = spring_vel(t0, 0.42, 0.62)
        sx, sy = squash(0.03 * v - 0.12 * window(t0, 0.32, 0.38) * (1 - window(t0, 0.38, 0.55)))
        g = 0.25 + 0.75 * clamp01(e * 1.15)
        lv = window(t, 1.38, 1.6)
        ex = 1 + 0.08 * (lv / 0.35) if lv < 0.35 else 1.08 * (1 - ease_in((lv - 0.35) / 0.65))
        px = tip[0] + (home[0] - tip[0]) * e; py = tip[1] + (home[1] - tip[1]) * e
        rot = -3 - 14 * (1 - spring(t0, 0.5, 0.45))
        return tf(px, py, g * sx * ex, g * sy * ex, rot) + ';opacity:1'
    nl, c = kf(lab, P, 240); css.append(c)
    fs = s * 0.13
    txt = (f'<g style="transform-box:view-box;transform-origin:0 0;animation:{nl} {P}s linear infinite;opacity:0">'
           f'<text y="{fs * 0.35:.1f}" font-size="{fs:.1f}" font-weight="900" text-anchor="middle" fill="#FFFFFF" stroke="#1CB0F6" stroke-width="{fs * 0.16:.1f}" paint-order="stroke" stroke-linejoin="round">COMBO x{combo}</text></g>')
    out.append(txt)
    return ''.join(out), ''.join(css)


BUILDERS['combo'] = combo_card


# ------------------------------------------------------------------ Lektion: Perfekt-Band, Anfeuern, Reinschauen

def perfect_leave(t):
    u = window(t, 1.5, 1.8)
    if u <= 0: return 1
    return 1 + 0.06 * u / 0.3 if u < 0.3 else 1.06 * (1 - ease_in((u - 0.3) / 0.7))


def perfect_card(x, y, s):  # Band: Feder 0,45 s
    P, T0 = 2.6, -0.2
    tm = lambda tt: tt + T0
    css, out = [], []
    cx, cy = x + s / 2, y + s * 0.46
    thick, L = s * 0.3, s * 2.2
    cid = f'pc{_n[0]}'; _n[0] += 1
    def clip(tt):
        t = tm(tt)
        un = min(1.02, spring(t, 0.45, 0.86)); pu = ease_in(window(t, 1.55, 1.85))
        lead, tail = -L / 2 + L * un, -L / 2 + L * pu
        return f'transform:translateX({tail + L / 2:.1f}px) scaleX({max(0.0005, (lead - tail) / L):.4f})'
    n1, c = kf(clip, P, 120); css.append(c)
    def roll(tt):
        t = tm(tt); un = spring(t, 0.45, 0.86)
        d = max(0, 1 - un * 1.05)
        return f'transform:translateX({-L / 2 + L * min(1.02, un):.1f}px) scaleX({max(0.0005, d):.3f});opacity:{1 if d > 0.02 else 0}'
    n2, c = kf(roll, P, 120); css.append(c)
    band = (f'<clipPath id="{cid}"><rect x="0" y="{-thick:.1f}" width="{L:.1f}" height="{thick * 2:.1f}" style="transform-box:view-box;transform-origin:0 0;animation:{n1} {P}s linear infinite"/></clipPath>'
            f'<g transform="translate({cx:.1f} {cy:.1f}) rotate(-15)"><g transform="translate({-L / 2:.1f} 0)"><g clip-path="url(#{cid})">'
            f'<rect x="0" y="{-thick * 0.85:.1f}" width="{L:.1f}" height="{thick * 1.55:.1f}" fill="#CCFAFF"/>'
            f'<rect x="0" y="{-thick * 0.52:.1f}" width="{L:.1f}" height="{thick * 1.24:.1f}" fill="#CCFAFF"/>'
            f'<rect x="0" y="{-thick / 2:.1f}" width="{L:.1f}" height="{thick:.1f}" fill="#38EDFF"/></g></g>'
            f'<g style="transform-box:view-box;transform-origin:0 0;animation:{n2} {P}s linear infinite"><rect x="{-thick * 0.21:.1f}" y="{-thick * 0.8:.1f}" width="{thick * 0.42:.1f}" height="{thick * 1.6:.1f}" rx="{thick * 0.21:.1f}" fill="#1FCFE6"/>'
            f'<rect x="{-thick * 0.13:.1f}" y="{-thick * 0.7:.1f}" width="{thick * 0.08:.1f}" height="{thick * 1.4:.1f}" rx="2" fill="#FFFFFF" opacity=".45"/></g></g>')
    out.append(band)
    # Konfetti aus dem Aufprall
    r = Rand(7507)
    cols = ['#38EDFF', '#1CB0F6', '#FFFFFF', '#84D8FF', '#FFC800']
    for i in range(26):
        ang = r.range(-math.pi * 0.95, -math.pi * 0.05); sp = r.range(500, 950) * s / 800
        fw = r.range(4, 7); sz = r.range(8, 15) * s / 600; rot0 = r.range(0, 180); rs = r.range(-260, 260); fl = r.range(9, 15)
        def fn(tt, ang=ang, sp=sp, fw=fw, rot0=rot0, rs=rs, fl=fl, i=i):
            t = tm(tt) - 0.5
            if t <= 0 or t >= 1.4: return 'opacity:0'
            tr = (1 - math.exp(-2.6 * t)) / 2.6
            px = math.cos(ang) * sp * tr + 30 * s / 800 * math.sin(t * fw + i)
            py = math.sin(ang) * sp * tr + 520 * s / 800 * t * t * 0.5
            return tf(px, py, max(0.12, abs(math.cos(t * fl + i))), 1, rot0 + t * rs) + f';opacity:{1 - window(t, 0.9, 1.4):.3f}'
        nm, c = kf(fn, P, 120); css.append(c)
        out.append(pivot(cx, cy - s * 0.02, f'<rect x="{-sz / 2:.1f}" y="{-sz * 0.35:.1f}" width="{sz:.1f}" height="{sz * 0.7:.1f}" rx="1.5" fill="{cols[i % 5]}"/>', nm, P))
    # Sticker
    fig = s * 0.5
    def st(tt):
        t1 = tm(tt) - 0.3
        if t1 < 0: return 'opacity:0'
        fall = ease_in(window(t1, 0, 0.2))
        k = -0.16 * (1 - spring(t1 - 0.2, 0.34, 0.42)) if t1 >= 0.2 else 0
        sx, sy = squash(k)
        sc = 1.6 - 0.6 * fall if t1 < 0.2 else 1
        rot = -24 + 14 * fall if t1 < 0.2 else -10 * (1 - spring(t1 - 0.2, 0.5, 0.35))
        lv = perfect_leave(tm(tt))
        return tf(0, 0, sc * sx * lv, sc * sy * lv, rot) + f';opacity:{clamp01(t1 / 0.06):.2f}'
    nm, c = kf(st, P, 120); css.append(c)
    out.append(pivot(cx, cy - s * 0.04, art('piks-sticker', -fig / 2, -fig / 2, fig, fig), nm, P))
    # Stempel-Zeilen
    for j, (word, d) in enumerate([('Perfekte', 0.62), ('Lektion!', 0.74)]):
        def fn(tt, d=d):
            t = tm(tt) - d
            if t < 0: return 'opacity:0'
            fall = ease_in(window(t, 0, 0.13))
            k = -0.14 * (1 - spring(t - 0.13, 0.3, 0.4)) if t >= 0.13 else 0
            sx, sy = squash(k)
            sc = (1.7 - 0.7 * fall if t < 0.13 else 1) * perfect_leave(tm(tt))
            return tf(0, 0, sc * sx, sc * sy) + f';opacity:{clamp01(t / 0.05):.2f}'
        nm, c = kf(fn, P, 120); css.append(c)
        fs = s * 0.12
        out.append(pivot(cx, y + s * (0.8 + 0.12 * j), f'<text y="{fs * 0.35:.1f}" font-size="{fs:.1f}" font-weight="900" text-anchor="middle" fill="#1CB0F6">{word}</text>', nm, P))
    return ''.join(out), ''.join(css)


def cheer_card(x, y, s):
    P, T0 = 2.0, -0.2
    tm = lambda tt: tt + T0
    css, out = [], []
    cx, base = x + s / 2, y + s * 0.95
    fig = s * 0.5
    # Blitze (V-förmig, an bei Landung)
    on = lambda t: (0.36 < t < 0.48) or (0.56 < t < 0.66) or t > 0.76
    nb, c = kf(lambda tt: f'opacity:{1 if on(tm(tt)) else 0}', P, 240); css.append(c)
    r = Rand(7366)
    paths = []
    ccx, ccy = cx, base - fig * 0.55
    for i, a in enumerate([-160, -135, -112, -68, -45, -20, 200, -10]):
        rad = math.radians(a); r0 = (120 + r.range(0, 30)) * s / 700; ln = r.range(70, 120) * s / 700
        pts = []
        for k in range(5):
            d = r0 + ln * k / 4
            wob = (1 if k % 2 == 0 else -1) * r.range(6, 14) * (0 if k in (0, 4) else 1) * s / 700
            pts.append((ccx + math.cos(rad) * d * 1.3 - math.sin(rad) * wob, ccy + math.sin(rad) * d + math.cos(rad) * wob))
        for k in range(4):
            wdt = max(1.5, (12 - 2.4 * k) * (1 if i % 2 == 0 else 0.7) * s / 700)
            paths.append(f'<path d="M{pts[k][0]:.1f} {pts[k][1]:.1f} L{pts[k + 1][0]:.1f} {pts[k + 1][1]:.1f}" stroke="#1CB0F6" stroke-width="{wdt:.1f}" stroke-linecap="round"/>')
    out.append(f'<g style="opacity:0;animation:{nb} {P}s linear infinite">{"".join(paths)}</g>')
    # Wort
    def wd(tt):
        t = tm(tt); w = spring(t - 0.42, 0.4, 0.5)
        if t < 0.42: return 'opacity:0'
        return tf(0, s * 0.13 * (1 - w), 0.4 + 0.6 * w, 0.4 + 0.6 * w, -8 * (1 - spring(t - 0.42, 0.5, 0.4))) + f';opacity:{clamp01(w * 4):.2f}'
    nw, c = kf(wd, P, 120); css.append(c)
    fs = s * 0.13
    out.append(pivot(cx, y + s * 0.3, f'<text y="{fs * 0.35:.1f}" font-size="{fs:.1f}" font-weight="900" text-anchor="middle" fill="#1CB0F6">Wahnsinn!</text>', nw, P))
    # Piks
    def pk(tt):
        t = tm(tt); u = window(t, 0, 0.36)
        fk = 0.14 * (1 - u) * (1 if t < 0.36 else 0)
        ld = -0.2 * (1 - spring(t - 0.36, 0.32, 0.32)) if t >= 0.36 else 0
        sx, sy = squash(fk + ld)
        yy = (1 - ease_out(u)) * s * 0.55 - arc(u, s * 0.1)
        return tf(0, yy, sx, sy)
    npk, c = kf(pk, P, 120); css.append(c)
    out.append(pivot(cx, base, art('piks-zap', -fig / 2, -fig, fig, fig), npk, P))
    return ''.join(out), ''.join(css)


def peek_slide(t):
    peek = spring(t, 0.34, 0.7); come = spring(t - 0.5, 0.42, 0.62); out = ease_in(window(t, 2.25, 2.55))
    return (-1.05 + 0.62 * peek + 0.43 * come) * (1 - out) + (-1.05) * out


def peek_tilt(t):
    peek = spring(t - 0.1, 0.3, 0.6); come = spring(t - 0.55, 0.46, 0.5)
    nod = math.sin(window(t, 0.95, 1.35) * math.pi) * 6
    lean = math.sin(window(t, 2.15, 2.27) * math.pi) * 5
    return (-6 * peek + 28 * come + nod + lean) * (1 - window(t, 2.25, 2.55))


def peek_card(x, y, s):
    P, T0 = 3.0, -0.2
    tm = lambda tt: tt + T0
    css, out = [], []
    fig = s * 0.55
    px, py = x - fig * 0.28, y + s * 0.78
    n1, c = kf(lambda tt: tf(tx=fig * peek_slide(tm(tt)), rot=peek_tilt(tm(tt))), P, 120); css.append(c)
    out.append(pivot(px, py, art('piks-think', 0, -fig, fig, fig), n1, P))
    def bub(tt):
        t = tm(tt)
        b = spring(t - 0.75, 0.4, 0.6) * (1 - ease_in(window(t, 2.12, 2.28)))
        return tf(sx=max(0.001, b), sy=max(0.001, b)) + f';opacity:{clamp01(b * 3):.2f}'
    n2, c = kf(bub, P, 120); css.append(c)
    bw, bh = s * 0.5, s * 0.26
    out.append(pivot(x + s * 0.44, y + s * 0.42, f'<rect x="0" y="{-bh / 2:.1f}" width="{bw:.1f}" height="{bh:.1f}" rx="12" fill="#FFFFFF" stroke="#E5E5E5" stroke-width="2"/>'
                     f'<path d="M1 -6 L-9 0 L1 6" fill="#FFFFFF" stroke="#E5E5E5" stroke-width="2" stroke-linejoin="round"/><rect x="1.5" y="-5" width="3" height="10" fill="#FFFFFF"/>'
                     f'<rect x="12" y="{-bh * 0.22:.1f}" width="{bw * 0.7:.1f}" height="5" rx="2.5" fill="#AFAFAF"/><rect x="12" y="{bh * 0.08:.1f}" width="{bw * 0.5:.1f}" height="5" rx="2.5" fill="#AFAFAF"/>', n2, P))
    return ''.join(out), ''.join(css)


BUILDERS.update({'perfect': perfect_card, 'cheer': cheer_card, 'peek': peek_card})


# ------------------------------------------------------------------ übrige Animationen (je eigene Formel wie im Swift-Code)

def _rel(name, x, y, w, h, **kw):
    return art(name, x, y, w, h, **kw)


def chest_open_card(x, y, s, rarity='episch'):
    """ChestOpenView + ChestView: rütteln ×3, ducken, Sprung, Deckel in der Luft, Landung, Licht + Kegel."""
    P, T0 = 3.0, -0.3
    tm = lambda tt: tt + T0
    css, out = [], []
    w = s * 0.56; h = w * 112 / 120
    cx, base = x + s / 2, y + s * 0.86
    def rattle(t):
        r = 0
        for a, b, amp in [(0.0, 0.12, 3), (0.18, 0.32, 5), (0.38, 0.55, 8)]:
            if a <= t < b:
                r += amp * math.sin(2 * math.pi * 16 * (t - a)) * (1 - (t - a) / (b - a))
        return r
    def sqk(t):
        if t < 0.55: return 0
        if t < 0.68: return -0.18 * ease_out(window(t, 0.55, 0.68))
        if t < 1.22: return 0.16 * (1 - window(t, 0.68, 0.92))
        return -0.17 * (1 - spring(t - 1.22, 0.3, 0.38))
    lift = lambda t: arc(window(t, 0.68, 1.22), 70) * s / 400
    # Licht (Hintergrund)
    nl, c = kf(lambda tt: f'opacity:{ease_out(window(tm(tt), 1.22, 1.6)):.3f}', P); css.append(c)
    out.append(f'<rect x="{x}" y="{y}" width="{s}" height="{s}" fill="#CE82FF" style="opacity:0;animation:{nl} {P}s linear infinite"/>')
    # Schatten
    ns, c = kf(lambda tt: f'transform:scaleX({1 - lift(tm(tt)) / (260 * s / 400):.3f})', P); css.append(c)
    out.append(pivot(cx, base + 4, f'<rect x="{-w * 0.33:.1f}" y="-6" width="{w * 0.66:.1f}" height="12" rx="6" fill="#000" opacity=".1"/>', ns, P))
    # Lichtkegel
    def cone(tt):
        t = tm(tt)
        return f'transform:translateY({-lift(t):.1f}px) scaleY({max(0.001, spring(t - 1.25, 0.45, 0.7)):.3f});opacity:{window(t, 0.82, 1.0):.2f}'
    nc, c = kf(cone, P); css.append(c)
    gid = f'cg{_n[0]}'; _n[0] += 1
    cones = (f'<linearGradient id="{gid}" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>'
             f'<path d="M{-w * .3:.1f} 0 L{-w * .04:.1f} 0 L{-w * .36:.1f} {-w * 1.0:.1f} L{-w * .92:.1f} {-w * .86:.1f}Z M{w * .04:.1f} 0 L{w * .3:.1f} 0 L{w * .92:.1f} {-w * .86:.1f} L{w * .36:.1f} {-w * 1.0:.1f}Z" fill="url(#{gid})"/>')
    out.append(pivot(cx, base - h * 0.5, cones, nc, P))
    # Truhe mit Deckel
    def lid(tt):
        sn = tm(tt) - 0.8
        if sn < 0: return 'transform:none'
        e = spring(sn, 0.36, 0.42); r = spring(sn - 0.02, 0.5, 0.35)
        return f'transform:translate(0px,{-20 * e:.2f}px) rotate({-18 * r:.2f}deg)'
    nd, c = kf(lid, P); css.append(c)
    chest = art(f'chest-{rarity}', -w / 2, -h, w, h, parts={'ch-lid': f'transform-box:view-box;transform-origin:104px 66px;animation:{nd} {P}s linear infinite'})
    def body(tt):
        t = tm(tt); sx, sy = squash(sqk(t))
        return tf(0, -lift(t), sx, sy, rattle(t))
    nb, c = kf(body, P, 180); css.append(c)
    out.append(pivot(cx, base, chest, nb, P))
    return ''.join(out), ''.join(css)


def chest_ready_card(x, y, s, rarity='mega'):
    P = 3.4
    w = s * 0.6; h = w * 112 / 120
    cx, base = x + s / 2, y + s * 0.8
    def fn(t):
        k1, k2 = window(t, 2.5, 2.72), window(t, 2.84, 3.02)
        return tf(0, -(arc(k1, 0.06) + arc(k2, 0.04)) * h, 1, 1, -5 * math.sin(k1 * math.pi) + 4 * math.sin(k2 * math.pi))
    n, c = kf(fn, P, 120)
    def tw(t):
        k = math.sin(window(t, 1.2, 1.9) * math.pi)
        return f'transform:rotate({45 * k:.1f}deg) scale({0.3 + 0.7 * k:.3f});opacity:{k:.3f}'
    n2, c2 = kf(tw, P)
    chest = art(f'chest-{rarity}', -w / 2, -h, w, h, parts={'ch-tw': f'transform-origin:50% 50%;animation:{n2} {P}s linear infinite'})
    return pivot(cx, base, chest, n, P), c + c2


def coins_fly_card(x, y, s):
    P = 2.2
    css, out = [], []
    fx, fy = x + s * 0.3, y + s * 0.75
    tx, ty = x + s * 0.82, y + s * 0.14
    out.append(art('il-xp', tx - 14, ty - 14, 28, 28))
    for i in range(6):
        r = Rand(1000 + i * 7919); spread = r.range(-60, 60) * s / 300; lf = r.range(60, 110) * s / 300
        cxp, cyp = (fx + tx) / 2 + spread, min(fy, ty) - lf + s * 0.25
        def fn(tt, i=i, cxp=cxp, cyp=cyp):
            u = (tt - 0.2 - i * 0.09) / 0.75
            if u <= 0 or u >= 1: return 'opacity:0'
            e = ease_out(u / 0.45) * 0.45 if u < 0.45 else 0.45 + 0.55 * ease_in((u - 0.45) / 0.55)
            a, b = 1 - e, e
            px = a * a * fx + 2 * a * b * cxp + b * b * tx; py = a * a * fy + 2 * a * b * cyp + b * b * ty
            sc = (1.15 - 0.55 * u) * (ease_out(u / 0.12) if u < 0.12 else 1)
            return tf(px, py, sc * (abs(math.cos(u * math.pi * 3 + i)) * 0.75 + 0.25), sc) + ';opacity:1'
        n, c = kf(fn, P, 120); css.append(c)
        out.append(f'<g style="transform-box:view-box;transform-origin:0 0;opacity:0;animation:{n} {P}s linear infinite">{art("xp", -15, -15, 30, 30)}</g>')
    # Ziel hüpft bei jeder Ankunft
    def bump(tt):
        k = 0
        for i in range(6):
            k = max(k, math.sin(window(tt, 0.2 + i * 0.09 + 0.75, 0.2 + i * 0.09 + 0.95) * math.pi))
        return f'transform:scale({1 + 0.25 * k:.3f})'
    n, c = kf(bump, P, 160); css.append(c)
    out.append(pivot(tx + 26, ty, f'<text y="6" font-size="17" font-weight="900" fill="#CD7900" text-anchor="start">120</text>', n, P))
    return ''.join(out), ''.join(css)


def count_card(x, y, s):
    P = 2.6
    css = []
    out = [art('il-xp', x + s * 0.1, y + s * 0.36, s * 0.26, s * 0.26)]
    return out[0] + rolling(x + s * 0.64, y + s * 0.58, s * 0.24, 129, 175, lambda tt: tt - 0.3, P, ('#FFC800', '#CD7900'), css), ''.join(css)


def confetti_card(x, y, s):
    P = 3.0
    css, out = [], []
    cols = ['#FFC800', '#89E219', '#1CB0F6', '#FF4B4B', '#CE82FF', '#FF9600']
    r = Rand(1234)
    for i in range(26):
        px0 = r.range(0.15, 0.85); vx = r.range(-260, 260); vy = r.range(-1250, -650); spin = r.range(-7, 7); ph = r.range(0, 6.28)
        pw = r.range(6, 11); ph2 = r.range(4, 7)
        k, g, sc = 1.6, 1100.0, s / 700
        def fn(tt, px0=px0, vx=vx, vy=vy, spin=spin, ph=ph):
            t = tt - 0.2
            if t < 0: return 'opacity:0'
            d = (1 - math.exp(-k * t)) / k
            px = x + s * px0 + (vx * d + 22 * math.sin(2.3 * t + ph) * min(1, t)) * sc
            py = y + s * 0.95 + (vy * d + g / k * (t - d)) * sc
            fade = max(0, 1 - (t - 2.0) / 0.6) if t > 2.0 else 1
            return tf(px, py, 1, abs(math.cos(ph + t * 5)) * 0.8 + 0.2, math.degrees(ph + spin * t)) + f';opacity:{fade:.2f}'
        n, c = kf(fn, P, 120); css.append(c)
        out.append(f'<g style="transform-box:view-box;transform-origin:0 0;opacity:0;animation:{n} {P}s linear infinite"><rect x="{-pw / 2:.1f}" y="{-ph2 / 2:.1f}" width="{pw:.1f}" height="{ph2:.1f}" rx="1.5" fill="{cols[i % 6]}"/></g>')
    return ''.join(out), ''.join(css)


def twinkle_card(x, y, s):
    P = 2.4
    css, out = [], []
    for i, (dx, dy, k, at) in enumerate([(0.3, 0.32, 0.3, 0.1), (0.68, 0.42, 0.38, 0.9), (0.45, 0.72, 0.22, 1.5), (0.78, 0.76, 0.18, 0.5)]):
        def fn(t, at=at):
            u = t - at
            kk = 0 if u < 0 or u > 0.65 else (ease_out(u / 0.15) if u < 0.15 else 1 - ease_in((u - 0.15) / 0.5))
            return f'transform:rotate({45 * clamp01(u / 0.65):.1f}deg) scale({0.2 + 0.9 * kk:.3f});opacity:{kk:.3f}'
        n, c = kf(fn, P, 120); css.append(c)
        sz = s * k
        out.append(pivot(x + s * dx, y + s * dy, art('spark', -sz / 2, -sz / 2, sz, sz), n, P))
    return ''.join(out), ''.join(css)


def boost_card(x, y, s, minutes=30):
    P, T0 = 3.0, -0.2
    tm = lambda tt: tt + T0
    css, out = [], []
    cx, cy = x + s / 2, y + s * 0.5
    R = s * 0.4
    out.append(f'<rect x="{x}" y="{y}" width="{s}" height="{s}" fill="#7648BC"/><circle cx="{cx}" cy="{cy}" r="{R:.1f}" fill="none" stroke="#fff" stroke-opacity=".18" stroke-width="8"/>')
    circ = 2 * math.pi * R
    tgt = min(1, minutes / 30)
    n, c = kf(lambda tt: f'stroke-dashoffset:{circ * (1 - tgt * ease_in_out(window(tm(tt), 0.5, 1.6))):.1f}', P); css.append(c)
    out.append(f'<circle cx="{cx}" cy="{cy}" r="{R:.1f}" fill="none" stroke="#FFC800" stroke-width="8" stroke-linecap="round" stroke-dasharray="{circ:.1f}" '
               f'transform="rotate(-90 {cx} {cy})" style="animation:{n} {P}s linear infinite"/>')
    vs = s * 0.5
    def jar(tt):
        t = tm(tt)
        if t < 0.1: return 'opacity:0'
        fly = window(t, 0.1, 0.62)
        land = -0.18 * (1 - spring(t - 0.62, 0.3, 0.4)) if t >= 0.62 else 0.1 * (1 - fly)
        sx, sy = squash(land)
        t2 = max(0, t - 0.62)
        rot = 360 * ease_in_out(fly) if t < 0.62 else 9 * math.exp(-3 * t2) * math.sin(2 * math.pi * 1.6 * t2) + 3 * noise(t * 0.6, 2)
        return tf(0, -arc(fly, s * 0.35), sx, sy, rot) + ';opacity:1'
    n, c = kf(jar, P, 180); css.append(c)
    out.append(pivot(cx, cy + vs * 0.45, art('il-jar', -vs / 2, -vs, vs, vs), n, P))
    return ''.join(out), ''.join(css)


def strip_card(x, y, s):
    P = 5.0
    css = []
    w, h = s * 0.9, 34
    x0, y0 = x + s * 0.05, y + s / 2 - h / 2
    n, c = kf(lambda t: f'transform:scaleX({0.7 - 0.06 * t / P:.4f})', P); css.append(c)
    n2, c2 = kf(lambda t: f'transform:translateX({-60 + ease_in_out(min(1, t / 1.2)) * (w + 120):.1f}px) skewX(-20deg)', P); css.append(c2)
    cid = f'sc{_n[0]}'; _n[0] += 1
    svg = (f'<clipPath id="{cid}"><rect x="{x0:.1f}" y="{y0:.1f}" width="{w:.1f}" height="{h}" rx="12"/></clipPath>'
           f'<rect x="{x0:.1f}" y="{y0 + 4:.1f}" width="{w:.1f}" height="{h}" rx="12" fill="#4A2A8C"/>'
           f'<g clip-path="url(#{cid})"><rect x="{x0:.1f}" y="{y0:.1f}" width="{w:.1f}" height="{h}" fill="#5B33A7"/>'
           f'<g transform="translate({x0:.1f} 0)"><rect x="0" y="{y0:.1f}" width="{w:.1f}" height="{h}" fill="#9A6BE0" style="transform-box:view-box;transform-origin:0 0;animation:{n} {P}s linear infinite"/></g>'
           f'<g transform="translate({x0:.1f} 0)"><rect x="0" y="{y0 - 10:.1f}" width="22" height="{h + 20}" fill="#fff" opacity=".35" style="transform-box:fill-box;transform-origin:50% 50%;animation:{n2} {P}s linear infinite"/></g></g>'
           + art('il-flask-15', x0 + 4, y0 + 3, 28, 28)
           + f'<text x="{x0 + 38:.1f}" y="{y0 + 22:.1f}" font-size="14" font-weight="900" fill="#fff">×1,5 XP</text>'
           f'<text x="{x0 + w - 8:.1f}" y="{y0 + 22:.1f}" font-size="14" font-weight="900" fill="#fff" text-anchor="end">12:40</text>')
    return svg, ''.join(css)


def coin_card(x, y, s):
    P = 2.0
    def fn(tt):
        t = tt - 0.3
        air = window(t, 0, 0.42)
        k = -0.2 * (1 - spring(t - 0.42, 0.28, 0.4)) if t >= 0.42 else 0
        sx, sy = squash(k)
        flip = abs(math.cos(math.radians(360 * ease_out(air))))
        return tf(0, -arc(air, s * 0.25), sx * max(0.04, flip), sy)
    n, c = kf(fn, P, 160)
    sz = s * 0.42
    return pivot(x + s / 2, y + s * 0.78, art('il-coin-5', -sz / 2, -sz, sz, sz), n, P), c


def shimmer_card(x, y, s):
    P = 3.5
    n, c = kf(lambda t: f'transform:translateX({(-0.5 + ease_in_out(min(1, t / 0.9)) * 1.9) * s:.1f}px) skewX(-30deg)', P)
    cid = f'gs{_n[0]}'; _n[0] += 1
    return (f'<clipPath id="{cid}"><rect x="{x + 10}" y="{y + s * 0.3:.1f}" width="{s - 20}" height="{s * 0.4:.1f}" rx="16"/></clipPath>'
            f'<g clip-path="url(#{cid})"><rect x="{x}" y="{y}" width="{s}" height="{s}" fill="#FFF5D3"/>'
            f'<g transform="translate({x} 0)"><g style="transform-box:view-box;transform-origin:0 0;animation:{n} {P}s linear infinite"><rect x="0" y="{y:.1f}" width="{s * 0.14:.1f}" height="{s}" fill="#FFE9A6"/><rect x="{s * 0.2:.1f}" y="{y:.1f}" width="{s * 0.06:.1f}" height="{s}" fill="#FFE9A6"/></g></g></g>'
            + art('il-chest', x + 18, y + s * 0.37, s * 0.26, s * 0.26)), c


def progress_card(x, y, s):
    P = 3.0
    css = []
    w = s * 0.84; x0 = x + s * 0.08; cy = y + s / 2
    steps = [(0.3, 0.25), (1.2, 0.55), (2.1, 0.8)]
    def val(t):
        v = 0.1
        for at, to in steps:
            if t >= at:
                v = v + (to - v) * spring(t - at, 0.5, 0.6)
        return v
    n, c = kf(lambda t: f'transform:scaleX({val(t):.4f})', P, 180); css.append(c)
    def fl(t):
        f = 0
        for at, _ in steps:
            if t >= at:
                f = max(f, 0.35 * (1 - window(t, at + 0.12, at + 0.57)))
        return f'opacity:{f:.3f}'
    n2, c = kf(fl, P, 180); css.append(c)
    svg = (f'<rect x="{x0:.1f}" y="{cy - 9:.1f}" width="{w:.1f}" height="18" rx="9" fill="#E5E5E5"/>'
           f'<g transform="translate({x0:.1f} 0)"><g style="transform-box:view-box;transform-origin:0 0;animation:{n} {P}s linear infinite">'
           f'<rect x="0" y="{cy - 9:.1f}" width="{w:.1f}" height="18" rx="9" fill="#58CC02"/><rect x="8" y="{cy - 5:.1f}" width="{w - 16:.1f}" height="4" rx="2" fill="#fff" opacity=".2"/>'
           f'<rect x="0" y="{cy - 9:.1f}" width="{w:.1f}" height="18" rx="9" fill="#fff" style="opacity:0;animation:{n2} {P}s linear infinite"/></g></g>')
    return svg, ''.join(css)


def speak_card(x, y, s):
    P = 3.0
    css, out = [], []
    cx, cy = x + s / 2, y + s / 2
    bw = s * 0.86
    out.append(f'<rect x="{cx - bw / 2:.1f}" y="{cy - 30:.1f}" width="{bw:.1f}" height="64" rx="16" fill="#189EDF"/><rect x="{cx - bw / 2:.1f}" y="{cy - 34:.1f}" width="{bw:.1f}" height="64" rx="16" fill="#1CB0F6"/>')
    # Pegel: Silben (schneller Anstieg, langsames Abklingen)
    def lvl(t):
        v = 0
        for at in [0.2, 0.55, 0.8, 1.3, 1.6, 2.1, 2.35]:
            if t >= at:
                d = t - at
                v = max(v, (d / 0.06 if d < 0.06 else math.exp(-(d - 0.06) / 0.35 * 2.3)) * (0.6 + 0.4 * ((at * 7) % 1)))
        return v
    for i in range(9):
        env = 1 - abs(i - 4) / 4 * 0.5
        def fn(t, i=i, env=env):
            wob = 0.55 + 0.45 * noise(t * 4.7, i * 1.37)
            hgt = 15 + clamp01(max(0.22, lvl(t))) * env * wob * 15 + env * 4
            return f'transform:scaleY({hgt / 34:.3f})'
        n, c = kf(fn, P, 180); css.append(c)
        bx = cx - 4 * 13 + i * 13
        out.append(pivot(bx, cy - 2, '<rect x="-3" y="-17" width="6" height="34" rx="3" fill="#fff"/>', n, P))
    return ''.join(out), ''.join(css)


def feedback_card(x, y, s):
    P = 2.6
    css, out = [], []
    n, c = kf(lambda t: f'transform:translateY({s * 0.5 * (1 - spring(t - 0.2, 0.38, 0.72)):.1f}px)', P, 120); css.append(c)
    def icon(t):
        e = spring(t - 0.25, 0.42, 0.5)
        sh = window(t, 0.57, 1.02)
        dx = 7 * math.sin(sh * math.pi * 6) * (1 - sh) if t > 0.57 else 0
        return tf(dx, 0, max(0.001, 0.2 + 0.8 * e), max(0.001, 0.2 + 0.8 * e), -90 * (1 - e))
    n2, c = kf(icon, P, 160); css.append(c)
    cid = f'fb{_n[0]}'; _n[0] += 1
    ix, iy = x + s * 0.2, y + s * 0.72
    out.append(f'<clipPath id="{cid}"><rect x="{x}" y="{y}" width="{s}" height="{s}"/></clipPath><g clip-path="url(#{cid})"><g style="animation:{n} {P}s linear infinite">'
               f'<rect x="{x}" y="{y + s * 0.5:.1f}" width="{s}" height="{s * 0.5:.1f}" fill="#FFDFE0"/>'
               + pivot(ix, iy, f'<circle r="{s * 0.1:.1f}" fill="#FF4B4B"/>' + art('gl-x', -s * 0.05, -s * 0.05, s * 0.1, s * 0.1, mono=True), n2, P)
               + f'<text x="{x + s * 0.36:.1f}" y="{iy + 5:.1f}" font-size="{s * 0.075:.1f}" font-weight="900" fill="#EA2B2B">Richtige Lösung:</text></g></g>')
    return ''.join(out), ''.join(css)


def blink_card(x, y, s, kind='piks'):
    P = 5.0
    times = [(1.1, False), (3.2, True), (4.4, False)]
    def fn(t):
        on = any(at <= t < at + 0.12 or (dbl and at + 0.22 <= t < at + 0.33) for at, dbl in times)
        return f'opacity:{1 if on else 0}'
    n, c = kf(fn, P, 300)
    sz = s * 0.8
    a = art(f'{kind}-idle', x + s * 0.1, y + s * 0.1, sz, sz)
    b = art(f'{kind}-blink', x + s * 0.1, y + s * 0.1, sz, sz)
    return a + f'<g style="opacity:0;animation:{n} {P}s linear infinite"><rect x="{x}" y="{y}" width="{s}" height="{s}" fill="#F7F7F7"/>{b}</g>', c


def moods_card(x, y, s, kind='flitz'):
    moods = ['idle', 'happy', 'cheer', 'think']
    P = 1.4 * len(moods)
    css, out = [], []
    sz = s * 0.78
    for i, m in enumerate(moods):
        def fn(tt, i=i):
            t = (tt - i * 1.4) % P
            vis = t < 1.4
            if not vis: return 'opacity:0'
            if t < 0.38:
                u = t / 0.38
                fr = [(0, 0.92), (0.3, 1.05), (0.75, 0.97), (1, 1)]
                k = 1
                for (a0, v0), (a1, v1) in zip(fr, fr[1:]):
                    if a0 <= u <= a1:
                        q = (u - a0) / (a1 - a0); q = q * q * (3 - 2 * q); k = v0 + (v1 - v0) * q
                return tf(0, -arc(window(t, 0.08, 0.3), sz * 0.035), k, 2 - k) + ';opacity:1'
            return 'opacity:1;transform:none'
        n, c = kf(fn, P, 240); css.append(c)
        out.append(f'<g style="opacity:0;animation:{n} {P}s linear infinite"><rect x="{x}" y="{y}" width="{s}" height="{s}" fill="#F7F7F7"/>'
                   + pivot(x + s / 2, y + s * 0.9, art(f'{kind}-{m}', -sz / 2, -sz, sz, sz), n + 'x', P).replace(f'animation:{n}x {P}s linear infinite;', '') + '</g>')
        # Körper-Ploppen separat
        n3, c3 = kf(lambda tt, i=i: (lambda t: (lambda u: tf(0, -arc(window(t, 0.08, 0.3), sz * 0.035), *(lambda k: (k, 2 - k))(0.92 + 0.13 * math.sin(min(u, 1) * math.pi) if u < 1 else 1)))(t / 0.38) if t < 0.38 else 'transform:none')((tt - i * 1.4) % P), P, 240)
        css.append(c3)
        out[-1] = out[-1].replace('transform-origin:0 0;', f'transform-origin:0 0;animation:{n3} {P}s linear infinite;', 1)
    return ''.join(out), ''.join(css)


def breathe_card(x, y, s, kind='char-baer'):
    P = 3.8
    def br(t, per=P):
        u = (t % per) / per
        e = lambda q: q * q * (3 - 2 * q)
        return e(u / 0.42) if u < 0.42 else 1 - e((u - 0.42) / 0.58)
    sz = s * 0.8
    n, c = kf(lambda t: f'transform:scale({1 - 0.02 * 0.35 * br(t) * 3:.4f},{1 + 0.02 * br(t) * 3:.4f})', P)
    return pivot(x + s / 2, y + s * 0.9, art(f'{kind}-idle', -sz / 2, -sz, sz, sz), n, P), c


def splash_card(x, y, s):
    P, T0 = 2.6, -0.2
    tm = lambda tt: tt + T0
    css, out = [], []
    face = s * 0.5
    def fc(tt):
        t = tm(tt)
        if t < 0: return 'opacity:0'
        rise = window(t, 0, 0.32)
        k = 0.12 * (1 - rise) if t < 0.32 else (0.04 if t < 0.6 else -0.15 * (1 - spring(t - 0.6, 0.32, 0.4)))
        sx, sy = squash(k)
        yy = (1 - ease_out(rise)) * s * 0.35 - arc(window(t, 0.32, 0.6), s * 0.07)
        return tf(0, yy, sx, sy) + ';opacity:1'
    n, c = kf(fc, P, 160); css.append(c)
    cid = f'sp{_n[0]}'; _n[0] += 1
    out.append(f'<clipPath id="{cid}"><rect x="{x}" y="{y}" width="{s}" height="{s}"/></clipPath><g clip-path="url(#{cid})">'
               + pivot(x + s / 2, y + s * 0.62, art('piks-face', -face / 2, -face, face, face), n, P) + '</g>')
    word = 'better/vok'
    fs = s * 0.12
    adv = {'t': 0.42, 'r': 0.42, '/': 0.42, 'b': 0.62, 'e': 0.58, 'v': 0.58, 'o': 0.6, 'k': 0.58}
    tot = sum(adv[c] for c in word) * fs
    xs, acc = [], -tot / 2
    for c in word:
        xs.append(acc + adv[c] * fs / 2); acc += adv[c] * fs
    for i, ch in enumerate(word):
        n2, c = kf(lambda tt, i=i: (lambda e: tf(0, 0, max(0.001, e), max(0.001, e), -12 * (1 - e)))(spring(tm(tt) - 0.55 - i * 0.045, 0.34, 0.5)), P, 160); css.append(c)
        out.append(pivot(x + s / 2 + xs[i], y + s * 0.88, f'<text font-size="{fs:.1f}" font-weight="900" text-anchor="middle" fill="{"#58A700" if ch == "/" else "#58CC02"}">{ch}</text>', n2, P))
    return ''.join(out), ''.join(css)


def promo_card(x, y, s, tier=4):
    P, T0 = 3.2, -0.2
    tm = lambda tt: tt + T0
    css, out = [], []
    cx, cy = x + s / 2, y + s / 2
    n, c = kf(lambda tt: f'transform:scale({0.6 + 0.4 * ease_out(window(tm(tt), 1.3, 1.9)):.3f})', P); css.append(c)
    out.append(pivot(cx, cy, f'<circle r="{s * 0.36:.1f}" fill="#FFF5D3"/>', n, P))
    for k in range(6):
        a = k / 6 * 2 * math.pi
        def fn(tt, a=a, k=k):
            r = ease_out(window(tm(tt), 1.3, 1.9))
            d = (40 + 38 * r) * s / 220
            tw = math.sin(((tm(tt) + k * 0.3) % 2.2) / 2.2 * math.pi)
            return tf(math.cos(a) * d, math.sin(a) * d, 0.3 + 0.7 * tw, 0.3 + 0.7 * tw, 45 * tw) + f';opacity:{r * tw:.2f}'
        n2, c = kf(fn, P, 120); css.append(c)
        out.append(pivot(cx, cy, art('spark', -7, -7, 14, 14), n2, P))
    def badge(tt):
        t = tm(tt)
        spin = 1080 * (1 - ease_out(window(t, 0.2, 1.4)))
        g = 0.3 + 0.7 * spring(t - 0.2, 0.6, 0.62)
        return f'transform:scale({g * max(0.03, abs(math.cos(math.radians(spin)))):.4f},{g:.4f})'
    n3, c = kf(badge, P, 240); css.append(c)
    bs = s * 0.46
    out.append(pivot(cx, cy, art(f'tier-{tier}', -bs / 2, -bs * 0.56, bs, bs * 1.12), n3, P))
    return ''.join(out), ''.join(css)


def hover_card(x, y, s, tier=2):
    P = 2.6
    css = []
    e = lambda t: 0.5 - 0.5 * math.cos(2 * math.pi * t / P)
    n, c = kf(lambda t: f'transform:translateY({-6 * e(t) * s / 150:.2f}px)', P); css.append(c)
    n2, c = kf(lambda t: f'transform:scaleX({1 - 0.26 * e(t):.3f});opacity:{0.1 - 0.05 * e(t):.3f}', P); css.append(c)
    bs = s * 0.5
    return (pivot(x + s / 2, y + s * 0.82, f'<ellipse rx="{s * 0.18:.1f}" ry="4" fill="#000"/>', n2, P)
            + pivot(x + s / 2, y + s * 0.5, art(f'tier-{tier}', -bs / 2, -bs * 0.56, bs, bs * 1.12), n, P)), ''.join(css)


def node_card(x, y, s):
    P = 2.0
    css, out = [], []
    cx, cy = x + s / 2, y + s * 0.6
    def nd(t):
        t -= 0.3
        press = math.sin(window(t, 0, 0.12) * math.pi) * 5
        hop = arc(window(t, 0.1, 0.46), 22)
        land = -0.12 * (1 - spring(t - 0.46, 0.3, 0.4)) if t > 0.46 else 0
        sx, sy = squash(land)
        return tf(0, press - hop, sx, sy)
    n, c = kf(nd, P, 160); css.append(c)
    def ring(t):
        r = window(t - 0.3, 0.12, 0.7)
        if r <= 0 or r >= 1: return 'opacity:0'
        return f'r:{(35 + 35 * ease_out(r)) * s / 150:.1f}px;stroke-width:{5 * (1 - r):.2f}px;opacity:{1 - r:.2f}'
    n2, c = kf(ring, P, 160); css.append(c)
    out.append(f'<circle cx="{cx}" cy="{cy - s * 0.1:.1f}" r="1" fill="none" stroke="#A2FFFE" style="opacity:0;animation:{n2} {P}s linear infinite"/>')
    R = s * 0.2
    coin = (f'<ellipse cx="0" cy="{-R * 0.9:.1f}" rx="{R:.1f}" ry="{R * 0.88:.1f}" fill="#58A700"/><ellipse cx="0" cy="{-R * 1.08:.1f}" rx="{R:.1f}" ry="{R * 0.88:.1f}" fill="#58CC02"/>'
            + art('gl-star', -R * 0.45, -R * 1.55, R * 0.9, R * 0.9, mono=True))
    out.append(pivot(cx, cy, coin, n, P))
    for i in range(7):
        a = i / 7 * 2 * math.pi - math.pi / 2
        def sp(t, a=a):
            u = window(t - 0.3, 0.12, 0.9)
            if u <= 0 or u >= 1: return 'opacity:0'
            d = (30 + 46 * ease_out(u)) * s / 150
            return tf(math.cos(a) * d, math.sin(a) * d, 1 - u, 1 - u) + ';opacity:1'
        n3, c = kf(sp, P, 160); css.append(c)
        out.append(pivot(cx, cy - s * 0.1, f'<g style="opacity:0">{art("spark", -7, -7, 14, 14)}</g>'.replace('style="opacity:0"', ''), n3, P, 'opacity:0;'))
    return ''.join(out), ''.join(css)


def button_card(x, y, s):
    P = 1.6
    def fn(t):
        if 0.3 <= t < 0.36: d = 5 * (t - 0.3) / 0.06
        elif 0.36 <= t < 0.7: d = 5
        elif t >= 0.7: d = 5 * (1 - spring(t - 0.7, 0.26, 0.5))
        else: d = 0
        return f'transform:translateY({d:.2f}px)'
    n, c = kf(fn, P, 160)
    bw = s * 0.8
    return (f'<rect x="{x + s * 0.1:.1f}" y="{y + s / 2 - 20:.1f}" width="{bw:.1f}" height="44" rx="14" fill="#58A700"/>'
            + pivot(x + s / 2, y + s / 2 - 25, f'<rect x="{-bw / 2:.1f}" y="0" width="{bw:.1f}" height="44" rx="14" fill="#58CC02"/>'
                    f'<text y="28" font-size="15" font-weight="900" fill="#fff" text-anchor="middle">WEITER</text>', n, P)), c


def week_card(x, y, s):
    P, T0 = 2.4, 1.6
    tm = lambda tt: tt + T0
    css, out = [], []
    labels = ['Mo', 'Di', 'Mi', 'Do', 'Fr']
    for i, l in enumerate(labels):
        px = x + s * (0.14 + i * 0.18); py = y + s * 0.55
        out.append(f'<text x="{px:.1f}" y="{py - 24:.1f}" font-size="12" font-weight="900" fill="{"#E88A1A" if i == 3 else "#AFAFAF"}" text-anchor="middle">{l}</text>')
        if i < 3:
            out.append(f'<circle cx="{px:.1f}" cy="{py:.1f}" r="13" fill="#E88A1A"/>' + art('gl-check', px - 7, py - 7, 14, 14, mono=True))
        elif i == 3:
            out.append(f'<circle cx="{px:.1f}" cy="{py:.1f}" r="13" fill="#E5E5E5"/>')
            n, c = kf(lambda tt: (lambda t: tf(0, -arc(window(t, 2.3, 2.62), 7), max(0.001, spring(t - 2.0, 0.36, 0.55)), max(0.001, spring(t - 2.0, 0.36, 0.55))))(tm(tt)), P, 120); css.append(c)
            n2, c = kf(lambda tt: (lambda t: (lambda e: tf(0, -arc(window(t, 2.3, 2.62), 7), max(0.001, e), max(0.001, e), -35 * (1 - e)))(spring(t - 2.14, 0.34, 0.5)))(tm(tt)), P, 120); css.append(c)
            out.append(pivot(px, py, '<circle r="13" fill="#E88A1A"/>', n, P) + pivot(px, py, art('gl-check', -7, -7, 14, 14, mono=True), n2, P))
        else:
            out.append(f'<circle cx="{px:.1f}" cy="{py:.1f}" r="13" fill="#E5E5E5"/>')
    return ''.join(out), ''.join(css)


def frost_card(x, y, s):
    P = 3.4
    css = []
    def part(fn):
        n, c = kf(fn, P, 120); css.append(c); return n
    na = part(lambda t: (lambda d: f'transform:scale({0.85 + 0.15 * d:.3f},{max(0.01, 0.3 + 0.7 * d):.3f})')(spring(t - 0.2, 0.42, 0.6)))
    nb = part(lambda t: (lambda b: f'transform:scale({max(0.01, b):.3f})')(spring(t - 0.32, 0.4, 0.5)))
    nc = part(lambda t: (lambda b: f'transform:scale({max(0.01, b):.3f})')(spring(t - 0.46, 0.32, 0.45)))
    nd = part(lambda t: (lambda f, g: f'transform:scale({1 + 0.5 * f:.3f});opacity:{window(t - 0.2, 0.3, 0.45) * (0.75 + 0.25 * max(f, g)):.3f}')(
        math.sin(window(t - 0.2, 0.36, 0.56) * math.pi), math.sin(window((t - 1.0) % 3, 0, 0.4) * math.pi) if t > 1.0 else 0))
    sz = s * 0.78
    g = art('flame-frost', x + (s - sz) / 2, y + (s - sz) / 2, sz, sz, parts={
        'fl-o': f'transform-origin:50% 0%;animation:{na} {P}s linear infinite', 'fl-m': f'transform-origin:50% 55%;animation:{nb} {P}s linear infinite',
        'fl-i': f'transform-origin:50% 50%;animation:{nc} {P}s linear infinite', 'fl-g': f'transform-origin:50% 50%;animation:{nd} {P}s linear infinite'})
    return g, ''.join(css)


BUILDERS.update({'chest': chest_open_card, 'chestready': chest_ready_card, 'fly': coins_fly_card, 'count': count_card,
                 'confetti': confetti_card, 'twinkle': twinkle_card, 'boost': boost_card, 'strip': strip_card, 'coin': coin_card,
                 'shimmer': shimmer_card, 'progress': progress_card, 'speak': speak_card, 'feedback': feedback_card,
                 'blink': blink_card, 'moods': moods_card, 'breathe': breathe_card, 'splash': splash_card, 'promo': promo_card,
                 'hover': hover_card, 'node': node_card, 'button': button_card, 'week': week_card, 'frost': frost_card})


def hotbar_card(x, y, s):
    """BVProgressBar hot: Schrägstreifen wandern, Leuchten, Lichtpunkt an der Spitze, Zuwachs = dicker + Aufglühen."""
    P = 3.0
    css = []
    w = s * 0.84; x0 = x + s * 0.08; cy = y + s / 2; hh = 18
    steps = [(0.3, 0.45), (1.3, 0.7)]
    def val(t):
        v = 0.3
        for at, to in steps:
            if t >= at: v = v + (to - v) * spring(t - at, 0.5, 0.6)
        return v
    def bump(t):
        b = 1
        for at, _ in steps:
            if t >= at + 0.1: b = max(b, 1 + 0.22 * (1 - spring(t - at - 0.1, 0.34, 0.42)))
        return b
    n, c = kf(lambda t: f'transform:scale({val(t):.4f},{bump(t):.3f})', P, 180); css.append(c)
    n2, c = kf(lambda t: f'transform:translateX({(t * 28) % 22:.1f}px)', P, 120); css.append(c)
    n3, c = kf(lambda t: f'transform:translateX({w * val(t) - hh * 0.45:.1f}px) scale({0.8 + 0.3 * (0.5 + 0.5 * math.sin(t * 5)):.3f})', P, 180); css.append(c)
    gid = f'hb{_n[0]}'; cid = f'hc{_n[0]}'; _n[0] += 1
    stripes = ''.join(f'<path d="M{xx} {hh} L{xx + 9} {hh} L{xx + 9 + hh} 0 L{xx + hh} 0Z" fill="#fff" opacity=".16"/>' for xx in range(-44, int(w) + 22, 22))
    svg = (f'<defs><linearGradient id="{gid}"><stop offset="0" stop-color="#2FE0C8"/><stop offset="1" stop-color="#1CB0F6"/></linearGradient>'
           f'<filter id="{gid}f" x="-20%" y="-100%" width="140%" height="300%"><feGaussianBlur stdDeviation="4"/></filter>'
           f'<clipPath id="{cid}"><rect x="0" y="0" width="{w:.1f}" height="{hh}" rx="9"/></clipPath></defs>'
           f'<rect x="{x0:.1f}" y="{cy - 9:.1f}" width="{w:.1f}" height="18" rx="9" fill="#E5E5E5"/>'
           f'<g transform="translate({x0:.1f} {cy:.1f})"><g style="transform-box:view-box;transform-origin:0 0;animation:{n} {P}s linear infinite"><g transform="translate(0 {-hh / 2})">'
           f'<rect x="0" y="2" width="{w:.1f}" height="{hh}" rx="9" fill="#1CB0F6" opacity=".55" filter="url(#{gid}f)"/>'
           f'<g clip-path="url(#{cid})"><rect x="0" y="0" width="{w:.1f}" height="{hh}" fill="url(#{gid})"/>'
           f'<g style="animation:{n2} {P}s linear infinite">{stripes}</g></g>'
           f'<rect x="8" y="4" width="{w - 16:.1f}" height="4" rx="2" fill="#fff" opacity=".2"/></g></g></g>'
           f'<radialGradient id="{gid}r"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>'
           + pivot(x0, cy, f'<circle r="{hh * 0.9:.1f}" fill="url(#{gid}r)"/>', n3, P))
    return svg, ''.join(css)


BUILDERS['hotbar'] = hotbar_card


def preview(kind, x, y, s, **kw):
    return BUILDERS[kind](x, y, s, **kw)
