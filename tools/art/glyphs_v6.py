"""glyphs_v6.py – einfarbige, gefüllte Symbole (fill="currentColor") für Lernweg-Knoten, Banner und Knöpfe.
Wie im Original: kräftige, runde, gefüllte Formen (weiß auf Einheitsfarbe, #AFAFAF auf gesperrten Knoten).
Aufruf: python3 -I tools/art/glyphs_v6.py OUTDIR
"""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from geo6 import *

C = 'currentColor'

def fp(d):
    return f'<path d="{d}" fill="{C}"/>'

def sp(d, w):
    return f'<path d="{d}" fill="none" stroke="{C}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"/>'

def ev(d):
    return f'<path d="{d}" fill="{C}" fill-rule="evenodd"/>'

GLYPHS = {
    'star': [fp(star5(50, 54, 44, 0.48, rr=7))],
    'book': [fp(rpoly([(10, 22), (46, 26), (46, 86), (10, 80)], [8, 5, 5, 8])), fp(rpoly([(54, 26), (90, 22), (90, 80), (54, 86)], [5, 8, 8, 5]))],
    'talk': [fp(rpoly([(10, 16), (90, 16), (90, 70), (44, 70), (24, 88), (28, 70), (10, 70)], [14, 14, 14, 4, 3, 3, 14]))],
    'mic': [fp(rrect(34, 8, 32, 54, 16)), sp('M20 46Q20 76 50 76Q80 76 80 46', 9), sp('M50 78V92', 9)],
    'bolt': [fp(rpoly([(56, 6), (18, 56), (46, 56), (40, 94), (82, 40), (54, 40)], [5, 5, 3, 5, 5, 3]))],
    'trophy': [fp(rpoly([(22, 10), (78, 10), (74, 46), (60, 60), (40, 60), (26, 46)], [6, 6, 16, 8, 8, 16])),
               fp(rrect(42, 58, 16, 18, 4)), fp(rrect(26, 74, 48, 16, 6)),
               sp('M24 22Q8 22 10 36Q12 48 28 48', 8), sp('M76 22Q92 22 90 36Q88 48 72 48', 8)],
    'dumbbell': [fp(rrect(8, 28, 18, 44, 7)), fp(rrect(24, 20, 16, 60, 7)), fp(rrect(60, 20, 16, 60, 7)), fp(rrect(74, 28, 18, 44, 7)),
                 fp(rrect(38, 43, 24, 14, 5))],
    'check': [sp('M18 52L40 72L82 28', 14)],
    'replay': [sp('M78 54A30 30 0 1 1 64 26', 12), fp(rpoly([(54, 10), (82, 22), (60, 42)], 4))],
    'notebook': [fp(rrect(18, 8, 64, 84, 12)), f'<path d="{rrect(32, 24, 36, 8, 4)}" fill="#FFFFFF" opacity="0"/>'],
    'lock': [sp('M32 46V34Q32 14 50 14Q68 14 68 34V46', 11), fp(rrect(20, 42, 60, 46, 12))],
    'headphones': [sp('M18 62V52Q18 18 50 18Q82 18 82 52V62', 10), fp(rrect(12, 54, 22, 36, 9)), fp(rrect(66, 54, 22, 36, 9))],
    'up': [sp('M50 86V20', 14), sp('M22 46L50 18L78 46', 14)],
    'down': [sp('M50 14V80', 14), sp('M22 54L50 82L78 54', 14)],
    'camera': [fp(rpoly([(8, 30), (32, 30), (40, 16), (60, 16), (68, 30), (92, 30), (92, 84), (8, 84)], [10, 4, 6, 6, 4, 10, 12, 12]))],
    'cards': [fp(rpoly([(14, 26), (52, 16), (66, 72), (28, 82)], 9)), fp(rpoly([(48, 22), (84, 30), (72, 86), (40, 78)], 9))],
    'play': [fp(rpoly([(30, 14), (84, 50), (30, 86)], 10))],
    'plus': [sp('M50 16V84', 14), sp('M16 50H84', 14)],
    'x': [sp('M24 24L76 76', 14), sp('M76 24L24 76', 14)],
    'share': [sp('M50 14V60', 10), sp('M32 30L50 12L68 30', 10), sp('M24 46V80Q24 88 32 88H68Q76 88 76 80V46', 10)],
    'flag': [sp('M24 90V14', 10), fp(rpoly([(24, 12), (80, 18), (64, 36), (80, 56), (24, 56)], [4, 6, 3, 6, 4]))],
}

# Leitfaden: Notizblock mit Linien (Linien ausgeschnitten → evenodd)
GLYPHS['notebook'] = [ev(rrect(20, 8, 60, 84, 12) + rrect(32, 26, 36, 9, 4.5) + rrect(32, 45, 36, 9, 4.5) + rrect(32, 64, 24, 9, 4.5)),
                      fp(rrect(10, 22, 16, 8, 4)), fp(rrect(10, 46, 16, 8, 4)), fp(rrect(10, 70, 16, 8, 4))]
# Kamera mit Linsen-Loch
GLYPHS['camera'] = [ev(rpoly([(8, 30), (32, 30), (40, 16), (60, 16), (68, 30), (92, 30), (92, 84), (8, 84)], [10, 4, 6, 6, 4, 10, 12, 12]) + circle(50, 56, 17))]

def main():
    out = sys.argv[1]
    os.makedirs(out, exist_ok=True)
    for name, items in GLYPHS.items():
        svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">' + ''.join(items) + '</svg>'
        open(os.path.join(out, f'gl-{name}.svg'), 'w').write(svg)
    print('ok', len(GLYPHS), 'Symbole')

if __name__ == '__main__':
    main()
