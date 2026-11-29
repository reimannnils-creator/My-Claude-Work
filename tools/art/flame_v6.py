"""flame_v6.py – runde Serien-Flamme v6 (eigene Silhouette: Haupt-Spitze mittig, zwei kleine Seitenzungen).
Aufbau wie im Original-Serienbildschirm gemessen: Schale (fl-o), Innenflamme mit Verlauf (fl-m), dunkle Innenschale unten,
glühender weißer Kern mit weichem Schein (fl-i), schräger Glanzstreifen (fl-g), Bodenellipse (fl-s).
Varianten: flame (orange, 1–99 Tage), flame-red (ab 100 Tagen), flame-off (heute noch nicht gelernt), flame-frost (geschützt).
Aufruf: python3 -I tools/art/flame_v6.py OUTDIR
"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from geo6 import *

def shell_paths():
    """Runde Schale: großer Kreis unten + drei kurze, dicke, runde Zungen (Mitte hoch, Seiten klein)."""
    return [circle(100, 140, 70),
            tri((60, 112), (140, 112), (104, 18), 16),
            tri((32, 132), (84, 92), (44, 58), 12),
            tri((116, 92), (168, 132), (158, 60), 12)]

def inner_paths():
    return [circle(100, 154, 48), tri((68, 132), (132, 132), (102, 66), 12), tri((56, 150), (92, 118), (64, 94), 9)]

def core_path(k=1.0, dy=0):
    cx, cy = 100, 160 + dy
    return blob([(cx, cy + 22 * k), (cx - 20 * k, cy + 8 * k), (cx - 17 * k, cy - 12 * k), (cx - 6 * k, cy - 30 * k), (cx, cy - 40 * k),
                 (cx + 6 * k, cy - 30 * k), (cx + 17 * k, cy - 12 * k), (cx + 20 * k, cy + 8 * k)], 1.0)

VARIANTS = {
    'flame':       dict(shell='#FF9600', top='#FFE15C', bottom='#FFB100', bowl='#E86F00', shadow='#FFE3C2', gloss=0.4, core=True),
    'flame-red':   dict(shell='#F21A30', top='#FFA164', bottom='#FF484E', bowl='#C43255', shadow='#FFC7CF', gloss=0.35, core=True),
    'flame-off':   dict(shell='#D2D2D2', top='#EDEDED', bottom='#E2E2E2', bowl='#C2C2C2', shadow='#EFEFEF', gloss=0.0, core=False),
    'flame-frost': dict(shell='#1CAEF4', top='#C8F0FF', bottom='#70D0FD', bowl='#1899D6', shadow='#DDF4FF', gloss=0.4, core=True),
}

def svg(v):
    c = VARIANTS[v]
    gid = 'fg-' + v
    out = [f'<defs><linearGradient id="{gid}" gradientUnits="userSpaceOnUse" x1="0" y1="70" x2="0" y2="200">'
           f'<stop offset="0" stop-color="{c["top"]}"/><stop offset="1" stop-color="{c["bottom"]}"/></linearGradient></defs>']
    out.append(f'<g class="fl-s"><path d="{ellipse(100, 208, 62, 10)}" fill="{c["shadow"]}"/></g>')
    out.append('<g class="fl-o">' + ''.join(f'<path d="{d}" fill="{c["shell"]}"/>' for d in shell_paths()) + '</g>')
    mid = [f'<path d="{d}" fill="url(#{gid})"/>' for d in inner_paths()]
    mid.append(f'<path d="M56 166Q100 146 144 166Q140 196 100 202Q60 196 56 166Z" fill="{c["bowl"]}"/>')
    out.append('<g class="fl-m">' + ''.join(mid) + '</g>')
    if c['core']:
        core = [f'<path d="{core_path(1.45, -4)}" fill="#FFFFFF" opacity="0.18"/>',
                f'<path d="{core_path(1.22, -2)}" fill="#FFFFFF" opacity="0.3"/>',
                f'<path d="{core_path(1.0)}" fill="#FFFFFF"/>']
    else:
        core = [f'<path d="{core_path(0.9, 2)}" fill="#F7F7F7"/>']
    out.append('<g class="fl-i">' + ''.join(core) + '</g>')
    if c['gloss'] > 0:
        out.append(f'<g class="fl-g"><path d="{capsule((54, 124), (74, 92), 14)}" fill="#FFFFFF" opacity="{c["gloss"]}"/></g>')
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 220" width="200" height="220">' + ''.join(out) + '</svg>'

def main():
    out = sys.argv[1]
    os.makedirs(out, exist_ok=True)
    for v in VARIANTS:
        open(os.path.join(out, f'{v}.svg'), 'w').write(svg(v))
    print('ok', len(VARIANTS), 'Flammen')

if __name__ == '__main__':
    main()
