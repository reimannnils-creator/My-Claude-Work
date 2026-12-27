"""Tokensprache von alphart <-> SVG. Muss zu daten/src/tok.rs passen."""
import json, math, os
import numpy as np

PAD, BOS, SVG, EOS = 0, 1, 2, 3
STILE = {'linie': 4, 'flaeche': 5, 'duo': 6, 'farbe': 7, 'skizze': 8, 'logo': 9, 'buchstabe': 10, 'clipart': 11}
FILL, GRAD, STROKE, STROKEB, CIRCLE, ELLIPSE, RECT, M, L, C, Z, HOLE = range(16, 28)
OP0, DIR0, CUR, PAL0, N0, NMIN, NMAX, TXT0 = 28, 37, 64, 65, 384, -8, 248, 641
PAL = json.load(open(os.path.join(os.path.dirname(__file__), 'palette.json')))
num = lambda v: N0 + min(max(int(round(v)), NMIN), NMAX) - NMIN
val = lambda t: t - N0 + NMIN

# Slot = welche Bedeutung hat ein Token. Reihenfolge der Argumente je Befehl:
S_TXT, S_CMD, S_COL, S_OP, S_W, S_X, S_Y, S_X1, S_Y1, S_X2, S_Y2, S_CX, S_CY, S_R, S_RY, S_RC = range(16)
ARGS = {FILL: [S_COL], GRAD: [S_COL, S_COL, S_OP], STROKE: [S_COL, S_W], STROKEB: [S_COL, S_W],
        CIRCLE: [S_CX, S_CY, S_R], ELLIPSE: [S_CX, S_CY, S_R, S_RY], RECT: [S_X, S_Y, S_R, S_RY, S_RC],
        M: [S_X, S_Y], L: [S_X, S_Y], C: [S_X1, S_Y1, S_X2, S_Y2, S_X, S_Y], Z: [], HOLE: []}

def slots(t):
    """Slot je Token (nur SVG-Teil)."""
    o = np.empty(len(t), np.uint8); q = []; i = 0
    for i, k in enumerate(t):
        k = int(k)
        if OP0 <= k < DIR0: o[i] = S_OP; continue          # optionale Deckkraft, schiebt sich dazwischen
        if q: o[i] = q.pop(0); continue
        o[i] = S_CMD; q = list(ARGS.get(k, []))
    return o

class Form:
    __slots__ = ('art', 'v', 'seg', 'zu')
    def __init__(s, art, v=None): s.art, s.v, s.seg, s.zu = art, v, [], False

def parse(t):
    """Tokens -> Ebenen: [{'fill','stroke','formen'}]"""
    t = [int(x) for x in t]; ebenen = []; fill = stroke = None; offen = False; loch = False; i = 0; form = None
    def neu(f):
        nonlocal loch, offen
        offen = False
        if loch and ebenen: ebenen[-1]['formen'].append(f)
        else: ebenen.append({'fill': fill, 'stroke': stroke, 'formen': [f]})
        loch = False
    def op():
        nonlocal i
        if i < len(t) and OP0 <= t[i] < DIR0: i += 1; return (t[i - 1] - OP0 + 1) / 10
        return 1.0
    try:
        while i < len(t):
            k = t[i]; i += 1
            if k == EOS: break
            if k in (FILL, GRAD, STROKE, STROKEB):
                if not offen: fill = stroke = None
                offen = True
                if k == FILL: c = t[i]; i += 1; fill = ('c', c, op())
                elif k == GRAD: a, b, r = t[i:i + 3]; i += 3; fill = ('g', a, b, r - DIR0, op())
                else: c = t[i]; i += 1; o = op(); stroke = (c, o, val(t[i]), k == STROKE); i += 1
            elif k == HOLE: loch = True
            elif k in (CIRCLE, ELLIPSE, RECT):
                n = {CIRCLE: 3, ELLIPSE: 4, RECT: 5}[k]; v = [val(x) for x in t[i:i + n]]
                if len(v) < n: break
                i += n; neu(Form({CIRCLE: 'kreis', ELLIPSE: 'ellipse', RECT: 'rechteck'}[k], v)); form = None
            elif k == M: form = Form('pfad', [val(t[i]), val(t[i + 1])]); i += 2; neu(form)
            elif k == L and form: form.seg.append([val(t[i]), val(t[i + 1])]); i += 2
            elif k == C and form:
                v = [val(x) for x in t[i:i + 6]]
                if len(v) < 6: break
                form.seg.append(v); i += 6
            elif k == Z and form: form.zu = True; form = None
    except IndexError: pass
    return ebenen

def glatt(f, winkel=9.0):
    """Fast-tangentiale Uebergaenge zwischen Kurven exakt tangential machen (Rundungsfehler des Rasters)."""
    pts = [f.v[:]] + [s[-2:] for s in f.seg]; n = len(f.seg)
    seg = [list(map(float, s)) for s in f.seg]
    rund = f.zu and n > 1 and pts[-1] == pts[0]
    for a in range(n if rund else n - 1):
        b = (a + 1) % n; A, B = seg[a], seg[b]; p = pts[a + 1]
        h1 = (A[2] - p[0], A[3] - p[1]) if len(A) == 6 else (pts[a][0] - p[0], pts[a][1] - p[1])
        h2 = (B[0] - p[0], B[1] - p[1]) if len(B) == 6 else (pts[(a + 2) % (n + 1) if not rund else (b + 1)][0] - p[0], pts[(a + 2) % (n + 1) if not rund else (b + 1)][1] - p[1])
        l1, l2 = math.hypot(*h1), math.hypot(*h2)
        if l1 < 2 or l2 < 2 or (len(A) == 2 and len(B) == 2): continue
        u = (-h1[0] / l1, -h1[1] / l1); v = (h2[0] / l2, h2[1] / l2); co = u[0] * v[0] + u[1] * v[1]
        if co < math.cos(math.radians(winkel + 40 / min(l1, l2))) or co > 0.99999: continue
        if len(A) == 2: d = u
        elif len(B) == 2: d = v
        else: d = (u[0] * l1 + v[0] * l2, u[1] * l1 + v[1] * l2); q = math.hypot(*d); d = (d[0] / q, d[1] / q)
        if len(A) == 6: A[2], A[3] = p[0] - d[0] * l1, p[1] - d[1] * l1
        if len(B) == 6: B[0], B[1] = p[0] + d[0] * l2, p[1] + d[1] * l2
    return seg

