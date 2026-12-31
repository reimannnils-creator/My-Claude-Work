# Uhr, die Pausen des Wechslers nicht mitzaehlt
import time as _t
class U:
    def __init__(s): s.l=_t.time();s.p=0.
    def time(s):
        n=_t.time();g=n-s.l;s.l=n
        if g>25:s.p+=g-2
        return n-s.p
    def __getattr__(s,k): return getattr(_t,k)
time=U()
