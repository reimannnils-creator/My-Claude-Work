"""icons_v6.py – farbige Symbole (il-*) im flachen Stil der Original-App: kräftige runde Formen, Grundfarbe +
eine dunklere Stufe (Seite/Unterkante) + ein heller Glanzstreifen (hellere Volltonfarbe, keine Transparenz), keine Umrisse.
viewBox 0 0 100 100. Aufruf: python3 -I tools/art/icons_v6.py OUTDIR
"""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from geo6 import *

def F(d, c):
    return f'<path d="{d}" fill="{c}"/>'

def S(d, c, w):
    return f'<path d="{d}" fill="none" stroke="{c}" stroke-width="{f(w)}" stroke-linecap="round" stroke-linejoin="round"/>'

def EV(d, c):
    return f'<path d="{d}" fill="{c}" fill-rule="evenodd"/>'

W = '#FFFFFF'
INK = '#4B4B4B'
I = {}

# Waldhütte (Tab „Lernen“): Holzwände, rotes Dach, runde Tür
I['home'] = [F(rpoly([(16, 46), (84, 46), (84, 88), (16, 88)], [4, 4, 10, 10]), '#E5A259'),
             F(rpoly([(16, 70), (84, 70), (84, 88), (16, 88)], [0, 0, 10, 10]), '#CD8A3F'),
             F(rpoly([(4, 52), (50, 12), (96, 52), (88, 58), (50, 26), (12, 58)], [6, 8, 6, 4, 4, 4]), '#FF4B4B'),
             F(rpoly([(50, 26), (88, 58), (12, 58)], [4, 4, 4]), '#EA2B2B'),
             F(rpoly([(14, 50), (50, 18), (86, 50), (80, 54), (50, 28), (20, 54)], [4, 6, 4, 3, 3, 3]), '#FF4B4B'),
             F(rrect(40, 60, 20, 28, 10), '#A56644'), F(circle(55, 75, 2.5), '#FFC800'),
             F(rrect(66, 20, 10, 18, 3), '#A56644'), F(rpoly([(26, 44), (50, 24), (54, 27), (31, 47)], 2), '#FF7878')]

I['target'] = [F(circle(50, 54, 40), '#EA2B2B'), F(circle(50, 50, 40), '#FF4B4B'), F(circle(50, 50, 29), W), F(circle(50, 50, 18), '#FF4B4B'),
               F(circle(50, 50, 8), W), S('M50 50L84 16', '#1899D6', 7), F(rpoly([(76, 8), (92, 8), (92, 24), (84, 16)], 2), '#1CB0F6'),
               F(rpoly([(20, 26), (32, 16), (36, 20), (24, 30)], 3), '#FF7878')]

I['cup'] = [F(rpoly([(24, 10), (76, 10), (72, 46), (58, 60), (42, 60), (28, 46)], [6, 6, 14, 8, 8, 14]), '#FFC800'),
            F(rpoly([(50, 10), (76, 10), (72, 46), (58, 60), (50, 60)], [0, 6, 14, 8, 0]), '#E7A601'),
            S('M26 20Q10 20 12 34Q14 46 30 46', '#FFC800', 8), S('M74 20Q90 20 88 34Q86 46 70 46', '#E7A601', 8),
            F(rrect(42, 58, 16, 16, 3), '#E7A601'), F(rrect(26, 72, 48, 18, 6), '#CD7900'), F(rrect(26, 72, 48, 8, 4), '#E7A601'),
            F(rrect(32, 16, 8, 26, 4), '#FBE56D')]

def chest_icon(body='#CE7C04', bodyD='#A56644', band='#FFC800', bandD='#E7A601'):
    return [F(rpoly([(10, 40), (90, 40), (88, 88), (12, 88)], [6, 6, 10, 10]), body),
            F(rpoly([(10, 64), (90, 64), (88, 88), (12, 88)], [0, 0, 10, 10]), bodyD),
            F(rpoly([(14, 16), (86, 16), (92, 42), (8, 42)], [12, 12, 4, 4]), body),
            F(rpoly([(8, 38), (92, 38), (92, 46), (8, 46)], 3), bodyD),
            F(rrect(18, 16, 12, 72, 5), band), F(rrect(70, 16, 12, 72, 5), band),
            F(rrect(18, 64, 12, 24, 5), bandD), F(rrect(70, 64, 12, 24, 5), bandD),
            F(rrect(40, 34, 20, 22, 7), band), F(rpoly([(46, 42), (54, 42), (52, 50), (48, 50)], 2), '#A56644'),
            F(rrect(36, 20, 28, 6, 3), '#E5A259')]
I['chest'] = chest_icon()

