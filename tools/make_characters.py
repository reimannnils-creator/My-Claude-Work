#!/usr/bin/env python3
"""Zeichnet die beiden zusätzlichen Figuren als eigene SVG-Entwürfe (flach, ohne dunkle Umrisse, Wald-Palette):
  baer  = Bär mit Zeitung   (Die „Waldpost“: Tagesbericht, Lesetexte)
  fuchs = Fuchs mit Brille  (Prof. Fuchs: Erklärungen, Hinweise, Prüfung)
Stimmungen: idle, happy, think, sad, blink.  Aufruf: python3 -I tools/make_characters.py BetterVok/Resources/Art"""
import sys, os, json
out = sys.argv[1] if len(sys.argv) > 1 else 'BetterVok/Resources/Art'; os.makedirs(out, exist_ok=True)

def lg(i, stops, x1=0, y1=0, x2=0, y2=1):
    s = ''.join(f'<stop offset="{k/(len(stops)-1):.2f}" stop-color="{c}"/>' for k, c in enumerate(stops))
    return f'<linearGradient id="{i}" x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}">{s}</linearGradient>'

# ---------------------------------------------------------------- Gesichter (gemeinsame Bausteine)
def eyes(cx_l, cx_r, cy, mood, rx=11, ry=13, pr=6.5, look=(4, 2), sclera='#ffffff', pupil='#34200f', closed='#34200f'):
    if mood in ('happy',):      # fröhliche Bögen
        return ''.join(f'<path class="ey-happy" d="M{x-rx} {cy+3}Q{x} {cy-13} {x+rx} {cy+3}" fill="none" stroke="{closed}" stroke-width="4.4" stroke-linecap="round"/>' for x in (cx_l, cx_r))
    if mood == 'blink':         # geschlossen
        return ''.join(f'<path class="ey-closed" d="M{x-rx} {cy}Q{x} {cy+8} {x+rx} {cy}" fill="none" stroke="{closed}" stroke-width="4" stroke-linecap="round"/>' for x in (cx_l, cx_r))
    dx, dy = look
    if mood == 'think': dx, dy = 5, -4
    if mood == 'sad': dx, dy = 3, 4
    g = '<g class="ey-open">'
    for x in (cx_l, cx_r):
        g += f'<ellipse cx="{x}" cy="{cy}" rx="{rx}" ry="{ry}" fill="{sclera}"/><circle cx="{x+dx}" cy="{cy+dy}" r="{pr}" fill="{pupil}"/><circle cx="{x+dx+2.2}" cy="{cy+dy-2.4}" r="2.1" fill="#fff"/>'
    return g + '</g>'

def brows(cx_l, cx_r, cy, mood, col):
    if mood == 'think':
        return (f'<path class="brow" d="M{cx_l-11} {cy-1}Q{cx_l} {cy-6} {cx_l+11} {cy-1}" fill="none" stroke="{col}" stroke-width="4" stroke-linecap="round"/>'
                f'<path class="brow" d="M{cx_r-11} {cy-8}Q{cx_r} {cy-15} {cx_r+11} {cy-9}" fill="none" stroke="{col}" stroke-width="4" stroke-linecap="round"/>')
    if mood == 'sad':
        return (f'<path class="brow-sad" d="M{cx_l-11} {cy+2}L{cx_l+10} {cy-6}" stroke="{col}" stroke-width="4" stroke-linecap="round"/>'
                f'<path class="brow-sad" d="M{cx_r+11} {cy+2}L{cx_r-10} {cy-6}" stroke="{col}" stroke-width="4" stroke-linecap="round"/>')
    return ''

def blush(x1, x2, y, col='#f58f7e', o='.55'):
    return f'<g class="blush" opacity="{o}"><ellipse cx="{x1}" cy="{y}" rx="9" ry="5.5" fill="{col}"/><ellipse cx="{x2}" cy="{y}" rx="9" ry="5.5" fill="{col}"/></g>'

