"""Training von alphart (A) und visot (B). Start: torchrun --nproc_per_node=2 -m svgki.training --modell A --daten DS --aus AUS --stunden 9"""
import argparse, json, math, os, queue, random, shutil, struct, subprocess, sys, time
import numpy as np, torch, torch.distributed as dist, torch.multiprocessing as mp, torch.nn.functional as F
from .modell import *; from .text import Text; from . import svg as G; from .grammatik import folge_slots

START = {'en': 3, 'de': 1}; TRENNER, ENDE = 2, 1

def saetze(a, art, seed, extra=()):
    """liest den Beispielstrom des Rust-Mischers"""
    env = dict(os.environ, RAYON_NUM_THREADS=str(a.threads))
    p = subprocess.Popen([a.mischer, 'misch', art, a.daten, str(seed), str(a.px), *extra], stdout=subprocess.PIPE, bufsize=1 << 20, env=env)
    while True:
        h = p.stdout.read(4)
        if len(h) < 4: return
        d = p.stdout.read(struct.unpack('<I', h)[0])
        if len(d) < struct.unpack('<I', h)[0]: return   # Mischer mitten im Satz abgebrochen
        yield d

def endlos(a, art, seed):
    """Beispielstrom, der einen abgebrochenen Mischer neu startet"""
    for n in range(100):
        leer = True
        for b in saetze(a, art, seed + 7919 * n): leer = False; yield b
        if leer: break
        print('Mischer beendet, Neustart', flush=True)
    raise RuntimeError('Der Mischer liefert nichts')

def text_feld(b, o): n = b[o] | b[o + 1] << 8; return b[o + 2:o + 2 + n].decode(), o + 2 + n

def bsp_a(b, tx, rng, ohne=0.1):
    st = b[0] | b[1] << 8; p, o = text_feld(b, 2); t = np.frombuffer(b, '<u2', offset=o).astype(np.int64) if (len(b) - o) % 2 == 0 else np.frombuffer(b[o:], '<u2').astype(np.int64)
    ids = [G.BOS] + ([st] if st else []) + ([G.TXT0 + 3] if rng.random() < ohne else [G.TXT0 + i for i in tx.kodiere(p)[:60]] or [G.TXT0 + 3]) + [G.SVG]
    n = len(ids); x = np.concatenate((np.array(ids), t)); sl = np.concatenate((np.zeros(n - 1, np.int64), [G.S_CMD], folge_slots(t)))
    y = np.full(len(x), -100); y[n - 1:-1] = t; y[-1] = G.EOS
    return x, sl, y
def bsp_b(b, tx, px):
    art = b[0]; o = 1; f = []
    for _ in range(4): s, o = text_feld(b, o); f.append(s)
    im = np.frombuffer(b, np.uint8, offset=o).reshape(px, px, 3); r = []
    for l, m, d in (('en', f[0], f[1]), ('de', f[2], f[3])):
        if l == 'de' and f[2] == f[0] and art < 2: r.append(None); continue
        r.append(np.array([START[l]] + tx.kodiere(m)[:14] + [TRENNER] + tx.kodiere(d)[:110] + [ENDE]))
    return im, r[0], r[1], art, f

RASTER = 64   # Laengen in Stufen: wenige feste Formen, gut fuer torch.compile
def fuell(v, wert, L=0, zeilen=0): L = L or max(len(x) for x in v); o = np.full((max(zeilen, len(v)), L), wert, np.int64); [o.__setitem__((i, slice(0, len(x))), x) for i, x in enumerate(v)]; return torch.from_numpy(o)
def stapel_b(p):
    im = torch.from_numpy(np.stack([x[0] for x in p])).permute(0, 3, 1, 2).contiguous(); idx, tx = [], []
    for i, x in enumerate(p):
        for s in (x[1], x[2]):
            if s is not None: idx.append(i); tx.append(s)
    n = 2 * len(p)   # immer gleich viele Textzeilen (fehlende ohne Ziel), feste Laenge
    idx += [0] * (n - len(idx)); return im, torch.tensor(idx), fuell([s[:-1] for s in tx], 0, 128, n), fuell([s[1:] for s in tx], -100, 128, n)
