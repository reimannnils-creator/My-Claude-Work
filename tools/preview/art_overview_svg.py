"""art_overview_svg.py – EINE große SVG mit allen Grafiken aus BetterVok/Resources/Art und allen Animationen der App.
Jede Datei wird als eingebettetes <svg> gezeigt (IDs mit Präfix, damit sich Verläufe/Clips nicht stören), darunter der Dateiname.
Einfarbige Symbole (gl-*, ic-*, currentColor) stehen weiß auf blauer Kachel.
Abschnitt „Animationen“: jede Animation der App mit ihrem Bild, Ort im Code und einer kurzen Beschreibung; die Kachel
bewegt sich als vereinfachte Vorschau (CSS in der SVG, läuft im Browser).
Aufruf: python3 -I tools/preview/art_overview_svg.py OUT.svg
"""
import sys, os, re, html

ART = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', 'BetterVok', 'Resources', 'Art'))
W = 2400
PAD = 48
INK, MUTED, LINE, BLUE = '#4B4B4B', '#9A9A9A', '#E5E5E5', '#1CB0F6'
FONT = "'M PLUS Rounded 1c','Nunito','Avenir Next','Segoe UI',sans-serif"

MOODS = ['idle', 'blink', 'happy', 'cheer', 'sad', 'think', 'sleep', 'zap', 'sticker', 'statue']
ANIMALS = [('piks', 'Piks (Igel)'), ('flitz', 'Flitz'), ('char-baer', 'Bär'), ('char-fuchs', 'Fuchs'), ('char-nuss', 'Nuss'),
           ('char-bruno', 'Bruno'), ('char-otti', 'Otti'), ('char-rocco', 'Rocco'), ('char-tilda', 'Tilda'), ('char-hoppel', 'Hoppel')]

GROUPS = [
    ('Serie (Flammen)', ['flame', 'flame-red', 'flame-magic', 'flame-frost', 'flame-off', 'il-flame', 'il-flame-red', 'il-flame-magic', 'il-freeze']),
    ('Truhen', ['chest-wald', 'chest-selten', 'chest-episch', 'chest-mega', 'il-chest']),
    ('XP, Münzen, Eicheln', ['xp', 'il-xp', 'il-coin-15', 'il-coin-2', 'il-coin-3', 'il-coin-5', 'acorn', 'il-acorn']),
    ('Lichtstrahl (XP-Booster)', ['il-flask-10', 'il-flask-15', 'il-jar', 'il-boost', 'bolt', 'il-bolt', 'spark']),
    ('Liga-Abzeichen', ['tier-0', 'tier-1', 'tier-2', 'tier-3', 'tier-4', 'tier-5', 'tier-6', 'il-cup', 'il-crown']),
]

