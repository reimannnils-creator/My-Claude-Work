"""v6_preview.py – Vorschau der wichtigsten Bildschirme als HTML-Nachbau (gleiche Grafiken, gleiche gemessenen Werte).

Das ist NICHT die App (SwiftUI läuft hier nicht), sondern ein Nachbau mit denselben SVG-Dateien, Farben, Maßen und Schriften,
damit man das Design ohne Xcode sehen kann. Aufruf: python3 -I tools/preview/v6_preview.py OUT.png
"""
import sys, os, re, base64, math

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
ART = os.path.join(ROOT, 'BetterVok', 'Resources', 'Art')
FONTS = os.path.join(ROOT, 'BetterVok', 'Resources', 'Fonts')


def raw(name):
    return open(os.path.join(ART, name + '.svg')).read()


def ico(name, size, color=None, style=''):
    """Inline-SVG (für currentColor-Symbole), Größe in px."""
    s = raw(name)
    s = re.sub(r'\swidth="[^"]*"', '', s, count=1)
    s = re.sub(r'\sheight="[^"]*"', '', s, count=1)
    col = f'color:{color};' if color else ''
    return s.replace('<svg ', f'<svg style="width:{size}px;height:{size}px;display:block;{col}{style}" ', 1)


def img(name, w, h=None, style=''):
    data = base64.b64encode(raw(name).encode()).decode()
    h = h or w
    return f'<img src="data:image/svg+xml;base64,{data}" style="width:{w}px;height:{h}px;display:block;{style}">'


def font_face():
    out = []
    for w, n in ((400, 'Regular'), (500, 'Medium'), (700, 'Bold'), (800, 'ExtraBold'), (900, 'Black')):
        out.append(f"@font-face{{font-family:MP;font-weight:{w};src:url('file://{FONTS}/MPLUSRounded1c-{n}.ttf')}}")
    out.append(f"@font-face{{font-family:FR;font-weight:700;src:url('file://{FONTS}/Fredoka-Bold.ttf')}}")
    return '\n'.join(out)


CSS = font_face() + '''
*{box-sizing:border-box;margin:0;padding:0}
body{background:#EEF1F3;font-family:MP;color:#4B4B4B;padding:28px}
h1{font:800 26px MP;margin:0 0 4px 6px;color:#4B4B4B}
.note{font:500 15px MP;color:#777;margin:0 0 22px 6px}
.grid{display:grid;grid-template-columns:repeat(3,390px);gap:28px}
.cap{font:800 15px MP;color:#9D9D9D;letter-spacing:.8px;text-transform:uppercase;margin:0 0 8px 4px}
.phone{width:390px;height:844px;background:#fff;border-radius:44px;overflow:hidden;position:relative;box-shadow:0 0 0 10px #1F2A30,0 14px 40px rgba(0,0,0,.25)}
.status{height:44px}
.row{display:flex;align-items:center}
.btn{height:48px;border-radius:14px;display:flex;align-items:center;justify-content:center;font:800 15px MP;letter-spacing:.8px;text-transform:uppercase;color:#fff}
.green{background:#58CC02;box-shadow:0 4px 0 #58A700}
.blue{background:#1CB0F6;box-shadow:0 4px 0 #1899D6}
.white{background:#fff;border:2px solid #E5E5E5;box-shadow:0 4px 0 #E5E5E5;color:#1CB0F6}
.ghost{background:#fff;border:2px solid #E5E5E5;box-shadow:0 4px 0 #E5E5E5;color:#AFAFAF}
.bar{height:17px;border-radius:9px;background:#E5E5E5;position:relative;overflow:hidden}
.fill{position:absolute;left:0;top:0;bottom:0;border-radius:9px}
.fill::after{content:"";position:absolute;left:8px;right:8px;top:4px;height:3.5px;border-radius:2px;background:rgba(255,255,255,.2)}
.tile{border:2px solid #E5E5E5;box-shadow:0 5px 0 #E5E5E5;border-radius:12px;padding:0 12px;height:40px;display:inline-flex;align-items:center;font:500 19px MP;color:#4B4B4B;background:#fff;margin:0 3px 10px}
.ph{background:#E5E5E5;border-radius:12px;height:40px;display:inline-block;margin:0 3px 15px}
.ok{background:#D7FFB8;border-color:#A5ED6E;box-shadow:0 5px 0 #A5ED6E;color:#58A700}
.node{width:70px;height:64.5px;position:absolute}
.node .lip{position:absolute;left:0;top:7.5px;width:70px;height:57px;border-radius:50%}
.node .face{position:absolute;left:0;top:0;width:70px;height:57px;border-radius:50%;display:flex;align-items:center;justify-content:center}
.lbl{font:800 15px MP;color:#9D9D9D;letter-spacing:.8px;text-transform:uppercase}
'''


