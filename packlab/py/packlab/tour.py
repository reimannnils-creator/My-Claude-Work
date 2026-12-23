"""A flight through a generated world without a cut: land from the world file piece by piece, a way through the open, mobs beside it, one time from the first picture to the last."""
import base64, gzip, json, math, re
from functools import lru_cache
from pathlib import Path

import numpy as np

from . import far

_TREE = re.compile(r"_log|_wood|stem$|hyphae|leaves|mushroom_block|bamboo|cactus|vine|bee_nest|cocoa|mangrove_roots|snow_layer|fence|glass|azalea")
AIR = {"id": "minecraft:air", "states": {}, "wet": 0}


class Land:
    """Blocks of a generated world by place, with one's own changes on top.

    folders: of the world, or a far.World that is already read (several lands can share one).
    edits: [x0, y0, z0, x1, y1, z1, block, states] like the command fill; block "air" digs."""

    def __init__(self, folders, edits=()):
        self.world = folders if isinstance(folders, far.World) else far.World(*folders)
        self.low = 0 if self.world.plan.get("dimension") else -64
        self.palette, self.number = [AIR], {json.dumps(AIR, sort_keys=True): 0}
        self.edits = [self.edit(*e) for e in edits]
        self.hollow = np.zeros((0, 4), int)  # single cells dug out and whether water runs in, see dig

    def edit(self, x0, y0, z0, x1, y1, z1, block, states=None):
        return [*(min(a, b) for a, b in ((x0, x1), (y0, y1), (z0, z1))), *(max(a, b) for a, b in ((x0, x1), (y0, y1), (z0, z1))), self.index(block if ":" in block else "minecraft:" + block, states or {}, 0)]

    def index(self, id, states, wet):
        e = {"id": id, "states": states, "wet": wet}
        k = json.dumps(e, sort_keys=True)
        if k not in self.number:
            self.number[k] = len(self.palette)
            self.palette.append(e)
        return self.number[k]

    @lru_cache(6000)
    def section(self, cx, cy, cz):
        """16 x 16 x 16 numbers (x, z, y) into the palette, or None for air."""
        w = self.world
        s = w.section((cx, cz), cy) if bytes([47, cy & 255]) in w.data.get((cx, cz), {}) else None
        if s is None:
            return None
        a, wet = s[0].astype(np.int64), np.zeros((16, 16, 16), bool)
        if len(s) > 1:
            for n in np.unique(s[1]):
                if n and "water" in w.names[n]["id"]:
                    wet |= s[1] == n
        key = a * 2 + wet
        u, back = np.unique(key, return_inverse=True)
        return np.array([self.index(w.names[k >> 1]["id"], w.names[k >> 1]["states"], int(k & 1)) if k >> 1 else 0 for k in u], np.uint16)[back].reshape(16, 16, 16)

    def box(self, x0, y0, z0, x1, y1, z1):
        """Palette numbers (x, z, y) of the blocks from the first corner to before the second."""
        out = np.zeros((x1 - x0, z1 - z0, y1 - y0), np.uint16)
        for cx in range(x0 >> 4, (x1 - 1 >> 4) + 1):
            for cz in range(z0 >> 4, (z1 - 1 >> 4) + 1):
                for cy in range(y0 >> 4, (y1 - 1 >> 4) + 1):
                    s = self.section(cx, cy, cz)
                    if s is not None:
                        to, of = zip(*((slice(max(c * 16, a) - a, min(c * 16 + 16, b) - a), slice(max(c * 16, a) - c * 16, min(c * 16 + 16, b) - c * 16)) for c, a, b in ((cx, x0, x1), (cz, z0, z1), (cy, y0, y1))))
                        out[to] = s[of]
        if len(self.hollow):
            at = self.hollow[:, :3]
            here = ((at >= [x0, y0, z0]) & (at < [x1, y1, z1])).all(1)
            q = at[here] - [x0, y0, z0]
            out[q[:, 0], q[:, 2], q[:, 1]] = np.where(self.hollow[here, 3], self.index("minecraft:water", {"liquid_depth": 0}, 0), 0)
        for a, b, c, d, e, f, n in self.edits:
            if a < x1 and d >= x0 and b < y1 and e >= y0 and c < z1 and f >= z0:
                out[max(a, x0) - x0:d + 1 - x0, max(c, z0) - z0:f + 1 - z0, max(b, y0) - y0:e + 1 - y0] = n
        return out

    def kinds(self):
        """Class of every palette number as in far.kind; lava counts as solid."""
        return np.array([far.kind(e["id"]) for e in self.palette], np.uint8)

    def biome(self, x, y, z):
        b = self.world.biomes((int(x) >> 4, int(z) >> 4))
        if b is None:
            return "minecraft:plains"
        return self.world.numbers.get(int(b[int(x) & 15, int(z) & 15, min(b.shape[2] - 1, max(0, int(y) - self.low >> 4))]), "minecraft:plains")

    def near(self, x0, z0, sx, sz, y=None, roof=True):
        """The finely drawn part as a take without mobs. y: lowest and highest layer, else from below the lowest surface to above the highest leaf.

        roof: where the world goes on above the part, a layer of stone keeps the daylight out. Where a cave goes on below it, the lowest layer is closed with stone."""
        if y is None:
            v = self.box(x0, 32, z0, x0 + sx, 320, z0 + sz)
            k = self.kinds()[v]
            solid = k == far.SOLID
            top = np.where(solid.any(2), v.shape[2] - solid[:, :, ::-1].argmax(2), 0)
            y = 32 + int(max(0, np.percentile(top, .2) - 4)), 32 + int(np.flatnonzero((k != far.AIR).any((0, 1))).max()) + 3
        y0, y1 = max(self.low, y[0]), y[1]
        v = self.box(x0, y0, z0, x0 + sx, y1 + 1, z0 + sz)
        if roof and y1 < 300:
            above = self.box(x0, y1 + 1, z0, x0 + sx, min(320, y1 + 140), z0 + sz)
            v[:, :, -1][(self.kinds()[above] == far.SOLID).any(2)] = self.index("minecraft:stone", {}, 0)
        if y0 > self.low:   # a cave that goes on below the part: without a floor one would look through it into the bright sky
            v[:, :, 0][self.kinds()[v[:, :, 0]] == far.AIR] = self.index("minecraft:stone", {}, 0)
        used, back = np.unique(v, return_inverse=True)
        if used[0]:
            used, back = np.concatenate([[0], used]), back + 1
        names, cells, top = [], [], self.kinds()[v] != far.AIR
        top = v.shape[2] - top[:, :, ::-1].argmax(2) + y0
        for x in range(0, sx, 4):
            for z in range(0, sz, 4):
                b = self.biome(x0 + x + 2, max(top[x + 2, z + 2], 63) if y0 >= 0 or not self.low else top[x + 2, z + 2], z0 + z + 2)
                if b not in names:
                    names.append(b)
                cells.append(names.index(b))
        return {"format": 1, "version": "", "seed": self.world.plan["seed"], "tps": 20, "ticks": 2, "origin": [x0, y0, z0], "size": [sx, y1 + 1 - y0, sz], "center": [x0 + sx // 2, 0, z0 + sz // 2], "biomes": {"names": names, "cells": cells, "step": 4},
                "palette": [self.palette[i] for i in used], "blocks": base64.b64encode(gzip.compress(back.reshape(v.shape).astype(np.uint16).tobytes(), 1)).decode(), "cast": [], "events": [], "notes": [], "time": .1, "weather": "clear"}


def maps(world):
    """A landscape from above in cells of 4 blocks: G ground, L leaves, W water (height of the highest one, -64 for none), B biome at the surface, C biomes by layers of 16. lo: corner in blocks."""
    cs = np.array(world.chunks)
    lo = cs.min(0)
    n = (cs.max(0) - lo + 1) * 4
    G, L, W = (np.full(n, -64, np.int16) for _ in range(3))
    B, C, kinds = np.full(n, -1, np.int16), np.full((*n, 24), -1, np.int16), np.zeros(0, np.uint8)
    for c in world.chunks:
        a, b = (c[0] - lo[0]) * 4, (c[1] - lo[1]) * 4
        tops = [np.full((16, 16), -64) for _ in range(3)]
        for sy in sorted((k[1] - 256 if k[1] > 127 else k[1] for k in world.data[c] if k[0] == 47), reverse=True):
            s = world.section(c, sy)
            if s is None:
                continue
            if len(kinds) < len(world.names):
                kinds = np.array([far.kind(e["id"]) for e in world.names], np.uint8)
            for k, top in zip((far.SOLID, far.LEAF, far.WATER), tops):
                m = kinds[s[0]] == k
                if m.any():
                    np.maximum(top, np.where(m.any(2), 16 - m[:, :, ::-1].argmax(2) + sy * 16, -64), out=top)
            if (tops[0] > -64).all():
                break
        for M, top in zip((G, L, W), tops):
            M[a:a + 4, b:b + 4] = top.reshape(4, 4, 4, 4).max((1, 3))
        bio = world.biomes(c)
        if bio is not None:
            h = min(bio.shape[2], 24)
            C[a:a + 4, b:b + 4, :h] = bio[2::4, 2::4, :h]
            level = np.minimum((np.maximum(np.maximum(tops[0], tops[2]), 63)[2::4, 2::4] + 64) >> 4, h - 1)
            B[a:a + 4, b:b + 4] = np.take_along_axis(bio[2::4, 2::4], level[..., None], 2)[..., 0]
    return {"lo": lo * 16, "G": G, "L": L, "W": W, "B": B, "C": C}


def clearings(m, spacing=320, size=5, wet=()):
    """Good places for a group in every biome: open, even, dry - or deep water for the biomes in wet. m as from maps. {biome number: [[x, z, how good (0 is best), share of the biome round it]]}, one per tile of the land."""
    from scipy import ndimage as nd
    G, L, W = (m[k].astype(float) for k in "GLW")
    mean = lambda a: nd.uniform_filter(a, size)
    deep, bare = np.maximum(W - G, 0), G > -60
    rough = np.sqrt(np.maximum(0, mean(G * G) - mean(G) ** 2))
    wood = mean(np.clip(L - np.maximum(G, W), 0, 12))
    dry = wood * .8 + rough * 1.2 + np.clip(mean(deep), 0, 9)
    sea = rough * .15 + np.clip(24 - mean(np.clip(deep, 0, 24)), 0, 24) * .3
    out = {}
    for b in np.unique(m["B"]):
        if b < 0:
            continue
        share = nd.uniform_filter((m["B"] == b).astype(np.float32), 2 * size + 1)
        cost = np.where((m["B"] == b) & bare, (sea if b in wet else dry) + (1 - share) * 14, np.inf)
        n = spacing // 4
        for x in range(0, cost.shape[0], n):
            for z in range(0, cost.shape[1], n):
                part = cost[x:x + n, z:z + n]
                i, j = np.unravel_index(part.argmin(), part.shape)
                if np.isfinite(part[i, j]):
                    out.setdefault(int(b), []).append([int(m["lo"][0] + (x + i) * 4 + 2), int(m["lo"][1] + (z + j) * 4 + 2), round(float(part[i, j]), 2), round(float(share[x + i, z + j]), 2)])
    return out


def pockets(land, m, biome, near, within=110, count=6, wet=False):
    """The widest hollows in a biome under the ground round a place: [[x, y, z, distance to the walls]]. m as from maps."""
    from scipy import ndimage as nd
    lo = [int(near[0] - within) // 16 * 16, int(near[1] - within) // 16 * 16]
    n = -(-2 * within // 16) * 16
    i, j = (lo[0] - m["lo"][0]) // 4, (lo[1] - m["lo"][1]) // 4
    C = m["C"][max(0, i):i + n // 4, max(0, j):j + n // 4] == biome
    layers = np.flatnonzero(C.any((0, 1)))
    if not len(layers) or C.shape[:2] != (n // 4, n // 4):
        return []
    y0, y1 = land.low + layers[0] * 16, land.low + (layers[-1] + 1) * 16
    v = land.box(lo[0], y0, lo[1], lo[0] + n, y1, lo[1] + n)
    k = land.kinds()
    open_ = ((k == far.AIR) | (k == far.PLANT) | ((k == far.WATER) & wet))[v]
    d = nd.distance_transform_edt(np.pad(open_, 1))[1:-1, 1:-1, 1:-1]
    d *= np.repeat(np.repeat(np.repeat(C[:, :, layers[0]:layers[-1] + 1], 4, 0), 4, 1), 16, 2)
    out = []
    for _ in range(count):
        a, b, c = np.unravel_index(d.argmax(), d.shape)
        if d[a, b, c] < 2:
            break
        out.append([int(lo[0] + a), int(y0 + c), int(lo[1] + b), round(float(d[a, b, c]), 1)])
        d[max(0, a - 20):a + 20, max(0, b - 20):b + 20, max(0, c - 14):c + 14] = 0
    return out


# ---- the way ----
def smooth(a, sigma):
    """Gaussian along the first axis; the ends stay where they are."""
    a = np.asarray(a, float)
    n = int(4 * sigma) + 1
    k = np.exp(-.5 * (np.arange(-n, n + 1) / sigma) ** 2)
    p = np.concatenate([2 * a[:1] - a[n:0:-1], a, 2 * a[-1:] - a[-2:-n - 2:-1]]) if len(a) > n + 1 else np.pad(a, [(n, n)] + [(0, 0)] * (a.ndim - 1), "edge")
    return np.apply_along_axis(lambda c: np.convolve(c, k / k.sum(), "valid"), 0, p)


def even(points, step):
    """Points at equal distances along a line, and the distance of each from the start."""
    p = np.asarray(points, float)
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
    keep = np.concatenate([[True], np.diff(s) > 1e-9])
    at = np.linspace(0, s[-1], max(2, int(round(s[-1] / step)) + 1))
    return np.stack([np.interp(at, s[keep], p[keep, i]) for i in range(p.shape[1])], 1), at


def search(cost, stops):
    """Cheapest way through a grid of costs per cell (2 or 3 axes), all diagonal steps, from stop to stop."""
    from scipy.sparse import csr_matrix
    from scipy.sparse.csgraph import dijkstra
    n, shape = cost.ndim, cost.shape
    number = np.arange(cost.size, dtype=np.int32).reshape(shape)
    rows, cols, data = [], [], []
    for d in np.ndindex(*(3,) * n):
        d = tuple(v - 1 for v in d)
        if d <= (0,) * n:
            continue
        a = tuple(slice(max(0, -v), m - max(0, v)) for v, m in zip(d, shape))
        b = tuple(slice(max(0, v), m + min(0, v)) for v, m in zip(d, shape))
        rows.append(number[a].ravel())
        cols.append(number[b].ravel())
        data.append(((cost[a] + cost[b]) * (.5 * math.sqrt(sum(v * v for v in d)))).ravel().astype(np.float32))
    graph = csr_matrix((np.concatenate(data), (np.concatenate(rows), np.concatenate(cols))), shape=(cost.size,) * 2)
    code = [int(np.ravel_multi_index(tuple(int(v) for v in p), shape)) for p in stops]
    way = []
    for p, q in zip(code, code[1:]):
        back = dijkstra(graph, directed=False, indices=p, return_predecessors=True)[1]
        part = [q]
        while part[-1] != p and back[part[-1]] >= 0:
            part.append(back[part[-1]])
        way += part[:0:-1]
    return np.stack(np.unravel_index(np.array(way + code[-1:]), shape), 1)


def over(floor, step, slope=.6, soft=10):
    """Height of a flight that never dips below a floor along the way: gentle climbs, soft edges. step: distance of the points, soft: width of the edges in blocks."""
    f = np.asarray(floor, float)
    h = f.copy()
    for i in range(1, len(h)):
        h[i] = max(h[i], h[i - 1] - slope * step)
    for i in range(len(h) - 2, -1, -1):
        h[i] = max(h[i], h[i + 1] - slope * step)
    n = int(round(1.6 * soft / step))
    wide = lambda a: np.max(np.stack([np.pad(a, n, "edge")[k:k + len(a)] for k in range(2 * n + 1)]), 0)
    h = smooth(wide(h), soft / step)
    for _ in range(4):
        h += smooth(wide(np.maximum(f - h, 0)), soft / step) * 1.2
    return h


def pace(s, speed, gain=12, start=None, end=None):
    """Time at every point of a way for wished speeds (blocks a second); speeds up and slows down by at most gain."""
    v = np.asarray(speed, float).copy()
    if start is not None:
        v[0] = start
    if end is not None:
        v[-1] = end
    d = np.diff(s)
    for i in range(1, len(v)):
        v[i] = min(v[i], math.sqrt(v[i - 1] ** 2 + 2 * gain * d[i - 1]))
    for i in range(len(v) - 2, -1, -1):
        v[i] = min(v[i], math.sqrt(v[i + 1] ** 2 + 2 * gain * d[i]))
    v = np.maximum(smooth(v, 3), .5)
    return np.concatenate([[0], np.cumsum(2 * d / (v[1:] + v[:-1]))]), v


def glide(maps, stops, dive=(), clear=3.0, far_up=.16, fast=68.0, slow=13.0, rest=12):
    """A flight over open country through given places.

    maps: {"lo": corner in blocks, "G": ground, "L": leaves, "W": water} in cells of 4 blocks. stops: [x, z] or [x, z, True] to slow down there.
    dive: numbers of the stops at which the way runs under water. Returns points one block apart, their distances and wished speeds."""
    lo, G, L, W = np.asarray(maps["lo"]), maps["G"].astype(float), maps["L"].astype(float), maps["W"].astype(float)
    land = np.maximum(G, np.where(L > G - 3, L, G))
    top = np.maximum(land, W)
    wood = np.clip(top - np.maximum(G, W), 0, 25)
    a, b = np.gradient(np.maximum(G, W))
    steep = np.hypot(a, b)
    known = G > -60
    cost = 1 + .10 * wood + .12 * np.clip(steep, 0, 12) + .012 * np.clip(top - 70, 0, 120)
    cost[~known] = 60
    cell = lambda p: (int((p[0] - lo[0]) // 4), int((p[1] - lo[1]) // 4))
    way, at = [], []
    for p, q in zip(stops, stops[1:]):
        c, d = cell(p), cell(q)
        u, v = [min(m, n) - 60 for m, n in zip(c, d)], [max(m, n) + 60 for m, n in zip(c, d)]
        u, v = [max(0, k) for k in u], [min(k, m) for k, m in zip(v, cost.shape)]
        part = search(cost[u[0]:v[0], u[1]:v[1]], [[e[i] - u[i] for i in (0, 1)] for e in (c, d)]) + u
        at.append(sum(len(w) for w in way))
        way.append(part[:-1])
    at.append(sum(len(w) for w in way))
    way = np.concatenate([*way, part[-1:]]) * 4.0 + 2 + lo
    line, _ = even(way, 4)
    line = smooth(smooth(line, 7), 5)
    line, s = even(line, 1)
    for _ in range(4):  # smoothing cuts corners: back through every stop, in a wide bow
        near = np.array([np.argmin(np.hypot(*(line - np.asarray(p[:2], float)).T)) for p in stops])
        for p, k in zip(stops, near):
            line += np.exp(-.5 * ((s - s[k]) / 36) ** 2)[:, None] * (np.asarray(p[:2], float) - line[k])
        line, s = even(line, 1)
    near = np.array([np.argmin(np.hypot(*(line - np.asarray(p[:2], float)).T)) for p in stops])
    speed = np.full(len(s), fast)
    for p, k in zip(stops, near):
        if len(p) > 2 and p[2]:
            speed = np.minimum(speed, slow + np.maximum(0, abs(s - s[k]) - rest) * .75)
    _, v = pace(s, speed)
    ix = np.clip(((line - lo) // 4).astype(int), 1, np.array(cost.shape) - 2)
    around = lambda m, r=1: np.max(np.stack([m[np.clip(ix[:, 0] + i, 0, m.shape[0] - 1), np.clip(ix[:, 1] + j, 0, m.shape[1] - 1)] for i in range(-r, r + 1) for j in range(-r, r + 1)]), 0)
    wet = np.zeros(len(s), bool)
    for k in dive:
        wet |= abs(s - s[near[k]]) < 70
    wet &= W[ix[:, 0], ix[:, 1]] > G[ix[:, 0], ix[:, 1]] + 8
    floor = np.where(wet, around(G) + 3.5, around(top) + clear + np.maximum(0, v - slow) * far_up)
    h = over(floor, 1, slope=.5, soft=9)
    return np.stack([line[:, 0], h, line[:, 1]], 1), s, speed, near


def gaze(way, fps=30, ahead=(9, 42), lead=.75, low=7.0, pitch=(-34, 20), turn=75.0, soft=.55):
    """Directions of the camera for pictures at even times: along the way it will fly in a moment, a little down to the land, turning calmly.

    way: places of the camera picture by picture. turn: most degrees a second. Where the way goes straight up or down, or doubles back, the view keeps to the way beyond."""
    p = np.asarray(way, float)
    n = len(p)
    v = np.linalg.norm(np.gradient(p, axis=0), axis=1) * fps
    flat = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p[:, [0, 2]], axis=0).T))])  # ground covered
    need = np.clip(v * lead, *ahead)
    end = p[-1] - p[int(np.searchsorted(flat, flat[-1] - 6))] if flat[-1] > 6 else p[-1] - p[0]
    end = end[[0, 2]] / max(1e-6, np.hypot(end[0], end[2]))
    k = np.searchsorted(flat, flat + need)
    over_end = np.maximum(0, flat + need - flat[-1])[:, None] * end
    q = np.minimum(k, n - 1)
    d = p[q][:, [0, 2]] + over_end - p[:, [0, 2]]
    dy = p[q][:, 1] - p[:, 1]
    long = np.maximum(np.hypot(*d.T), .35 * need)
    d /= np.maximum(np.hypot(*d.T), 1e-6)[:, None]
    m = lambda a, sec: smooth(np.asarray(a, float), sec * fps)
    d = m(d, soft)
    yaw = np.unwrap(np.arctan2(d[:, 1], d[:, 0]))
    most = math.radians(turn) / fps
    for _ in range(40):  # spread fast turns over the time before and after
        w = np.gradient(yaw)
        if abs(w).max() <= most * 1.05:
            break
        hot = np.clip(m(np.minimum(abs(w) / most, 3) > 1, soft * .7) * 2, 0, 1)
        yaw = yaw * (1 - hot) + m(yaw, soft) * hot
    tilt = np.degrees(np.arctan2(dy * .7, long)) - low
    tilt = m(np.clip(m(tilt, soft * .6), *pitch), soft)
    tilt = np.radians(tilt)
    return np.stack([np.cos(yaw) * np.cos(tilt), np.sin(tilt), np.sin(yaw) * np.cos(tilt)], 1)


def dig(line, land, radius=2.6):
    """Solid cells round a line that have to go so that a flight has room: (n, 4) places for Land.hollow.

    The last number is 1 where water runs in: from above, and from the side a few blocks far."""
    r = int(math.ceil(radius))
    ball = np.array([d for d in np.ndindex(*(2 * r + 1,) * 3)]) - r
    ball = ball[(ball ** 2).sum(1) <= radius ** 2]
    c = np.unique((np.unique(np.floor(even(line, 1)[0]).astype(int), axis=0)[:, None] + ball[None]).reshape(-1, 3), axis=0)
    lo, hi = c.min(0), c.max(0) + 1
    v = land.box(*lo, *hi)
    k = land.kinds()
    k = ((k == far.SOLID) | (k == far.LEAF))[v]
    q = c - lo
    c = c[k[q[:, 0], q[:, 2], q[:, 1]]]
    if not len(c):
        return np.zeros((0, 4), int)
    lo, hi = c.min(0) - 5, c.max(0) + 6
    v = land.box(*lo, *hi)
    q = c - lo
    sea = np.array([e["id"].endswith("water") or bool(e["wet"]) for e in land.palette])[v]
    sea[q[:, 0], q[:, 2], q[:, 1]] = False
    dug = np.zeros(sea.shape, bool)
    dug[q[:, 0], q[:, 2], q[:, 1]] = True
    for n in range(48):
        run = np.zeros(sea.shape, bool)
        run[:, :, :-1] = sea[:, :, 1:]
        if n < 4:
            deep = sea.copy()
            deep[:, :, :-1] &= sea[:, :, 1:]
            for a, by in ((0, 1), (0, -1), (1, 1), (1, -1)):
                run |= np.roll(deep, by, a)
        run &= dug & ~sea
        if not run.any() and n >= 4:
            break
        sea |= run
    return np.column_stack([c, sea[q[:, 0], q[:, 2], q[:, 1]]])


def gate(land, near, within=48, height=None, away=None):
    """A place for a Nether portal: firm ground, room for the frame and an open way in front and behind. near: [x, y, z] or [x, z].

    Returns {"at": lowest inner corner, "axis": "x" | "z", "mid": centre of the opening, "ahead": direction of the wider side}."""
    from scipy import ndimage as nd
    x0, z0 = int(near[0]) - within, int(near[-1]) - within
    y0, y1 = height or (land.low, 128 if land.low == 0 else 200)
    n = 2 * within
    v = land.box(x0, y0, z0, x0 + n, y1, z0 + n)
    k = land.kinds()
    lava = np.array(["lava" in e["id"] for e in land.palette])[v]
    free, firm = ((k == far.AIR) | (k == far.PLANT))[v] & ~lava, (k == far.SOLID)[v] & ~lava
    d = nd.distance_transform_edt(np.pad(free, 1))[1:-1, 1:-1, 1:-1]
    best = None
    for axis in (0, 1):  # the opening is two wide along x or z
        room, base = np.ones(free.shape, bool), np.zeros(free.shape)
        for i in range(-1, 3):
            for j in range(-1, 2):
                a, b = (i, j) if axis == 0 else (j, i)
                base += np.roll(firm, (-a, -b, 1), (0, 1, 2)) & (j == 0)
                for h in range(5):
                    room &= np.roll(free, (-a, -b, -h), (0, 1, 2))
        way = [np.minimum.reduce([np.minimum(np.roll(d, (*((0, -s * r) if axis == 0 else (-s * r, 0)), -2 - r // 4), (0, 1, 2)), 5) for r in (3, 6, 9, 12)]) for s in (1, -1)]
        good = room & (base >= 3)
        for e in range(2):
            good[(slice(None),) * e + (slice(0, 15),)] = good[(slice(None),) * e + (slice(-15, None),)] = False
        good[:, :, :2] = good[:, :, -8:] = False
        c = np.argwhere(good)
        if not len(c):
            continue
        q = c[:, [0, 2, 1]] + [x0, y0, z0]
        far_off = np.linalg.norm(q - near, axis=1) if len(near) == 3 else np.hypot(q[:, 0] - near[0], q[:, 2] - near[1])
        w = np.stack([a[tuple(c.T)] for a in way], 1)
        score = np.minimum(w[:, 0], w[:, 1]) * 2 + w.max(1) * 1.5 - far_off / within * 5
        i = int(score.argmax())
        if best is None or score[i] > best[0]:
            s = 1 if w[i, 0] >= w[i, 1] else -1
            p = [int(t) for t in q[i]]
            best = float(score[i]), {"at": p, "axis": "x" if axis == 0 else "z", "mid": [p[0] + (1 if axis == 0 else .5), p[1] + 1.6, p[2] + (.5 if axis == 0 else 1)], "ahead": [0, 0, s] if axis == 0 else [s, 0, 0]}
    return best[1] if best else None


def portal(g):
    """Edits that build and light the portal of gate()."""
    x, y, z = g["at"]
    a, b = (1, 0) if g["axis"] == "x" else (0, 1)
    return [[x - a, y - 1, z - b, x + 2 * a, y + 3, z + 2 * b, "obsidian"], [x, y, z, x + a, y + 2, z + b, "portal", {"portal_axis": g["axis"]}]]


def burrow(land, stops, margin=36, rock=14.0, room=4.0, cell=2, dry=6.0, bend=4.0, leaf=None):
    """A flight through caves: through given places [x, y, z], where it is wide, and through rock only if there is no other way. Returns points one block apart; dig says what has to go."""
    from scipy import ndimage as nd
    out = []
    for p0, p1 in zip(np.asarray(stops, float), np.asarray(stops[1:], float)):
        if np.linalg.norm(p1 - p0) < 24:  # a short stretch between two chosen places is straight
            out.append(even([p0, p1], 1)[0])
            continue
        lo = (np.floor((np.minimum(p0, p1) - margin) / 16) * 16).astype(int)
        hi = (np.ceil((np.maximum(p0, p1) + margin) / 16) * 16).astype(int)
        lo[1], hi[1] = max(land.low, lo[1]), min(120 if land.low == 0 else 256, hi[1])
        hi[1] += (hi[1] - lo[1]) % cell
        v = land.box(*lo, *hi)
        k = land.kinds()
        lava = np.array(["lava" in e["id"] for e in land.palette])
        shut = ((k == far.SOLID) | (k == far.LEAF) | lava)[v]
        wide = nd.distance_transform_edt(np.pad(~shut, 1))[1:-1, 1:-1, 1:-1]
        group = lambda a, f: f(a.reshape(a.shape[0] // cell, cell, a.shape[1] // cell, cell, a.shape[2] // cell, cell), axis=(1, 3, 5))
        D = group(wide, np.mean)
        hard = rock if leaf is None else np.where(group((k == far.SOLID)[v], np.any), rock, leaf)
        cost = np.where(D < 1, hard, 1 + 5 * np.clip(room - D, 0, room) / room) + np.where(group(lava[v], np.any), 30, 0) + dry * group((k == far.WATER)[v], np.any)
        way = search(cost, [[int((p[i] - lo[i]) // cell) for i in (0, 2, 1)] for p in (p0, p1)])
        line = (way[:, [0, 2, 1]] + .5) * cell + lo
        line[0], line[-1] = p0, p1
        line, _ = even(line, 1)
        field = nd.gaussian_filter(np.minimum(wide, 9), 1.2)
        slope = np.stack(np.gradient(field), -1)
        for i in range(120):  # a band that is pulled straight and pushed off the walls
            q = np.clip(np.floor(line[:, [0, 2, 1]] - lo[[0, 2, 1]]).astype(int), 0, np.array(field.shape) - 1)
            d, g = field[tuple(q.T)], slope[tuple(q.T)]
            push = (np.clip(room - d, 0, room) / room)[:, None] * g[:, [0, 2, 1]] * .8
            line = smooth(line + push, 2.2)
            line[0], line[-1] = p0, p1
            if i % 20 == 19:
                line, _ = even(line, 1)
        out.append(line)
    line, _ = even(np.concatenate([out[0], *(o[1:] for o in out[1:])]), 1)
    return even(smooth(line, bend), 1)[0]


def swoop(land, way, at, wet=(), height=2.8, before=52, after=46, low=(-15, 5), search=9):
    """Lets a flight over the land go down to the ground at certain points of the way, between the trees instead of above them.

    at: numbers of points of the way (one block apart); wet: which of them lie under water, there the flight dives to the ground. low: from where to where it stays low, in blocks along the way. Returns the new way and the numbers of the points in it."""
    from scipy import ndimage as nd
    way, at = np.asarray(way, float), [int(k) for k in at]
    parts, last, places = [], 0, []
    for i, k in enumerate(at):
        dive = i in wet
        a = max(last, k - before - 26 * dive, (at[i - 1] + k) // 2 if i else 0)
        b = min(len(way) - 1, k + after + 16 * dive, (at[i + 1] + k) // 2 if i + 1 < len(at) else len(way) - 1)
        spots = []
        for d in ((-30, -9, 13) if dive else low):
            q = way[min(max(k + d, a), b)]
            if not a + 8 < k + d < b - 8:
                continue
            n = search + 6
            x0, z0, y0, y1 = int(q[0]) - n, int(q[2]) - n, int(q[1]) - 45, int(q[1]) + 24
            v = land.box(x0, y0, z0, x0 + 2 * n, y1, z0 + 2 * n)
            kind = land.kinds()
            tree = np.array([bool(_TREE.search(e["id"])) for e in land.palette])
            firm = (((kind == far.SOLID) & ~tree) | ((kind == far.WATER) & (not dive)) | np.array(["lava" in e["id"] for e in land.palette]))[v]
            shut = ((kind == far.SOLID) | (kind == far.LEAF))[v]
            wide = nd.distance_transform_edt(np.pad(~shut, 1, constant_values=True))[1:-1, 1:-1, 1:-1]
            g = np.where(firm.any(2), firm.shape[2] - firm[:, :, ::-1].argmax(2), 0)
            smoothest = nd.maximum_filter(g, 3)
            j = np.clip(smoothest + int(round(height)), 0, v.shape[2] - 1)
            X, Z = np.meshgrid(np.arange(2 * n), np.arange(2 * n), indexing="ij")
            off = np.hypot(X - (q[0] - x0), Z - (q[2] - z0))
            score = np.minimum(np.take_along_axis(wide, j[..., None], 2)[..., 0], height + 1.5) - off * .12 - (smoothest - g.min()) * .05
            score[(off > search) | (g == 0)] = -99
            x, z = np.unravel_index(score.argmax(), score.shape)
            if score[x, z] > -90:
                spots.append([x0 + x + .5, y0 + smoothest[x, z] + height, z0 + z + .5])
        if not spots or b - a < 30:
            continue
        new = burrow(land, [way[a], *spots, way[b]], margin=22, rock=16, room=3.4, dry=0 if dive else 1.5, bend=5, leaf=5)
        parts += [way[last:a], new]
        places.append((i, sum(len(p) for p in parts[:-1]) + int(np.linalg.norm(new - spots[-1], axis=1).argmin())))
        last = b + 1
    line = np.concatenate([*parts, way[last:]])
    cuts = np.cumsum([len(p) for p in parts])
    s = np.arange(len(line))
    m = np.zeros(len(line))
    for c in cuts:
        m = np.maximum(m, np.clip(1.5 - abs(s - c) / 12, 0, 1))
    m = (m * m * (3 - 2 * m))[:, None]
    return line * (1 - m) + smooth(line, 6) * m, dict(places)


# ---- mobs beside the way ----
HARD = re.compile(r"pointed_dripstone|fence|_wall$|bars$|chain$|lantern$|scaffolding|bamboo$|candle|amethyst_(bud|cluster)|door$|campfire|cactus|sweet_berry|fire$|magma")
HOW = {"water": "axolotl cod dolphin drowned elder_guardian glow_squid guardian nautilus pufferfish salmon squid tadpole tropicalfish turtle zombie_nautilus",
       "air": "allay bat bee blaze ghast happy_ghast parrot phantom vex wither ender_dragon", "lava": "strider"}
HOW = {n: k for k, names in HOW.items() for n in names.split()}
BULK = {"ghast": (4, 4), "happy_ghast": (4, 4), "ender_dragon": (13, 4), "elder_guardian": (2, 2), "ravager": (2, 2.2), "warden": (1, 2.9), "wither": (1, 3.5), "sniffer": (1.9, 1.75), "camel": (1.7, 2.4), "camel_husk": (1.7, 2.4), "iron_golem": (1.4, 2.7), "hoglin": (1.4, 1.4), "zoglin": (1.4, 1.4),
        "enderman": (.6, 2.9), "horse": (1.4, 1.6), "skeleton_horse": (1.4, 1.6), "zombie_horse": (1.4, 1.6), "donkey": (1.4, 1.6), "mule": (1.4, 1.6), "llama": (.9, 1.87), "trader_llama": (.9, 1.87), "polar_bear": (1.3, 1.4), "panda": (1.3, 1.25), "cow": (.9, 1.3), "mooshroom": (.9, 1.3), "pig": (.9, .9), "sheep": (.9, 1.3),
        "bee": (.6, .6), "bat": (.5, .9), "cod": (.6, .3), "salmon": (.7, .4), "tropicalfish": (.5, .4), "pufferfish": (.6, .6), "tadpole": (.4, .3), "silverfish": (.4, .3), "endermite": (.4, .3), "rabbit": (.5, .6), "chicken": (.6, .8), "parrot": (.5, .9), "frog": (.5, .55), "turtle": (1.2, .4), "axolotl": (.75, .42), "allay": (.4, .6), "vex": (.4, .8),
        "fox": (.6, .7), "cat": (.6, .7), "ocelot": (.6, .7), "wolf": (.6, .8), "armadillo": (.7, .65), "goat": (.9, 1.3), "spider": (1.4, .9), "cave_spider": (.7, .5), "phantom": (.9, .5), "slime": (1, 1), "magma_cube": (1, 1), "sulfur_cube": (1, 1), "shulker": (1, 1), "dolphin": (.9, .6), "squid": (.8, .8), "glow_squid": (.8, .8), "guardian": (.85, .85), "nautilus": (.9, .9), "zombie_nautilus": (.9, .9), "copper_golem": (.5, 1), "strider": (.9, 1.7)}
FOV = 70


def lens(pos, at, points, fov=FOV, wide=16 / 9):
    """Points in the picture of cameras: (…, 2) places from -1 to 1 and the distance ahead. pos, at: (n, 3) with directions of length one; points: (m, 3) -> (n, m)."""
    f = at / np.linalg.norm(at, axis=-1, keepdims=True)
    r = np.stack([-f[:, 2], np.zeros(len(f)), f[:, 0]], 1)
    r /= np.linalg.norm(r, axis=1, keepdims=True)
    u = np.cross(r, f)
    d = points[None] - pos[:, None]
    z = np.einsum("nmk,nk->nm", d, f)
    k = 1 / (np.maximum(z, 1e-3) * math.tan(math.radians(fov / 2)))
    return np.stack([np.einsum("nmk,nk->nm", d, r) * k / wide, np.einsum("nmk,nk->nm", d, u) * k], -1), z


class Scan:
    """What fills the space round a place: closed cells, water, lava, for questions of sight and standing."""

    def __init__(self, land, low, high):
        self.o, high = np.floor(low).astype(int), np.ceil(high).astype(int)
        self.o[1], high[1] = max(land.low, self.o[1]), min(319, high[1])
        v = land.box(*self.o, *high)
        k = land.kinds()
        name = [e["id"] for e in land.palette]
        hard = np.array([bool(HARD.search(n)) for n in name])  # not a full block, but nobody stands in it
        self.lava = np.array(["lava" in n for n in name])[v]
        self.water = (k == far.WATER)[v]
        self.shut = ((k == far.SOLID) | (k == far.LEAF))[v] & ~self.lava
        self.stand = self.shut & ~np.array(["leaves" in n for n in name])[v]
        self.free = ~self.shut & ~self.lava & ~self.water & ~hard[v]
        self.size = np.array([v.shape[0], v.shape[2], v.shape[1]])

    def seen(self, a, b):
        """Nothing solid between two places? Many pairs at once: (n, 3), (n, 3)."""
        n = int(min(160, np.linalg.norm(b - a, axis=-1).max() * 1.6 + 2))
        ok = np.ones(len(a), bool)
        for f in np.linspace(.02, .97, n):
            p = np.floor(a + (b - a) * f).astype(int) - self.o
            inside = ((p >= 0) & (p < self.size)).all(1)
            q = np.where(inside[:, None], p, 0)
            ok &= ~(inside & self.shut[q[:, 0], q[:, 2], q[:, 1]])
        return ok


def stage(land, kinds, pos, look, t, when, before=2.6, after=.9, seed=1, taken=(), reach=26, near=None):
    """Places for a group of mobs beside a flight, where the camera sees them best round the time "when".

    pos, look, t: the flight's pictures. Returns [(kind, [x, y, z], share of the time in sight, height in the picture)]."""
    rnd = np.random.default_rng(seed)
    pick = np.flatnonzero((t >= when - before) & (t <= when + after))
    pick = pick[::max(1, len(pick) // 9)]
    P, A = pos[pick], look[pick]
    low, high = P.min(0) - [reach + 8, 26, reach + 8], P.max(0) + [reach + 8, 16, reach + 8]
    S = Scan(land, low, high)
    up = lambda a, n: np.pad(a, ((0, 0), (0, 0), (0, n)))[:, :, n:]
    down = lambda a, n: np.pad(a, ((0, 0), (0, 0), (n, 0)))[:, :, :-n]
    pad = lambda a, r: np.pad(a, ((r, r), (r, r), (0, 0)))
    out, used = [], [np.array(p, float) for p in taken]
    for kind in kinds:
        name, _, own = kind.partition("@")  # "axolotl@ground": elsewhere than usual
        w, h = BULK.get(name, (.6, 1.9))
        how, r = own or HOW.get(name, "ground"), int(math.ceil((w - 1) / 2)) if w > 1 else 0
        free = S.water if how == "water" else S.free
        room = free.copy()
        for k in range(1, int(math.ceil(h + (.3 if how == "ground" else .8)))):
            room &= up(free if how != "water" else S.water, k)
        if how == "ground" or how == "lava":
            room &= down(S.lava if how == "lava" else S.stand, 1)
        else:
            room &= down(free, 1) & down(free, 2)
        for i in range(-r, r + 1):
            for j in range(-r, r + 1):
                if i or j:
                    room &= pad(S.free if how in ("ground", "lava", "air") else S.water, r)[r + i:r + i + room.shape[0], r + j:r + j + room.shape[1]]
        c = np.argwhere(room)
        if not len(c):
            continue
        c = c[rnd.permutation(len(c))[:60000]]
        q = c[:, [0, 2, 1]] + S.o + [.5, 0, .5]
        d = np.linalg.norm(q[:, None] - P[None], axis=2).min(1)
        q = q[(d > (near or min(5, max(2.4, 1.6 + 2.2 * h))) + w * .8) & (d < reach + 3 * h)]
        for u in used:
            q = q[np.linalg.norm(q - u, axis=1) > 2.2 + w]
        if not len(q):
            continue
        uv, z = lens(P, A, q + [0, h * .5, 0])
        inside = (abs(uv[..., 0]) < .86) & (uv[..., 1] > -.86) & (uv[..., 1] < .9) & (z > 1)
        tall = np.where(inside, h / np.maximum(z, 1) / math.tan(math.radians(FOV / 2)) / 2, 0)  # share of the height of the picture
        score = np.minimum(tall, .34).sum(0) * (1 + .15 * rnd.random(len(q)))
        best = np.argsort(-score)[:260]
        see = np.zeros(len(best))
        for i in range(len(P)):
            good = inside[i, best]
            if good.any():
                see[good] += S.seen(np.repeat(P[i:i + 1], good.sum(), 0), (q[best] + [0, h * .8, 0])[good]) * np.minimum(tall[i, best][good], .34)
        k = int(see.argmax())
        if see[k] <= 0:
            continue
        p = q[best[k]]
        used.append(p)
        out.append((kind, [float(v) for v in p], float(see[k] / len(P)), float(tall[:, best[k]].max())))
    return out


TPS = 20


def record(stack, spec, groups, seconds, own=(), lead=24, early=3.0, margin=26):
    """Lets the server play the groups along a flight, each just while the camera is there: one take for the whole flight, mobs at their true coordinates.

    groups: [{"from": s, "to": s, "mobs": [{"type", "at": [x, y, z], ...}], "commands": [...]}] in seconds of the flight."""
    from . import take
    route = []
    for g in groups:
        x, z = [m["at"][0] for m in g["mobs"]], [m["at"][2] for m in g["mobs"]]
        area = [int(math.floor((min(x) - margin) / 16) * 16), int(math.floor((min(z) - margin) / 16) * 16), int(math.ceil((max(x) + margin) / 16) * 16) - 1, int(math.ceil((max(z) + margin) / 16) * 16) - 1]
        tick = lambda s: max(0, int(s * TPS))
        route.append({"open": tick(g["from"] - early - lead), "spawn": max(20, tick(g["from"] - early)), "close": tick(g["to"]) + 20, "area": area, "commands": g.get("commands", []), "mobs": g["mobs"]})
    return take.record(stack, {**spec, "route": route, "at": [0, 0]}, seconds, own=own)