# Flamme wie die Serien-Flamme (gleiche Bézier-Pfade, zwei Spitzen), auf 100 × 100 verkleinert
I['flame'] = ['<g transform="translate(5 3) scale(0.45)">'
              '<path d="M100 208C55 208 26 180 26 140C26 112 36 90 44 70C47 61 50 54 53 50C56 46 61 47 63 53C66 64 71 76 79 88'
              'C83 63 94 38 112 18C116 13 122 12 125 18C143 48 174 88 174 140C174 180 145 208 100 208Z" fill="#FF9600"/>'
              '<path d="M100 198C70 198 50 178 50 152C50 132 59 116 68 104C70 101 74 101 75 105C78 113 82 120 88 126'
              'C92 106 100 88 112 74C115 70 119 70 121 74C135 96 150 120 150 152C150 178 130 198 100 198Z" fill="#FFC800"/>'
              '<path d="M100 186C84 186 77 174 77 160C78 146 90 134 102 118C104 115 107 115 108 118C116 134 123 146 123 160C122 174 116 186 100 186Z" fill="#FFF5D3"/>'
              '</g>']

I['mushroom'] = [F(rpoly([(36, 56), (64, 56), (68, 90), (32, 90)], [6, 6, 10, 10]), '#FFE3B8'),
                 F(rpoly([(52, 56), (64, 56), (68, 90), (54, 90)], [0, 6, 10, 0]), '#F5C98A'),
                 F(blob([(8, 58), (14, 30), (50, 10), (86, 30), (92, 58), (50, 66)], 1.0), '#FF4B4B'),
                 F(blob([(50, 60), (86, 50), (92, 58), (50, 68), (8, 58), (12, 52)], 1.0), '#EA2B2B'),
                 F(circle(32, 34, 8), W), F(circle(58, 26, 6), W), F(circle(72, 44, 7), W), F(circle(46, 50, 5), W)]

I['heart'] = [F(blob([(50, 90), (14, 60), (8, 34), (24, 14), (50, 24), (76, 14), (92, 34), (86, 60)], 1.0), '#FF4B4B'),
              F(blob([(50, 90), (70, 72), (86, 50), (92, 34), (88, 22), (82, 50), (62, 74)], 1.0), '#EA2B2B'),
              F(rpoly([(18, 36), (26, 22), (32, 26), (24, 40)], 4), '#FFB2B2')]

def acorn():
    return [F(rpoly([(24, 44), (76, 44), (72, 74), (50, 94), (28, 74)], [14, 14, 22, 8, 22]), '#E5A259'),
            F(rpoly([(50, 44), (76, 44), (72, 74), (50, 94)], [0, 14, 22, 8]), '#CD8A3F'),
            F(blob([(14, 46), (20, 26), (50, 16), (80, 26), (86, 46), (50, 52)], 1.0), '#A56644'),
            F(circle(34, 34, 3.5), '#C98A5E'), F(circle(50, 28, 3.5), '#C98A5E'), F(circle(66, 34, 3.5), '#C98A5E'),
            F(circle(42, 42, 3), '#C98A5E'), F(circle(58, 42, 3), '#C98A5E'),
            F(rrect(46, 4, 8, 16, 4), '#7A4529'), F(rpoly([(32, 56), (38, 52), (40, 66), (34, 70)], 3), '#FFCE8E')]
I['acorn'] = acorn()

I['bolt'] = [F(rpoly([(62, 2), (12, 58), (46, 58), (36, 98), (88, 38), (56, 38)], [6, 6, 3, 6, 6, 3]), '#FFC800'),
             F(rpoly([(56, 38), (88, 38), (36, 98), (46, 58)], [3, 6, 6, 3]), '#E7A601'),
             F(rpoly([(54, 14), (26, 48), (32, 48), (56, 22)], 2), '#FBE56D')]

I['book'] = [F(rpoly([(8, 20), (48, 26), (48, 90), (8, 82)], [8, 4, 4, 8]), '#58CC02'),
             F(rpoly([(52, 26), (92, 20), (92, 82), (52, 90)], [4, 8, 8, 4]), '#1CB0F6'),
             F(rpoly([(8, 74), (48, 82), (48, 90), (8, 82)], [0, 0, 4, 8]), '#58A700'),
             F(rpoly([(52, 82), (92, 74), (92, 82), (52, 90)], [0, 0, 8, 4]), '#1899D6'),
             S('M18 40L38 43', '#D7FFB8', 5), S('M18 54L38 57', '#D7FFB8', 5), S('M62 43L82 40', '#DDF4FF', 5), S('M62 57L82 54', '#DDF4FF', 5)]