def topbar():
    return f'''<div class=row style="height:56px;padding:0 16px;justify-content:space-between">
  <div style="width:44px;height:44px;border-radius:50%;background:#F7F7F7;border:2px solid #E5E5E5;overflow:hidden">{img('piks-face', 40, style='margin:0')}</div>
  <div class=row style="gap:6px"><div style="width:30px;height:23px;border-radius:6px;background:#58CC02;box-shadow:0 2px 0 #58A700;color:#fff;font:800 11px MP;display:flex;align-items:center;justify-content:center">LA</div><span style="font:800 16px MP;color:#AFAFAF">3</span></div>
  <div class=row style="gap:4px">{img('flame', 30)}<span style="font:800 16px MP;color:#FF9600">12</span></div>
  <div class=row style="gap:4px">{img('il-mushroom', 26)}<span style="font:800 16px MP;color:#FF4B4B">40</span></div>
  <div class=row style="gap:4px">{img('il-heart', 26)}<span style="font:800 16px MP;color:#FF4B4B">5</span></div>
</div>'''


def node(x, y, kind, glyph):
    col = {'gold': ('#FFC800', '#E7A601', '#CD7900'), 'green': ('#58CC02', '#46A302', '#FFFFFF'),
           'lock': ('#E5E5E5', '#AFAFAF', '#AFAFAF')}[kind]
    shine = '<div style="position:absolute;left:22px;top:6px;width:30px;height:14px;border-radius:50%;background:rgba(255,255,255,.28)"></div>' if kind != 'lock' else ''
    return f'''<div class=node style="left:{x}px;top:{y}px"><div class=lip style="background:{col[1]}"></div>
<div class=face style="background:{col[0]}">{shine}{ico('gl-' + glyph, 30, col[2])}</div></div>'''


