"""integrate_chars_v9.py – übernimmt die Figuren v9 (3D-Modelle, chars_v9.py) in die App.

  1. Stimmungs-Dateien (16 je Figur) nach Resources/Art kopieren
  2. Sticker (aus cheer, heller Rand) und Statue (aus idle, Grautöne)
  3. Avatare avatar-0 … avatar-9 (Brustbild im Pastell-Kreis), avatar-10 = Piks-Gesicht; piks-face, il-piks
  4. Rundum-Ansichten <figur>-turn-00 … -23 und Posen <figur>-pose-*
  5. Drehpunkte nach tools/art/rig_v9.json (danach make_rig_swift.py)
Aufruf: python3 -I tools/art/integrate_chars_v9.py QUELLE ZIEL_ART RIG_ZIEL
"""
import sys, os, shutil
import xml.etree.ElementTree as ET
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from chars_v6 import sticker_svg, statue_svg
from integrate_chars_v6 import avatar, no_fx, prefix, ANIMALS

MOODS = ['idle', 'blink', 'happy', 'cheer', 'sad', 'think', 'sleep', 'zap', 'proud', 'love', 'laugh', 'wow', 'angry', 'wink', 'shy', 'wave']
POSES = ['jump', 'fly', 'run', 'peek']


def main():
    src, out, rig_out = sys.argv[1], sys.argv[2], sys.argv[3]
    n_files = 0

    def put(name, data=None):
        nonlocal n_files
        data = open(os.path.join(src, name)).read() if data is None else data
        ET.fromstring(data)                      # muss gültiges XML sein
        open(os.path.join(out, name), 'w').write(data)
        n_files += 1

    for n in ANIMALS:
        k = prefix(n)
        for m in MOODS:
            put(f'{k}-{m}.svg')
        cheer = open(os.path.join(src, f'{k}-cheer.svg')).read()
        idle = open(os.path.join(src, f'{k}-idle.svg')).read()
        put(f'{k}-sticker.svg', sticker_svg(no_fx(cheer), width=20))
        put(f'{k}-statue.svg', statue_svg(no_fx(idle)))
        for i in range(24):
            put(f'{k}-turn-{i:02d}.svg')
        for p in POSES:
            put(f'{k}-pose-{p}.svg')
    for i, n in enumerate(ANIMALS):
        put(f'avatar-{i}.svg', avatar(n, open(os.path.join(src, f'{prefix(n)}-idle.svg')).read()))
    put('piks-face.svg')
    put('il-piks.svg')
    face = open(os.path.join(src, 'piks-face.svg')).read()
    inner = face[face.index('>') + 1: face.rindex('</svg>')]
    put('avatar-10.svg',
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">'
        '<defs><clipPath id="av-me"><circle cx="50" cy="50" r="50"/></clipPath></defs>'
        '<circle cx="50" cy="50" r="50" fill="#DDF4FF"/>'
        f'<g clip-path="url(#av-me)"><g transform="translate(4 8) scale(0.3833)">{inner}</g></g></svg>')
    shutil.copy(os.path.join(src, 'rig_v9.json'), rig_out)
    print('ok', n_files, 'Dateien')


if __name__ == '__main__':
    main()
