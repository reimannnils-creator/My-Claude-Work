"""visot: SVG -> Beschreibung.   python -m svgki.beschreibe datei.svg [--sprache de] [--json]"""
import argparse, json
import numpy as np, torch
from .modell import *; from .training import START, TRENNER, ENDE, bildnorm; from .zeichne import lade; from .rastern import bild

@torch.no_grad()
def beschreibe(m, tx, bilder, sprache='en', breite=4, maxlen=110):
    """Strahlsuche; Sicherheit = Wahrscheinlichkeit des Hauptobjekts"""
    r = []
    for b in bilder:
        y = m.bild(bildnorm(torch.from_numpy(b.copy()).permute(2, 0, 1)[None].to(next(m.parameters()).device))); S = [([START[sprache]], 0.0, None)]; fertig = []
        for _ in range(maxlen):
            t = torch.tensor([s[0] for s in S], device=y.device); l = m(y.expand(len(S), -1, -1), t)[:, -1].float().log_softmax(-1); k = min(breite, l.shape[-1]); v, i = l.topk(k); N = []
            for j, s in enumerate(S):
                for a, c in zip(v[j].tolist(), i[j].tolist()): N.append((s[0] + [c], s[1] + a, s[1] + a if c == TRENNER and s[2] is None else s[2]))
            N.sort(key=lambda x: -x[1] / len(x[0]) ** 0.7); S = []
            for n in N:
                (fertig if n[0][-1] == ENDE else S).append(n)
                if len(S) >= breite: break
            if len(fertig) >= breite or not S: break
        s = max(fertig or S, key=lambda x: x[1] / len(x[0]) ** 0.7); t = s[0][1:]; t = t[:-1] if t[-1] == ENDE else t; p = t.index(TRENNER) if TRENNER in t else len(t)
        r.append({'main_object': tx.dekodiere(t[:p]), 'details': tx.dekodiere(t[p + 1:]), 'sicherheit': round(float(np.exp(s[2] if s[2] is not None else s[1])), 3)})
    return r
def main():
    p = argparse.ArgumentParser(); A = p.add_argument; A('dateien', nargs='+'); A('--modell', default='modelle/visot.pt'); A('--sprache', default='en', choices=['en', 'de']); A('--json', action='store_true'); a = p.parse_args(); m, tx = lade(a.modell)
    for f in a.dateien:
        e = beschreibe(m, tx, [bild(open(f).read(), m.k.px)], a.sprache)[0]; print(json.dumps(e, ensure_ascii=False) if a.json else f'{{main_object="{e["main_object"]}"; details="{e["details"]}"}}   # {f}, Sicherheit {e["sicherheit"]:.0%}')
if __name__ == '__main__': main()