def screen_path():
    cx = 195 - 35
    xs = [0, 45, 70, 45, 0, -45, -70, -45]
    kinds = [('gold', 'star'), ('gold', 'star'), ('green', 'star'), ('lock', 'book'), ('chest', ''), ('lock', 'mic'), ('lock', 'dumbbell'), ('lock', 'trophy')]
    nodes = []
    y0 = 232
    for i, (k, g) in enumerate(kinds):
        x = cx + xs[i]
        y = y0 + i * 86
        if k == 'chest':
            nodes.append(f'<div style="position:absolute;left:{x - 6}px;top:{y - 14}px">{img("chest-wald", 82, 77)}</div>')
            continue
        if k == 'green':
            nodes.append(f'<div style="position:absolute;left:{x - 13}px;top:{y - 12}px;width:96px;height:84px;border-radius:50%;border:7px solid #E5E5E5"></div>')
            nodes.append(f'''<div style="position:absolute;left:{x - 12}px;top:{y - 56}px;background:#fff;border:2px solid #E5E5E5;border-radius:12px;padding:8px 14px;font:800 15px MP;color:#58CC02;letter-spacing:.8px">START</div>''')
        nodes.append(node(x, y, k, g))
    # Piks auf Scheibe rechts neben dem aktuellen Knoten
    # wie in der App: Figur auf der Gegenseite des Knotens (Piks: x - 117 pt, Helfer: ± 121 pt von der Mitte)
    fig = f'''<div style="position:absolute;left:{cx + 70 - 117 + 35 - 75}px;top:{y0 + 2 * 86 - 70}px;width:150px">
  <div style="position:absolute;left:24px;top:118px;width:104px;height:34px;border-radius:50%;background:#E5E5E5"></div>
  <div style="position:relative">{img('piks-idle', 150)}</div></div>'''
    statue = f'''<div style="position:absolute;left:{195 + 121 - 60}px;top:{y0 + 5 * 86 - 40}px;width:120px">
  <div style="position:absolute;left:20px;top:94px;width:80px;height:26px;border-radius:50%;background:#E5E5E5"></div>
  <div style="position:relative">{img('char-fuchs-statue', 120)}</div></div>'''
    banner = f'''<div style="margin:6px 16px 0;height:75px;border-radius:14px;background:#58CC02;box-shadow:0 4px 0 #46A302;display:flex;align-items:center">
  <div style="flex:1;padding-left:16px"><div style="font:800 13px MP;color:rgba(255,255,255,.75);letter-spacing:.6px">STUFE 1, ABSCHNITT 2</div>
  <div style="font:800 19px MP;color:#fff;margin-top:2px">Begrüßung und Familie</div></div>
  <div style="width:2px;align-self:stretch;background:#46A302"></div>
  <div style="width:56px;display:flex;justify-content:center">{ico('gl-notebook', 26, '#fff')}</div></div>'''
    tab = ''
    for i, n in enumerate(['home', 'cards', 'cup', 'target', 'profile']):
        sel = 'background:#DDF4FF;border:1.5px solid #84D8FF;' if i == 0 else 'border:1.5px solid transparent;'
        tab += f'<div style="width:48px;height:48px;border-radius:12px;{sel}display:flex;align-items:center;justify-content:center">{img("il-" + n, 34)}</div>'
    boost = f'''<div class=row style="margin:0 16px 8px;height:44px;border-radius:14px;background:#5B33A7;box-shadow:0 4px 0 #4A2A8C;overflow:hidden;position:relative">
<div style="position:absolute;left:0;top:0;bottom:0;width:62%;background:linear-gradient(90deg,#CE82FF,#8554C7)"></div>
<div class=row style="position:relative;gap:10px;padding:0 12px;width:100%">{img('il-jar', 30)}<span style="font:800 17px MP;color:#fff;flex:1">×1,5 XP</span><span style="font:800 17px MP;color:#fff">11:24</span></div></div>'''
    return f'''<div class=phone><div class=status></div>{topbar()}{boost}<div style="height:2px;background:#E5E5E5"></div>{banner}
{''.join(nodes)}{fig}{statue}
<div style="position:absolute;left:0;right:0;bottom:0;height:82px;background:#fff;border-top:2px solid #E5E5E5;display:flex;justify-content:space-around;padding-top:10px">{tab}</div></div>'''


def screen_lesson():
    words_ok = ''.join(f'<span class="tile ok">{w}</span>' for w in ['Where', 'is', 'my', 'family?'])
    bank = ('<span class="ph" style="width:78px"></span><span class="tile">house</span><span class="ph" style="width:38px"></span>'
            '<span class="tile">the</span><span class="ph" style="width:40px"></span><span class="tile">your</span><span class="ph" style="width:86px"></span>')
    return f'''<div class=phone><div class=status></div>
<div class=row style="padding:8px 16px;gap:12px">{ico('gl-x', 20, '#AFAFAF')}<div class=bar style="flex:1"><div class=fill style="width:62%;background:#58CC02"></div></div>
<div class=row style="gap:6px">{img('il-heart', 26)}<span style="font:800 16px MP;color:#FF4B4B">5</span></div></div>
<div style="padding:18px 20px 0;font:800 24px MP;color:#4B4B4B">Übersetze diesen Satz</div>
<div class=row style="padding:14px 16px 0;align-items:flex-end;gap:8px">{img('char-otti-idle', 120)}
<div style="position:relative;border:2px solid #E5E5E5;border-radius:14px;padding:12px 16px;margin-bottom:46px;font:500 19px MP;color:#4B4B4B">
<span style="border-bottom:2px dashed #E5E5E5">Wo</span> <span style="border-bottom:2px dashed #E5E5E5">ist</span> <span style="border-bottom:2px dashed #E5E5E5;color:#1CB0F6">meine</span> <span style="border-bottom:2px dashed #E5E5E5">Familie?</span></div></div>
<div style="margin:6px 20px 0;height:118px;position:relative;border-top:2px solid #E5E5E5">
<div style="position:absolute;top:54px;left:0;right:0;height:2px;background:#E5E5E5"></div>
<div style="position:absolute;top:8px;left:-3px">{words_ok}</div></div>
<div style="padding:18px 18px 0;text-align:center">{bank}</div>
<div style="position:absolute;left:0;right:0;bottom:0;height:208px;background:#D7FFB8;padding:20px 20px">
<div class=row style="gap:14px"><div style="width:60px;height:60px;border-radius:50%;background:#58A700;display:flex;align-items:center;justify-content:center">{ico('gl-check', 30, '#fff')}</div>
<div style="font:800 24px MP;color:#58A700">Super gemacht!</div></div>
<div class="btn green" style="margin-top:28px">Weiter</div></div></div>'''