def z(v):
    s = f'{v / 10:.2f}'.rstrip('0').rstrip('.'); return '0' if s in ('-0', '') else s
def farbe(t): return 'currentColor' if t == CUR else PAL[t - PAL0] if 0 <= t - PAL0 < len(PAL) else '#000'
def pfad(f):
    if f.art in ('kreis', 'ellipse'):
        cx, cy, rx = f.v[:3]; ry = f.v[3] if f.art == 'ellipse' else rx
        return f'M{z(cx - rx)} {z(cy)}a{z(rx)} {z(ry)} 0 1 1 {z(2 * rx)} 0a{z(rx)} {z(ry)} 0 1 1 {z(-2 * rx)} 0Z'
    if f.art == 'rechteck':
        x, y, w, h, r = f.v; r = max(0, min(r, w / 2, h / 2))
        if r < 0.5: return f'M{z(x)} {z(y)}H{z(x + w)}V{z(y + h)}H{z(x)}Z'
        a = f'a{z(r)} {z(r)} 0 0 1'
        return f'M{z(x + r)} {z(y)}H{z(x + w - r)}{a} {z(r)} {z(r)}V{z(y + h - r)}{a} {z(-r)} {z(r)}H{z(x + r)}{a} {z(-r)} {z(-r)}V{z(y + r)}{a} {z(r)} {z(-r)}Z'
    d = f'M{z(f.v[0])} {z(f.v[1])}'
    if len(f.seg) == 1 and f.seg[0] == f.v: return d + 'h.01'
    p = f.v
    for s in glatt(f):
        if len(s) == 2:
            d += f'H{z(s[0])}' if s[1] == p[1] else f'V{z(s[1])}' if s[0] == p[0] else f'L{z(s[0])} {z(s[1])}'
        else: d += 'C' + ' '.join(z(v) for v in s)
        p = s[-2:]
    return d + ('Z' if f.zu else '')

def to_svg(t, groesse=None, farbe_cur=None):
    """Tokens -> sauberes SVG, viewBox 24x24, eine Ebene pro Element."""
    defs, body = [], []; grads = {}
    for e in parse(t):
        a = ''; f, s = e['fill'], e['stroke']
        if f is None: a += ' fill="none"'
        elif f[0] == 'c': a += f' fill="{farbe(f[1])}"' + (f' fill-opacity="{f[2]:g}"' if f[2] < 1 else '')
        else:
            key = f[1:4]
            if key not in grads:
                g = grads[key] = f'v{len(grads) + 1}'; st = f'<stop stop-color="{farbe(f[1])}"/><stop offset="1" stop-color="{farbe(f[2])}"/>'
                if f[3] == 8: defs.append(f'<radialGradient id="{g}">{st}</radialGradient>')
                else:
                    c, q = math.cos(math.radians(45 * f[3])), math.sin(math.radians(45 * f[3])); m = .5 / max(abs(c), abs(q))
                    x = [f'{.5 + k:.2f}'.rstrip('0').rstrip('.') for k in (-c * m, -q * m, c * m, q * m)]
                    defs.append(f'<linearGradient id="{g}" x1="{x[0]}" y1="{x[1]}" x2="{x[2]}" y2="{x[3]}">{st}</linearGradient>')
            a += f' fill="url(#{grads[key]})"' + (f' fill-opacity="{f[4]:g}"' if f[4] < 1 else '')
        if s: a += f' stroke="{farbe(s[0])}"' + (f' stroke-opacity="{s[1]:g}"' if s[1] < 1 else '') + f' stroke-width="{z(s[2])}"' + (' stroke-linecap="round" stroke-linejoin="round"' if s[3] else '')
        fs = e['formen']; o = fs[0]
        if len(fs) == 1 and o.art == 'kreis': body.append(f'<circle cx="{z(o.v[0])}" cy="{z(o.v[1])}" r="{z(o.v[2])}"{a}/>')
        elif len(fs) == 1 and o.art == 'ellipse': body.append(f'<ellipse cx="{z(o.v[0])}" cy="{z(o.v[1])}" rx="{z(o.v[2])}" ry="{z(o.v[3])}"{a}/>')
        elif len(fs) == 1 and o.art == 'rechteck': body.append(f'<rect x="{z(o.v[0])}" y="{z(o.v[1])}" width="{z(o.v[2])}" height="{z(o.v[3])}"' + (f' rx="{z(o.v[4])}"' if o.v[4] > 0 else '') + a + '/>')
        else: body.append(f'<path{" fill-rule=" + chr(34) + "evenodd" + chr(34) if len(fs) > 1 else ""} d="{"".join(pfad(x) for x in fs)}"{a}/>')
    g = f' width="{groesse}" height="{groesse}"' if groesse else ''
    s = f'<svg xmlns="http://www.w3.org/2000/svg"{g} viewBox="0 0 24 24">' + (f'<defs>{"".join(defs)}</defs>' if defs else '') + '\n  ' + '\n  '.join(body) + '\n</svg>'
    return s.replace('currentColor', farbe_cur) if farbe_cur else s