I['calendar'] = [F(rrect(10, 16, 80, 76, 14), '#DDF4FF'), F(rpoly([(10, 76), (90, 76), (90, 78), (76, 92), (24, 92), (10, 78)], [0, 0, 14, 6, 6, 14]), '#84D8FF'), F(rpoly([(10, 30), (24, 16), (76, 16), (90, 30), (90, 40), (10, 40)], [0, 14, 14, 0, 0, 0]), '#FF4B4B'),
                 F(rrect(26, 6, 10, 20, 5), '#EA2B2B'), F(rrect(64, 6, 10, 20, 5), '#EA2B2B'), S('M32 62L45 74L70 50', '#58CC02', 9)]

I['camera'] = [F(rpoly([(8, 32), (30, 32), (38, 18), (62, 18), (70, 32), (92, 32), (92, 86), (8, 86)], [12, 4, 6, 6, 4, 12, 14, 14]), '#1CB0F6'),
               F(rpoly([(8, 66), (92, 66), (92, 86), (8, 86)], [0, 0, 14, 14]), '#1899D6'), F(circle(50, 58, 22), W), F(circle(50, 58, 14), '#2B70C9'),
               F(circle(45, 53, 4.5), '#84D8FF'), F(rrect(72, 40, 10, 7, 3.5), '#84D8FF')]

I['cards'] = [F(rpoly([(10, 30), (50, 18), (64, 76), (24, 88)], 10), '#9069CD'), F(rpoly([(40, 22), (86, 28), (78, 88), (32, 82)], 10), '#CE82FF'),
              F(star5(59, 55, 15, 0.48, rr=2.5), W)]

I['crown'] = [F(rpoly([(10, 30), (32, 50), (50, 18), (68, 50), (90, 30), (84, 80), (16, 80)], [5, 4, 6, 4, 5, 8, 8]), '#FFC800'),
              F(rpoly([(16, 68), (84, 68), (84, 80), (16, 80)], [0, 0, 8, 8]), '#E7A601'),
              F(circle(30, 64, 6), '#FF4B4B'), F(circle(50, 62, 6), '#1CB0F6'), F(circle(70, 64, 6), '#58CC02')]

I['dice'] = [F(rrect(12, 12, 76, 76, 18), '#CE82FF'), F(rpoly([(12, 62), (88, 62), (88, 70), (70, 88), (30, 88), (12, 70)], [0, 0, 18, 6, 6, 18]), '#A568CC'),
             F(circle(32, 32, 7), W), F(circle(68, 32, 7), W), F(circle(50, 50, 7), W), F(circle(32, 68, 7), W), F(circle(68, 68, 7), W)]

I['dumbbell'] = [F(rrect(4, 32, 16, 36, 6), '#1899D6'), F(rrect(18, 22, 16, 56, 7), '#1CB0F6'), F(rrect(66, 22, 16, 56, 7), '#1CB0F6'), F(rrect(80, 32, 16, 36, 6), '#1899D6'),
                 F(rrect(32, 43, 36, 14, 6), '#AFAFAF'), F(rrect(22, 28, 6, 20, 3), '#84D8FF'), F(rrect(70, 28, 6, 20, 3), '#84D8FF')]

def leaf_shape(cx, cy, l, w, rot, c, vein):
    a = math.radians(rot)
    tip = (cx + l * math.cos(a), cy + l * math.sin(a))
    base = (cx - l * 0.1 * math.cos(a), cy - l * 0.1 * math.sin(a))
    nx, ny = -math.sin(a) * w, math.cos(a) * w
    mid = (cx + l * 0.45 * math.cos(a), cy + l * 0.45 * math.sin(a))
    d = blob([base, (mid[0] + nx, mid[1] + ny), tip, (mid[0] - nx, mid[1] - ny)], 1.0)
    return [F(d, c), S(line([base, (cx + l * 0.8 * math.cos(a), cy + l * 0.8 * math.sin(a))]), vein, 3.5)]

I['fern'] = [S('M46 94Q50 50 40 8', '#58A700', 7)] + leaf_shape(46, 74, 30, 9, -160, '#58CC02', '#58A700') + leaf_shape(48, 70, 30, 9, -20, '#89E219', '#58A700') + \
            leaf_shape(44, 48, 26, 8, -165, '#58CC02', '#58A700') + leaf_shape(46, 44, 26, 8, -15, '#89E219', '#58A700') + leaf_shape(42, 24, 20, 7, -150, '#58CC02', '#58A700')

I['flower'] = [S('M50 90V56', '#58A700', 7)] + leaf_shape(50, 80, 22, 8, -30, '#58CC02', '#58A700') + \
              [F(circle(50 + 20 * math.cos(math.radians(a)), 40 + 20 * math.sin(math.radians(a)), 15), '#FFAADE') for a in range(-90, 270, 72)] + \
              [F(circle(50, 40, 13), '#FFC800'), F(circle(46, 36, 4), '#FBE56D')]

