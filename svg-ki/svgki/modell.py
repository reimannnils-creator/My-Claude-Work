"""Zwei Transformer, komplett selbst gebaut und von Zufallsgewichten trainiert.
alphart: Text -> SVG-Tokens (nur Decoder).   visot: Bild -> Beschreibung (Bild-Encoder + Text-Decoder)."""
import math, torch, torch.nn as nn, torch.nn.functional as F
from dataclasses import dataclass, asdict
from . import svg as G

@dataclass
class AlphartKonfig:
    text: int = 4096; dim: int = 512; schichten: int = 12; koepfe: int = 8; ff: int = 1344; aus: float = 0.0; art: str = "alphart"
    @property
    def vokab(s): return G.TXT0 + s.text
@dataclass
class VisotKonfig:
    text: int = 4096; dim: int = 448; enc: int = 9; dec: int = 5; koepfe: int = 7; ff: int = 1216; px: int = 128; aus: float = 0.0; art: str = "visot"

class RMS(nn.Module):
    def __init__(s, d): super().__init__(); s.g = nn.Parameter(torch.ones(d))
    def forward(s, x): return (s.g * x.float() * torch.rsqrt(x.float().pow(2).mean(-1, keepdim=True) + 1e-6)).type_as(x)

def rope(n, d, dev, basis=10000.0):
    f = basis ** (-torch.arange(0, d, 2, device=dev).float() / d); a = torch.outer(torch.arange(n, device=dev).float(), f); return a.cos(), a.sin()
def dreh(x, cs):
    c, s = cs; a, b = x.float().unflatten(-1, (-1, 2)).unbind(-1); return torch.stack((a * c - b * s, a * s + b * c), -1).flatten(-2).type_as(x)

class Aufm(nn.Module):
    def __init__(s, d, h, quer=False):
        super().__init__(); s.h = h; s.quer = quer; s.q = nn.Linear(d, d, bias=False); s.kv = nn.Linear(d, 2 * d, bias=False); s.o = nn.Linear(d, d, bias=False)
    def forward(s, x, cs=None, kausal=False, y=None, cache=None):
        B, T, D = x.shape; q = s.q(x).view(B, T, s.h, -1).transpose(1, 2)
        if s.quer and cache is not None and 'k' in cache: k, v = cache['k'], cache['v']
        else:
            z = x if y is None else y; k, v = s.kv(z).view(B, z.shape[1], 2, s.h, -1).permute(2, 0, 3, 1, 4)
            if s.quer and cache is not None: cache['k'], cache['v'] = k, v
        if cs is not None: q, k = dreh(q, cs), dreh(k, cs)
        if not s.quer and cache is not None:
            if 'k' in cache: k, v = torch.cat((cache['k'], k), 2), torch.cat((cache['v'], v), 2)
            cache['k'], cache['v'] = k, v
        a = F.scaled_dot_product_attention(q, k, v, is_causal=kausal and T > 1)
        return s.o(a.transpose(1, 2).reshape(B, T, D))

class Block(nn.Module):
    def __init__(s, d, h, ff, aus, quer=False):
        super().__init__(); s.n1 = RMS(d); s.a = Aufm(d, h); s.n2 = RMS(d); s.w1 = nn.Linear(d, 2 * ff, bias=False); s.w2 = nn.Linear(ff, d, bias=False); s.aus = aus
        if quer: s.n3 = RMS(d); s.c = Aufm(d, h, True)
    def forward(s, x, cs, kausal, y=None, cache=None):
        dr = lambda z: F.dropout(z, s.aus, s.training) if s.aus else z
        x = x + dr(s.a(s.n1(x), cs, kausal, cache=None if cache is None else cache.setdefault('a', {})))
        if y is not None or hasattr(s, 'c'): x = x + dr(s.c(s.n3(x), y=y, cache=None if cache is None else cache.setdefault('c', {})))
        g, u = s.w1(s.n2(x)).chunk(2, -1); return x + dr(s.w2(F.silu(g) * u))

def init(m, n):
    for k, p in m.named_parameters():
        if p.dim() >= 2: nn.init.normal_(p, std=0.02 / math.sqrt(2 * n) if k.endswith(('o.weight', 'w2.weight')) else 0.02)

class Alphart(nn.Module):
    """Eingabe je Schritt: Token + naechster Slot (die Grammatik weiss immer, welche Art Zahl folgt)."""
    def __init__(s, k: AlphartKonfig):
        super().__init__(); s.k = k; s.e = nn.Embedding(k.vokab, k.dim); s.slot = nn.Embedding(17, k.dim)
        s.b = nn.ModuleList(Block(k.dim, k.koepfe, k.ff, k.aus) for _ in range(k.schichten)); s.n = RMS(k.dim); init(s, k.schichten)
    def forward(s, t, sl, start=0, cache=None):
        x = s.e(t) + s.slot(sl); c, q = rope(start + t.shape[1], s.k.dim // s.k.koepfe, t.device); cs = (c[start:], q[start:])
        for i, b in enumerate(s.b): x = b(x, cs, cache is None or start == 0, cache=None if cache is None else cache[i])
        return s.n(x)
    def logits(s, x): return F.linear(x, s.e.weight[:G.TXT0])  # vorhergesagt werden nur SVG-Tokens

class Visot(nn.Module):
    def __init__(s, k: VisotKonfig):
        super().__init__(); s.k = k; d = k.dim
        s.st = nn.Sequential(nn.Conv2d(3, 64, 3, 2, 1), nn.GELU(), nn.Conv2d(64, 160, 3, 2, 1), nn.GELU(), nn.Conv2d(160, d, 3, 2, 1))
        s.pos = nn.Parameter(torch.randn(1, (k.px // 8) ** 2, d) * 0.02); s.enc = nn.ModuleList(Block(d, k.koepfe, k.ff, k.aus) for _ in range(k.enc)); s.en = RMS(d)
        s.e = nn.Embedding(k.text, d); s.dec = nn.ModuleList(Block(d, k.koepfe, k.ff, k.aus, True) for _ in range(k.dec)); s.n = RMS(d); init(s, k.enc)
    def bild(s, x):
        x = s.st(x).flatten(2).transpose(1, 2) + s.pos
        for b in s.enc: x = b(x, None, False)
        return s.en(x)
    def forward(s, y, t, start=0, cache=None):
        x = s.e(t); c, q = rope(start + t.shape[1], s.k.dim // s.k.koepfe, t.device); cs = (c[start:], q[start:])
        for i, b in enumerate(s.dec): x = b(x, cs, cache is None or start == 0, y, None if cache is None else cache[i])
        return F.linear(s.n(x), s.e.weight)
