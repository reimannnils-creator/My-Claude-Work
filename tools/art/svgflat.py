"""svgflat.py – liest eine flache SVG (Pfade, Gruppen mit translate/scale/rotate, clipPath) und liefert jeden Pfad als
absoluten Pfad (M/L/C/Q/Z) mit allen Transformationen eingerechnet, plus Farbe, Strich, Clip und Hülle.
Nur Befehle M L H V C Q Z (groß), wie in den gelieferten Figuren/Truhen-Dateien."""
import re, math
import xml.etree.ElementTree as ET

NS = '{http://www.w3.org/2000/svg}'


def mat_mul(a, b):
    return (a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3],
            a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5])


I = (1, 0, 0, 1, 0, 0)


def parse_tf(t):
    m = I
    for name, args in re.findall(r'(\w+)\(([^)]*)\)', t or ''):
        v = [float(x) for x in re.split(r'[ ,]+', args.strip()) if x]
        if name == 'translate':
            n = (1, 0, 0, 1, v[0], v[1] if len(v) > 1 else 0)
        elif name == 'scale':
            sx = v[0]; sy = v[1] if len(v) > 1 else sx
            n = (sx, 0, 0, sy, 0, 0)
        elif name == 'rotate':
            a = math.radians(v[0]); c, s = math.cos(a), math.sin(a)
            r = (c, s, -s, c, 0, 0)
            if len(v) == 3:
                n = mat_mul(mat_mul((1, 0, 0, 1, v[1], v[2]), r), (1, 0, 0, 1, -v[1], -v[2]))
            else:
                n = r
        else:
            raise ValueError(name)
        m = mat_mul(m, n)
    return m


def ap(m, x, y):
    return (m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5])


def segs(d):
    """Pfad in Segmente: [('M',[(x,y)]), ('L',[p]), ('C',[p1,p2,p3]), ('Q',[p1,p2]), ('Z',[])]."""
    toks = re.findall(r'[MLHVCQZ]|-?\d*\.?\d+(?:e-?\d+)?', d)
    out, i, cur, start, cmd = [], 0, (0, 0), (0, 0), None
    while i < len(toks):
        t = toks[i]
        if t in 'MLHVCQZ':
            cmd = t; i += 1
            if cmd == 'Z':
                out.append(('Z', [])); cur = start
                continue
        n = lambda k: [float(x) for x in toks[i:i + k]]
        if cmd == 'M':
            p = tuple(n(2)); i += 2; out.append(('M', [p])); cur = start = p; cmd = 'L'
        elif cmd == 'L':
            p = tuple(n(2)); i += 2; out.append(('L', [p])); cur = p
        elif cmd == 'H':
            p = (n(1)[0], cur[1]); i += 1; out.append(('L', [p])); cur = p
        elif cmd == 'V':
            p = (cur[0], n(1)[0]); i += 1; out.append(('L', [p])); cur = p
        elif cmd == 'C':
            v = n(6); i += 6; ps = [(v[0], v[1]), (v[2], v[3]), (v[4], v[5])]; out.append(('C', ps)); cur = ps[-1]
        elif cmd == 'Q':
            v = n(4); i += 4; ps = [(v[0], v[1]), (v[2], v[3])]; out.append(('Q', ps)); cur = ps[-1]
        else:
            raise ValueError(cmd)
    return out


def fmt(v):
    v = round(v, 2)
    return str(int(v)) if v == int(v) else ('%.2f' % v).rstrip('0').rstrip('.')


def to_d(sg, m):
    out = []
    for c, ps in sg:
        if c == 'Z':
            out.append('Z'); continue
        out.append(c + ' '.join(fmt(x) + ' ' + fmt(y) for x, y in (ap(m, *p) for p in ps)))
    return ''.join(out)


def bbox(sg, m):
    pts = [ap(m, *p) for c, ps in sg for p in ps]
    xs = [p[0] for p in pts]; ys = [p[1] for p in pts]
    return (min(xs), min(ys), max(xs), max(ys)) if xs else None


def load(path, scale=1.0, dx=0.0, dy=0.0):
    """Liste von dict(d, fill, stroke, sw, clip, bbox, idx) in Zielkoordinaten (× scale + Versatz)."""
    root = ET.parse(path).getroot()
    base = (scale, 0, 0, scale, dx, dy)
    clips = {}
    for cp in root.iter(NS + 'clipPath'):
        p = cp.find(NS + 'path')
        clips[cp.get('id')] = segs(p.get('d'))
    items = []

    def walk(el, m, inh=None, inhb=None):
        for ch in el:
            tag = ch.tag.replace(NS, '')
            if tag in ('defs', 'clipPath'):
                continue
            mm = mat_mul(m, parse_tf(ch.get('transform')))
            if tag == 'g':
                gc, gb = inh, inhb
                if ch.get('clip-path'):
                    cid = re.search(r'#([^)]+)', ch.get('clip-path')).group(1)
                    gc, gb = to_d(clips[cid], mm), bbox(clips[cid], mm)
                walk(ch, mm, gc, gb)
            elif tag == 'path':
                sg = segs(ch.get('d'))
                clip = None
                cr = ch.get('clip-path')
                if cr:
                    cid = re.search(r'#([^)]+)', cr).group(1)
                    # Clip-Pfade stehen in Nutzerkoordinaten des Elements OHNE dessen eigene transform
                    clip = to_d(clips[cid], m)
                if clip is None and inh:
                    clip = inh
                sw = ch.get('stroke-width')
                items.append(dict(idx=len(items), d=to_d(sg, mm), fill=ch.get('fill', '#000000'), stroke=ch.get('stroke'),
                                  sw=float(sw) * math.sqrt(abs(mm[0] * mm[3] - mm[1] * mm[2])) if sw else None,
                                  clip=clip, bbox=bbox(sg, mm), cbox=bbox(clips[cid], m) if cr else inhb))
    walk(root, base)
    return items