# (Titel, Bilddatei(en), Code-Ort, Beschreibung, Vorschau-Art)
ANIMS = [
    ('Serie', [
        ('Flackernde Flamme', ['flame-red'], 'FlameView', 'Schale, Innenflamme und Kern flackern verschieden schnell, Funken steigen auf.', 'flame'),
        ('Serie entzündet', ['flame-magic'], 'StreakIgnitionView', 'Graue Flamme liegt gestaucht, Farbe füllt sich von unten, Flamme streckt sich, Zahl rollt.', 'ignite'),
        ('Wochenpunkte', ['il-flame'], 'StreakIgnitionView', 'Heutiger Punkt springt mit Feder auf, Haken erscheint.', 'pop'),
        ('Eis-Rettung', ['flame-frost'], 'RescueSheet / ComebackView', 'Eis-Flamme schwebt ein, Winterschlaf-Symbol pulsiert.', 'bob'),
    ]),
    ('Belohnungen', [
        ('Truhe öffnen', ['chest-episch'], 'ChestOpenView / ChestView', 'Truhe hüpft, Deckel fliegt auf, Licht flutet, Lichtkegel drehen.', 'chest'),
        ('Truhe wartet', ['chest-mega'], 'ChestView (.ready)', 'Truhe wippt und glänzt, bis man tippt.', 'wiggle'),
        ('XP fliegen', ['xp'], 'FlyingItems / AcornPile', 'XP-Münzen fliegen von der Mitte in die Leiste.', 'fly'),
        ('Zahl zählt hoch', ['il-xp'], 'CountUpText / CountingNumber', 'Zahlen zählen von alt nach neu.', 'count'),
        ('Konfetti', [], 'ConfettiView', 'Bunte Rechtecke fallen und drehen sich.', 'confetti'),
        ('Funkeln', ['spark'], 'TwinkleView / RisingSparkles', 'Sterne blinken auf und steigen auf.', 'twinkle'),
        ('Lichtstrahl aktiv', ['il-jar'], 'BoostCelebrationView', 'Gefäß wackelt im goldenen Zeitring, Blasen steigen.', 'wobble'),
        ('Booster-Leiste', ['il-flask-15'], 'BoostStrip (AppChrome)', 'Restzeit läuft rückwärts, Füllung schrumpft, Glanz streicht drüber.', 'shine'),
        ('XP-Münze einsetzen', ['il-coin-5'], 'CoinPicker / CoinView', 'Münze springt beim Auswählen hoch.', 'pop'),
        ('Gold-Schimmer', ['il-chest'], 'GoldShimmerCard', 'Erledigte Aufgabe: goldene Karte mit wanderndem Glanz.', 'shine'),
    ]),
    ('Lektion', [
        ('Combo-Blitz', ['bolt'], 'ComboStrikeOverlay / LightningStrike', 'Dünner verzweigter blauer Blitz schlägt in den Balken, „COMBO xN“.', 'flash'),
        ('Perfekte Lektion', ['piks-sticker'], 'PerfectSwooshView', 'Diagonales Band wischt durch, Piks-Sticker fliegt mit, Konfetti.', 'swoosh'),
        ('Anfeuern', ['piks-zap'], 'CheerWordOverlay', 'Piks springt mit Blitzen herein, Wort ploppt auf.', 'pop'),
        ('Reinschauen', ['piks-happy'], 'PeekInView', 'Figur lugt schräg vom Rand herein und sagt einen Satz.', 'peek'),
        ('Fortschritt', [], 'BVProgressBar / MissionBar', 'Balken füllt sich mit Feder, Glanzstreifen läuft mit.', 'bar'),
        ('Sprechen', [], 'SpeakButton (LevelWave)', '9 weiße Balken folgen der Lautstärke.', 'wave'),
        ('Antwort-Leiste', ['gl-check'], 'FeedbackBar', 'Grüne/rote Leiste fährt von unten hoch.', 'slide'),
    ]),
    ('Figuren', [
        ('Blinzeln', ['piks-idle', 'piks-blink'], 'MascotView', 'Augen schließen sich in zufälligem Takt (jede Figur eigener Takt).', 'blink'),
        ('Stimmungen', ['flitz-idle', 'flitz-happy', 'flitz-cheer', 'flitz-think'], 'MascotView', 'Wechsel zwischen 8 Stimmungen, Arme drehen um Gelenke.', 'moods'),
        ('Atmen / Wippen', ['char-baer-idle'], 'MascotView', 'Körper atmet leicht, Kopf wippt.', 'breathe'),
        ('Startbild', ['piks-face'], 'SplashView', 'Piks-Gesicht ploppt auf, grüne Wortmarke folgt.', 'pop'),
    ]),
    ('Liga und Pfad', [
        ('Aufstieg', ['tier-4'], 'LeaguePromotionView', 'Neues Abzeichen mit drehendem Funkelring, „Aufstieg!“.', 'ring'),
        ('Aktuelle Liga', ['tier-2'], 'LeagueView', 'Aktuelles Abzeichen wippt in der Leiste.', 'bob'),
        ('Knoten gefeiert', ['il-star'], 'WorldPathView', 'Geschaffter Pfad-Knoten ploppt, Funken, Figur hüpft weiter.', 'pop'),
        ('Knöpfe', [], 'ChunkyButton (Buttons)', 'Knopf drückt sich auf seine Lippe ein.', 'press'),
    ]),
]