def screen_finish():
    def card(title, col, val):
        return f'''<div style="width:102px;border-radius:14px;background:{col};padding:0 2.5px 2.5px">
<div style="height:22px;display:flex;align-items:center;justify-content:center;font:800 11px MP;color:#fff;letter-spacing:.6px">{title}</div>
<div style="height:56px;border-radius:12px;background:#fff;border:2px solid {col};display:flex;align-items:center;justify-content:center;gap:5px;font:800 19px MP;color:{col}">{val}</div></div>'''
    acorn = img('acorn', 20)
    return f'''<div class=phone><div class=status></div>
<div style="display:flex;justify-content:center;margin-top:40px">{img('piks-cheer', 230)}</div>
<div style="text-align:center;font:800 37px MP;color:#1CB0F6;letter-spacing:-.9px;line-height:1.1;margin-top:6px">Fehlerfrei.<br>Läuft bei dir.</div>
<div style="text-align:center;font:500 22px MP;color:#777;margin-top:10px">Familie · Lektion 3</div>
<div class=row style="justify-content:center;gap:10px;margin-top:30px">{card('XP INSGESAMT', '#FFC800', acorn + '15')}{card('GENIAL', '#58CC02', '100 %')}{card('BLITZARTIG', '#00CD9C', '1:42')}</div>
<div style="position:absolute;left:0;right:0;bottom:0;padding:16px 24px 34px;border-top:2px solid #E5E5E5;display:flex;gap:16px">
<div class="btn white" style="flex:1">Teilen</div><div class="btn blue" style="flex:1">XP abholen</div></div></div>'''


def screen_streak():
    days = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']
    dots = ''
    for i, d in enumerate(days):
        on = i < 5
        col = '#FF9600' if on else '#E5E5E5'
        lab = '#FF9600' if i == 4 else '#AFAFAF'
        inner = ico('gl-check', 16, '#fff') if on else ''
        dots += f'''<div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:8px"><span style="font:800 15px MP;color:{lab}">{d}</span>
<div style="width:30px;height:30px;border-radius:50%;background:{col};display:flex;align-items:center;justify-content:center">{inner}</div></div>'''
    num = '''<div style="text-align:center;font:900 150px/1 MP;background:linear-gradient(#FFB100,#FF9600);-webkit-background-clip:text;color:transparent">12</div>'''
    return f'''<div class=phone><div class=status></div>
<div style="display:flex;justify-content:center;margin-top:36px">{img('flame', 176, 193)}</div>
{num}<div style="text-align:center;font:800 26px MP;color:#FF9600;margin-top:-4px">Tage in Folge</div>
<div style="margin:22px 24px 0;border:2px solid #E5E5E5;border-radius:16px;padding:16px">
<div class=row>{dots}</div><div style="height:2px;background:#E5E5E5;margin:14px 0"></div>
<div class=row style="gap:10px">{img('piks-happy', 44)}<span style="font:700 16px MP;color:#777">Du hast deine Serie 5 Stunden vor Tagesende verlängert.</span></div></div>
<div class=row style="margin:14px 24px 0;gap:14px">{img('chest-mega', 58, 54)}<div><div style="font:800 14px MP;color:#AFAFAF;letter-spacing:.6px">TAG 14 · NOCH 2 TAGE</div><div style="font:800 19px MP;color:#4B4B4B">Mega-Truhe</div></div></div>
<div style="position:absolute;left:24px;right:24px;bottom:34px" class="btn blue">Weiter</div></div>'''


