"""crops_v10.py – Figuren nach den Ausschnitten 7664–7702 (eigene Waldtiere, nicht kopiert):
  smug  kecker Blick (halbe Lider, Blick zur Seite, schiefes Grinsen)      -> <figur>-smug.svg
  awe   Staunen, Hände an den Wangen, weit offener Mund                    -> <figur>-awe.svg
  glow  große Augen, Arme weit, Funkelsterne (für Gold-Figur)              -> <figur>-glow.svg
  foam  Jubel mit Schaumfinger (Aufkleber, helle Kante)                    -> <figur>-foam.svg   (statisch)
  gold  Gold-Figur (aus glow/idle/cheer/wow)                               -> <figur>-<stimmung>-gold.svg
  magic Zauber-Verlauf grün -> türkis -> blau -> violett (aus idle/wink/happy/cheer/smug) -> <figur>-<stimmung>-magic.svg
Aufruf: python3 -I tools/art/crops_v10.py render OUT [figur …]     neue Stimmungen rendern (3D)
        python3 -I tools/art/crops_v10.py recolor SRC_ART OUT [figur …]   Gold/Zauber-Varianten aus fertigen Dateien
"""
import sys, os, re, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import chars_v9 as C
from chars_v6 import sticker_svg
from puppet3d import layers_to_svg

NEW = ['smug', 'awe', 'glow']
GOLD_FROM = ['glow', 'idle', 'cheer', 'wow']
MAGIC_FROM = ['idle', 'wink', 'happy', 'cheer', 'smug']

# ------------------------------------------------------------------------------------------ Schaumfinger
FOAM_GREEN, FOAM_DARK, FOAM_LIGHT = '#34B84A', '#1F7F3A', '#7FE08A'


def _rr(x0, y0, x1, y1, r, rot=0.0):
    d = (f'M{x0 + r} {y0}H{x1 - r}A{r} {r} 0 0 1 {x1} {y0 + r}V{y1 - r}A{r} {r} 0 0 1 {x1 - r} {y1}H{x0 + r}A{r} {r} 0 0 1 {x0} {y1 - r}V{y0 + r}A{r} {r} 0 0 1 {x0 + r} {y0}Z')
    if rot:
        cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        return d, f' transform="rotate({rot} {cx} {cy})"'
    return d, ''


def foam_group(tip, scale=1.3, ang=16):
    """Schaumfinger: Finger zeigt nach oben (leicht nach rechts gekippt), Hand sitzt an der Pfote. Liefert (Rand unter der Figur, Finger über der Pfote)."""
    parts = [_rr(-17, -2, 17, 32, 11), _rr(-7.5, -46, 7.5, 6, 7.5), _rr(7, -4, 23, 8, 6), _rr(7, 8, 23, 20, 6), _rr(7, 20, 23, 32, 6), _rr(-27, 8, -12, 22, 7, -22)]
    def draw(fill, dx=0, dy=0, stroke=None, sw=0):
        st = f' stroke="{stroke}" stroke-width="{sw}" stroke-linejoin="round"' if stroke else ''
        return ''.join(f'<path d="{d}"{tr} fill="{fill}"{st} transform="translate({dx} {dy})"/>' if (dx or dy) and not tr
                       else (f'<g transform="translate({dx} {dy})"><path d="{d}"{tr} fill="{fill}"{st}/></g>' if (dx or dy) else f'<path d="{d}"{tr} fill="{fill}"{st}/>')
                       for d, tr in parts)
    T = f'translate({tip[0]:.1f} {tip[1]:.1f}) rotate({ang}) scale({scale})'
    rim = f'<g transform="{T}">' + draw('#EAFBD9', stroke='#EAFBD9', sw=24 / scale) + '</g>'
    out = draw('#FFFFFF', stroke='#FFFFFF', sw=9)
    out += draw(FOAM_DARK, -4, 5, stroke=FOAM_DARK, sw=2)
    out += draw(FOAM_GREEN)
    out += ('<path d="M-8 -34V-6M-17 8H-8" fill="none" stroke="#FFFFFF" stroke-width="3.2" stroke-linecap="round"/>'
            f'<path d="M-3.4 -40V-12" fill="none" stroke="{FOAM_LIGHT}" stroke-width="3" stroke-linecap="round"/>')
    return rim, f'<g class="prop" transform="{T}">{out}</g>'


def render_foam(name):
    mood = 'foam'
    M = C.build(name, mood)
    layers = M.render(0, 0, rig=True)
    m = C.MOODS[mood]
    pv = M.pivot('arm-r') if 'arm-r' in M.by else M.pivot('wing-r')
    arm = [l for l in layers if getattr(l.solid, 'name', l.solid) in ('arm-r', 'wing-r')]
    pts = np.array([c for l in arm for p in l.polys for c in p.exterior.coords])
    d = np.hypot(pts[:, 0] - pv[0], pts[:, 1] - pv[1])
    tip = pts[int(d.argmax())]
    vec = np.array([tip[0] - pv[0], tip[1] - pv[1]])
    vec = vec / (np.linalg.norm(vec) + 1e-9)
    base = tip - vec * 7 + np.array([2.0, 0.0])
    hidden = ['mo-talk'] + (['eyes-closed'] if m.get('eyes', 'open') in ('open', 'wink') else [])
    svg = sticker_svg(layers_to_svg(layers, hidden=hidden), color='#EAFBD9', width=16)
    rim, prop = foam_group(base)
    svg = svg.replace('<g class="sticker">', '<g class="sticker">' + rim, 1).replace('</svg>', prop + '</svg>')
    return re.sub(r'viewBox="[^"]*" width="[^"]*" height="[^"]*"', 'viewBox="-24 -44 288 288" width="288" height="288"', svg, count=1)