def gib(q, x):
    """in die Warteschlange; stirbt das Training (z. B. Speicher voll), beendet sich der Lader selbst"""
    while True:
        try: return q.put(x, timeout=60)
        except queue.Full:
            if not mp.parent_process().is_alive(): os._exit(0)
def lader(a, art, seed, q):
    torch.set_num_threads(1); tx = Text.lade(a.daten + '/text.json'); rng = random.Random(seed); it = endlos(a, art, seed); eimer = {}
    while True:
        if art == 'A':   # nach Laengenstufe sammeln: jede Stufe hat eine feste Form (Zeilen x Laenge)
            x = bsp_a(next(it), tx, rng); L = -(-len(x[0]) // RASTER) * RASTER; e = eimer.setdefault(L, []); e.append(x)
            if len(e) >= max(1, a.budget // L): gib(q, (fuell([x[0] for x in e], 0, L), fuell([x[1] for x in e], 0, L), fuell([x[2] for x in e], -100, L))); e.clear()
        else: gib(q, stapel_b([bsp_b(next(it), tx, a.px) for _ in range(a.budget)]))

MUON = ('q.weight', 'kv.weight', 'o.weight', 'w1.weight', 'w2.weight')   # Matrizen der Transformerbloecke
class Muon(torch.optim.Optimizer):
    """Muon (Keller Jordan): Schwung, dann per Newton-Schulz fast orthogonal machen. Schrittgroesse wie bei AdamW (Skalierung nach Moonshot)."""
    def __init__(s, params, lr, momentum=0.95, weight_decay=0.03, faktor=1.0): super().__init__(params, dict(lr=lr, momentum=momentum, weight_decay=weight_decay, faktor=faktor))
    @torch.no_grad()
    def step(s, closure=None):
        for g in s.param_groups:
            nach_form = {}   # gleich grosse Matrizen zusammen rechnen
            for p in g['params']:
                if p.grad is None: continue
                st = s.state[p]
                if 'm' not in st: st['m'] = torch.zeros_like(p)
                st['m'].lerp_(p.grad, 1 - g['momentum']); nach_form.setdefault(p.shape, []).append((p, p.grad.lerp(st['m'], g['momentum'])))
            for (zeilen, spalten), l in nach_form.items():
                u = orthogonal(torch.stack([x for _, x in l]).float()); schritt = g['lr'] * g['faktor'] * 0.2 * max(zeilen, spalten) ** 0.5
                for (p, _), x in zip(l, u): p.mul_(1 - g['lr'] * g['weight_decay']).sub_(x.to(p.dtype), alpha=schritt)
def orthogonal(x, n=5):
    quer = x.shape[-2] > x.shape[-1]
    if quer: x = x.mT
    x = x / (x.norm(dim=(-2, -1), keepdim=True) + 1e-7)
    if x.is_cuda: x = x.half()   # auf der T4 viel schneller, Genauigkeit reicht dafuer
    for _ in range(n): q = x @ x.mT; x = 3.4445 * x + (2.0315 * (q @ q) - 4.775 * q) @ x
    return (x.mT if quer else x).float()

def bildnorm(x): return x.float().div_(127.5).sub_(1)
def verlust(m, s, art, dev, kopf=None):
    if art == 'A':
        x, sl, y = (t.to(dev, non_blocking=True) for t in s); h = m(x, sl); w = y >= 0; z = F.linear(h[w], (kopf if kopf is not None else m.module if hasattr(m, 'module') else m).e.weight[:G.TXT0]); return F.cross_entropy(z.float(), y[w]), int(w.sum())
    im, idx, x, y = (t.to(dev, non_blocking=True) for t in s); z = m(bildnorm(im), x, idx); w = y >= 0; return F.cross_entropy(z[w].float(), y[w]), len(im)

class MitBild(torch.nn.Module):  # DDP braucht einen einzigen forward
    def __init__(s, m): super().__init__(); s.m = m
    def forward(s, im, x, idx): return s.m(s.m.bild(im)[idx], x)

def pruefdaten(a, art): return list(saetze(a, art, 7, (str(a.pruef), 'val')))

def proben(a, m, tx, dev, schr):
    """Probebilder zu festen Auftraegen (je zwei Entwuerfe, der sicherere zaehlt) nach aus/proben.jsonl"""
    from .zeichne import zeichne, stil_aus_text
    p = [z.strip() for z in open(a.proben, encoding='utf-8') if z.strip()]
    with torch.autocast(dev.type, torch.float16, enabled=dev.type == 'cuda'):
        r = zeichne(m, tx, [x for x in p for _ in range(2)], [stil_aus_text(x) for x in p for _ in range(2)], maxlen=700, seed=1, dev=dev)
    with open(a.aus + '/proben.jsonl', 'a', encoding='utf-8') as f:
        for i, q in enumerate(p):
            t, l, fertig = max(r[2 * i:2 * i + 2], key=lambda x: (x[2], x[1]))
            f.write(json.dumps({'schritt': schr, 'prompt': q, 'sicherheit': round(math.exp(l), 3), 'fertig': fertig, 'svg': G.to_svg(t)}, ensure_ascii=False) + '\n')

@torch.no_grad()
def pruefe(a, m, art, tx, dev, v=None):
    m.eval(); rng = random.Random(0); L, N = 0.0, 0
    v = v or pruefdaten(a, art); amp = torch.autocast(dev.type, torch.float16, enabled=dev.type == 'cuda')
    if art == 'A':
        p = sorted((bsp_a(b, tx, rng, 0) for b in v), key=lambda x: len(x[0])); r = {}
        for i in range(0, len(p), 32):
            c = p[i:i + 32]
            with amp: l, n = verlust(m, (fuell([x[0] for x in c], 0), fuell([x[1] for x in c], 0), fuell([x[2] for x in c], -100)), art, dev)
            L += float(l) * n; N += n
        return {'verlust': L / N}
    ok = {}; p = [bsp_b(b, tx, a.px) for b in v]; bei = []
    for i in range(0, len(p), 64):
        c = p[i:i + 64]; s = stapel_b(c)
        with amp:
            y = m.bild(bildnorm(s[0].to(dev))); idx, x, t = (z.to(dev) for z in s[1:]); z = m(y[idx], x); w = t >= 0; L += float(F.cross_entropy(z[w].float(), t[w])) * len(c); N += len(c); out = schreibe(m, y, 'en', 90)
        for q, o in zip(c, out):
            h, _, d = tx.dekodiere([k if k != TRENNER else 0 for k in o[:o.index(TRENNER)]] if TRENNER in o else o), 0, tx.dekodiere(o[o.index(TRENNER) + 1:] if TRENNER in o else [])
            soll = tx.dekodiere(tx.kodiere(q[4][0])); k = ok.setdefault(q[3], [0, 0, 0]); k[0] += 1; k[1] += h == soll; k[2] += d == tx.dekodiere(tx.kodiere(q[4][1]))
            if len(bei) < 40: bei.append((q[4][0], q[4][1], h, d))
    return {'verlust': L / N, 'treffer': {str(k): [v[0], round(v[1] / v[0], 3), round(v[2] / v[0], 3)] for k, v in sorted(ok.items())}, 'beispiele': bei}

@torch.no_grad()
def schreibe(m, y, sprache, n):
    """gierig, mit KV-Cache"""
    B = len(y); t = torch.full((B, 1), START[sprache], device=y.device); c = [{} for _ in m.dec]; aus = [[] for _ in range(B)]; fertig = [False] * B
    for i in range(n):
        z = m(y, t, i, c)[:, -1]; t = z.argmax(-1, keepdim=True)
        for j, k in enumerate(t[:, 0].tolist()):
            if k == ENDE: fertig[j] = True
            if not fertig[j]: aus[j].append(k)
        if all(fertig): break
    return aus

def main():
    p = argparse.ArgumentParser(); A = p.add_argument
    A('--modell', default='A'); A('--daten'); A('--aus'); A('--mischer'); A('--stunden', type=float, default=9); A('--budget', type=int, default=0); A('--lr', type=float, default=5e-4); A('--px', type=int, default=128)
    A('--threads', type=int, default=2); A('--pruef', type=int, default=1536); A('--klein', action='store_true'); A('--kompiliere', action='store_true'); A('--weiter'); A('--alle', type=int, default=3000); A('--schritte', type=int, default=10**9); A('--warm', type=int, default=1500); A('--opt', default='muon', choices=('muon', 'adamw')); A('--mu', type=float, default=4.0); A('--voll', type=float, default=3600, help='Sekunden zwischen vollen Staenden (weiter.pt)'); A('--ab', type=float, default=0.0, help='schon erledigter Anteil des Zeitplans, beim Fortsetzen'); A('--proben', help='Datei mit Auftraegen (einer je Zeile): bei jeder Pruefung Probebilder zeichnen, nur alphart')
    a = p.parse_args(); a.mischer = a.mischer or a.daten + '/kurve-daten'; art = a.modell; a.budget = a.budget or (36000 if art == 'A' else 160)
    rang, welt = int(os.environ.get('RANK', 0)), int(os.environ.get('WORLD_SIZE', 1)); cuda = torch.cuda.is_available(); dev = torch.device(f"cuda:{os.environ.get('LOCAL_RANK', 0)}" if cuda else 'cpu')
    if welt > 1: dist.init_process_group('nccl' if cuda else 'gloo'); cuda and torch.cuda.set_device(dev)
    os.makedirs(a.aus, exist_ok=True); tx = Text.lade(a.daten + '/text.json'); torch.manual_seed(0)
    k = (AlphartKonfig if art == 'A' else VisotKonfig)(text=tx.n)
    if a.klein: k.dim, k.ff = (192, 512) if art == 'A' else (168, 448); k.koepfe = 3
    if a.klein and art == 'A': k.schichten = 4
    if a.klein and art == 'B': k.enc, k.dec = 3, 2
    m = (Alphart if art == 'A' else Visot)(k).to(dev); schr = 0; alt_t = 0.0
    mat = [q for n, q in m.named_parameters() if a.opt == 'muon' and n.endswith(MUON)]; in_mat = set(map(id, mat))
    dec = [q for n, q in m.named_parameters() if q.dim() >= 2 and 'pos' not in n and id(q) not in in_mat]; rest = [q for n, q in m.named_parameters() if q.dim() < 2 or 'pos' in n]
    opts = [torch.optim.AdamW([{'params': dec, 'weight_decay': 0.06}, {'params': rest, 'weight_decay': 0}], lr=a.lr, betas=(0.9, 0.97), fused=cuda)] + ([Muon(mat, a.lr, faktor=a.mu)] if mat else []); sk = torch.amp.GradScaler('cuda', enabled=cuda)
    if a.weiter: z = torch.load(a.weiter, map_location=dev, weights_only=False); m.load_state_dict(z['modell']); [o.load_state_dict(d) for o, d in zip(opts, z['opts'])]; schr = z['schritt']; sk.load_state_dict(z['sk']) if cuda else None
    ema = {n: q.detach().clone() for n, q in m.named_parameters()}
    if a.weiter: ema = {n: v.to(dev) for n, v in z['ema'].items()}
    if rang == 0: print(json.dumps(asdict(k)), 'Parameter', sum(q.numel() for q in m.parameters()) / 1e6, 'Mio', flush=True)
    kern = m if art == 'A' else MitBild(m); D = torch.nn.parallel.DistributedDataParallel(kern, device_ids=[dev.index] if cuda else None) if welt > 1 else kern
    if a.kompiliere and cuda: D = torch.compile(D)
    val = pruefdaten(a, art) if rang == 0 else None   # einmal vorab: spart bei jeder Pruefung einen zweiten Mischer (Arbeitsspeicher)
    ctx = mp.get_context('spawn'); q = ctx.Queue(24); lp = [ctx.Process(target=lader, args=(a, art, 1000 * (schr + 1) + 10 * rang + i, q), daemon=True) for i in range(1)]; [x.start() for x in lp]
    t0 = time.time(); ges = a.stunden * 3600; log = open(a.aus + '/log.jsonl', 'a') if rang == 0 else None; lauf = 0.0; ntok = 0; tl = t0; start = schr; letzte = t0; letzt_l = 0.0; beste = math.inf
    def sichere(voll):
        torch.save({'konfig': asdict(k), 'ema': {n: v.half().cpu() for n, v in ema.items()}, 'schritt': schr, 'text': tx.stuecke}, a.aus + '/modell.pt')
        if voll: torch.save({'modell': m.state_dict(), 'opts': [o.state_dict() for o in opts], 'ema': ema, 'schritt': schr, 'sk': sk.state_dict()}, a.aus + '/weiter.pt')
    while True:
        s = q.get(timeout=900); f = min(1.0, a.ab + (1 - a.ab) * (time.time() - t0) / ges); f = max(f, (schr - start) / a.schritte)
        lr = a.lr * min(1, (schr - start + 1) / a.warm) * (0.02 + 0.98 * 0.5 * (1 + math.cos(math.pi * f)))
        for g in (g for o in opts for g in o.param_groups): g['lr'] = lr
        with torch.autocast(dev.type, torch.float16, enabled=cuda): l, n = verlust(D, s, art, dev, m if art == 'A' else None)
        sk.scale(l).backward(); [sk.unscale_(o) for o in opts]; norm = torch.nn.utils.clip_grad_norm_(m.parameters(), 1.0)
        if torch.isfinite(norm): [sk.step(o) for o in opts]   # sonst traegt das gemeinsame Begrenzen NaN in den anderen Optimierer, und der schreibt es in die Gewichte
        sk.update(); m.zero_grad(set_to_none=True); schr += 1
        with torch.no_grad(): d = min(0.9995, (1 + schr) / (20 + schr)); torch._foreach_lerp_(list(ema.values()), list(m.parameters()), 1 - d)
        ntok += n; stop = torch.tensor([float(f >= 1.0)], device=dev)
        if schr % 100 == 0:
            letzt_l = float(l.detach())
            if rang == 0: print(f'{schr} v {letzt_l:.4f} lr {lr:.2e} {ntok * welt / (time.time() - tl):.0f}/s {f * 100:.1f}% skala {sk.get_scale() if cuda else 1:.0f} warte {q.qsize()}', flush=True); ntok = 0; tl = time.time()
        if schr % 20 == 0 and welt > 1: dist.all_reduce(stop, op=dist.ReduceOp.MAX)
        ende = (stop.item() > 0 and (schr % 20 == 0 or welt == 1)) or schr - start >= a.schritte
        if schr % a.alle == 0 or ende:
            if rang == 0:
                merk = {n: q.detach().clone() for n, q in m.named_parameters()}; [q.data.copy_(ema[n]) for n, q in m.named_parameters()]; e = pruefe(a, m, art, tx, dev, val)
                if a.proben and art == 'A':
                    try: proben(a, m, tx, dev, schr)
                    except Exception as f: print('Probebilder fehlgeschlagen:', str(f)[:200], flush=True)   # das Training laeuft weiter
                m.train(); [q.data.copy_(merk[n]) for n, q in m.named_parameters()]
                e.update(schritt=schr, train=letzt_l, min=round((time.time() - t0) / 60, 1)); log.write(json.dumps(e, ensure_ascii=False) + '\n'); log.flush(); print('PRUEFUNG', json.dumps({k: v for k, v in e.items() if k != 'beispiele'}), flush=True)
                if math.isfinite(e['verlust']):   # nie gute Staende mit kaputten Gewichten ueberschreiben
                    voll = ende or time.time() - letzte > a.voll; sichere(voll); letzte = time.time() if voll else letzte
                    if e['verlust'] < beste: beste = e['verlust']; shutil.copy(a.aus + '/modell.pt', a.aus + '/modell_best.pt')
                else: print('WARNUNG: Pruefverlust ungueltig, nichts gespeichert', flush=True)
            if welt > 1: dist.barrier()
            tl = time.time(); ntok = 0
        if ende: break
    if rang == 0: print('FERTIG', schr, flush=True)
    [x.kill() for x in lp]; os._exit(0)   # ohne Leser beendet sich der eigene Mischer selbst
if __name__ == '__main__': main()
