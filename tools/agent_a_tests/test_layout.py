import random
from mirror_layout import *
ok = bad = 0
def t(label, cond, extra=''):
    global ok, bad
    if cond: ok += 1
    else: bad += 1; print('FEHLER:', label, extra)

H = 0.02          # Texthöhe in Bildhöhen
ASPECT = 0.75     # Seite ist 0.75 Bildhöhen breit

def line_obs(text, x, y, h=H, slope=0.0, conf=0.95, char_w=0.011, gap_words=None):
    """Eine Zeile als Observation: Wörter mit Boxen; Lücken zwischen Wörtern = char_w (ein Leerzeichen) oder mehr (gap_words: Index -> Lücke)."""
    words = []; cx = x
    for i, w in enumerate(text.split(' ')):
        wd = len(w) * char_w
        if i > 0: cx += (gap_words or {}).get(i, char_w)
        words.append((w, Box(cx, y - h / 2 + slope * cx, cx + wd, y + h / 2 + slope * cx))); cx += wd
    b = Box(words[0][1].x0, min(w[1].y0 for w in words), words[-1][1].x1, max(w[1].y1 for w in words))
    return Obs(text, b, conf, words, slope)

def table(rows, col2=0.40, y0=0.2, pitch=0.034, slope=0.0, h=H, merge=False):
    obs = []
    for i, (a, b) in enumerate(rows):
        y = y0 + i * pitch
        if merge:   # Vision liefert beide Spalten in EINER Zeile, die Lücke steckt zwischen den Wörtern
            n_a = len(a.split(' ')); gap = col2 - 0.05 - len(a) * 0.011
            obs.append(line_obs(a + ' ' + b, 0.05, y, h, slope, gap_words={n_a: gap}))
        else:
            obs.append(line_obs(a, 0.05, y, h, slope)); obs.append(line_obs(b, col2, y, h, slope))
    return obs

vocab = [('bread', 'Brot'), ('to cook', 'kochen'), ('vegetables', 'Gemüse'), ('hungry', 'hungrig'), ('thirsty', 'durstig'), ('cheese', 'Käse'), ('butter', 'Butter'), ('a glass of water', 'ein Glas Wasser')]

# 1. Zwei Spalten, getrennte Observationen
L = analyze(table(vocab))
t('2 Spalten erkannt', L['columns'] == 2, L['columns'])
t('8 Tabellenzeilen', len(L['lines']) == 8 and all(l['kind'] == 'table' for l in L['lines']))
t('Zellen richtig', L['lines'][1]['cells'] == ['to cook', 'kochen'] and L['lines'][7]['cells'] == ['a glass of water', 'ein Glas Wasser'], L['lines'][7])

# 2. Beide Spalten in einer Observation (Lücke im Wortabstand)
L = analyze(table(vocab, merge=True))
t('merge: 2 Spalten', L['columns'] == 2 and len(L['lines']) == 8, (L['columns'], len(L['lines'])))
t('merge: Zellen', L['lines'][7]['cells'] == ['a glass of water', 'ein Glas Wasser'], L['lines'][7]['cells'])

# 3. Schiefe Seite: Zeilen steigen nach rechts (slope -0.04): Spalte 2 liegt eine halbe Zeile höher
random.seed(3)
L = analyze(table(vocab, slope=-0.04))
t('schief: 8 Zeilen, 2 Spalten', L['columns'] == 2 and len(L['lines']) == 8, (L['columns'], len(L['lines'])))
t('schief: Zellen', all(l['cells'][0] and l['cells'][1] for l in L['lines']))

# 4. Überschrift + Kopfzeile + Tabelle
obs = [line_obs('Unit 3: Food', 0.05, 0.12, h=0.032, char_w=0.017), line_obs('Englisch', 0.05, 0.17), line_obs('Deutsch', 0.40, 0.17)] + table(vocab, y0=0.22)
L = analyze(obs)
t('Kopfzeile erkannt', L['header'] == ['Englisch', 'Deutsch'], L['header'])
t('Überschrift', L['lines'][0]['kind'] == 'heading' and L['lines'][0]['cells'][0] == 'Unit 3: Food', L['lines'][0])
t('Zeilen nach Kopf', len(L['lines']) == 9, len(L['lines']))