def prefix_ids(s, p):
    ids = set(re.findall(r'\bid="([^"]+)"', s))
    for i in sorted(ids, key=len, reverse=True):
        s = s.replace(f'id="{i}"', f'id="{p}{i}"').replace(f'url(#{i})', f'url(#{p}{i})').replace(f'href="#{i}"', f'href="#{p}{i}"')
    return s


_n = [0]


def embed(name, x, y, w, h, mono=False):
    path = os.path.join(ART, name + '.svg')
    s = open(path).read()
    m = re.search(r'<svg[^>]*>', s)
    vb = re.search(r'viewBox="([^"]+)"', m.group(0)).group(1)
    inner = s[m.end():s.rindex('</svg>')]
    _n[0] += 1
    inner = prefix_ids(inner, f'f{_n[0]}-')
    if mono:
        inner = inner.replace('currentColor', '#FFFFFF')
    return f'<svg x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" viewBox="{vb}" overflow="visible">{inner}</svg>'


def is_mono(name):
    return name.startswith('gl-') or name.startswith('ic-') or 'currentColor' in open(os.path.join(ART, name + '.svg')).read()


def text(x, y, s, size=14, color=MUTED, weight=700, anchor='middle'):
    return f'<text x="{x:.1f}" y="{y:.1f}" font-size="{size}" font-weight="{weight}" fill="{color}" text-anchor="{anchor}">{html.escape(s)}</text>'


def cell(name, x, y, size):
    out = []
    mono = is_mono(name)
    if mono:
        out.append(f'<rect x="{x:.1f}" y="{y:.1f}" width="{size}" height="{size}" rx="{size * 0.18:.1f}" fill="{BLUE}"/>')
        pad = size * 0.18
        out.append(embed(name, x + pad, y + pad, size - 2 * pad, size - 2 * pad, mono=True))
    else:
        out.append(embed(name, x + 4, y + 4, size - 8, size - 8))
    out.append(text(x + size / 2, y + size + 18, name, 13))
    return ''.join(out)


