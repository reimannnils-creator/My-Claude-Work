"""Grammatik: welche Tokens duerfen als naechstes kommen? Damit ist jedes erzeugte SVG gueltig."""
import numpy as np
from .svg import *
_n = np.zeros(TXT0, bool); _n[N0:N0 + NMAX - NMIN + 1] = True
_pos = np.zeros(TXT0, bool); _pos[num(1):num(NMAX) + 1] = True
_null = _pos.copy(); _null[num(0)] = True
_xy = np.zeros(TXT0, bool); _xy[num(NMIN):num(NMAX) + 1] = True
_col = np.zeros(TXT0, bool); _col[CUR:PAL0 + len(PAL)] = True
_dir = np.zeros(TXT0, bool); _dir[DIR0:DIR0 + 9] = True
_op = np.zeros(TXT0, bool); _op[OP0:DIR0] = True
SLOT_ENDE = 16
def _m(*k): a = np.zeros(TXT0, bool); a[list(k)] = True; return a
_paint, _form = _m(FILL, GRAD, STROKE, STROKEB), _m(CIRCLE, ELLIPSE, RECT, M)
class Zustand:
    """Laeuft Token fuer Token mit; .maske() erlaubte Tokens, .slot Art des naechsten Tokens."""
    __slots__ = ('q', 'nach', 'pfad', 'farbe', 'formen', 'opt', 'segs')
    def __init__(s): s.q = []; s.nach = 'start'; s.pfad = False; s.farbe = 0; s.formen = 0; s.opt = False; s.segs = 0
    @property
    def slot(s): return s.q[0] if s.q else S_CMD
    def maske(s):
        if s.q:
            k = s.q[0]
            m = _col if k == S_COL else _dir if k == S_OP else _pos if k in (S_W, S_R, S_RY) else _null if k == S_RC else _xy
            return m | _op if s.opt else m
        if s.nach == 'start': return _paint
        if s.nach == 'farbe':  # nach Fuellung: Kontur dazu, Deckkraft oder Form
            m = _form.copy()
            if s.farbe == 1: m |= _m(STROKE, STROKEB)
            return m | _op if s.opt else m
        if s.nach == 'loch': return _form
        if s.pfad:
            m = _m(L, C)
            if s.segs: m |= _m(Z, M, HOLE, CIRCLE, ELLIPSE, RECT, EOS) | _paint
            return m
        return _form | _paint | _m(HOLE, EOS)
    def schritt(s, t):
        t = int(t)
        if OP0 <= t < DIR0 and s.opt: s.opt = False; return
        if s.q:
            k = s.q.pop(0); s.opt = False
            if k == S_COL and (not s.q or s.q[0] == S_W): s.opt = True      # nach der Farbe darf Deckkraft kommen
            if k == S_OP and not s.q: s.opt = True
            return
        s.opt = False
        if t in (FILL, GRAD): s.nach, s.farbe, s.pfad = 'farbe', 1, False
        elif t in (STROKE, STROKEB): s.nach, s.farbe, s.pfad = 'farbe', 2, False
        elif t == HOLE: s.nach, s.pfad = 'loch', False
        elif t in (CIRCLE, ELLIPSE, RECT): s.nach, s.pfad = 'form', False; s.formen += 1
        elif t == M: s.nach, s.pfad, s.segs = 'form', True, 0; s.formen += 1
        elif t in (L, C): s.segs += 1
        elif t == Z: s.pfad = False
        s.q = list(ARGS.get(t, []))
def folge_slots(t):
    """Slot des jeweils NAECHSTEN Tokens, fuer das Training (schnell, ohne Masken)."""
    o = np.empty(len(t), np.int64); q = 0; a = ()
    for i, k in enumerate(t.tolist()):
        if q < len(a) and not (28 <= k < 37): q += 1
        elif 28 <= k < 37 : pass
        else: a = _A[k] if k < 32 else (); q = 0
        o[i] = a[q] if q < len(a) else S_CMD
    return o
_A = [tuple(ARGS.get(k, ())) for k in range(64)]
