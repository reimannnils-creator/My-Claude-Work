"""Clawd -> Jelly (gruene Qualle).

Arbeitet auf dem echten Kunstpixel-Raster jeder Datei (Versatz wird pro Datei
erkannt) und baut Clawd regelbasiert zur Qualle um, Frame fuer Frame:

  1. Kuppel:    die oberen Ecken des Kopfes werden abgerundet.
  2. Tentakel:  der Unterkoerper wird zwischen den Beinen ausgeschnitten,
                die Beine werden so zu langen Tentakeln.
  3. Rand:      die Unterseite des Schirms bekommt einen dunkleren Saum.
  4. Glanz:     ein heller Glanzpunkt oben links auf der Kuppel.
  5. Farbe:     Koerper gruen, Schattierung dunkelgruen, Augen bleiben.

Bewegung, Timing, Requisiten und Hintergrund bleiben exakt erhalten.
"""
import numpy as np
from PIL import Image, ImageSequence

BODY = np.array([217, 119, 87])

# Jelly-Palette
G_MAIN = np.array([150, 206, 64])      # Koerper (gelbgruen)
G_DARK = np.array([92, 148, 34])       # Schattierung / Schirmsaum
G_LIGHT = np.array([232, 248, 176])    # Glanzpunkt

T, B, K, S, P = 0, 1, 2, 3, 4          # Zellklassen


def body_dist(rgb):
    return np.abs(rgb.astype(np.int32) - BODY).sum(axis=-1)


def is_bodyish(rgb):
    """Orange Toene des Koerpers inkl. Antialiasing-Abstufungen."""
    r, g, b = (rgb[..., i].astype(np.int32) for i in range(3))
    # Verhaeltnisse wie beim Koerper (217:119:87), Helligkeit frei
    return (r > 40) & (np.abs(g * 217 - r * 119) < r * 217 * 0.12) & (np.abs(b * 217 - r * 87) < r * 217 * 0.12)


def detect_grid(frames, W, H):
    """Zellgroesse und Versatz aus den Koerperkanten bestimmen."""
    if (W, H) == (256, 224):
        return 16.0, 16.0, 0.0, 0.0
    sx, sy = W * 50 / 2750, H * 50 / 1850
    xs, ys = [], []
    for arr in frames[:8]:
        m = (arr[..., 3] > 0) & (body_dist(arr[..., :3]) < 40)
        if not m.any():
            continue
        dx = np.nonzero(m[:, 1:] != m[:, :-1])[1] + 1
        dy = np.nonzero(m[1:, :] != m[:-1, :])[0] + 1
        xs.extend(dx.tolist())
        ys.extend(dy.tolist())
        if len(xs) > 2000:
            break

    def best(vals, s):
        if not vals:
            return 0.0
        r = np.mod(np.array(vals, dtype=np.float64), s)
        cands = np.linspace(0, s, int(s * 4), endpoint=False)
        score = [np.sum(np.minimum(np.abs(r - c), s - np.abs(r - c)) < 1.6) for c in cands]
        c0 = float(cands[int(np.argmax(score))])
        # verfeinern: zirkulaerer Mittelwert der Reste nahe c0
        d = (r - c0 + s / 2) % s - s / 2
        d = d[np.abs(d) < 3]
        return float((c0 + d.mean()) % s) if len(d) else c0

    return sx, sy, best(xs, sx), best(ys, sy)


class Grid:
    def __init__(self, W, H, sx, sy, ox, oy):
        self.W, self.H, self.sx, self.sy, self.ox, self.oy = W, H, sx, sy, ox, oy
        # Index +1, damit Teilzellen am linken/oberen Rand Platz haben
        self.ix = (np.floor((np.arange(W) - ox) / sx).astype(int) + 1)
        self.iy = (np.floor((np.arange(H) - oy) / sy).astype(int) + 1)
        self.nx = int(self.ix.max()) + 1
        self.ny = int(self.iy.max()) + 1
        cx = ((np.arange(self.nx) - 1 + 0.5) * sx + ox).round().astype(int)
        cy = ((np.arange(self.ny) - 1 + 0.5) * sy + oy).round().astype(int)
        self.cx = np.clip(cx, 0, W - 1)
        self.cy = np.clip(cy, 0, H - 1)