# 5. Fehlende Übersetzung (nur linke Zelle)
obs = table(vocab[:3]) + [line_obs('hungry', 0.05, 0.2 + 3 * 0.034)] + table(vocab[4:6], y0=0.2 + 4 * 0.034)
L = analyze(obs)
t('fehlende Zelle bleibt Tabellenzeile', L['columns'] == 2 and L['lines'][3]['kind'] == 'table' and L['lines'][3]['cells'] == ['hungry', ''], L['lines'][3])

# 6. Nummerierte Liste, eine Spalte
items = ['1. bread - Brot', '2. cheese - Käse', '3. butter - Butter', '4. water - Wasser']
L = analyze([line_obs(x, 0.05, 0.2 + i * 0.034) for i, x in enumerate(items)])
t('keine Tabelle', L['columns'] == 1)
t('nummeriert', [l['kind'] for l in L['lines']] == ['numbered'] * 4 and L['lines'][2]['number'] == 3 and L['lines'][2]['cells'] == ['butter - Butter'], L['lines'])

# 7. Fließtext: keine Tabelle, Absatzlücke
text = ['The quick brown fox jumps over the lazy dog.', 'Pack my box with five dozen liquor jugs.', 'How vexingly quick daft zebras jump.']
obs = [line_obs(x, 0.05, 0.2 + i * 0.034) for i, x in enumerate(text)] + [line_obs('A new paragraph starts here and goes on.', 0.05, 0.2 + 2 * 0.034 + 0.09)]
L = analyze(obs)
t('Fließtext keine Tabelle', L['columns'] == 1 and all(l['kind'] == 'text' for l in L['lines']))
t('Absatz erkannt', L['lines'][3]['gap'] is True and not L['lines'][1]['gap'])

# 8. Überschrift per Großschreibung/Größe in Einspaltenliste
obs = [line_obs('FOOD AND DRINK', 0.05, 0.12), line_obs('bread - Brot', 0.05, 0.2), line_obs('cheese - Käse', 0.05, 0.234)]
L = analyze(obs)
t('GROSSBUCHSTABEN-Überschrift', L['lines'][0]['kind'] == 'heading' and L['lines'][1]['kind'] == 'text', [l['kind'] for l in L['lines']])

# 9. Vokabel „part - Teil“ ist keine Überschrift, „Unit 3 - Food“ schon
obs = [line_obs('part - Teil', 0.05, 0.2), line_obs('Unit 3 - Food', 0.05, 0.234), line_obs('topic - Thema', 0.05, 0.268)]
L = analyze(obs)
t('part - Teil bleibt Text', L['lines'][0]['kind'] == 'text', L['lines'][0])
t('Unit 3 - Food ist Überschrift', L['lines'][1]['kind'] == 'heading', L['lines'][1])

# 10. Wenig sichere Wörter
obs = table(vocab[:4]); obs[0].conf = 0.3
L = analyze(obs)
t('unsichere Wörter', 'bread' in L['low'], L['low'])
t('Mittel < 1', L['avg'] < 0.95)

# 11. Drei Spalten
obs = []
for i, (a, b) in enumerate(vocab[:5]):
    y = 0.2 + i * 0.034; obs += [line_obs(a, 0.05, y), line_obs(b, 0.30, y), line_obs('I like it.', 0.52, y)]
L = analyze(obs)
t('3 Spalten', L['columns'] == 3 and L['lines'][0]['cells'] == ['bread', 'Brot', 'I like it.'], (L['columns'], L['lines'][0]['cells']))

# 12. Leere Eingabe
t('leer', analyze([])['lines'] == [])
print('ok', ok, 'fehler', bad)
