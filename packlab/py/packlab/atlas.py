"""One big picture out of many block textures, with the reduced sizes the game computes for distant blocks."""
import numpy as np

LEVELS = 4


def reduce(px, cutout):
    """Half size, averaged in linear light; transparent texels do not darken the edge of leaves."""
    a = px.astype(np.float32) / 255
    h, w = a.shape[0] // 2 * 2, a.shape[1] // 2 * 2
    if h < 2 or w < 2:
        return px[:max(1, px.shape[0] // 2), :max(1, px.shape[1] // 2)]
    a = a[:h, :w].reshape(h // 2, 2, w // 2, 2, 4)
    rgb, al = a[..., :3] ** 2.2, a[..., 3:]
    wsum = al.sum((1, 3))
    mean = np.where(wsum > 0, (rgb * al).sum((1, 3)) / np.maximum(wsum, 1e-6), rgb.mean((1, 3)))
    return (np.dstack([mean ** (1 / 2.2), al.mean((1, 3))]) * 255 + .5).astype(np.uint8)


def chain(px, cutout):
    """All sizes of one sprite; for cutout textures the visible share stays the same."""
    out, share = [px], (px[..., 3] > 127).mean()
    for _ in range(LEVELS):
        out.append(reduce(out[-1], cutout))
    if cutout and 0 < share < 1:
        for i in range(1, len(out)):
            a = out[i][..., 3].astype(np.float32)
            k = np.sort(a.ravel())[::-1][min(a.size - 1, max(0, int(round(share * a.size)) - 1))]
            if k > 0:
                out[i] = out[i].copy()
                out[i][..., 3] = np.clip(a * (140 / k), 0, 255).astype(np.uint8)
    return out


class Atlas:
    """sprites: [(key, frames RGBA [n, h, w, 4], cutout)]"""

    def __init__(self, sprites, least=1024):
        order = sorted(range(len(sprites)), key=lambda i: (-sprites[i][1].shape[1], -sprites[i][1].shape[2]))
        size, place = least, None
        while place is None:
            place = self._shelves(sprites, order, size)
            size *= 1 if place is not None else 2
        self.size, self.place, self.keys, self.moving = size, place, {}, {}
        self.levels = [np.zeros((size >> l, size >> l, 4), np.uint8) for l in range(LEVELS + 1)]
        for i, (key, fr, cut) in enumerate(sprites):
            self.keys[key] = i
            self.put(place[i], chain(fr[0], cut))
            if len(fr) > 1:
                self.moving[key] = (place[i], [chain(f, cut) for f in fr])

    @staticmethod
    def _shelves(sprites, order, size):
        x = y = row = 0
        out = [None] * len(sprites)
        for i in order:
            h, w = (-(-n // 16) * 16 for n in sprites[i][1].shape[1:3])
            if x + w > size:
                x, y, row = 0, y + row, 0
            if y + h > size or w > size:
                return None
            out[i] = (x, y)
            x, row = x + w, max(row, h)
        return out

    def put(self, at, sizes):
        for l, p in enumerate(sizes):
            x, y = at[0] >> l, at[1] >> l
            self.levels[l][y:y + p.shape[0], x:x + p.shape[1]] = p