def mouth(cx, cy, mood, col='#3a2012'):
    if mood == 'happy':
        return (f'<path class="mo-open" d="M{cx-12} {cy}Q{cx} {cy+20} {cx+12} {cy}Z" fill="{col}"/>'
                f'<path d="M{cx-6} {cy+8}Q{cx} {cy+17} {cx+6} {cy+8}Q{cx} {cy+5} {cx-6} {cy+8}Z" fill="#f2756b"/>')
    if mood == 'sad':
        return f'<path class="mo-sad" d="M{cx-9} {cy+9}Q{cx} {cy-1} {cx+9} {cy+9}" fill="none" stroke="{col}" stroke-width="3.6" stroke-linecap="round"/>'
    if mood == 'think':
        return f'<path class="mo-smile" d="M{cx-6} {cy+4}Q{cx+3} {cy+8} {cx+10} {cy+2}" fill="none" stroke="{col}" stroke-width="3.6" stroke-linecap="round"/>'
    return f'<path class="mo-smile" d="M{cx-10} {cy+1}Q{cx} {cy+11} {cx+10} {cy+1}" fill="none" stroke="{col}" stroke-width="3.6" stroke-linecap="round"/>'

# ---------------------------------------------------------------- BÄR MIT ZEITUNG
def baer(mood):
    d = ('<defs>' + lg('br-body', ['#bd8450', '#8d5a2d']) + lg('br-head', ['#c48b55', '#9a6633']) + lg('br-paw', ['#a8703b', '#82522a'])
         + lg('br-pap', ['#fffaf0', '#efe6cc'], 0, 0, 1, 1) + lg('br-pap2', ['#f7efd9', '#e6dbbd'], 1, 0, 0, 1) + '</defs>')
    s = f'<svg class="bear {mood}" viewBox="0 0 244 244" xmlns="http://www.w3.org/2000/svg">{d}'
    # Füße und Körper
    s += '<g class="bear-feet"><ellipse cx="88" cy="226" rx="25" ry="13" fill="#7c4e26"/><ellipse cx="156" cy="226" rx="25" ry="13" fill="#7c4e26"/><ellipse cx="96" cy="228" rx="9" ry="6" fill="#d7a06c"/><ellipse cx="164" cy="228" rx="9" ry="6" fill="#d7a06c"/></g>'
    s += '<g class="bear-body"><path d="M122 104C176 104 196 150 192 186C188 216 158 230 122 230C86 230 56 216 52 186C48 150 68 104 122 104Z" fill="url(#br-body)"/><ellipse cx="122" cy="184" rx="36" ry="38" fill="#e8c795" opacity=".55"/></g>'
    # Kopf: Ohren, Gesicht, Schnauze
    s += '<g class="bear-head">'
    s += '<circle cx="70" cy="44" r="21" fill="#a8703b"/><circle cx="72" cy="47" r="11" fill="#e2b182"/><circle cx="170" cy="44" r="21" fill="#a8703b"/><circle cx="168" cy="47" r="11" fill="#e2b182"/>'
    s += '<path d="M122 36C172 36 188 66 188 94C188 124 160 144 122 144C84 144 56 124 56 94C56 66 72 36 122 36Z" fill="url(#br-head)"/>'
    s += '<path d="M104 62C112 56 128 56 136 62" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".16"/>'
    s += '<ellipse cx="134" cy="108" rx="31" ry="23" fill="#f3d9b1"/>'
    s += '<path d="M126 92C126 86 150 86 150 92C150 99 143 104 138 104C133 104 126 99 126 92Z" fill="#3f2514"/><ellipse cx="135" cy="90" rx="4.2" ry="2" fill="#fff" opacity=".55"/>'
    s += f'<path d="M138 104V110" stroke="#3f2514" stroke-width="3.4" stroke-linecap="round"/>' + mouth(138, 111, mood)
    s += eyes(98, 144, 76, mood, look=(4, 3)) + brows(98, 144, 56, mood, '#6b4222') + blush(84, 158, 100)
    s += '</g>'
    # Zeitung (aufgeschlagen, zwei Seiten, Falz in der Mitte)
    s += '<g class="bear-paper">'
    s += '<path d="M34 148L120 158V232L34 222Z" fill="url(#br-pap)"/><path d="M124 158L210 148V222L124 232Z" fill="url(#br-pap2)"/><path d="M120 158L124 158V232L120 232Z" fill="#d6c9a6"/>'
    # linke Seite: Kopfzeile, Bild, Textzeilen
    s += '<path d="M44 158L112 165V173L44 166Z" fill="#6d5a38"/>'
    s += '<path d="M44 176L78 180V204L44 200Z" fill="#c9dbbc"/><path d="M44 200L58 188L68 197L78 190V204L44 200Z" fill="#8fb584"/><circle cx="66" cy="186" r="3.2" fill="#ffd36a"/>'
    s += ''.join(f'<path d="M{84} {y}L{112} {y+3}" stroke="#b9ad90" stroke-width="3" stroke-linecap="round"/>' for y in (181, 188, 195, 202))
    s += ''.join(f'<path d="M44 {y}L{110} {y+7}" stroke="#cfc4a6" stroke-width="3" stroke-linecap="round"/>' for y in (210, 217))
    # rechte Seite
    s += '<path d="M132 165L200 158V166L132 173Z" fill="#6d5a38"/>'
    s += ''.join(f'<path d="M132 {y}L{164} {y-3}" stroke="#b9ad90" stroke-width="3" stroke-linecap="round"/>' for y in (183, 190, 197, 204))
    s += '<path d="M170 178L200 175V201L170 204Z" fill="#c9d9e9"/><path d="M170 204L182 192L190 199L200 190V201L170 204Z" fill="#8fb1d3"/>'
    s += ''.join(f'<path d="M132 {y}L{200} {y-7}" stroke="#cfc4a6" stroke-width="3" stroke-linecap="round"/>' for y in (212, 219))
    s += '</g>'
    # Pfoten, die die Zeitung halten
    s += '<g class="bear-paws"><ellipse cx="38" cy="168" rx="17" ry="20" fill="url(#br-paw)"/><ellipse cx="206" cy="168" rx="17" ry="20" fill="url(#br-paw)"/><ellipse cx="44" cy="163" rx="8" ry="7" fill="#c78d57" opacity=".7"/><ellipse cx="200" cy="163" rx="8" ry="7" fill="#c78d57" opacity=".7"/></g>'
    return s + '</svg>'