def screen_chest():
    twk = ''
    for x, y, s, o in ((60, 250, 22, .7), (300, 220, 30, .45), (90, 470, 14, .45), (320, 460, 20, .7), (40, 380, 30, .45), (270, 590, 16, .45)):
        twk += f'<div style="position:absolute;left:{x}px;top:{y}px;opacity:{o}">{ico("spark", s, None)}</div>'
    return f'''<div class=phone style="background:#56C7FF"><div class=status></div>{twk}
<div style="text-align:center;margin-top:150px;font:800 32px MP;color:#fff;letter-spacing:.6px">SELTEN</div>
<div style="text-align:center;font:700 19px MP;color:rgba(255,255,255,.85);margin-top:2px">Einheit 2 geschafft</div>
<div style="position:relative;width:250px;margin:48px auto 0">
<div style="position:absolute;left:42px;top:218px;width:166px;height:26px;border-radius:14px;background:rgba(0,0,0,.08)"></div>
<div style="position:relative">{img('chest-selten', 250, 233)}</div></div>
<div style="text-align:center;margin-top:62px;font:800 22px MP;color:#fff">Zum Öffnen antippen!</div></div>'''


def screen_league():
    rows = [('Hoppel', 9, 412), ('Du', 10, 388), ('Rocco', 7, 365), ('Flitz', 1, 301), ('Tilda', 8, 287)]
    out = ''
    for i, (n, av, xp) in enumerate(rows):
        place = i + 1
        me = n == 'Du'
        bg = '#E0EBF3' if me else 'transparent'
        ink = '#849FB5' if me else '#4B4B4B'
        if place <= 3:
            mc = [('#FFC800', '#E7A601'), ('#C9D6E0', '#849FB5'), ('#F0B888', '#D7975D')][i]
            rank = f'<div style="width:30px;height:30px;border-radius:50%;background:{mc[0]};box-shadow:0 2px 0 {mc[1]};color:#fff;font:800 15px MP;display:flex;align-items:center;justify-content:center">{place}</div>'
        else:
            rank = f'<div style="width:30px;text-align:center;font:800 17px MP;color:#58A700">{place}</div>'
        out += f'''<div class=row style="height:72px;padding:0 16px;gap:14px;background:{bg}">{rank}{img("avatar-" + str(av), 48)}
<div style="flex:1;font:800 19px MP;color:{ink}">{n}</div><div style="font:700 17px MP;color:{'#849FB5' if me else '#9D9D9D'}">{xp} XP</div></div>'''
    zone = f'''<div class=row style="justify-content:center;gap:8px;height:44px;font:800 17px MP;color:#58A700;letter-spacing:.4px">{ico('gl-up', 16, '#58A700')}AUFSTIEGSZONE{ico('gl-up', 16, '#58A700')}</div>'''
    return f'''<div class=phone><div class=status></div>
<div class=row style="justify-content:center;gap:14px;margin-top:14px">{''.join((img('tier-%d' % i, 84 if i == 3 else 50) if i <= 3 else '<div style="opacity:.35;filter:grayscale(1)">' + img('tier-%d' % i, 50) + '</div>') for i in range(1, 6))}</div>
<div style="text-align:center;font:800 24px MP;color:#4B4B4B;margin-top:8px">Smaragd-Liga</div>
<div style="text-align:center;font:800 17px MP;color:#EA2B2B;margin-top:4px">Noch 3 Tage</div>
<div class=row style="margin:12px 16px 0;padding:12px 14px;gap:12px;border:2px solid #E5E5E5;box-shadow:0 4px 0 #E5E5E5;border-radius:16px">{img('avatar-10', 40)}<div style="flex:1;font:800 17px MP;color:#4B4B4B">Noch 25 XP bis Platz 1.</div><div style="font:800 15px MP;color:#1CB0F6;background:#DDF4FF;border-radius:99px;padding:6px 10px">Platz 2</div></div>
<div style="margin:14px 16px 0;border:2px solid #E5E5E5;border-radius:16px;padding:6px 0;overflow:hidden">{out}{zone}</div></div>'''


