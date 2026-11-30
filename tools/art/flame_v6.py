"""ABGELÖST durch flame_v7.py (Nils' Vorlage). flame_v6.py – runde Serien-Flamme v6 (eigene Silhouette aus Bézier-Pfaden: zwei Flammenenden).
Aufbau wie im Original-Serienbildschirm gemessen: Schale (fl-o), Innenflamme mit Verlauf (fl-m), dunkle Innenschale unten,
glühender weißer Kern mit weichem Schein (fl-i), schräger Glanzstreifen (fl-g), Bodenellipse (fl-s).
Varianten: flame (orange, 1–99 Tage), flame-red (ab 100 Tagen), flame-off (heute noch nicht gelernt), flame-frost (geschützt).
Aufruf: python3 -I tools/art/flame_v6.py OUTDIR
"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from geo6 import *

def shell_paths():
    """Schale als ein durchgehender Bézier-Pfad: runder Bauch, zwei Flammenenden (große Spitze rechts der Mitte,
    kleinere links), dazwischen eine weiche Kerbe; die Spitzen sind leicht gerundet und neigen sich nach rechts."""
    return ['M100 208C55 208 26 180 26 140C26 112 36 90 44 70C47 61 50 54 53 50'
            'C56 46 61 47 63 53C66 64 71 76 79 88'
            'C83 63 94 38 112 18C116 13 122 12 125 18'
            'C143 48 174 88 174 140C174 180 145 208 100 208Z']

def inner_paths():
    """Innenflamme: gleiche Form kleiner, zwei kurze Spitzen."""
    return ['M100 198C70 198 50 178 50 152C50 132 59 116 68 104C70 101 74 101 75 105'
            'C78 113 82 120 88 126C92 106 100 88 112 74C115 70 119 70 121 74'
            'C135 96 150 120 150 152C150 178 130 198 100 198Z']

def core_path(k=1.0, dy=0):
    """Glühender Tropfen-Kern (ein Pfad, Spitze leicht nach rechts geneigt)."""
    cx, cy = 100, 160 + dy
    def P(x, y):
        return f'{cx + x * k:.1f} {cy + y * k:.1f}'
    return (f'M{P(0, 26)}C{P(-16, 26)} {P(-24, 14)} {P(-23, 0)}C{P(-22, -14)} {P(-10, -26)} {P(2, -42)}'
            f'C{P(4, -45)} {P(7, -45)} {P(8, -42)}C{P(16, -26)} {P(24, -14)} {P(23, 0)}C{P(22, 14)} {P(16, 26)} {P(0, 26)}Z')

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
    mid.append(f'<path d="M58 170C80 158 120 158 142 170C136 190 120 198 100 198C80 198 64 190 58 170Z" fill="{c["bowl"]}"/>')
    out.append('<g class="fl-m">' + ''.join(mid) + '</g>')
    if c['core']:
        core = [f'<path d="{core_path(1.45, -4)}" fill="#FFFFFF" opacity="0.18"/>',
                f'<path d="{core_path(1.22, -2)}" fill="#FFFFFF" opacity="0.3"/>',
                f'<path d="{core_path(1.0)}" fill="#FFFFFF"/>']
    else:
        core = [f'<path d="{core_path(0.9, 2)}" fill="#F7F7F7"/>']
    out.append('<g class="fl-i">' + ''.join(core) + '</g>')
    if c['gloss'] > 0:
        out.append(f'<g class="fl-g"><path d="M47 140C45 120 52 102 62 88C65 84 70 86 69 91C63 106 60 122 61 138C61 146 48 148 47 140Z" fill="#FFFFFF" opacity="{c["gloss"]}"/></g>')
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 220" width="200" height="220">' + ''.join(out) + '</svg>'

def main():
    out = sys.argv[1]
    os.makedirs(out, exist_ok=True)
    for v in VARIANTS:
        open(os.path.join(out, f'{v}.svg'), 'w').write(svg(v))
    print('ok', len(VARIANTS), 'Flammen')

if __name__ == '__main__':
    main()
