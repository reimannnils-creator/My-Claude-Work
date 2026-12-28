"""Lernt den Text-Tokenizer von null auf den Prompts und Beschreibungen.  tokenizer.py MISCHER DATENORDNER"""
import json, struct, subprocess, sys, os
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from svgki.text import lerne, Text; from svgki.training import text_feld
m, d = sys.argv[1:3]; tx = []
for art, n, px in (('A', 400000, 8), ('B', 200000, 8)):
    b = subprocess.run([m, 'misch', art, d, '99', str(px), str(n)], stdout=subprocess.PIPE).stdout; o = 0
    while o < len(b):
        l = struct.unpack('<I', b[o:o + 4])[0]; x = b[o + 4:o + 4 + l]; o += 4 + l
        if art == 'A': tx.append(text_feld(x, 2)[0])
        else:
            k = 1
            for _ in range(4): s, k = text_feld(x, k); tx.append(s)
st = lerne(tx, 8152); json.dump(st, open(d + '/text.json', 'w'), ensure_ascii=False); t = Text(st)
print(len(st), t.n, st[60:90], st[-12:])
for s in ('ein kleiner roter Esel auf grüner Wiese', 'MJ-Monogramm', 'a round logo with the letters M and J', 'logo for ACME', 'Feuerwehrauto, skizze'): k = t.kodiere(s); print(s, '->', len(k), t.dekodiere(k))