I['gamepad'] = [F(blob([(10, 60), (18, 32), (50, 28), (82, 32), (90, 60), (80, 82), (64, 72), (36, 72), (20, 82)], 1.0), '#9069CD'),
                F(blob([(50, 72), (64, 72), (80, 82), (90, 60), (86, 70), (72, 74)], 1.0), '#6F4EA1'),
                F(rrect(22, 44, 26, 9, 4.5), W), F(rrect(30.5, 35.5, 9, 26, 4.5), W), F(circle(66, 42, 6), '#FFC800'), F(circle(76, 54, 6), '#58CC02')]

I['leaf'] = leaf_shape(16, 84, 84, 26, -45, '#58CC02', '#58A700')

I['lock'] = [S('M30 46V32Q30 12 50 12Q70 12 70 32V46', '#AFAFAF', 11), F(rrect(16, 40, 68, 52, 14), '#FFC800'),
             F(rpoly([(16, 70), (84, 70), (84, 78), (70, 92), (30, 92), (16, 78)], [0, 0, 14, 6, 6, 14]), '#E7A601'),
             F(circle(50, 60, 8), '#A56644'), F(rrect(46, 62, 8, 16, 4), '#A56644')]

I['masks'] = [F(blob([(8, 26), (48, 18), (50, 54), (30, 80), (12, 60)], 1.0), '#FFC800'), F(circle(22, 40, 5), '#A56644'), F(circle(38, 38, 5), '#A56644'),
              S('M22 58Q30 66 40 56', '#A56644', 5),
              F(blob([(52, 32), (92, 38), (88, 72), (66, 92), (50, 68)], 1.0), '#CE82FF'), F(circle(64, 50, 5), '#6F4EA1'), F(circle(80, 52, 5), '#6F4EA1'),
              S('M62 76Q70 68 80 76', '#6F4EA1', 5)]

I['mic'] = [F(rrect(32, 6, 36, 56, 18), '#FF4B4B'), F(rpoly([(50, 6), (68, 6), (68, 62), (50, 62)], [0, 18, 18, 0]), '#EA2B2B'),
            S('M38 20H50', '#FFB2B2', 5), S('M38 32H50', '#FFB2B2', 5), S('M18 46Q18 76 50 76Q82 76 82 46', '#AFAFAF', 8),
            S('M50 78V92', '#AFAFAF', 8), S('M34 94H66', '#AFAFAF', 8)]

I['scan'] = [S('M12 34V20Q12 12 20 12H34', '#58CC02', 8), S('M66 12H80Q88 12 88 20V34', '#58CC02', 8), S('M88 66V80Q88 88 80 88H66', '#58CC02', 8),
             S('M34 88H20Q12 88 12 80V66', '#58CC02', 8), F(rrect(24, 28, 52, 44, 8), W), S('M32 40H68', '#AFAFAF', 5), S('M32 52H68', '#AFAFAF', 5),
             S('M32 64H54', '#AFAFAF', 5), F(rrect(14, 46, 72, 8, 4), '#1CB0F6')]

I['signpost'] = [F(rrect(44, 30, 12, 66, 5), '#A56644'), F(rpoly([(14, 18), (76, 18), (90, 30), (76, 42), (14, 42)], [6, 4, 4, 4, 6]), '#58CC02'),
                 F(rpoly([(14, 32), (82, 32), (76, 42), (14, 42)], [0, 0, 4, 6]), '#58A700'),
                 F(rpoly([(24, 48), (86, 48), (86, 72), (24, 72), (10, 60)], [4, 6, 6, 4, 4]), '#FF9600'),
                 F(rpoly([(16, 64), (86, 64), (86, 72), (24, 72)], [0, 0, 6, 4]), '#E08300'), S('M24 26H60', '#89E219', 5)]

I['sparkle'] = [F(star4(40, 56, 36, 0.36), '#CE82FF'), F(star4(76, 22, 18, 0.36), '#FFC800'), F(star4(80, 78, 10, 0.36), '#CE82FF')]

I['star'] = [F(star5(50, 54, 46, 0.5, rr=8), '#FFC800'), F(rpoly([(50, 6), (64, 38), (98, 40), (50, 54)], [8, 3, 6, 2]), '#FBE56D')]
I['star'] = [F(star5(50, 54, 46, 0.5, rr=8), '#FFC800'), F(star5(52, 58, 30, 0.5, rr=5), '#E7A601'), F(star5(50, 54, 30, 0.5, rr=5), '#FFC800'),
             F(rpoly([(36, 34), (44, 24), (48, 28), (40, 38)], 3), '#FBE56D')]

I['stone'] = [F(blob([(10, 80), (16, 52), (40, 30), (70, 34), (90, 60), (88, 82)], 1.0), '#AFAFAF'), F(blob([(50, 82), (88, 82), (90, 60), (80, 50), (70, 70)], 1.0), '#999999'),
              F(rpoly([(28, 52), (40, 40), (46, 44), (34, 56)], 4), '#D8D8D8')]

