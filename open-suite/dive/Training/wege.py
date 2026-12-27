#!/usr/bin/env python3
"""Schreibt wege.json: Klickwege, die Dive von Anfang an kennt. Alles andere lernt es selbst.
Stellen ohne Namen (Farbfelder) stehen als Abstand zu einem Knopf mit Namen, gemessen in Pages 27 am 26.12.2026."""
import json, pathlib
def s(kind, text='', **x): return dict(kind=kind, text=text, **x)
# Farbfelder unter „Textfarbe“, Abstand zum Klick auf das Farbfeld
X, Y = [-86, -48, -10, 27, 65, 104], [45, 66, 86, 107, 129]
SCHRIFT = dict(blau=(0,1), hellblau=(0,0), dunkelblau=(0,3), türkis=(1,1), grün=(2,1), hellgrün=(2,0), dunkelgrün=(2,3), gelb=(3,1), orange=(3,3),
               rot=(4,2), rosa=(5,0), pink=(5,1), lila=(5,3), weiß=(0,4), grau=(2,4), schwarz=(4,4))
# die sechs Vorlagen rechts oben, Abstand zu ihrer Überschrift
SECHS = [(-73,-114), (0,-114), (73,-114), (-73,-46), (0,-46), (73,-46)]
TABELLE = dict(zip(['grau', 'blau', 'grün', 'rot', 'orange', 'weiß'], SECHS))
FORM = dict(zip(['schwarz', 'blau', 'grün', 'rot', 'orange', 'pink'], SECHS))
FORMEN = {'Kreis': 'Kreis', 'Quadrat': 'Quadrat', 'Dreieck': 'Gleichseitiges Dreieck', 'Fünfeck': 'Fünfeck', 'Raute': 'Raute', 'Pfeil': 'Pfeil', 'Rechteck': 'Abgerundetes Rechteck'}
def farbe(c): i, j = SCHRIFT[c]; return [s('near', 'Blocksatz', spot=[-13, -48]), s('spot', spot=[X[i], Y[j]])]
pages = {
    'lege eine Tabelle an': [s('near', 'Diagramm', spot=[-37, 0]), s('click', 'Tabelle mit Kopfzeilen')],
    'schreibe ein Gedicht': [s('page'), s('keys', 'cmd+Down'), s('compose')],
    'mache die Schrift fett': [s('grab'), s('on', 'Fett')],
    'mache die Schrift kursiv': [s('grab'), s('on', 'Kursiv')],
    'mache die Schrift unterstrichen': [s('grab'), s('on', 'unterstrichen')],
    'mache die Schrift zentriert': [s('grab'), s('on', 'zentriert')],
    'mache das Gedicht fett': [s('grab'), s('on', 'Fett')],
    'zentriere den Text': [s('grab'), s('on', 'zentriert')],
    'füge ein Textfeld ein': [s('near', 'Diagramm', spot=[38, 0])],
    'füge eine neue Seite hinzu': [s('click', 'Seite hinzufügen')],
}
for c in SCHRIFT:
    pages[f'mache die Schrift {c}'] = [s('grab'), *farbe(c)]
    pages[f'mache die Schrift fett und {c}'] = [s('grab'), s('on', 'Fett'), *farbe(c)]
    for w in ['', 'fett und ']: pages[f'mache das Gedicht {w}{c}'] = pages[f'mache die Schrift {w}{c}']
for c, d in TABELLE.items(): pages[f'mache die Tabelle {c}'] = [s('near', 'Zelle', spot=[-64, 0], unless='Tabellenstile'), s('near', 'Tabellenstile', spot=list(d))]
for f, name in FORMEN.items():
    pages[f'erstelle einen {f}'] = [s('click', 'Form'), s('click', name)]
    for c, d in FORM.items():
        malen = [s('near', 'Anordnen', spot=[-177, 0], unless='Formstile'), s('near', 'Formstile', spot=list(d))]
        pages[f'mache den {f} {c}'] = malen
        pages[f'erstelle einen {c}en {f}'] = pages[f'erstelle einen {f}'] + malen[1:]
# Pixelmator Pro 5: Form-Auswahl drei Spalten breit, Abstand zum Knopf mit dem Formnamen. Farben wie in Pages.
FX, FY = [-94, -7, 80], [113, 183, 253, 323, 393, 463]
BILD = dict(Rechteck=(0,0), Quadrat=(0,0), Kreis=(2,0), Dreieck=(0,1), Bogen=(2,1), Tropfen=(1,2), Fünfeck=(2,2), Raute=(0,3), Stern=(1,3), Herz=(2,3), Kreuz=(2,4), Pluszeichen=(0,5), Sprechblase=(1,5))
def malen(c): i, j = SCHRIFT[c]; return [s('swatch', spot=[i, j]), s('keys', 'Escape')]
pixel = {'füge ein Textfeld ein': [s('on', 'Art'), s('page', spot=[.5, .7]), s('page', 'doppelt', spot=[.5, .7])]}
for f, (i, j) in BILD.items():
    # Ist noch eine Form ausgewählt, zuerst abwählen, sonst verändert das Ziehen die alte.
    neu = [s('on', 'Form'), s('keys', 'Escape', when='Proportionen erhalten'), s('near', 'Stil hinzufügen', spot=[0, -67]), s('spot', spot=[FX[i], FY[j]]), s('keys', 'Escape')]
    ziehen = [s('pull', spot=[.5, .45, 340 if f == 'Rechteck' else 220, 220])]
    art = 'ein' if f in ('Rechteck', 'Quadrat', 'Dreieck', 'Fünfeck', 'Herz', 'Kreuz', 'Pluszeichen') else 'eine' if f in ('Raute', 'Sprechblase') else 'einen'
    pixel[f'erstelle {art} {f}'] = neu + ziehen
    for c in SCHRIFT:
        pixel[f'erstelle {art} {c}{dict(ein="es", eine="e", einen="en")[art]} {f}'] = neu + [s('near', 'Stil hinzufügen', spot=[-66, 132]), *malen(c), *ziehen] # erst die Farbe, dann die Form
        pixel[f'mache {dict(ein="das", eine="die", einen="den")[art]} {f} {c}'] = [s('on', 'Anordnen'), s('page', 'letzte'), s('on', 'Form'), s('near', 'Stil hinzufügen', spot=[-66, 132]), *malen(c)]
# Blockbench 5
block = {
    'erstelle ein neues Modell': [s('model')],
    'füge einen Würfel hinzu': [s('cube')],
}
alle = {'com.apple.Pages': pages, 'com.apple.pixelmator': pixel, 'blockbench': block}
pathlib.Path(__file__).with_name('wege.json').write_text(json.dumps(alle, ensure_ascii=False, separators=(',', ':')))
for k, v in alle.items(): print(len(v), 'Wege für', k)