def classify(arr, g, shade_rgb, bg_rgb=None):
    smp = arr[g.cy][:, g.cx]                      # ny x nx x 4
    rgb, a = smp[..., :3].astype(np.int32), smp[..., 3]
    cls = np.full(a.shape, P, dtype=np.int8)
    cls[a == 0] = T
    if bg_rgb is not None:
        cls[np.abs(rgb - np.array(bg_rgb)).sum(-1) < 6] = T
    eye = (rgb.sum(-1) < 12) | (np.abs(rgb - np.array([42, 31, 27])).sum(-1) < 12)
    cls[(a > 0) & eye] = K
    if shade_rgb is not None:
        cls[(a > 0) & (np.abs(rgb - shade_rgb).sum(-1) < 24)] = S
    cls[(a > 0) & (body_dist(rgb) < 36)] = B
    return cls


def runs(row_mask):
    """Liste (start, end_inclusive) zusammenhaengender True-Bereiche."""
    out, start = [], None
    for i, v in enumerate(row_mask):
        if v and start is None:
            start = i
        elif not v and start is not None:
            out.append((start, i - 1))
            start = None
    if start is not None:
        out.append((start, len(row_mask) - 1))
    return out


def plan(cls, unit):
    """Zell-Plan: carve (-> transparent), rim (dunkel), shine (hell)."""
    ny, nx = cls.shape
    body = (cls == B) | (cls == S)
    char = body | (cls == K)
    carve = np.zeros_like(body)
    rim = np.zeros_like(body)
    shine = np.zeros_like(body)
    min_run = 4 * unit

    # 1. Kuppel: obere Ecken des Kopfes einzeln abrunden
    def free(rr, cc):
        return rr < 0 or cc < 0 or cc >= nx or cls[rr, cc] == T

    for r in range(ny - unit + 1):
        for a, b in runs(char[r]):
            if b - a + 1 < min_run:
                continue
            for side in ('L', 'R'):
                if side == 'L':
                    cols, edge, inner = range(a, a + unit), a, range(a + unit, a + 2 * unit)
                    if a <= 1:
                        continue  # Bildrand, Figur angeschnitten
                else:
                    cols, edge, inner = range(b - unit + 1, b + 1), b, range(b - 2 * unit + 1, b - unit + 1)
                    if b >= nx - 2:
                        continue
                # Kopfoberkante: ueber der Ecke ein langer freier Streifen nach
                # innen (Schirm-/Armecken haben direkt daneben den Kopf darueber)
                step = 1 if side == 'L' else -1
                span, c = 0, edge
                while a <= c <= b and free(r - 1, c):
                    span += 1
                    c += step
                if span < min(3 * unit, b - a + 1):
                    continue
                # gleiche Kante in den naechsten unit Reihen, keine Arme seitlich
                ok = True
                for rr in range(r, r + unit):
                    if not all(body[rr, c] for c in cols):
                        ok = False
                    out = edge - 1 if side == 'L' else edge + 1
                    if not free(rr, out):
                        ok = False
                if not ok:
                    continue
                for rr in range(r, r + unit):
                    for c in cols:
                        carve[rr, c] = True
                    # 4. Glanzpunkt neben der linken Kuppelkante
                    if side == 'L':
                        for c in inner:
                            if body[rr, c]:
                                shine[rr, c] = True

    # 2. Tentakel: Luecken zwischen den Beinen nach oben verlaengern
    depth = 2 * unit if unit > 1 else 1
    for r in range(1, ny):
        for c in range(nx):
            if cls[r, c] != T or not body[r - 1, c]:
                continue
            left = any(body[r, c - d] for d in range(1, 2 * unit + 1) if c - d >= 0)
            right = any(body[r, c + d] for d in range(1, 2 * unit + 1) if c + d < nx)
            if not (left and right):
                continue
            # Breite der Reihe unter dem Schnitt (Referenz fuer "Schirm")
            ref = [x for x in runs(char[r - 1]) if x[0] <= c <= x[1]]
            ref_a, ref_b = ref[0] if ref else (c, c)
            k = r - 1
            while k >= 0 and r - k <= depth and body[k, c] and cls[k, c] != K:
                cur = [x for x in runs(char[k]) if x[0] <= c <= x[1]]
                # Schirmreihe = auf BEIDEN Seiten breiter (seitliche Arme mit
                # Requisiten zaehlen nicht)
                if cur and cur[0][0] < ref_a and cur[0][1] > ref_b:
                    break
                carve[k, c] = True
                k -= 1

    # 3. Schirmsaum: Koerperzellen direkt ueber Luecke/Schnitt in breiten Reihen
    after = body & ~carve
    for r in range(ny - 1):
        for a, b in runs(after[r] | (cls[r] == K)):
            if b - a + 1 < min_run:
                continue
            for c in range(a, b + 1):
                if after[r, c] and (carve[r + 1, c] or cls[r + 1, c] == T):
                    rim[r, c] = True

    shine &= after
    rim &= after & ~shine
    return carve, rim, shine