# ---------------------------------------------------------------- FUCHS MIT BRILLE
def fuchs(mood):
    d = ('<defs>' + lg('fx-body', ['#ffa44a', '#e8671b']) + lg('fx-head', ['#ffb15c', '#f27a25']) + lg('fx-tail', ['#ff9a3f', '#dd5f17'], 0, 0, 1, 1)
         + lg('fx-lens', ['#e2f5ff', '#a9dcf7']) + '</defs>')
    s = f'<svg class="fox {mood}" viewBox="0 0 244 244" xmlns="http://www.w3.org/2000/svg">{d}'
    # Schwanz (rechts hinter dem Körper), weiße Spitze
    s += '<g class="fox-tail"><path d="M166 214C196 218 232 196 238 158C240 140 232 124 218 118C222 144 206 176 160 190Z" fill="url(#fx-tail)"/><path d="M218 118C232 124 240 140 238 158C234 154 226 148 220 146C222 136 222 126 218 118Z" fill="#fff4e2"/></g>'
    s += '<g class="fox-feet"><ellipse cx="94" cy="228" rx="21" ry="11" fill="#7a3f1a"/><ellipse cx="146" cy="228" rx="21" ry="11" fill="#7a3f1a"/></g>'
    s += '<g class="fox-body"><path d="M120 116C168 116 186 158 182 192C178 220 150 230 120 230C90 230 62 220 58 192C54 158 72 116 120 116Z" fill="url(#fx-body)"/><path d="M120 134C146 134 156 166 152 196C150 216 136 224 120 224C104 224 90 216 88 196C84 166 94 134 120 134Z" fill="#fff1dc"/></g>'
    s += '<g class="fox-head">'
    # Ohren (breit, mit dunklem Innenohr und dunkler Spitze)
    s += '<path d="M54 86C52 56 56 30 64 12Q67 8 72 11C92 22 108 36 118 50Z" fill="#f2761f"/><path d="M68 72C66 54 68 40 72 28C84 34 94 42 100 52Z" fill="#7a3f1a"/><path d="M64 12Q67 8 72 11C76 13 79 15 82 17L66 28C64 22 63 16 64 12Z" fill="#5f3014"/>'
    s += '<path d="M186 86C188 56 184 30 176 12Q173 8 168 11C148 22 132 36 122 50Z" fill="#f2761f"/><path d="M172 72C174 54 172 40 168 28C156 34 146 42 140 52Z" fill="#7a3f1a"/><path d="M176 12Q173 8 168 11C164 13 161 15 158 17L174 28C176 22 177 16 176 12Z" fill="#5f3014"/>'
    # Kopfform + weiße Wangen
    s += '<path d="M120 44C164 44 186 72 188 102C190 126 164 146 120 146C76 146 50 126 52 102C54 72 76 44 120 44Z" fill="url(#fx-head)"/>'
    s += '<path d="M54 108C62 132 90 150 120 150C150 150 178 132 186 108C170 120 148 116 120 138C92 116 70 120 54 108Z" fill="#fff3e0"/>'
    s += '<path d="M112 126C112 120 132 118 142 120C150 122 154 128 150 134C146 140 130 142 120 140C114 138 112 132 112 126Z" fill="#fff8ec"/>'
    s += '<path d="M130 118C130 113 148 113 148 118C148 124 141 128 139 128C136 128 130 124 130 118Z" fill="#3b2113"/><ellipse cx="138" cy="116" rx="3.6" ry="1.8" fill="#fff" opacity=".55"/>' + mouth(139, 128, mood)
    s += blush(76, 168, 118, '#f58f7e', '.45')
    # Brille: Gläser, Rahmen (gefüllter Ring, keine Kontur), Steg, Bügel
    for cx in (96, 146):
        s += f'<circle cx="{cx}" cy="90" r="21" fill="url(#fx-lens)" opacity=".92"/>'
    s += eyes(96, 146, 90, mood, rx=12, ry=14, pr=6.8, look=(4, 1), sclera='#ffffff')
    for cx in (96, 146):
        s += f'<path d="M{cx} 66A24 24 0 1 0 {cx} 114A24 24 0 1 0 {cx} 66ZM{cx} 70.5A19.5 19.5 0 1 1 {cx} 109.5A19.5 19.5 0 1 1 {cx} 70.5Z" fill="#2f5368" fill-rule="evenodd"/>'
        s += f'<path d="M{cx-14} 80Q{cx-8} 73 {cx} 72" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".75"/>'
    s += '<path d="M118 88Q121 82 124 88" fill="none" stroke="#2f5368" stroke-width="4.2" stroke-linecap="round"/>'
    s += '<path d="M72 88L56 86" stroke="#2f5368" stroke-width="4" stroke-linecap="round"/><path d="M170 88L186 86" stroke="#2f5368" stroke-width="4" stroke-linecap="round"/>'
    s += brows(96, 146, 60, mood, '#a8470f')
    s += '</g>'
    # kleine Pfoten vor dem Bauch
    s += '<g class="fox-paws"><ellipse cx="100" cy="206" rx="14" ry="10" fill="#7a3f1a"/><ellipse cx="140" cy="206" rx="14" ry="10" fill="#7a3f1a"/></g>'
    return s + '</svg>'

idx = {}
for name, fn in (('baer', baer), ('fuchs', fuchs)):
    for m in ('idle', 'happy', 'think', 'sad', 'blink'):
        k = f'char-{name}-{m}'; open(os.path.join(out, k + '.svg'), 'w').write(fn(m)); idx[k] = '0 0 244 244'
ai = os.path.join(out, 'art_index.json'); cur = json.load(open(ai)) if os.path.exists(ai) else {}
cur.update(idx); json.dump(cur, open(ai, 'w'), indent=0); print(len(idx), 'Figuren-SVGs')