def screen_boost():
    bub = ''
    for x, y, r, bolt in ((-40, 120, 110, False), (250, 60, 70, True), (280, 420, 115, False), (20, 560, 60, True), (150, 700, 40, False), (300, 760, 90, True)):
        b = f'<div style="position:absolute;left:{r * 0.62}px;top:{r * 0.55}px;opacity:.55">{ico("gl-bolt", int(r * 0.7), "#B58BE5")}</div>' if bolt else ''
        bub += f'''<div style="position:absolute;left:{x}px;top:{y}px;width:{2 * r}px;height:{2 * r}px;border-radius:50%;background:rgba(160,112,215,.22);border:{r * 0.14}px solid rgba(149,98,209,.4)">
<div style="position:absolute;right:{r * 0.36}px;top:{r * 0.22}px;width:{r * 0.2}px;height:{r * 0.2}px;border-radius:50%;background:rgba(255,255,255,.3)"></div>{b}</div>'''
    return f'''<div class=phone style="background:linear-gradient(#8554C7,#7648BC,#5B33A7)">{bub}
<div style="position:absolute;left:0;right:0;top:200px;display:flex;flex-direction:column;align-items:center">{img('il-jar', 150)}
<div style="font:800 52px MP;color:#fff;margin-top:12px">× 1,5</div>
<div style="font:800 22px MP;color:#fff;text-align:center;padding:12px 28px 0">Gut gemacht! In den nächsten <span style="color:#FFC800">15 Minuten</span> zählen deine XP anderthalbfach.</div></div>
<div style="position:absolute;right:24px;bottom:34px;width:220px;height:48px;border-radius:14px;background:#fff;box-shadow:0 4px 0 #DFD6EE;color:#9069CD;font:800 15px MP;letter-spacing:.8px;display:flex;align-items:center;justify-content:center">WEITER</div></div>'''


def screen_perfect():
    conf = ''
    for x, y, sz, rot, o in ((40, 150, 12, 20, .6), (320, 120, 10, 60, .5), (90, 300, 9, 35, .4), (300, 330, 13, 10, .7), (60, 520, 11, 50, .5), (330, 560, 9, 25, .5), (180, 90, 8, 70, .4)):
        conf += f'<div style="position:absolute;left:{x}px;top:{y}px;width:{sz}px;height:{sz}px;border-radius:2px;background:#38EDFF;opacity:{o};transform:rotate({rot}deg)"></div>'
    band = '''<div style="position:absolute;left:-200px;right:-200px;top:300px;height:260px;transform:rotate(-15deg)">
<div style="position:absolute;left:0;right:0;top:-40px;height:345px;background:#CCFAFF"></div>
<div style="position:absolute;left:0;right:0;top:0;height:260px;background:#38EDFF"></div>
<div style="position:absolute;left:180px;top:60px;width:140px;height:7px;border-radius:4px;background:#67F1F8"></div>
<div style="position:absolute;left:520px;top:190px;width:180px;height:7px;border-radius:4px;background:rgba(255,255,255,.75)"></div>
<div style="position:absolute;left:380px;top:20px;width:90px;height:5px;border-radius:3px;background:rgba(255,255,255,.75)"></div></div>'''
    return f'''<div class=phone>{band}{conf}
<div style="position:absolute;left:30px;top:190px">{img('piks-sticker', 330)}</div>
<div style="position:absolute;left:0;right:0;top:600px;text-align:center;font:800 52px/1.05 MP;color:#1CB0F6">Perfekte<br>Lektion!</div></div>'''


