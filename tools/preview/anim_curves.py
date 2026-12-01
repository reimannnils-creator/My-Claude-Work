"""anim_curves.py – dieselben Bewegungsformeln wie BetterVok/Sources/Art/Motion.swift, für die bewegten Vorschauen.
Dazu kf(): tastet eine Zeitfunktion ab und schreibt CSS-@keyframes (60 Stützstellen je Durchlauf).
"""
import math


def clamp01(x):
    return max(0.0, min(1.0, x))


def window(t, a, b):
    return clamp01((t - a) / max(1e-4, b - a))


def spring(t, response=0.5, damping=0.6):
    if t <= 0:
        return 0.0
    w0 = 2 * math.pi / max(0.01, response)
    z = max(0.01, damping)
    if z >= 1:
        return 1 - (1 + w0 * t) * math.exp(-w0 * t)
    wd = w0 * math.sqrt(1 - z * z)
    return 1 - math.exp(-z * w0 * t) * (math.cos(wd * t) + z * w0 / wd * math.sin(wd * t))


def spring_vel(t, response=0.5, damping=0.6):
    h = 1 / 240
    return (spring(t + h, response, damping) - spring(t - h, response, damping)) / (2 * h)


def squash(k):
    y = max(0.4, 1 + k)
    return 1 / math.sqrt(y), y


def noise(t, seed=0.0):
    a = math.sin(t * 2.13 + seed * 1.7)
    b = math.sin(t * 3.71 + seed * 4.3 + 1.1)
    c = math.sin(t * 7.19 + seed * 2.9 + 2.3)
    return a * 0.5 + b * 0.32 + c * 0.18


def ease_out(x):
    u = 1 - clamp01(x)
    return 1 - u * u * u


def ease_in(x):
    c = clamp01(x)
    return c * c * c


def ease_in_out(x):
    c = clamp01(x)
    return 4 * c * c * c if c < 0.5 else 1 - (-2 * c + 2) ** 3 / 2


def arc(u, h):
    c = clamp01(u)
    return 4 * h * c * (1 - c)


class Rand:
    """SeededRandom aus Motion.swift (xorshift64)."""
    def __init__(self, seed):
        self.s = seed or 0x9E3779B97F4A7C15

    def next(self):
        s = self.s
        s ^= (s << 13) & 0xFFFFFFFFFFFFFFFF
        s ^= s >> 7
        s ^= (s << 17) & 0xFFFFFFFFFFFFFFFF
        self.s = s
        return (s % 1000000) / 1000000.0

    def range(self, a, b):
        return a + (b - a) * self.next()


_uid = [0]


def uid(prefix='a'):
    _uid[0] += 1
    return f'{prefix}{_uid[0]}'


def kf(fn, period, steps=72):
    """fn(t) -> CSS-Deklarationen (str). Gibt (name, css) zurück; Anwendung: style="animation:NAME PERIODs linear infinite"."""
    name = uid('k')
    rows = []
    for i in range(steps + 1):
        t = period * i / steps
        rows.append(f'{100 * i / steps:.2f}%{{{fn(t)}}}')
    return name, f'@keyframes {name}{{{"".join(rows)}}}'


def tf(tx=0.0, ty=0.0, sx=1.0, sy=1.0, rot=0.0, skew=0.0):
    return f'transform:translate({tx:.2f}px,{ty:.2f}px) rotate({rot:.2f}deg) skewX({skew:.2f}deg) scale({max(sx, 0.0005):.4f},{max(sy, 0.0005):.4f})'