I['table'] = [F(rrect(8, 14, 84, 72, 12), '#DDF4FF'), F(rpoly([(8, 26), (20, 14), (80, 14), (92, 26), (92, 34), (8, 34)], [0, 12, 12, 0, 0, 0]), '#1CB0F6'),
              S('M36 34V82', '#84D8FF', 4), S('M8 58H92', '#84D8FF', 4)]

I['talk'] = [F(rpoly([(8, 14), (92, 14), (92, 70), (44, 70), (22, 90), (26, 70), (8, 70)], [16, 16, 16, 4, 3, 3, 16]), '#1CB0F6'),
             F(rpoly([(8, 54), (92, 54), (92, 70), (44, 70), (22, 90), (26, 70), (8, 70)], [0, 0, 16, 4, 3, 3, 16]), '#1899D6'),
             F(circle(30, 42, 7), W), F(circle(50, 42, 7), W), F(circle(70, 42, 7), W)]

I['tiles'] = [F(rrect(8, 18, 40, 40, 10), '#CE82FF'), F(rrect(52, 18, 40, 40, 10), '#1CB0F6'), F(rrect(30, 54, 40, 40, 10), '#FF9600'),
              F(rrect(8, 50, 40, 8, 4), '#A568CC'), F(rrect(52, 50, 40, 8, 4), '#1899D6'), F(rrect(30, 86, 40, 8, 4), '#E08300')]

I['timer'] = [F(rrect(40, 4, 20, 10, 4), '#1899D6'), F(circle(50, 56, 40), '#1899D6'), F(circle(50, 54, 40), '#1CB0F6'), F(circle(50, 54, 30), W),
              S('M50 54V34', INK, 7), S('M50 54L62 64', INK, 7), F(rpoly([(78, 18), (88, 26), (82, 32), (72, 24)], 3), '#1899D6')]

I['freeze'] = [F(rpoly([(50, 4), (90, 28), (90, 72), (50, 96), (10, 72), (10, 28)], 12), '#84D8FF'),
               F(rpoly([(50, 50), (90, 72), (50, 96), (10, 72)], [0, 12, 12, 12]), '#1CB0F6'),
               S('M50 22V78', W, 6), S('M26 36L74 64', W, 6), S('M74 36L26 64', W, 6)]


# Lichtglas (Lichtstrahl-Boost ×1,5), v2: bauchiges Glas mit Hals und Korken, leuchtendes Lila mit Glühwürmchen
# und goldenem Blitz, Glanzlichter, zwei Funkeln außen. Flach: je Farbe höchstens eine dunklere Stufe, keine Transparenz.
JAR_BODY = [(30, 32), (70, 32), (80, 44), (88, 64), (84, 84), (70, 95), (30, 95), (16, 84), (12, 64), (20, 44)]
LIQ = [(20, 60), (80, 60), (84, 72), (80, 85), (69, 92), (31, 92), (20, 85), (16, 72)]
I['jar'] = [
    F(blob(JAR_BODY, 1.0), '#ECD0FF'),                                                                   # Glas
    F(blob([(64, 33), (74, 38), (84, 54), (87, 72), (80, 88), (68, 95), (62, 94), (72, 82), (76, 64), (72, 46)], 1.0), '#DFBDFB'),
    F(blob(LIQ, 1.0), '#C27FF2'),                                                                         # Licht-Flüssigkeit
    F(blob([(66, 61), (79, 61), (83, 73), (79, 85), (68, 91), (62, 90), (71, 80), (73, 69)], 1.0), '#A568CC'),
    F(pill(50, 60, 62, 6), '#E4BDFF'),                                                                   # Oberfläche
    F(circle(29, 77, 4.6), '#FFE98A'), F(circle(29, 77, 2.2), '#FFC800'),                                # Glühwürmchen
    F(circle(72, 70, 4), '#FFE98A'), F(circle(72, 70, 1.9), '#FFC800'),
    F(circle(62, 87, 3.4), '#FFE98A'), F(circle(62, 87, 1.6), '#FFC800'),
    F(rpoly([(55, 61), (38, 79), (49, 79), (44, 91), (62, 72), (51, 72)], [2, 2, 1, 2, 2, 1]), '#FFC800'),  # Blitz
    F(rpoly([(51, 72), (62, 72), (44, 91), (49, 79)], [1, 2, 2, 1]), '#E7A601'),
    F(rrect(29, 23, 42, 12, 6), '#D7B4F5'),                                                              # Hals-Ring
    F(rrect(33, 7, 34, 18, 6), '#A56644'), F(rrect(33, 7, 34, 7, 3.5), '#C98A5E'),                       # Korken
    F(blob([(20, 52), (26, 42), (30, 44), (26, 56), (24, 70), (19, 68)], 1.0), '#FFFFFF'),                # Glanz
    F(star4(88, 22, 8), '#FFC800'), F(star4(10, 30, 5.5), '#FFC800')]

