"""art_overview_svg.py – EINE große SVG mit allen Grafiken aus BetterVok/Resources/Art und allen Animationen der App.
Jede Datei wird als eingebettetes <svg> gezeigt (IDs mit Präfix, damit sich Verläufe/Clips nicht stören), darunter der Dateiname.
Einfarbige Symbole (gl-*, ic-*, currentColor) stehen weiß auf blauer Kachel.
Abschnitt „Animationen“: jede Animation der App bewegt sich mit denselben Formeln und Zeiten wie im App-Code
(anim_previews.py / anim_curves.py ↔ Motion.swift), dazu Ort im Code und Ablauf in einem Satz (docs/ANIMATIONEN.md).
Aufruf: python3 -I tools/preview/art_overview_svg.py OUT.svg
"""
import sys, os, re, html
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

ART = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', 'BetterVok', 'Resources', 'Art'))
W = 2400
PAD = 48
INK, MUTED, LINE, BLUE = '#4B4B4B', '#9A9A9A', '#E5E5E5', '#1CB0F6'
FONT = "'M PLUS Rounded 1c','Nunito','Avenir Next','Segoe UI',sans-serif"

MOODS = ['idle', 'blink', 'happy', 'cheer', 'sad', 'think', 'sleep', 'zap', 'proud', 'love', 'laugh', 'wow', 'angry', 'wink', 'shy', 'wave',
         'sticker', 'statue']
TURNS = ['turn-00', 'turn-02', 'turn-04', 'turn-06', 'turn-09', 'turn-12', 'turn-15', 'turn-18', 'turn-20', 'turn-22',
         'pose-jump', 'pose-fly', 'pose-run', 'pose-peek']
ANIMALS = [('piks', 'Piks (Igel)'), ('flitz', 'Flitz'), ('char-baer', 'Bär'), ('char-fuchs', 'Fuchs'), ('char-nuss', 'Nuss'),
           ('char-bruno', 'Bruno'), ('char-otti', 'Otti'), ('char-rocco', 'Rocco'), ('char-tilda', 'Tilda'), ('char-hoppel', 'Hoppel')]

GROUPS = [
    ('Serie (Flammen)', ['flame', 'flame-red', 'flame-magic', 'flame-frost', 'flame-off', 'il-flame', 'il-flame-red', 'il-flame-magic', 'il-freeze']),
    ('Truhen', ['chest-wald', 'chest-selten', 'chest-episch', 'chest-mega', 'il-chest']),
    ('XP, Münzen, Eicheln', ['xp', 'il-xp', 'il-coin-15', 'il-coin-2', 'il-coin-3', 'il-coin-5', 'acorn', 'il-acorn']),
    ('Lichtstrahl (XP-Booster)', ['il-flask-10', 'il-flask-15', 'il-jar', 'il-boost', 'bolt', 'il-bolt', 'spark']),
    ('Liga-Abzeichen', ['tier-0', 'tier-1', 'tier-2', 'tier-3', 'tier-4', 'tier-5', 'tier-6', 'il-cup', 'il-crown']),
]