def screen_combo():
    pts = [(250, 56), (150, 300), (215, 330), (120, 560), (190, 590), (170, 790)]
    import random
    random.seed(36)

    def jag(p, q, rough, depth):
        pts = [p, q]
        amp = rough
        for _ in range(depth):
            nx = [pts[0]]
            for i in range(1, len(pts)):
                u, v = pts[i - 1], pts[i]
                dx, dy = v[0] - u[0], v[1] - u[1]
                L = max(1, math.hypot(dx, dy))
                off = random.uniform(-1, 1) * amp
                nx += [((u[0] + v[0]) / 2 - dy / L * off, (u[1] + v[1]) / 2 + dx / L * off), v]
            pts = nx
            amp *= 0.55
        return pts
    main_l = jag((256, 56), (170, 790), 130, 6)
    lines = [main_l]
    for k in range(4):
        p = main_l[int(len(main_l) * (0.22 + 0.17 * k))]
        sd = 1 if k % 2 == 0 else -1
        lines.append(jag(p, (p[0] + sd * random.uniform(40, 80), p[1] + random.uniform(40, 90)), 26, 4))
    paths = ''
    for k, l in enumerate(lines):
        sc = 1 if k == 0 else 0.6
        d = 'M' + 'L'.join(f'{x:.1f} {y:.1f}' for x, y in l)
        for col, w in (('#1899D6', 9), ('#1CB0F6', 5.5), ('#84D8FF', 2)):
            paths += f'<path d="{d}" fill="none" stroke="{col}" stroke-width="{w * sc}" stroke-linecap="round" stroke-linejoin="round"/>'
    bolt = f'<svg viewBox="0 0 390 844" style="position:absolute;left:0;top:0;width:390px;height:844px">{paths}<circle cx="256" cy="56" r="22" fill="none" stroke="#1CB0F6" stroke-width="4" stroke-dasharray="110 30" stroke-linecap="round"/></svg>'
    sticker = '''<div style="position:absolute;left:0;right:0;top:300px;text-align:center;font:700 58px FR;color:#fff;transform:skewX(-8deg) rotate(-3deg);
-webkit-text-stroke:0;text-shadow:0 0 0 #1CB0F6;">
<span style="paint-order:stroke fill;-webkit-text-stroke:14px #1CB0F6;filter:drop-shadow(0 8px 0 #1899D6)">COMBO x25</span></div>'''
    return f'''<div class=phone><div class=status></div>
<div class=row style="padding:8px 16px;gap:12px">{ico('gl-x', 20, '#AFAFAF')}<div class=bar style="flex:1"><div class=fill style="width:58%;background:linear-gradient(90deg,#0FFFD7,#1ABAED)"></div></div>
<div class=row style="gap:6px">{img('il-heart', 26)}<span style="font:800 16px MP;color:#FF4B4B">5</span></div></div>
<div style="padding:18px 20px 0;font:800 24px MP;color:#4B4B4B">Wähle die richtige Übersetzung</div>
{bolt}{sticker}
<div style="position:absolute;left:0;right:0;bottom:0;height:208px;background:#A7FFFE;padding:20px">
<div class=row style="gap:14px"><div style="width:60px;height:60px;border-radius:50%;background:#02B3FC;display:flex;align-items:center;justify-content:center">{ico('gl-check', 30, '#fff')}</div>
<div style="font:800 24px MP;color:#1899D6">Super!</div></div>
<div class=btn style="margin-top:28px;background:#02B3FC;box-shadow:0 4px 0 #009BDC">Weiter</div></div></div>'''


def screen_quests():
    def mission(title, val, goal, done=False, rarity='chest-selten'):
        pct = min(1, val / goal) * 100
        card = 'background:#FFF0BE;border-radius:20px;padding:14px 16px;' if done else 'padding:4px 0;'
        tcol = '#CD7900' if done else '#4B4B4B'
        return f'''<div style="{card}margin-bottom:14px"><div style="font:800 19px MP;color:{tcol};margin-bottom:8px">{title}</div>
<div class=row><div style="flex:1;height:24px;border-radius:12px;background:#E5E5E5;position:relative;overflow:hidden">
<div style="position:absolute;left:0;top:0;bottom:0;width:{pct}%;background:#D84F9E;border-radius:12px"><div style="position:absolute;left:10px;right:10px;top:4px;height:4.5px;border-radius:3px;background:#DF72B2"></div></div>
<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font:800 13px MP;color:{'#fff' if pct > 55 else '#AFAFAF'}">{val} / {goal}</div></div>
<div style="margin-left:10px">{img(rarity, 54, 50)}</div></div></div>'''
    return f'''<div class=phone><div class=status></div>
<div style="text-align:center;font:800 24px MP;color:#D84F9E;margin-top:60px">Aufgabe geschafft!</div>
<div style="padding:24px 22px 0">{mission('Mach 2 Lektionen', 2, 2, True)}{mission('Sammle 30 XP', 18, 30)}{mission('Lerne 3 Tage diese Woche', 1, 3, rarity='chest-episch')}</div>
<div style="position:absolute;left:0;right:0;bottom:0;padding:16px 24px 34px;border-top:2px solid #E5E5E5"><div class="btn blue">Weiter</div></div></div>'''