# Booster-Abzeichen (×1,5 XP) für Belohnungs-Zeilen: lila Medaille mit goldenem Blitz und Funkeln
I['boost'] = [
    F(circle(50, 53, 42), '#5B33A7'), F(circle(50, 50, 42), '#8554C7'), F(circle(50, 50, 33), '#9562D1'),
    F(rpoly([(58, 18), (30, 56), (48, 56), (40, 84), (72, 44), (54, 44)], [4, 4, 2, 4, 4, 2]), '#FFC800'),
    F(rpoly([(54, 44), (72, 44), (40, 84), (48, 56)], [2, 4, 4, 2]), '#E7A601'),
    F(star4(78, 74, 8), '#FFFFFF'), F(star4(22, 74, 5), '#E4BDFF')]

# Lichtstrahl-Gefäße je Dauer: 10 Min. Reagenzglas (nur lang), 15 Min. Rundkolben (unten rund, oben langer Hals), ab 20 Min. Lichtglas
def _bolt(cx, cy, k):
    pts = [(cx + 5 * k, cy - 11 * k), (cx - 9 * k, cy + 3 * k), (cx - 1 * k, cy + 3 * k), (cx - 5 * k, cy + 13 * k), (cx + 9 * k, cy - 2 * k), (cx + 1 * k, cy - 2 * k)]
    side = [pts[5], pts[4], pts[3], pts[2]]
    return [F(rpoly(pts, [1.5, 1.5, 0.8, 1.5, 1.5, 0.8]), '#FFC800'), F(rpoly(side, [0.8, 1.5, 1.5, 0.8]), '#E7A601')]

def _glow(x, y, r):
    return [F(circle(x, y, r), '#FFE98A'), F(circle(x, y, r * 0.48), '#FFC800')]

I['flask-10'] = ([F(rrect(36, 12, 28, 82, 14), '#ECD0FF'), F(rrect(54, 22, 10, 70, 5), '#DFBDFB'),
                  F(rrect(39, 44, 22, 47, 11), '#C27FF2'), F(rrect(53, 46, 8, 44, 4), '#A568CC'), F(pill(50, 45, 22, 5), '#E4BDFF')]
                 + _bolt(50, 68, 1.0) + _glow(45, 84, 3.2)
                 + [F(rrect(32, 14, 36, 9, 4.5), '#D7B4F5'), F(rrect(38, 2, 24, 14, 5), '#A56644'), F(rrect(38, 2, 24, 5, 2.5), '#C98A5E'),
                    F(rrect(40, 26, 5, 22, 2.5), '#FFFFFF'), F(star4(80, 26, 7), '#FFC800'), F(star4(20, 40, 5), '#FFC800')])

def _sphere_low(cx, cy, r, yl):
    """Untere Kugelkappe ab Höhe yl als Pfad."""
    import math as _m
    a0 = _m.asin(max(-1, min(1, (yl - cy) / r)))
    pts = []
    for i in range(19):
        a = a0 + (_m.pi - 2 * a0) * i / 18
        pts.append((cx + r * _m.cos(a), cy + r * _m.sin(a)))
    return 'M' + 'L'.join(P(*q) for q in pts) + 'Z'

I['flask-15'] = ([F(rrect(41, 12, 18, 40, 7), '#ECD0FF'), F(circle(50, 66, 30), '#ECD0FF'),
                  F(_sphere_low(50, 66, 30, 56), '#DFBDFB'), F(_sphere_low(50, 66, 26, 58), '#C27FF2'),
                  F(pill(50, 59, 46, 6), '#E4BDFF'), F(blob([(64, 62), (74, 66), (74, 76), (68, 86), (60, 90), (66, 78)], 1.0), '#A568CC')]
                 + _bolt(48, 74, 1.1) + _glow(34, 74, 3.6) + _glow(64, 82, 3)
                 + [F(rrect(37, 12, 26, 8, 4), '#D7B4F5'), F(rrect(41, 1, 18, 14, 5), '#A56644'), F(rrect(41, 1, 18, 5, 2.5), '#C98A5E'),
                    F(blob([(26, 58), (32, 46), (36, 48), (31, 60), (30, 70), (25, 68)], 1.0), '#FFFFFF'),
                    F(rrect(44, 22, 4, 22, 2), '#FFFFFF'), F(star4(84, 30, 8), '#FFC800'), F(star4(16, 36, 5.5), '#FFC800')])