# (Titel, Vorschau-Art aus anim_previews.py, Code-Ort, Beschreibung) – Abläufe in docs/ANIMATIONEN.md
ANIMS = [
    ('Serie', [
        ('Serie entzündet', 'ignite', 'StreakIgnitionView / FlameIgnition', 'Funke fliegt zum Fuß, Feuer frisst sich wellig hoch, Flamme holt aus und schießt hoch, Kern blüht auf, Glut stiebt, Zählwerk rollt.'),
        ('Flackernde Flamme', 'flame', 'FlameView', 'Unregelmäßiges Flackern (Rauschen), Spitzen wandern mehr als der Fuß, ab und zu Auflodern, Funken treiben weg.'),
        ('Wochenpunkte', 'week', 'StreakIgnitionView', 'Heutiger Punkt füllt sich aus der Mitte, Haken dreht ein, Punkt hüpft einmal.'),
        ('Eis-Flamme friert ein', 'frost', 'FrostFlameIn (RescueSheet)', 'Zapfen wachsen nach unten, Körper gefriert aus der Mitte, Kern und Glanz blitzen auf.'),
    ]),
    ('Belohnungen', [
        ('Truhe öffnen', 'chest', 'ChestOpenView / ChestView', 'Rüttelt dreimal immer stärker, duckt sich, springt, Deckel klappt in der Luft auf, Landung, Licht und Lichtkegel.'),
        ('Truhe wartet', 'chestready', 'ChestView (.ready)', 'Steht still, klopft dann zweimal wie von innen, ab und zu ein Funkeln.'),
        ('XP fliegen', 'fly', 'FlyingItems', 'Münzen werden herausgeschleudert, kippen im Flug, ziehen ins Ziel; das Ziel hüpft bei jeder Ankunft.'),
        ('Zählwerk', 'count', 'RollingNumber / CountUpText', 'Ziffern rollen einzeln (Einer zuerst) und federn ein; gleiche Ziffern bleiben stehen.'),
        ('Konfetti', 'confetti', 'ConfettiView', 'Schuss von unten, Luftwiderstand, Schwerkraft, Schnipsel pendeln und flattern.'),
        ('Funkeln', 'twinkle', 'TwinkleView', 'Blitzt in 0,15 s auf, verglüht in 0,5 s und dreht sich; unregelmäßige Pausen.'),
        ('Lichtstrahl aktiv', 'boost', 'BoostCelebrationView', 'Gefäß wird hochgeworfen, überschlägt sich, wird gefangen und schwappt nach; Zeitring zeichnet sich.'),
        ('Booster-Leiste', 'strip', 'BoostStrip (AppChrome)', 'Füllung nimmt gleichmäßig ab, alle 5 s streicht ein Glanzlicht drüber.'),
        ('XP-Münze einsetzen', 'coin', 'CoinPicker', 'Münze wird geworfen: steigt, dreht sich einmal, landet mit Stauchen.'),
        ('Gold-Schimmer', 'shimmer', 'GoldShimmerCard', 'Ein schräges Glanzlicht in 0,9 s, dann Ruhe.'),
    ]),
    ('Lektion', [
        ('Combo-Blitz', 'combo', 'ComboStrikeOverlay', 'Leitblitz wächst in Stufen, heller Einschlag mit Aufblitzen und Funkenring, Nachflackern; COMBO fliegt aus dem Einschlag.'),
        ('Perfekte Lektion', 'perfect', 'PerfectSwooshView', 'Band rollt sich mit Rolle ab, Sticker wird draufgeklatscht, Konfetti aus dem Aufprall, Zeilen stempeln.'),
        ('Anfeuern', 'cheer', 'CheerWordOverlay', 'Piks springt im Bogen herein und landet gestaucht, Blitze zucken bei der Landung, Wort steigt hoch.'),
        ('Reinschauen', 'peek', 'PeekInView', 'Erst nur der Kopf, Zögern, dann ganz herein und anlehnen, Nicken; Blase wächst aus dem Mund.'),
        ('Fortschritt', 'progress', 'BVProgressBar', 'Füllung schießt vor, überschwingt minimal, wird kurz dicker und glüht auf.'),
        ('Fortschritt heiß', 'hotbar', 'BVProgressBar (hot)', 'Bei Combo/Lichtstrahl: Schrägstreifen wandern, farbiges Leuchten, Lichtpunkt pulsiert an der Spitze.'),
        ('Sprechen', 'speak', 'SpeakButton', 'Pegel: schneller Anstieg, langsames Abklingen; jeder Balken eigenes Rauschen, Mitte höher.'),
        ('Antwort-Leiste', 'feedback', 'FeedbackBar', 'Fährt mit Feder hoch, Symbol springt ein; bei falsch Kopfschütteln.'),
    ]),
    ('Figuren', [
        ('Blinzeln', 'blink', 'MascotView', 'Zu, kurz halten, auf (≈ 0,12 s), Abstände 2–6 s, manchmal doppelt.'),
        ('Stimmungswechsel', 'moods', 'MascotView', 'Ausholen, kleiner Hüpfer, Landung in der neuen Stimmung.'),
        ('Atmen', 'breathe', 'MascotView', 'Einatmen kurz, ausatmen lang; der Kopf folgt verzögert (hier verstärkt gezeigt).'),
        ('Startbild', 'splash', 'SplashView', 'Gesicht kommt gestreckt von unten, hüpft, landet; Wortmarke wächst Buchstabe für Buchstabe.'),
    ]),
    ('Liga und Pfad', [
        ('Aufstieg', 'promo', 'LeaguePromotionView', 'Abzeichen dreht sich wie eine geworfene Medaille, immer langsamer; Funkelring dehnt sich aus.'),
        ('Aktuelle Liga', 'hover', 'LeagueView', 'Schwebt auf und ab, der Schatten wird dabei kleiner.'),
        ('Knoten gefeiert', 'node', 'WorldPathView', 'Sinkt auf die Lippe, springt, landet federnd; Ring dehnt sich, Funken stieben.'),
        ('Knöpfe', 'button', 'ChunkyButton', 'Drückt sich in 0,06 s auf die Lippe, federt beim Loslassen hoch.'),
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
    out = [text(PAD, y + 34, 'Figuren v9 – 10 Tiere × 16 Ausdrücke, Sticker, Statue (aus 3D-Modellen, tools/art/chars_v9.py)', 30, INK, 800, 'start')]
    y += 64
    labw, gap = 150, 8
    size = (W - 2 * PAD - labw - gap * (len(MOODS) - 1)) / len(MOODS)
    for i, m in enumerate(MOODS):
        out.append(text(PAD + labw + i * (size + gap) + size / 2, y + 12, m, 15, INK, 800))
    y += 24
    for key, label in ANIMALS:
        out.append(text(PAD, y + size / 2 + 6, label, 20, INK, 800, 'start'))
        for i, m in enumerate(MOODS):
            n = f'{key}-{m}'
            if os.path.exists(os.path.join(ART, n + '.svg')):
                out.append(embed(n, PAD + labw + i * (size + gap), y, size, size))
        y += size + 10
    y += 30
    out.append(text(PAD, y + 34, 'Rundum-Ansichten (je Figur 24 Winkel alle 15°, hier 10 davon) und 4 Posen', 30, INK, 800, 'start'))
    y += 64
    tw = (W - 2 * PAD - labw - gap * (len(TURNS) - 1)) / len(TURNS)
    for i, m in enumerate(TURNS):
        lab = f"{int(m[5:]) * 15}°" if m.startswith('turn') else m[5:]
        out.append(text(PAD + labw + i * (tw + gap) + tw / 2, y + 12, lab, 15, INK, 800))
    y += 24
    for key, label in ANIMALS:
        out.append(text(PAD, y + tw * 0.375 + 6, label, 20, INK, 800, 'start'))
        for i, m in enumerate(TURNS):
            n = f'{key}-{m}'
            if os.path.exists(os.path.join(ART, n + '.svg')):
                out.append(embed(n, PAD + labw + i * (tw + gap), y, tw, tw * 0.75))
        y += tw * 0.75 + 10
    y += 20
    out.append(f'<rect x="{PAD}" y="{y:.1f}" width="{W - 2 * PAD}" height="2" fill="{LINE}"/>')
    return ''.join(out), y + 20


import anim_previews


def animations(y):
    out = [text(PAD, y + 34, 'Animationen', 30, INK, 800, 'start'),
           text(PAD, y + 62, 'Bewegt im Browser. Gleiche Formeln und Zeiten wie im App-Code (anim_curves.py = Motion.swift); Abläufe in docs/ANIMATIONEN.md.', 15, MUTED, 600, 'start')]
    css = []
    y += 90
    s, cw, gap = 190, 560, 26
    cols = (W - 2 * PAD + gap) // (cw + gap)
    for title, items in ANIMS:
        out.append(text(PAD, y + 24, title, 22, INK, 800, 'start'))
        y += 40
        for i, (name, kind, where, desc) in enumerate(items):
            r, c = divmod(i, cols)
            x0, y0 = PAD + c * (cw + gap), y + r * (s + 30)
            out.append(f'<rect x="{x0}" y="{y0}" width="{cw}" height="{s}" rx="20" fill="#F7F7F7"/>')
            cid = f'card-{x0}-{y0}'
            svg, c2 = anim_previews.preview(kind, x0, y0, s)
            css.append(c2)
            out.append(f'<clipPath id="{cid}"><rect x="{x0}" y="{y0}" width="{s}" height="{s}" rx="20"/></clipPath>')
            out.append(f'<g clip-path="url(#{cid})"><rect x="{x0}" y="{y0}" width="{s}" height="{s}" fill="#EFEFEF"/>{svg}</g>')
            tx = x0 + s + 18
            out.append(text(tx, y0 + 34, name, 20, INK, 800, 'start'))
            out.append(text(tx, y0 + 57, where, 13, BLUE, 700, 'start'))
            words, line, ly = desc.split(), '', y0 + 84
            for wd in words:
                if len(line + ' ' + wd) > 38:
                    out.append(text(tx, ly, line.strip(), 14, '#777777', 600, 'start'))
                    line, ly = wd, ly + 19
                else:
                    line += ' ' + wd
            out.append(text(tx, ly, line.strip(), 14, '#777777', 600, 'start'))
        rows = (len(items) + cols - 1) // cols
        y += rows * (s + 30) + 10
    return ''.join(out), y + 20, ''.join(css)


def main():
    out_path = sys.argv[1]
    files = sorted(f[:-4] for f in os.listdir(ART) if f.endswith('.svg'))
    used = set()
    body = []
    y = PAD
    total = len(files)
    body.append(text(PAD, y + 44, 'better/vok – alle Grafiken und Animationen', 46, INK, 900, 'start'))
    body.append(text(PAD, y + 80, f'{total} SVG-Dateien aus BetterVok/Resources/Art · Stand 7.12.2026', 18, MUTED, 700, 'start'))
    y += 110
    part, y = characters(y)
    body.append(part)
    for key, _ in ANIMALS:
        used.update(f'{key}-{m}' for m in MOODS)
        used.update(f for f in files if f.startswith(key + '-turn-') or f.startswith(key + '-pose-'))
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
    part, y, acss = animations(y)
    body.append(part)
    H = int(y + PAD)
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 {W} {H}" width="{W}" height="{H}" '
           f'font-family="{FONT}"><style>{acss}</style><rect width="{W}" height="{H}" fill="#FFFFFF"/>' + ''.join(body) + '</svg>')
    open(out_path, 'w').write(svg)
    print('ok', out_path, f'{W}×{H}', f'{len(svg) / 1e6:.1f} MB', 'Dateien', total, 'Rest', rest)


if __name__ == '__main__':
    main()