def convert_frame(arr, g, unit, shade_rgb, bg_rgb):
    cls = classify(arr, g, shade_rgb, bg_rgb)
    carve, rim, shine = plan(cls, unit)
    # Zell-Plan auf Pixel ausdehnen
    if not hasattr(g, 'CX'):
        g.CX, g.CY = np.meshgrid(g.ix, g.iy)
    CX, CY = g.CX, g.CY
    c_carve = carve[CY, CX]
    c_rim = rim[CY, CX]
    c_shine = shine[CY, CX]
    c_cls = cls[CY, CX]

    rgb = arr[..., :3].astype(np.int32)
    a = arr[..., 3]
    opaque = a > 0
    bodyish = opaque & is_bodyish(rgb)
    # nur Pixel in Charakter-Zellen oder direkt an deren Rand umfaerben
    char_cells = (c_cls == B) | (c_cls == S) | (c_cls == K)
    near = char_cells.copy()
    near[1:] |= char_cells[:-1]
    near[:-1] |= char_cells[1:]
    near[:, 1:] |= char_cells[:, :-1]
    near[:, :-1] |= char_cells[:, 1:]
    target = bodyish & near
    if shade_rgb is not None:
        target |= opaque & (np.abs(rgb - shade_rgb).sum(-1) < 24) & near

    out = arr.copy()
    # Helligkeit relativ zum Koerperton erhalten (Antialiasing bleibt weich)
    lum = (rgb[..., 0] / 217.0).clip(0, 1.25)
    is_shade = np.zeros_like(target)
    if shade_rgb is not None:
        is_shade = target & (np.abs(rgb - shade_rgb).sum(-1) < 24)
    base = np.where(c_shine[..., None], G_LIGHT, np.where((c_rim | is_shade)[..., None], G_DARK, G_MAIN))
    lum_eff = np.where(is_shade, 1.0, lum)
    new = (base * lum_eff[..., None]).clip(0, 255).astype(np.uint8)
    out[..., :3] = np.where(target[..., None], new, out[..., :3])

    # ausschneiden: Koerperpixel in carve-Zellen werden Hintergrund
    cut = c_carve & (target | (opaque & (body_dist(rgb) < 60)))
    if bg_rgb is None:
        out[..., 3] = np.where(cut, 0, out[..., 3])
    else:
        out[..., :3] = np.where(cut[..., None], np.array(bg_rgb, dtype=np.uint8), out[..., :3])
    return out


def load_frames(path):
    im = Image.open(path)
    frames, durs = [], []
    for fr in ImageSequence.Iterator(im):
        frames.append(np.array(fr.convert('RGBA')))
        durs.append(fr.info.get('duration', im.info.get('duration', 90)))
    return im, frames, durs