# XP-Münze: gleicher Aufbau wie das Booster-Abzeichen (Rand, Innenkreis, Blitz, Funkeln), in Gold
I['xp'] = [F(circle(50, 54, 42), '#CD7900'), F(circle(50, 50, 42), '#FFB100'), F(circle(50, 50, 33), '#FFC800'),
           F(rpoly([(58, 20), (32, 55), (48, 55), (41, 81), (70, 44), (54, 44)], [4, 4, 2, 4, 4, 2]), '#FFFFFF'),
           F(rpoly([(54, 44), (70, 44), (41, 81), (48, 55)], [2, 4, 4, 2]), '#FBE56D'),
           F(star4(77, 25, 7), '#FFFFFF')]

# XP-Münzen zum Einsetzen: echte Münzform (Rand lila, sichtbare Münzkante unten, eingeprägter Innenring), Blitz in der Mitte
# mit Prägeschatten; Innenfarbe nach Seltenheit. Keine Sterne. Den Wert zeigt die App als Etikett unter der Münze.
COINS = {'15': ('#B593EE', '#9562D1', '#D7C2F7'), '2': ('#1CB0F6', '#1899D6', '#84D8FF'),
         '3': ('#FFC800', '#E7A601', '#FBE56D'), '5': ('#FF4B4B', '#EA2B2B', '#FF9A9A')}
for _k, (_face, _faceD, _faceL) in COINS.items():
    I['coin-' + _k] = [
        F(rrect(10, 46, 80, 14, 0), '#4A2A8C'), F(circle(50, 58, 40), '#4A2A8C'),        # Münzkante (Dicke)
        F(circle(50, 50, 40), '#8554C7'),                                                 # Rand
        F(circle(50, 50, 33), '#5B33A7'),                                                 # Prägekante innen
        F(circle(50, 52, 31), _faceD), F(circle(50, 51, 30), _face),                      # Fläche
        F(circle(50, 51, 25), _faceD), F(circle(50, 52, 23.5), _face),                    # eingeprägter Innenring
        F(rpoly([(59.1, 22.4), (33.1, 56.2), (48.7, 56.2), (40.9, 82.2), (69.5, 44.5), (53.9, 44.5)], [3, 3, 1.5, 3, 3, 1.5]), _faceD),   # Prägeschatten
        F(rpoly([(56.5, 19.8), (30.5, 53.6), (46.1, 53.6), (38.3, 79.6), (66.9, 41.9), (51.3, 41.9)], [3, 3, 1.5, 3, 3, 1.5]), '#FFFFFF'),
        F(rpoly([(51.3, 41.9), (66.9, 41.9), (38.3, 79.6), (46.1, 53.6)], [1.5, 3, 3, 1.5]), _faceL),                        # Blitz Schattenseite
        F(blob([(21, 42), (26, 30), (36, 21), (32, 28), (27, 36), (24, 46)], 1.0), '#A98AE0')]                # Glanz am Rand

I['profile'] = []   # wird aus piks-face.svg übernommen (siehe main)
I['piks'] = []

def main():
    out = sys.argv[1]
    os.makedirs(out, exist_ok=True)
    face = None
    fp = os.path.join(out, 'piks-face.svg')
    if os.path.exists(fp):
        face = open(fp).read()
    for name, items in I.items():
        if name in ('profile', 'piks'):
            if face is None:
                continue
            svg = face.replace('viewBox="0 0 240 240" width="240" height="240"', 'viewBox="0 10 240 220" width="100" height="100"')
        else:
            svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">' + ''.join(items) + '</svg>'
        open(os.path.join(out, f'il-{name}.svg'), 'w').write(svg)
    # Einzeldateien für Währung und Blitz (gleiches Bild wie il-*)
    for name in ('acorn', 'bolt', 'xp'):
        svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">' + ''.join(I[name]) + '</svg>'
        open(os.path.join(out, f'{name}.svg'), 'w').write(svg)
    print('ok', len(I), 'Symbole')

if __name__ == '__main__':
    main()

# ---------------------------------------------------------------- Liga-Abzeichen (tier-0 … tier-6), viewBox 32×36
TIERS = [('#E5A259', '#F2C48F', '#B26E3E'),   # Bronze
         ('#C9D6E2', '#EEF4F9', '#9AAABA'),   # Silber
         ('#FFC800', '#FBE56D', '#E7A601'),   # Gold
         ('#58CC02', '#A5ED6E', '#46A302'),   # Smaragd
         ('#1CB0F6', '#84D8FF', '#1899D6'),   # Saphir
         ('#6F64B8', '#A59CE6', '#4A4680'),   # Obsidian (kühles Violett statt Schwarz)
         ('#7AF0F2', '#DDFFFF', '#1CB0F6')]   # Diamant