def screen_profile():
    stats = [('flame', '12', 'Tage Serie'), ('acorn', '1.240', 'XP gesamt'), ('tier-3', 'Kristall', 'Liga (simuliert)'), ('il-star', '7/24', 'Abzeichen')]
    cells = ''.join(f'''<div style="border:2px solid #E5E5E5;box-shadow:0 4px 0 #E5E5E5;border-radius:16px;padding:12px 14px;display:flex;gap:10px;align-items:flex-start">{img(i, 28)}
<div><div style="font:800 19px MP;color:#4B4B4B">{v}</div><div style="font:700 15px MP;color:#9D9D9D">{l}</div></div></div>''' for i, v, l in stats)
    av = ''.join(f'''<div style="display:flex;flex-direction:column;align-items:center;gap:6px;width:76px"><div style="padding:4px;border-radius:50%;border:3px solid {'#49C0F8' if k == 0 else 'transparent'}">{img('avatar-' + str(k), 56)}</div>
<div style="font:800 14px MP;color:{'#1CB0F6' if k == 0 else '#4B4B4B'}">{n}</div></div>''' for k, n in ((0, 'Piks'), (1, 'Flitz'), (2, 'Bär'), (3, 'Fuchs')))
    return f'''<div class=phone><div class=status></div>
<div style="margin:8px 16px 0;height:170px;border-radius:16px;background:#DDF4FF;position:relative;overflow:hidden">
<div style="position:absolute;left:69px;top:-16px">{img('piks-happy', 220)}</div></div>
<div style="padding:14px 18px 0"><div style="font:800 28px MP;color:#4B4B4B">Nils</div><div style="font:700 17px MP;color:#777">Stufe 4 · 40 von 100 XP</div></div>
<div style="height:2px;background:#E5E5E5;margin:14px 16px 0"></div>
<div style="padding:26px 16px 0"><div class=lbl style="margin-bottom:16px">Übersicht</div>
<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">{cells}</div></div>
<div style="padding:30px 16px 0"><div class=lbl style="margin-bottom:16px">Lernbegleiter</div><div class=row style="gap:14px">{av}</div></div></div>'''


def screen_splash():
    return f'''<div class=phone><div style="position:absolute;left:45px;top:230px">{img('piks-face', 300)}</div>
<div style="position:absolute;left:0;right:0;bottom:70px;text-align:center;font:800 52px MP;color:#58CC02">better<span style="color:#58A700">/</span>vok</div></div>'''


def main():
    out = sys.argv[1]
    second = '--b' in sys.argv
    screens = [('Lernweg', screen_path()), ('Lektion · richtig', screen_lesson()), ('Abschluss · fehlerfrei', screen_finish()),
               ('Serie', screen_streak()), ('Truhe · selten', screen_chest()), ('Liga', screen_league())]
    if second:
        screens = [('Lichtstrahl ×1,5', screen_boost()), ('Perfekte Lektion', screen_perfect()), ('Combo-Blitz', screen_combo()),
                   ('Aufgaben nach der Lektion', screen_quests()), ('Profil', screen_profile()), ('Startbild', screen_splash())]
    cells = ''.join(f'<div><div class=cap>{t}</div>{s}</div>' for t, s in screens)
    page = f'''<html><head><meta charset=utf-8><style>{CSS}</style></head><body>
<h1>better/vok v6 – Vorschau</h1><div class=note>HTML-Nachbau mit den App-Grafiken und den gemessenen Werten (nicht die kompilierte App).</div>
<div class=grid>{cells}</div></body></html>'''
    tmp = out.replace('.png', '.html')
    open(tmp, 'w').write(page)
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={'width': 3 * 390 + 2 * 28 + 56, 'height': 2 * 880 + 28 + 140}, device_scale_factor=1)
        pg.goto('file://' + tmp)
        pg.wait_for_timeout(400)
        pg.screenshot(path=out, full_page=True)
        b.close()
    print('ok', out)


if __name__ == '__main__':
    main()
