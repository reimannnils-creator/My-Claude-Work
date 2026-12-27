"""Eigener kleiner BPE-Tokenizer. Kleinschreibung; GROSSBUCHSTABEN-Folgen (Monogramme, Schriftzuege) werden einzeln buchstabiert."""
import collections, json, re
BUCH = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
TEIL = re.compile(r"[a-zäöüß]+|[0-9]|[^\sa-zäöüß0-9]")
ERLAUBT = set("abcdefghijklmnopqrstuvwxyzäöüß,-&?!+.'/:%#()\"")
GROSS = re.compile(r'(?<![A-Za-zÄÖÜäöüß0-9])(?:[A-Z][A-Z0-9]{0,11})(?![a-zäöüßA-ZÄÖÜ0-9])')

class Text:
    """Token-Reihenfolge: 0 PAD, 1 ENDE, 2 TRENNER, 3 LEER(ohne Prompt), dann 36 Buchstaben, dann BPE-Stuecke."""
    def __init__(s, stuecke): 
        s.stuecke = stuecke; s.erst = 4 + 36; s.id = {p: s.erst + i for i, p in enumerate(stuecke)}; s.n = s.erst + len(stuecke); s.merk = {}
    @classmethod
    def lade(c, pfad): return c(json.load(open(pfad)))
    def wort(s, w):
        """laengste Stuecke zuerst (greedy) – einfach und in JS identisch nachbaubar"""
        if w in s.merk: return s.merk[w]
        o, i = [], 0
        while i < len(w):
            for j in range(min(len(w), i + 16), i, -1):
                if w[i:j] in s.id: o.append(s.id[w[i:j]]); i = j; break
            else: i += 1
        if len(s.merk) < 400000: s.merk[w] = o
        return o
    def kodiere(s, t):
        o, p = [], 0
        for m in GROSS.finditer(t):
            a = m.group()
            if len(a) == 1 and a in 'AI' and not re.search(r'(letter|letters|buchstaben?|and|und|,)\s*$', t[:m.start()].lower()) and len(t) > 1: continue
            o += s._klein(t[p:m.start()]); o += [4 + BUCH.index(c) for c in a]; p = m.end()
        return o + s._klein(t[p:])
    def _klein(s, t):
        o = []
        for w in t.lower().replace('_', ' ').replace('…', ' ').split():
            for k, x in enumerate(TEIL.findall(w)): o += s.wort(('▁' if k == 0 else '') + x)
        return o
    def dekodiere(s, ids):
        o = ''; vor = False
        for i in ids:
            i = int(i)
            if i < 4: continue
            if i < s.erst: o += ('' if vor else ' ') + BUCH[i - 4]; vor = True
            else: o += s.stuecke[i - s.erst].replace('▁', ' '); vor = False
        return re.sub(r'\s+([,.])', r'\1', re.sub(r' +', ' ', o)).strip()

def lerne(texte, n):
    """BPE von null auf den Trainings-Texten; Zahlen/Satzzeichen immer einzeln."""
    c = collections.Counter()
    for t in texte:
        t = GROSS.sub(' ', t)
        for w in t.lower().split():
            for k, x in enumerate(TEIL.findall(w)):
                if set(x) <= ERLAUBT: c[('▁' if k == 0 else '') + x] += 1
    abc = sorted(set(''.join(c)) | ERLAUBT | {'▁'} | set('0123456789')); st = list(abc)
    W = [[list(w), k] for w, k in c.items() if k >= 2]; paar = collections.Counter(); wo = collections.defaultdict(set)
    for i, (w, k) in enumerate(W):
        for a, b in zip(w, w[1:]): paar[a, b] += k; wo[a, b].add(i)
    while len(st) < n and paar:
        (a, b), k = max(paar.items(), key=lambda x: (x[1], x[0]))
        if k < 2: break
        st.append(a + b)
        for i in list(wo[a, b]):
            w, k = W[i]
            for p in zip(w, w[1:]): paar[p] -= k
            q, j = [], 0
            while j < len(w):
                if j + 1 < len(w) and w[j] == a and w[j + 1] == b: q.append(a + b); j += 2
                else: q.append(w[j]); j += 1
            W[i][0] = q
            for p in zip(q, q[1:]): paar[p] += k; wo[p].add(i)
        paar.pop((a, b), None); wo.pop((a, b), None)
    return list(dict.fromkeys(st))