def tier_svg(i):
    """Jede Liga mit eigener Form, von schlicht (Bronze-Medaille) bis prächtig (Diamant mit Blätter-Flügeln):
    Grundfarbe + helle Facette oben links + dunkle Facette unten rechts, weißes Funkeln, keine Umrisse."""
    base, light, dark = TIERS[i]
    out = []
    if i == 0:      # Medaille mit Blatt
        out += [F(circle(16, 19, 14), dark), F(circle(16, 18, 14), base), F(rpoly([(5, 12), (16, 4), (27, 12), (16, 18)], [6, 8, 6, 2]), light),
                F(rpoly([(16, 9), (22, 17), (16, 27), (10, 17)], [3, 5, 3, 5]), '#FFFFFF')]
    elif i == 1:    # Schild mit Eichel-Stern
        shield = [(16, 1.5), (30.5, 8), (30.5, 21), (16, 34.5), (1.5, 21), (1.5, 8)]
        out += [F(rpoly(shield, 4.5), base), F(rpoly([(16, 1.5), (30.5, 8), (30.5, 21), (16, 18)], [4.5, 4.5, 2, 1]), light),
                F(rpoly([(16, 18), (30.5, 21), (16, 34.5)], [1, 2, 4.5]), dark), F(star4(16, 17, 6.5, 0.36), '#FFFFFF')]
    elif i == 2:    # Schild mit Flügeln
        out += [F(rpoly([(1, 10), (9, 8), (8, 24)], 3), dark), F(rpoly([(31, 10), (23, 8), (24, 24)], 3), dark)]
        shield = [(16, 2), (27, 7), (27, 21), (16, 34), (5, 21), (5, 7)]
        out += [F(rpoly(shield, 4), base), F(rpoly([(16, 2), (27, 7), (27, 20), (16, 17)], [4, 4, 2, 1]), light),
                F(rpoly([(16, 17), (27, 20), (16, 34)], [1, 2, 4]), dark), F(star5(16, 18, 6.5, 0.5, rr=1), '#FFFFFF')]
    elif i == 3:    # Sechseck-Kristall
        hexa = [(16, 1.5), (29.5, 9.5), (29.5, 26.5), (16, 34.5), (2.5, 26.5), (2.5, 9.5)]
        out += [F(rpoly(hexa, 3.5), base), F(rpoly([(16, 1.5), (29.5, 9.5), (16, 14), (2.5, 9.5)], [3.5, 3, 1, 3]), light),
                F(rpoly([(16, 22), (29.5, 26.5), (16, 34.5)], [1, 3, 3.5]), dark), F(rpoly([(9, 13), (23, 13), (23, 23), (9, 23)], 2), light),
                F(star4(16, 18, 5, 0.36), '#FFFFFF')]
    elif i == 4:    # Tropfen-Juwel
        out += [F(rpoly([(16, 1.5), (28, 16), (16, 34.5), (4, 16)], [3, 6, 4, 6]), base),
                F(rpoly([(16, 1.5), (28, 16), (16, 16), (4, 16)], [3, 6, 1, 6]), light),
                F(rpoly([(16, 16), (28, 16), (16, 34.5)], [1, 6, 4]), dark), F(star4(15, 15, 6, 0.36), '#FFFFFF')]
    elif i == 5:    # Kronen-Kristall
        crown = [(3, 33), (2, 12), (9, 18), (16, 3), (23, 18), (30, 12), (29, 33)]
        out += [F(rpoly(crown, [3, 2.5, 2, 2.5, 2, 2.5, 3]), base), F(rpoly([(2, 12), (9, 18), (16, 3), (16, 22), (3, 24)], [2.5, 2, 2.5, 1, 2]), light),
                F(rpoly([(16, 22), (29, 24), (29, 33), (16, 33)], [1, 2, 3, 1]), dark), F(star4(16, 20, 5.5, 0.36), '#FFFFFF')]
    else:           # Diamant mit Blätter-Flügeln
        out += [F(rpoly([(0.5, 6), (8, 12), (6, 24)], 3), '#58CC02'), F(rpoly([(31.5, 6), (24, 12), (26, 24)], 3), '#58CC02')]
        out += [F(rpoly([(9, 4), (23, 4), (30, 13), (16, 34), (2, 13)], [3, 3, 3, 3, 3]), base),
                F(rpoly([(9, 4), (23, 4), (30, 13), (2, 13)], [3, 3, 2, 2]), light),
                F(rpoly([(16, 13), (30, 13), (16, 34)], [1, 2, 3]), dark), F(star4(14, 10, 4.5, 0.36), '#FFFFFF'), F(star4(21, 19, 3, 0.36), '#FFFFFF')]
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 36" width="32" height="36">' + ''.join(out) + '</svg>'

def write_tiers(out):
    for i in range(len(TIERS)):
        open(os.path.join(out, f'tier-{i}.svg'), 'w').write(tier_svg(i))

if __name__ == '__main__' and len(sys.argv) > 2 and sys.argv[2] == '--tiers':
    write_tiers(sys.argv[1])
    print('ok tiers')
