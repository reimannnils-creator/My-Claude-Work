"""flame_v7.py – Serien-Flammen aus Nils' Vorlage tools/art/vorlagen_nils/streak-v2-auswahl.svg (1:1 übernommen).
  flame        = flamme-orange-u1      (Standard)
  flame-red    = flamme-original-u2    (5+ Tage am Stück ohne Eis-Tag)
  flame-magic  = flamme-magie-nacht    (besondere Zahlen: 5, 10, 25, 40, 50, 75, danach jede 50: 100, 150, 200 …)
  flame-frost  = eis-flamme-original-u1 (Serie geschützt)
  flame-off    = Form von u2 in Grautönen (heute noch nicht gelernt; nicht in der Vorlage)
Teile für die Animation: fl-s Bodenschatten, fl-o Schale, fl-m Innenflamme, fl-g Glanz, fl-i Kern.
Einzige Abweichung: feGaussianBlur kann der App-Renderer nicht – der weiche Schein um den Kern wird durch zwei
vergrößerte, halb durchsichtige Kopien des Kerns ersetzt.
Dazu il-flame / il-flame-red / il-flame-magic (Symbole ohne Schatten und Schein, quadratisch zugeschnitten).
Aufruf: python3 -I tools/art/flame_v7.py VORLAGE.svg OUTDIR
"""
import sys, os, re, copy
import xml.etree.ElementTree as ET

NS = '{http://www.w3.org/2000/svg}'
ET.register_namespace('', 'http://www.w3.org/2000/svg')
MAP = {'flamme-orange-u1': 'flame', 'flamme-original-u2': 'flame-red', 'flamme-magie-nacht': 'flame-magic',
       'eis-flamme-original-u1': 'flame-frost'}
CORE_C = (262.0, 300.0)
ICON_VB = '64 52 392 392'   # Symbol: Flamme ohne Schatten, quadratisch   # Mitte des weißen Kerns (für den Ersatz-Schein)

def tag(e):
    return e.tag.replace(NS, '')

def ser(e):
    s = ET.tostring(e, encoding='unicode')
    return s.replace(' xmlns="http://www.w3.org/2000/svg"', '')

def group(cls, els):
    return f'<g class="{cls}">' + ''.join(ser(e) for e in els) + '</g>'

def halo(core, k, op):
    c = copy.deepcopy(core)
    cx, cy = CORE_C
    c.set('transform', f'translate({cx * (1 - k):.2f} {cy * (1 - k):.2f}) scale({k})')
    c.set('opacity', str(op))
    return c

def flame_doc(sv, off=False, icon=False):
    defs = sv.find(NS + 'defs')
    kids = [k for k in sv if tag(k) != 'defs']
    shadow, shell, body, inner, gloss, glow, core = kids
    defs = copy.deepcopy(defs)
    for f in list(defs):
        if tag(f) == 'filter':
            defs.remove(f)
    if off:
        shadow.set('fill', '#AFAFAF'); shell.set('fill', '#CFCFCF'); inner.set('fill', '#BDBDBD')
        gloss.set('fill', '#FFFFFF'); core.set('fill', '#F7F7F7')
        for g in defs.iter(NS + 'linearGradient'):
            stops = list(g)
            cols = ['#EDEDED', '#E6E6E6', '#DFDFDF', '#D9D9D9', '#D5D5D5']
            for i, s in enumerate(stops):
                s.set('stop-color', cols[min(i, len(cols) - 1)])
    parts = [ser(defs)]
    if not icon:
        parts.append(group('fl-s', [shadow]))
    parts.append(group('fl-o', [shell]))
    parts.append(group('fl-m', [body, inner]))
    parts.append(group('fl-g', [gloss]))
    corep = [core] if (off or icon) else [halo(core, 1.16, 0.18), halo(core, 1.08, 0.35), core]
    parts.append(group('fl-i', corep))
    vb, w = (ICON_VB, 100) if icon else ('26 36 460 460', 460)
    h = w
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}" width="{w}" height="{h}">' + ''.join(parts) + '</svg>'

def ice_doc(sv):
    g = sv.find(NS + 'g')
    kids = list(g)
    base, body, core, hl, diamonds = kids[0:4], kids[4], kids[5], kids[6:8], kids[8:10]
    tr = g.get('transform')
    inner = (group('fl-o', base) + group('fl-m', [body]) + group('fl-i', [core]) + group('fl-g', hl + diamonds))
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{sv.get("viewBox")}" width="124" height="124">'
            f'<g transform="{tr}" fill-rule="evenodd">{inner}</g></svg>')

def main():
    src, out = sys.argv[1], sys.argv[2]
    root = ET.parse(src).getroot()
    found = {}
    for sv in root.findall(NS + 'svg'):
        found[sv.get('id')] = sv
    for sid, name in MAP.items():
        sv = found[sid]
        if sid.startswith('eis'):
            doc = ice_doc(sv)
        else:
            doc = flame_doc(copy.deepcopy(sv))
            open(os.path.join(out, f'il-{name}.svg'), 'w').write(flame_doc(copy.deepcopy(sv), icon=True))
        open(os.path.join(out, f'{name}.svg'), 'w').write(doc)
    off = copy.deepcopy(found['flamme-original-u2'])
    open(os.path.join(out, 'flame-off.svg'), 'w').write(flame_doc(off, off=True))
    print('ok: flame, flame-red, flame-magic, flame-frost, flame-off, il-flame, il-flame-red, il-flame-magic')

if __name__ == '__main__':
    main()