def grid(names, y, size, title, note=None):
    out = [text(PAD, y + 34, title, 30, INK, 800, 'start')]
    y += 50
    if note:
        out.append(text(PAD, y + 8, note, 15, MUTED, 600, 'start'))
        y += 24
    gap = 22
    cols = max(1, (W - 2 * PAD + gap) // (size + gap))
    for i, n in enumerate(names):
        r, c = divmod(i, cols)
        out.append(cell(n, PAD + c * (size + gap), y + r * (size + 38), size))
    rows = (len(names) + cols - 1) // cols
    y += rows * (size + 38) + 30
    out.append(f'<rect x="{PAD}" y="{y:.1f}" width="{W - 2 * PAD}" height="2" fill="{LINE}"/>')
    return ''.join(out), y + 20


def characters(y):
    out = [text(PAD, y + 34, 'Figuren – 10 Tiere × 8 Stimmungen, Sticker, Statue', 30, INK, 800, 'start')]
    y += 64
    size, labw = 190, 150
    for i, m in enumerate(MOODS):
        out.append(text(PAD + labw + i * (size + 14) + size / 2, y + 12, m, 16, INK, 800))
    y += 24
    for key, label in ANIMALS:
        out.append(text(PAD, y + size / 2 + 6, label, 20, INK, 800, 'start'))
        for i, m in enumerate(MOODS):
            n = f'{key}-{m}'
            if os.path.exists(os.path.join(ART, n + '.svg')):
                out.append(embed(n, PAD + labw + i * (size + 14), y, size, size))
        y += size + 10
    y += 20
    out.append(f'<rect x="{PAD}" y="{y:.1f}" width="{W - 2 * PAD}" height="2" fill="{LINE}"/>')
    return ''.join(out), y + 20


CSS = '''
.an{transform-box:fill-box;transform-origin:50% 100%}
@keyframes flk{0%,100%{transform:scale(1,1) skewX(0)}25%{transform:scale(.985,1.035) skewX(-1.6deg)}55%{transform:scale(1.02,.975) skewX(1.2deg)}80%{transform:scale(.99,1.02)}}
@keyframes flk2{0%,100%{transform:scale(1,1)}30%{transform:scale(1.03,.95) skewX(2deg)}65%{transform:scale(.96,1.06) skewX(-2.4deg)}}
@keyframes core{0%,100%{transform:scale(1,1);opacity:1}40%{transform:scale(.93,1.08);opacity:.86}70%{transform:scale(1.07,.95)}}
@keyframes ign{0%,15%{transform:scale(1.24,.62);filter:grayscale(1)}45%{transform:scale(1.24,.62);filter:grayscale(0)}65%{transform:scale(.92,1.12)}80%,100%{transform:scale(1,1);filter:grayscale(0)}}
@keyframes pop{0%,20%{transform:scale(.4);opacity:0}40%{transform:scale(1.15);opacity:1}55%,100%{transform:scale(1)}}
@keyframes bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-8%)}}
@keyframes wig{0%,60%,100%{transform:rotate(0)}66%{transform:rotate(-6deg)}74%{transform:rotate(6deg)}82%{transform:rotate(-4deg)}90%{transform:rotate(3deg)}}
@keyframes jump{0%,10%,40%,100%{transform:translateY(0) scale(1)}20%{transform:translateY(0) scale(1.08,.9)}30%{transform:translateY(-14%) scale(.95,1.06)}}
@keyframes lid{0%,25%{transform:rotate(0)}40%,85%{transform:rotate(-38deg) translate(0,-14px)}100%{transform:rotate(0)}}
@keyframes fly{0%{transform:translate(0,0) scale(1);opacity:1}70%{transform:translate(60%,-70%) scale(.5);opacity:1}100%{transform:translate(60%,-70%) scale(.3);opacity:0}}
@keyframes tw{0%,100%{transform:scale(.3) rotate(0);opacity:.2}50%{transform:scale(1.1) rotate(45deg);opacity:1}}
@keyframes wob{0%,100%{transform:rotate(0)}25%{transform:rotate(-5deg)}75%{transform:rotate(5deg)}}
@keyframes flash{0%,100%{opacity:0;transform:scale(.6)}8%{opacity:1;transform:scale(1.15)}20%{opacity:1;transform:scale(1)}40%{opacity:0}}
@keyframes swoosh{0%{transform:translateX(-120%) rotate(-12deg);opacity:0}25%,75%{transform:translateX(0) rotate(-6deg);opacity:1}100%{transform:translateX(120%) rotate(-6deg);opacity:0}}
@keyframes peek{0%,15%{transform:translate(-70%,10%) rotate(-25deg)}35%,80%{transform:translate(0,0) rotate(-8deg)}100%{transform:translate(-70%,10%) rotate(-25deg)}}
@keyframes breathe{0%,100%{transform:scale(1,1)}50%{transform:scale(1.02,.975)}}
@keyframes spin{to{transform:rotate(360deg)}}
@keyframes fill{0%{width:4%}70%,100%{width:92%}}
@keyframes wave{0%,100%{transform:scaleY(.35)}50%{transform:scaleY(1)}}
@keyframes slide{0%,10%{transform:translateY(100%)}30%,80%{transform:translateY(0)}100%{transform:translateY(100%)}}
@keyframes press{0%,40%,100%{transform:translateY(0)}50%,60%{transform:translateY(5px)}}
@keyframes shine{0%,30%{transform:translateX(-140%) skewX(-20deg)}70%,100%{transform:translateX(240%) skewX(-20deg)}}
@keyframes blink{0%,44%,56%,100%{opacity:0}45%,55%{opacity:1}}
@keyframes fall{0%{transform:translateY(-30px) rotate(0)}100%{transform:translateY(150px) rotate(540deg)}}
@keyframes count{0%{opacity:1}100%{opacity:1}}
@keyframes cyc{0%,24%{opacity:1}25%,100%{opacity:0}}
'''


def anim_preview(kind, files, x, y, s):
    """Vorschaukachel s × s mit vereinfachter Bewegung."""
    o = []
    cx, cy = x + s / 2, y + s / 2

    def g(style, body, origin=None):
        org = f'transform-origin:{origin};' if origin else ''
        return f'<g class="an" style="{org}{style}">{body}</g>'

    f0 = files[0] if files else None
    inset = s * 0.12
    big = (x + inset, y + inset, s - 2 * inset, s - 2 * inset)
    if kind == 'flame':
        src = open(os.path.join(ART, f0 + '.svg')).read()
        e = embed(f0, *big)
        e = e.replace('<g class="fl-o">', '<g class="fl-o an" style="transform-origin:45% 100%;animation:flk 1.9s infinite ease-in-out">')
        e = e.replace('<g class="fl-m">', '<g class="fl-m an" style="transform-origin:45% 100%;animation:flk2 1.35s infinite ease-in-out">')
        e = e.replace('<g class="fl-i">', '<g class="fl-i an" style="transform-origin:50% 60%;animation:core 1.05s infinite ease-in-out">')
        o.append(e)
        for i in range(5):
            o.append(f'<circle cx="{x + s * (0.32 + i * 0.09):.1f}" cy="{y + s * 0.7:.1f}" r="4" fill="#FFD45A" class="an" '
                     f'style="transform-origin:50% 50%;animation:fly 2.3s {i * 0.4:.1f}s infinite ease-out"/>')
        del src
    elif kind == 'ignite':
        o.append(g('animation:ign 3s infinite', embed(f0, *big)))
    elif kind in ('pop', 'bob', 'wiggle', 'wobble', 'breathe'):
        name = {'pop': 'pop 2s infinite', 'bob': 'bob 1.8s infinite ease-in-out', 'wiggle': 'wig 2.4s infinite',
                'wobble': 'wob 1.2s infinite ease-in-out', 'breathe': 'breathe 2.6s infinite ease-in-out'}[kind]
        origin = '50% 50%' if kind in ('pop', 'wobble') else None
        o.append(g(f'animation:{name}', embed(f0, *big), origin))
        if kind == 'wobble':
            o.append(f'<circle cx="{cx}" cy="{cy}" r="{s * 0.44:.1f}" fill="none" stroke="#FFC800" stroke-width="6" stroke-dasharray="40 14" '
                     f'class="an" style="transform-origin:50% 50%;animation:spin 6s linear infinite"/>')
    elif kind == 'chest':
        e = embed(f0, *big)
        e = e.replace('class="ch-lid"', 'class="ch-lid an" style="transform-origin:87% 60%;animation:lid 2.6s infinite ease-in-out"')
        o.append(g('animation:jump 2.6s infinite', e))
    elif kind == 'fly':
        for i in range(3):
            o.append(g(f'animation:fly 1.8s {i * 0.3:.1f}s infinite ease-in', embed(f0, x + s * 0.12 + i * 10, y + s * 0.5, s * 0.36, s * 0.36), '50% 50%'))
    elif kind == 'count':
        o.append(embed(f0, x + s * 0.06, y + s * 0.3, s * 0.4, s * 0.4))
        o.append(f'<text x="{x + s * 0.72:.1f}" y="{cy + 14:.1f}" font-size="{s * 0.2:.0f}" font-weight="900" fill="#FFB100" text-anchor="middle">175</text>')
        for i, v in enumerate(['120', '140', '160']):
            o.append(f'<text x="{x + s * 0.72:.1f}" y="{cy + 14:.1f}" font-size="{s * 0.2:.0f}" font-weight="900" fill="#FFB100" text-anchor="middle" '
                     f'style="opacity:0;animation:cyc 2.4s {i * 0.6:.1f}s infinite step-end" stroke="#F7F7F7" stroke-width="30" paint-order="stroke">{v}</text>')
    elif kind == 'confetti':
        cols = ['#58CC02', '#1CB0F6', '#FFC800', '#FF4B4B', '#CE82FF', '#FF9600']
        for i in range(14):
            px = x + 10 + (i * 37) % (s - 20)
            o.append(f'<rect x="{px:.1f}" y="{y + 10:.1f}" width="9" height="13" rx="2" fill="{cols[i % 6]}" class="an" '
                     f'style="transform-origin:50% 50%;animation:fall {1.6 + (i % 4) * 0.3:.1f}s {i * 0.15:.2f}s infinite linear"/>')
    elif kind == 'twinkle':
        for i, (dx, dy, k) in enumerate([(0.3, 0.3, 0.3), (0.65, 0.4, 0.4), (0.45, 0.7, 0.25)]):
            o.append(g(f'animation:tw 1.4s {i * 0.45:.2f}s infinite ease-in-out', embed(f0, x + s * dx - s * k / 2, y + s * dy - s * k / 2, s * k, s * k), '50% 50%'))
    elif kind == 'shine':
        o.append(f'<clipPath id="clip-{_n[0]}"><rect x="{x:.1f}" y="{y + s * 0.28:.1f}" width="{s}" height="{s * 0.44:.1f}" rx="16"/></clipPath>')
        o.append(f'<rect x="{x:.1f}" y="{y + s * 0.28:.1f}" width="{s}" height="{s * 0.44:.1f}" rx="16" fill="{"#FFC800" if f0 == "il-chest" else "#9069CD"}"/>')
        o.append(embed(f0, x + 10, y + s * 0.31, s * 0.38, s * 0.38))
        o.append(f'<g clip-path="url(#clip-{_n[0]})"><rect x="{x:.1f}" y="{y:.1f}" width="{s * 0.25:.1f}" height="{s}" fill="#FFFFFF" opacity=".45" '
                 f'class="an" style="transform-origin:50% 50%;animation:shine 2.2s infinite ease-in-out"/></g>')
    elif kind == 'flash':
        o.append(f'<rect x="{x + 8:.1f}" y="{y + s * 0.78:.1f}" width="{s - 16}" height="16" rx="8" fill="{LINE}"/>'
                 f'<rect x="{x + 8:.1f}" y="{y + s * 0.78:.1f}" width="{(s - 16) * 0.7:.1f}" height="16" rx="8" fill="#1CB0F6"/>')
        o.append(g('animation:flash 1.6s infinite', embed(f0, x + s * 0.2, y + s * 0.04, s * 0.6, s * 0.7), '50% 50%'))
    elif kind == 'swoosh':
        o.append(g('animation:swoosh 2.6s infinite ease-in-out',
                   f'<rect x="{x - 10:.1f}" y="{y + s * 0.3:.1f}" width="{s + 20}" height="{s * 0.42:.1f}" fill="#58CC02"/>'
                   + embed(f0, x + s * 0.2, y + s * 0.12, s * 0.6, s * 0.6), '50% 50%'))
    elif kind == 'peek':
        o.append(f'<clipPath id="clip-{_n[0]}"><rect x="{x:.1f}" y="{y:.1f}" width="{s}" height="{s}" rx="16"/></clipPath>')
        o.append(f'<g clip-path="url(#clip-{_n[0]})">' + g('animation:peek 3s infinite ease-in-out', embed(f0, *big), '0% 100%') + '</g>')
    elif kind == 'bar':
        o.append(f'<rect x="{x + 10:.1f}" y="{cy - 10:.1f}" width="{s - 20}" height="20" rx="10" fill="{LINE}"/>'
                 f'<svg x="{x + 10:.1f}" y="{cy - 10:.1f}" width="{s - 20}" height="20" overflow="hidden"><rect x="0" y="0" height="20" rx="10" fill="#58CC02" '
                 f'style="width:4%;animation:fill 2.4s infinite cubic-bezier(.16,.9,.2,1)"/>'
                 f'<rect x="8" y="4" height="5" rx="2.5" fill="#FFFFFF" opacity=".35" style="width:4%;animation:fill 2.4s infinite cubic-bezier(.16,.9,.2,1)"/></svg>')
    elif kind == 'wave':
        o.append(f'<rect x="{x + 8:.1f}" y="{cy - 34:.1f}" width="{s - 16}" height="68" rx="20" fill="#1CB0F6"/>')
        for i in range(9):
            bx = x + 30 + i * (s - 60) / 8
            o.append(f'<rect x="{bx - 4:.1f}" y="{cy - 22:.1f}" width="8" height="44" rx="4" fill="#FFFFFF" class="an" '
                     f'style="transform-origin:50% 50%;animation:wave {0.6 + (i % 3) * 0.2:.1f}s {i * 0.07:.2f}s infinite ease-in-out"/>')
    elif kind == 'slide':
        o.append(f'<clipPath id="clip-{_n[0]}"><rect x="{x:.1f}" y="{y:.1f}" width="{s}" height="{s}" rx="16"/></clipPath>')
        o.append(f'<g clip-path="url(#clip-{_n[0]})"><g class="an" style="animation:slide 2.6s infinite ease-in-out">'
                 f'<rect x="{x:.1f}" y="{y + s * 0.55:.1f}" width="{s}" height="{s * 0.45:.1f}" fill="#D7FFB8"/>'
                 f'<circle cx="{x + s * 0.2:.1f}" cy="{y + s * 0.72:.1f}" r="{s * 0.1:.1f}" fill="#58CC02"/>'
                 + embed(f0, x + s * 0.13, y + s * 0.65, s * 0.14, s * 0.14, mono=True)
                 + f'<text x="{x + s * 0.36:.1f}" y="{y + s * 0.75:.1f}" font-size="{s * 0.11:.0f}" font-weight="900" fill="#58A700">Richtig!</text></g></g>')
    elif kind == 'blink':
        o.append(embed(files[0], *big))
        o.append(f'<g style="opacity:0;animation:blink 2.8s infinite step-end">{embed(files[1], *big)}</g>')
    elif kind == 'moods':
        n = len(files)
        o.append(embed(files[0], *big))
        for i, f in enumerate(files):
            if i == 0:
                continue
            o.append(f'<g style="opacity:0;animation:cyc {n * 1.0:.1f}s {i * 1.0:.1f}s infinite step-end"><rect x="{x}" y="{y}" width="{s}" height="{s}" fill="#F7F7F7"/>{embed(f, *big)}</g>')
    elif kind == 'ring':
        o.append(f'<circle cx="{cx}" cy="{cy}" r="{s * 0.44:.1f}" fill="none" stroke="#FFC800" stroke-width="5" stroke-dasharray="6 16" stroke-linecap="round" '
                 f'class="an" style="transform-origin:50% 50%;animation:spin 5s linear infinite"/>')
        o.append(g('animation:pop 2.4s infinite', embed(f0, x + s * 0.2, y + s * 0.18, s * 0.6, s * 0.64), '50% 50%'))
    elif kind == 'press':
        o.append(f'<rect x="{x + 14:.1f}" y="{cy - 22:.1f}" width="{s - 28}" height="50" rx="16" fill="#58A700"/>')
        o.append(g('animation:press 1.4s infinite',
                   f'<rect x="{x + 14:.1f}" y="{cy - 27:.1f}" width="{s - 28}" height="50" rx="16" fill="#58CC02"/>'
                   f'<text x="{cx:.1f}" y="{cy + 5:.1f}" font-size="18" font-weight="900" fill="#FFFFFF" text-anchor="middle">WEITER</text>'))
    return ''.join(o)


def animations(y):
    out = [text(PAD, y + 34, 'Animationen', 30, INK, 800, 'start'),
           text(PAD, y + 62, 'Vereinfachte Vorschau (bewegt sich im Browser). Die echte Bewegung steht im genannten SwiftUI-Teil.', 15, MUTED, 600, 'start')]
    y += 90
    s, cw, gap = 150, 430, 26
    cols = (W - 2 * PAD + gap) // (cw + gap)
    for title, items in ANIMS:
        out.append(text(PAD, y + 24, title, 22, INK, 800, 'start'))
        y += 40
        for i, (name, files, where, desc, kind) in enumerate(items):
            r, c = divmod(i, cols)
            x0, y0 = PAD + c * (cw + gap), y + r * (s + 30)
            out.append(f'<rect x="{x0}" y="{y0}" width="{cw}" height="{s}" rx="20" fill="#F7F7F7"/>')
            cid = f'card-{x0}-{y0}'
            out.append(f'<clipPath id="{cid}"><rect x="{x0}" y="{y0}" width="{s}" height="{s}" rx="20"/></clipPath>')
            out.append(f'<g clip-path="url(#{cid})">' + anim_preview(kind, files, x0, y0, s) + '</g>')
            tx = x0 + s + 16
            out.append(text(tx, y0 + 32, name, 19, INK, 800, 'start'))
            out.append(text(tx, y0 + 54, where, 13, BLUE, 700, 'start'))
            words, line, ly = desc.split(), '', y0 + 80
            for wd in words:
                if len(line + ' ' + wd) > 30:
                    out.append(text(tx, ly, line.strip(), 14, '#777777', 600, 'start'))
                    line, ly = wd, ly + 19
                else:
                    line += ' ' + wd
            out.append(text(tx, ly, line.strip(), 14, '#777777', 600, 'start'))
        rows = (len(items) + cols - 1) // cols
        y += rows * (s + 30) + 10
    return ''.join(out), y + 20


def main():
    out_path = sys.argv[1]
    files = sorted(f[:-4] for f in os.listdir(ART) if f.endswith('.svg'))
    used = set()
    body = []
    y = PAD
    total = len(files)
    body.append(text(PAD, y + 44, 'better/vok – alle Grafiken und Animationen', 46, INK, 900, 'start'))
    body.append(text(PAD, y + 80, f'{total} SVG-Dateien aus BetterVok/Resources/Art · Stand 1.12.2026', 18, MUTED, 700, 'start'))
    y += 110
    part, y = characters(y)
    body.append(part)
    for key, _ in ANIMALS:
        used.update(f'{key}-{m}' for m in MOODS)
    avat = [f for f in files if f.startswith('avatar-')]
    for title, names in GROUPS:
        names = [n for n in names if n in files]
        part, y = grid(names, y, 120, title)
        body.append(part)
        used.update(names)
    part, y = grid(avat, y, 110, 'Tier-Avatare')
    body.append(part)
    used.update(avat)
    il = [f for f in files if f.startswith('il-') and f not in used]
    part, y = grid(il, y, 100, 'Farbige Symbole (il-*)')
    body.append(part)
    used.update(il)
    mono = [f for f in files if (f.startswith('gl-') or f.startswith('ic-')) and f not in used]
    part, y = grid(mono, y, 84, 'Einfarbige Symbole (gl-*, ic-*)', 'In der App in der jeweiligen Textfarbe; hier weiß auf Blau.')
    body.append(part)
    used.update(mono)
    rest = [f for f in files if f not in used]
    if rest:
        part, y = grid(rest, y, 110, 'Weitere (Gesichter, Rig-Teile u. a.)')
        body.append(part)
    part, y = animations(y)
    body.append(part)
    H = int(y + PAD)
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 {W} {H}" width="{W}" height="{H}" '
           f'font-family="{FONT}"><style>{CSS}</style><rect width="{W}" height="{H}" fill="#FFFFFF"/>' + ''.join(body) + '</svg>')
    open(out_path, 'w').write(svg)
    print('ok', out_path, f'{W}×{H}', f'{len(svg) / 1e6:.1f} MB', 'Dateien', total, 'Rest', rest)


if __name__ == '__main__':
    main()
