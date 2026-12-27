"""alphart: Text -> SVG.   python -m svgki.zeichne "roter fuchs" --n 6 --stil logo --aus ordner"""
import argparse, os, re
import numpy as np, torch
from .modell import *; from .text import Text; from . import svg as G; from .grammatik import Zustand

def lade(pfad, dev='cpu'):
    z = torch.load(pfad, map_location='cpu', weights_only=False); k = z['konfig']; K = AlphartKonfig if k['art'] == 'alphart' else VisotKonfig
    m = (Alphart if k['art'] == 'alphart' else Visot)(K(**k)); m.load_state_dict({n: v.float() for n, v in z['ema'].items()}); return m.to(dev).eval(), Text(z['text'])

WORT_STIL = [('logo', r'\blogos?\b|monogramm?\b'), ('skizze', r'skizze|sketch|gezeichnet|hand-?drawn|doodle'), ('linie', r'outline|linien|umriss|line icon'), ('clipart', r'clip ?art')]
def stil_aus_text(t): return next((s for s, r in WORT_STIL if re.search(r, t.lower())), None)

@torch.no_grad()
def zeichne(m, tx, prompts, stile, temp=0.75, top_p=0.92, cfg=2.0, maxlen=700, seed=0, dev='cpu'):
    """liefert je Prompt (Tokens, mittlere Log-Wahrscheinlichkeit)"""
    g = torch.Generator('cpu').manual_seed(seed); B = len(prompts); aus = [[] for _ in range(B)]; lp = [0.0] * B; Z = [Zustand() for _ in range(B)]; fertig = [False] * B
    def kopf(p, s, leer): return [G.BOS] + ([G.STILE[s]] if s else []) + ([G.TXT0 + 3] if leer else [G.TXT0 + i for i in tx.kodiere(p)[:60]] or [G.TXT0 + 3]) + [G.SVG]
    gruppen = [False] + ([True] if cfg != 1 else []); st = []
    for leer in gruppen:  # Prompts haben verschiedene Laengen -> einzeln vorfuellen, dann Caches mit Position je Zeile
        for p, s in zip(prompts, stile): st.append(kopf(p, s, leer))
    n = len(st); L = max(map(len, st)); mm = m.k
    # Links auffuellen; Positionen und Maske je Zeile
    pad = torch.tensor([L - len(x) for x in st], device=dev); t = torch.tensor([[0] * (L - len(x)) + x for x in st], device=dev); sl = torch.zeros_like(t); sl[:, -1] = G.S_CMD
    from .modell import rope, dreh
    c, q = rope(L + maxlen + 1, mm.dim // mm.koepfe, dev); KV = [None] * mm.schichten; T = 0
    def schritt(t, sl, T):
        x = m.e(t) + m.slot(sl); W = t.shape[1]; pos = (torch.arange(T, T + W, device=dev)[None] - pad[:, None]).clamp(min=0); cs = (c[pos][:, None], q[pos][:, None])
        ges = T + W; mask = (torch.arange(ges, device=dev)[None, None] >= pad[:, None, None]) & (torch.arange(ges, device=dev)[None, None] <= torch.arange(T, ges, device=dev)[None, :, None]); mask = mask[:, None]
        if T == 0: mask = mask | torch.eye(W, dtype=torch.bool, device=dev)[None, None]
        for i, b in enumerate(m.b):
            h = b.n1(x); a = b.a; Q = a.q(h).view(n, W, a.h, -1).transpose(1, 2); K, V = a.kv(h).view(n, W, 2, a.h, -1).permute(2, 0, 3, 1, 4); Q, K = dreh(Q, cs), dreh(K, cs)
            if KV[i] is not None: K, V = torch.cat((KV[i][0], K), 2), torch.cat((KV[i][1], V), 2)
            KV[i] = (K, V); x = x + a.o(F.scaled_dot_product_attention(Q, K, V, attn_mask=mask).transpose(1, 2).reshape(n, W, -1)); u, w = b.w1(b.n2(x)).chunk(2, -1); x = x + b.w2(F.silu(u) * w)
        return m.logits(m.n(x[:, -1]))
    z = schritt(t, sl, 0); T = L
    for i in range(maxlen):
        l = z.float()
        if cfg != 1: a, b = l[:B].log_softmax(-1), l[B:].log_softmax(-1); l = b + cfg * (a - b)
        l = l.cpu(); M = torch.from_numpy(np.stack([s.maske() if not f else np.eye(1, G.TXT0, G.EOS, dtype=bool)[0] for s, f in zip(Z, fertig)])); l = l.masked_fill(~M, -1e9)
        pr = (l / temp).softmax(-1); so, ix = pr.sort(-1, descending=True); so[so.cumsum(-1) - so > top_p] = 0; k = ix.gather(1, torch.multinomial(so / so.sum(-1, keepdim=True), 1, generator=g))[:, 0].tolist()
        ref = (z[:B].float().cpu()).log_softmax(-1)
        for j, v in enumerate(k):
            if fertig[j]: continue
            lp[j] += float(ref[j, v])
            if v == G.EOS: fertig[j] = True
            else: aus[j].append(v); Z[j].schritt(v)
        if all(fertig): break
        t = torch.tensor(k * len(gruppen), device=dev)[:, None]; sl = torch.tensor([s.slot for s in Z] * len(gruppen), device=dev)[:, None]; z = schritt(t, sl, T); T += 1
    return [(np.array(a), l / (len(a) + 1), f) for a, l, f in zip(aus, lp, fertig)]

def main():
    p = argparse.ArgumentParser(); A = p.add_argument; A('prompt'); A('--modell', default='modelle/alphart.pt'); A('--n', type=int, default=4); A('--stil', choices=list(G.STILE)); A('--aus', default='.'); A('--temp', type=float, default=.75); A('--cfg', type=float, default=2.0); A('--seed', type=int, default=0)
    a = p.parse_args(); dev = 'cuda' if torch.cuda.is_available() else 'cpu'; m, tx = lade(a.modell, dev); os.makedirs(a.aus, exist_ok=True); s = a.stil or stil_aus_text(a.prompt)
    r = sorted(zeichne(m, tx, [a.prompt] * a.n, [s] * a.n, a.temp, cfg=a.cfg, seed=a.seed, dev=dev), key=lambda x: (not x[2], -x[1]))
    for i, (t, l, f) in enumerate(r):
        n = os.path.join(a.aus, re.sub(r'\W+', '-', a.prompt)[:40].strip('-') + f'-{i + 1}.svg'); open(n, 'w').write(G.to_svg(t)); print(f'{n}  ({len(t)} Tokens, Sicherheit {np.exp(l):.2f})')
if __name__ == '__main__': main()