# ------------------------------------------------------------------------------------------ Umfärben
def _lum(h):
    r, g, b = int(h[1:3], 16) / 255, int(h[3:5], 16) / 255, int(h[5:7], 16) / 255
    return 0.299 * r + 0.587 * g + 0.114 * b


def _hex(c):
    return '#%02X%02X%02X' % tuple(max(0, min(255, int(round(v)))) for v in c)


def _rgb(h):
    return [int(h[i:i + 2], 16) for i in (1, 3, 5)]


def _mix(a, b, k):
    return [a[i] + (b[i] - a[i]) * k for i in range(3)]


GOLD_RAMP = [(0.84, '#FFF0B0'), (0.68, '#FFDD6E'), (0.52, '#FFC22C'), (0.38, '#F2A413'), (-1, '#C97A0B')]


def gold_svg(svg):
    def f(m):
        h = m.group(2).upper()
        if h == '#FFFFFF':
            return m.group(0)
        if h in ('#132532', '#3C3C3C', '#5A3524', '#4D4A73'):
            return m.group(1) + '#8A4A0C'
        if h in ('#B03A3A',):
            return m.group(1) + '#8A4A0C'
        if h in ('#F15A5A',):
            return m.group(1) + '#E8840C'
        if h in ('#FFFFFE',):
            return m.group(1) + '#FFFFFF'
        l = _lum(h)
        for t, col in GOLD_RAMP:
            if l > t:
                return m.group(1) + col
        return m.group(1) + '#C97A0B'
    return re.sub(r'((?:fill|stroke)=")(#[0-9A-Fa-f]{6})', f, svg)


MAGIC_STOPS = [(0.0, '#7DE46A'), (0.28, '#45CDB0'), (0.52, '#4A8BF6'), (0.76, '#7B72F7'), (1.0, '#B26CF6')]


def magic_svg(svg):
    head = svg[:svg.index('>') + 1]
    m = re.search(r'viewBox="([\d.\- ]+)"', head)
    vb = [float(v) for v in m.group(1).split()]
    def grad(id_, k):
        stops = ''.join(f'<stop offset="{o}" stop-color="{_hex(_mix(_rgb(c), [255, 255, 255] if k > 0 else [10, 20, 90], abs(k)))}"/>' for o, c in MAGIC_STOPS)
        return (f'<linearGradient id="{id_}" gradientUnits="userSpaceOnUse" x1="0" y1="{vb[1] + vb[3] * 0.18:.1f}" x2="0" y2="{vb[1] + vb[3] * 0.95:.1f}">{stops}</linearGradient>')
    defs = '<defs>' + grad('mgL', 0.28) + grad('mgM', 0.0) + grad('mgD', -0.2) + '</defs>'
    cols = sorted(set(c.upper() for c in re.findall(r'fill="(#[0-9A-Fa-f]{6})"', svg)))
    special = {'#FFFFFF': '#E4FEFF', '#132532': '#4A5CF4', '#3C3C3C': '#4A5CF4', '#5A3524': '#4A5CF4', '#4D4A73': '#4A5CF4', '#B03A3A': '#2B3FC9',
               '#F15A5A': '#5E7EFB', '#FFFFFE': '#FFFFFF', '#FFC800': '#FFFFFF', '#84D8FF': '#DFFCFF', '#FF86D0': '#FFD2F3', '#1CB0F6': '#DFFCFF'}
    body = [c for c in cols if c not in special]
    lums = sorted(_lum(c) for c in body)
    lo, hi = (lums[len(lums) // 3], lums[2 * len(lums) // 3]) if lums else (0.4, 0.7)
    def f(mm):
        h = mm.group(1).upper()
        if h in special:
            return f'fill="{special[h]}"'
        l = _lum(h)
        return 'fill="url(#mgD)"' if l < lo else ('fill="url(#mgL)"' if l > hi else 'fill="url(#mgM)"')
    out = re.sub(r'fill="(#[0-9A-Fa-f]{6})"', f, svg)
    return out[:out.index('>') + 1] + defs + out[out.index('>') + 1:]


def job(a):
    kind, name, out = a
    k = C.file_key(name)
    if kind in NEW:
        svg, _ = C.render_svg(name, kind, rig=True)
        open(os.path.join(out, f'{k}-{kind}.svg'), 'w').write(svg)
    elif kind == 'foam':
        open(os.path.join(out, f'{k}-foam.svg'), 'w').write(render_foam(name))
    return a


if __name__ == '__main__':
    cmd = sys.argv[1]
    if cmd == 'render':
        out = sys.argv[2]
        names = sys.argv[3:] or list(C.CAST)
        os.makedirs(out, exist_ok=True)
        from multiprocessing import Pool
        jobs = [(m, n, out) for n in names for m in NEW + ['foam']]
        with Pool(2) as p:
            for r in p.imap_unordered(job, jobs):
                print('ok', r[1], r[0], flush=True)
    elif cmd == 'recolor':
        src, out = sys.argv[2], sys.argv[3]
        names = sys.argv[4:] or list(C.CAST)
        os.makedirs(out, exist_ok=True)
        for n in names:
            k = C.file_key(n)
            for m in GOLD_FROM:
                s = open(os.path.join(src, f'{k}-{m}.svg')).read()
                open(os.path.join(out, f'{k}-{m}-gold.svg'), 'w').write(gold_svg(s))
            for m in MAGIC_FROM:
                s = open(os.path.join(src, f'{k}-{m}.svg')).read()
                open(os.path.join(out, f'{k}-{m}-magic.svg'), 'w').write(magic_svg(s))
        print('ok recolor')
