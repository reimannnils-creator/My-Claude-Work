"""The wide landscape round a take: Mojang's server generates it, its world file is read, and surfaces are cut out in steps of detail."""
import hashlib, json, math, re, shutil, struct, tempfile, threading
from pathlib import Path

import numpy as np

from . import bds, leveldb, packs

RECORDER = Path(__file__).resolve().parents[2] / "recorder"
CACHE = packs.HOME / "fern"
PIECE = 10  # chunks along the side of one ticking area


def pieces(center, chunks):
    """Squares of chunks [x, z, width, depth] that cover a circle round a block position, in stripes from west to east."""
    cx, cz = center[0] / 16, center[1] / 16
    out = []
    for i in range(-math.ceil(chunks / PIECE) - 1, math.ceil(chunks / PIECE) + 1):
        for j in range(-math.ceil(chunks / PIECE) - 1, math.ceil(chunks / PIECE) + 1):
            x, z = math.floor(cx) + i * PIECE, math.floor(cz) + j * PIECE
            near = [min(max(c, a), a + PIECE) - c for c, a in ((cx, x), (cz, z))]
            if math.hypot(*near) <= chunks:
                out.append([x, z, PIECE, PIECE])
    return out


def generate(folder, seed, center, chunks, own=(), servers=3, say=print, todo=None, dimension=None):
    """Worlds with every chunk in reach: folder/0, folder/1, … one per server, and folder/plan.json with who made which chunks.

    todo: other pieces [x, z, width, depth] than the circle round the centre."""
    folder = Path(folder)
    todo = todo or pieces(center, chunks)
    count = sum(w * d for _, _, w, d in todo)
    n = max(1, min(servers, len(todo)))
    parts = [todo[i * len(todo) // n:(i + 1) * len(todo) // n] for i in range(n)]
    done, bad, biomes, lost = [0] * (n + 1), [], {}, []

    def one(i, jobs):
        def line(text):
            if "PACKLAB FAR" in text:
                done[i] = json.loads(text.split("PACKLAB FAR ", 1)[1])[0]
                say(f"  Fernsicht: {sum(done) * count // len(todo)} von {count} Chunks")
            elif "PACKLAB BIOME" in text:
                for name, *at in json.loads(text.split("PACKLAB BIOME ", 1)[1]):
                    biomes.setdefault(name, [i, *at])
            elif "PACKLAB DONE" in text:
                lost.extend(json.loads(text.split("PACKLAB DONE ", 1)[1])["lost"])
        try:
            with tempfile.TemporaryDirectory(prefix="packlab-fern-") as tmp:
                d = Path(tmp) / "rec"
                shutil.copytree(RECORDER, d)
                (d / "scripts/config.js").write_text("export const config = " + json.dumps({"far": jobs, **({"dimension": dimension} if dimension else {})}) + ";", "utf-8")
                r = bds.run([p.root for p in own if p.kind == "bp"] + [d], [p.root for p in own if p.kind == "rp"], seconds=180 + len(jobs) * 8, until=("PACKLAB DONE", "Plugin [PackLab Aufnahme"), seed=seed, log_cb=line,
                            after=lambda w: shutil.copytree(w / "db", folder / str(i)))
            if "PACKLAB DONE" not in r["raw_stdout"]:
                bad.append(next((e["message"] for e in r["entries"] if e["level"] == "error"), "der Server wurde nicht fertig"))
        except Exception as e:
            bad.append(f"{type(e).__name__}: {e}")

    if folder.exists():
        shutil.rmtree(folder)
    folder.mkdir(parents=True)
    team = [threading.Thread(target=one, args=(i, parts[i])) for i in range(n)]
    for t in team:
        t.start()
    for t in team:
        t.join()
    if lost and not bad:  # a server that has run for long sometimes keeps a chunk back, a fresh one delivers it at once
        again = lost[:]
        lost.clear()
        one(n, again)
        parts.append(again)
    if bad:
        raise packs.PackError("Fernsicht im Server gelang nicht: " + "; ".join(bad))
    (folder / "plan.json").write_text(json.dumps({"seed": str(seed), "center": list(center), "chunks": chunks, "parts": parts, "biomes": biomes, **({"dimension": dimension} if dimension else {})}))
    return folder


# --- world file -> dense volumes ---

def _paletted(v, i):
    """One block storage of 4096 cells: indices in the order x, z, y and the position behind them."""
    bits = v[i] >> 1
    i += 1
    if bits == 0:
        return np.zeros(4096, np.uint16), i
    per = 32 // bits
    n = -(-4096 // per)
    w = np.frombuffer(v, "<u4", n, i)
    out = (w[:, None] >> (np.arange(per, dtype=np.uint32) * bits)) & ((1 << bits) - 1)
    return out.reshape(-1)[:4096].astype(np.uint16), i + 4 * n


def _compound(v, i):
    """Position behind an uncompressed NBT compound, found without building it."""
    size = {1: 1, 2: 2, 3: 4, 4: 8, 5: 4, 6: 8}

    def text(i):
        return i + 2 + struct.unpack_from("<H", v, i)[0]

    def skip(tag, i):
        if tag in size:
            return i + size[tag]
        if tag == 8:
            return text(i)
        if tag == 10:
            while v[i]:
                t = v[i]
                i = skip(t, text(i + 1))
            return i + 1
        n = struct.unpack_from("<i", v, i + (tag == 9))[0]
        if tag == 9:
            t, i = v[i], i + 5
            for _ in range(n):
                i = skip(t, i)
            return i
        return i + 4 + n * {7: 1, 11: 4, 12: 8}[tag]
    return skip(10, text(i + 1))


class World:
    """Blocks and biomes of a generated landscape, chunk by chunk."""

    def __init__(self, folder, *more):
        """more: folders with further pieces of the same world; of a chunk that is in several, the first counts."""
        self.folder = Path(folder)
        self.plan = json.loads((self.folder / "plan.json").read_text())
        sources = [(f, i, part, plan) for f, plan in [(self.folder, self.plan), *((Path(m), json.loads((Path(m) / "plan.json").read_text())) for m in more)] for i, part in enumerate(plan["parts"])]
        self.names, self.index, self.known = [{"id": "minecraft:air", "states": {}}], {}, {}
        self.data, owner = {}, {}
        for i, (_, _, part, _) in enumerate(sources):
            for x, z, w, d in part:
                for a in range(x, x + w):
                    for b in range(z, z + d):
                        owner.setdefault((a, b), i)
        kept = CACHE / "biome.json"  # the game's own biomes have fixed numbers
        self.numbers = {int(k): v for k, v in json.loads(kept.read_text()).items()} if kept.exists() else {}
        before = dict(self.numbers)
        dim = {"nether": b"\1\0\0\0", "the_end": b"\2\0\0\0"}.get(self.plan.get("dimension", "").replace("minecraft:", ""), b"")  # keys of the Overworld carry no number
        skip = 8 + len(dim)
        self.bottom = 0 if dim else -4
        for i, (f, n, _, _) in enumerate(sources):
            for key, value in leveldb.read(f / str(n), lambda k: len(k) in (skip + 1, skip + 2) and k[skip] in (43, 47) and k[8:skip] == dim).items():
                at = struct.unpack_from("<ii", key)
                if owner.get(at) == i:
                    self.data.setdefault(at, {})[key[skip:]] = value
        self.chunks = [c for c in owner if any(k[0] == 47 for k in self.data.get(c, ()))]
        self.missing = len(owner) - len(self.chunks)
        for name, (n, x, y, z), f in ((name, at, f) for f, plan in {s[0]: s[3] for s in sources}.items() for name, at in plan.get("biomes", {}).items()):
            c = self.biomes((x >> 4, z >> 4))
            if c is not None and sources[owner[x >> 4, z >> 4]][:2] == (f, n):
                n = int(c[x & 15, z & 15, min(c.shape[2] - 1, (y + (0 if dim else 64)) >> 4)])
                if y & 15 == 8 or n not in self.numbers:  # only the middle of a layer is read, so other heights are a guess
                    self.numbers[n] = name
        if self.numbers != before and CACHE.is_dir():
            kept.write_text(json.dumps({k: v for k, v in self.numbers.items() if v.startswith("minecraft:")}))

    def entry(self, raw):
        n = self.known.get(raw)
        if n is None:
            from . import nbt
            _, v = nbt.loads(raw)
            states = {k: bool(x) if isinstance(x, nbt.Byte) else str(x) if isinstance(x, str) else int(x) for k, x in v["states"].items()}
            e = {"id": str(v["name"]), "states": states}
            key = json.dumps(e, sort_keys=True)
            n = self.index.get(key)
            if n is None:
                n = self.index[key] = len(self.names)
                self.names.append(e)
            self.known[raw] = n
        return n

    def section(self, chunk, sy):
        """16 x 16 x 16 numbers (x, z, y) into self.names, and where water stands in or as a block; None for air."""
        v = self.data[chunk].get(bytes([47, sy & 255]))
        if not v or v[0] not in (8, 9):
            return None
        i, out = 3 if v[0] == 9 else 2, []
        for _ in range(v[1]):
            bits = v[i] >> 1
            cells, i = _paletted(v, i)
            n = 1
            if bits:
                n = struct.unpack_from("<i", v, i)[0]
                i += 4
            table = np.zeros(n, np.uint16)
            for k in range(n):
                j = _compound(v, i)
                table[k] = self.entry(v[i:j])
                i = j
            out.append(table[cells].reshape(16, 16, 16))
        if out and sy == self.bottom:  # the recorder's mark that makes the server save the chunk, see far.js
            out[0][8, 8, 0] = out[0][9, 8, 0]
        return out

    def biomes(self, chunk):
        """Biome numbers (x, z, one layer per 16 blocks of height)."""
        v = self.data.get(chunk, {}).get(b"\x2b")
        if v is None:
            return None
        i, out, last = 512, [], None
        while i < len(v) and len(out) < 24:
            if v[i] == 0xFF:
                i += 1
                out.append(last)
                continue
            bits = v[i] >> 1
            cells, i = _paletted(v, i)
            n = 1
            if bits:
                n = struct.unpack_from("<i", v, i)[0]
                i += 4
            last = np.frombuffer(v, "<i4", n, i)[cells].reshape(16, 16, 16)[:, :, 8]
            i += 4 * n
            out.append(last)
        return np.stack([o if o is not None else out[0] for o in out], -1) if out else None


# --- dense volumes -> faces that can be seen ---

AIR, SOLID, LEAF, WATER, PLANT, SNOW = range(6)
_THIN = re.compile(r"^(air|structure_void|light_block.*|barrier|.*torch|.*button|lever|.*pressure_plate|.*rail|.*carpet|.*lichen|.*vines?.*|.*sign|web|ladder|.*door|trip_?wire.*|redstone_wire|.*repeater|.*comparator|.*fence|.*fence_gate|.*bars|.*pane|.*chain|.*lantern|end_rod|lightning_rod|leaf_litter|pink_petals|wildflowers|waterlily|frame|glow_frame|.*candle|.*egg|pointed_dripstone|.*amethyst_bud|amethyst_cluster|seagrass|kelp|sea_pickle|.*coral(?!_block).*|bed|.*banner|skull|flower_pot|resin_clump|sculk_vein|cocoa|scaffolding|frog_spawn|hanging_roots|spore_blossom)$")
_PLANT = re.compile(r"^(short_grass|tall_grass|.*fern|bush|firefly_bush|deadbush|short_dry_grass|tall_dry_grass|.*sapling|dandelion|golden_dandelion|poppy|blue_orchid|allium|azure_bluet|.*tulip|oxeye_daisy|cornflower|lily_of_the_valley|wither_rose|torchflower.*|closed_eyeblossom|open_eyeblossom|sunflower|lilac|rose_bush|peony|pitcher_.*|cactus_flower|.*_mushroom|wheat|carrots|potatoes|beetroot|.*_stem|reeds|sweet_berry_bush|bamboo|bamboo_sapling|mangrove_propagule|warped_roots|crimson_roots|nether_sprouts|nether_wart|fire|soul_fire)$")


def kind(name):
    n = name.split(":", 1)[-1]
    if ":" in name and not name.startswith("minecraft:"):
        return SOLID
    if re.fullmatch(r"(flowing_)?water|bubble_column|seagrass|kelp", n):
        return WATER
    if n == "snow_layer":
        return SNOW
    if "leaves" in n:
        return LEAF
    if _PLANT.match(n) and n not in ("mushroom_stem", "crimson_stem", "warped_stem"):
        return PLANT
    return AIR if _THIN.match(n) else SOLID


def _shift(a, axis, by, fill):
    out = np.full_like(a, fill)
    src, dst = [slice(None)] * 3, [slice(None)] * 3
    src[axis], dst[axis] = (slice(by, None), slice(None, -by)) if by > 0 else (slice(None, by), slice(-by, None))
    out[tuple(dst)] = a[tuple(src)]
    return out


def daylight(solid, leaf, step):
    """Light of the sky, 0..15, in cells of the given size."""
    open_ = ~solid
    clear = open_ & ~leaf
    light = np.where(np.logical_and.accumulate(clear[:, :, ::-1], axis=2)[:, :, ::-1], 15, 0).astype(np.uint8)
    for _ in range(-(-14 // step)):
        best = light
        for axis in range(3):
            for by in (1, -1):
                best = np.maximum(best, _shift(light, axis, by, 0))
        spread = np.where(open_, np.maximum(best, step) - step, 0).astype(np.uint8)
        light = np.maximum(light, spread)
    return light


TILE = 32  # cells along the side of a group that is drawn or left out as a whole


def merge(rows, u, v, shift=(0, 0)):
    """Faces next to each other with everything else alike become one, but never across the border of a tile: rows of integers, u and v are the columns to grow along; adds the two lengths."""
    n = rows.shape[1]
    rows = np.concatenate([rows, np.ones((len(rows), 2), rows.dtype)], 1)
    for a, other, size in ((u, v, n), (v, u, n + 1)):
        if not len(rows):
            return rows
        keys = [c for c in range(rows.shape[1]) if c not in (a, size)]
        rows = rows[np.lexsort([rows[:, a]] + [rows[:, c] for c in keys])]
        new = np.ones(len(rows), bool)
        new[1:] = (rows[1:, keys] != rows[:-1, keys]).any(1) | (rows[1:, a] != rows[:-1, a] + 1)
        if a < 2:
            new |= (rows[:, a] + shift[a]) % TILE == 0
        start = np.flatnonzero(new)
        length = np.diff(np.append(start, len(rows)))
        rows = rows[start]
        rows[:, size] = length
    return rows


NORMALS = [(0, 1), (0, -1), (2, 1), (2, -1), (1, 1), (1, -1)]  # east west up down south north, as axis of the volumes (x, z, y) and direction
ALONG = [(1, 2), (1, 2), (0, 1), (0, 1), (0, 2), (0, 2)]       # axes a face grows along


def surface(block, cls, step, keep, own=None, deep=3, shift=(0, 0), dark=None):
    """Faces of a volume (x, z, y) that light reaches: rows x z y, block, direction, light, length, length.

    keep: columns whose faces are wanted. own: columns drawn by somebody else; only their walls towards the outside are made here.
    dark: block for the inside of caves. The rock no light reaches is not made, so a wall closes a cave where its light ends; without it one would see the sky through the hill."""
    solid, leaf, water = cls == SOLID, cls == LEAF, cls == WATER
    light = daylight(solid, leaf | water, step)
    full, out = solid | leaf, []
    seen = np.where(full, 0, light)
    cover = np.zeros(block.shape, np.uint8)  # cells of water above, for the ground of the sea
    if water.any():
        for y in range(block.shape[2] - 2, -1, -1):
            cover[:, :, y] = np.where(water[:, :, y + 1], np.minimum(cover[:, :, y + 1] + 1, 250), 0)
    want = full & keep[:, :, None] & (cover * step < 14)
    shut = ~full & ~water & (light == 0) & keep[:, :, None] if dark is not None else None
    free = own[:, :, None] & ~full & ~water if own is not None else None
    rim = np.zeros(keep.shape, bool)
    for axis in (0, 1):
        for by in (1, -1):
            near = np.zeros(keep.shape, bool)
            src, dst = [slice(None)] * 2, [slice(None)] * 2
            src[axis], dst[axis] = (slice(by, None), slice(None, -by)) if by > 0 else (slice(None, by), slice(-by, None))
            near[tuple(dst)] = keep[tuple(src)]
            rim |= keep & ~near
    for d, (axis, by) in enumerate(NORMALS):
        there = _shift(seen, axis, by, 0)
        face = want & (there > 0)
        if own is not None and axis < 2:  # walls of the finely drawn part that stand above the land around it
            face |= full & own[:, :, None] & _shift(np.broadcast_to(keep[:, :, None], full.shape), axis, by, False) & (there > 0)
        if axis < 2 and rim.any():  # skirts hide the seams between two sizes of cells
            top = np.zeros_like(face)
            lit = _shift(seen, 2, 1, 0) > 0
            for k in range(deep):
                top |= _shift(lit, 2, k, False) if k else lit
            face |= want & rim[:, :, None] & top & ~_shift(np.broadcast_to(keep[:, :, None], full.shape), axis, by, True)
        if shut is not None:
            wall = shut & ((there > 0) | _shift(free, axis, by, False) if own is not None and axis < 2 else there > 0)
            face, look = face | wall, np.where(shut, dark, block)
        else:
            look = block
        x, z, y = np.nonzero(face)
        rows = np.stack([x, z, y, look[x, z, y], np.full(len(x), d), np.maximum(there[x, z, y], 1) + 1 >> 1 << 1], 1).astype(np.int32)
        out.append(merge(rows, *ALONG[d], shift))
    top = water & ~_shift(water | full, 2, 1, False) & (_shift(light, 2, 1, 15) > 0) & keep[:, :, None]
    top &= np.logical_or.accumulate(top[:, :, ::-1], axis=2)[:, :, ::-1] & (np.cumsum(top[:, :, ::-1], axis=2)[:, :, ::-1] == 1)
    x, z, y = np.nonzero(top)
    sea = merge(np.stack([x, z, y, block[x, z, y] * 0, np.full(len(x), 2), _shift(light, 2, 1, 15)[x, z, y] + 1 >> 1 << 1], 1).astype(np.int32), 0, 1, shift)
    return np.concatenate(out), sea, light


FINE, MIDDLE = 240, 640  # half width in blocks of the square with whole blocks and of the one with cells of two blocks; the rest has cells of four
FLOOR = 32               # nothing below can be seen from above


def _reduce(block, cls, s):
    """Cells of s blocks: solid from two fifths on; the highest block gives the look."""
    if s == 1:
        return block, cls, np.ones(block.shape, np.uint8)
    a, b, h = (n // s for n in block.shape)
    cut = lambda v: v.reshape(a, s, b, s, h, s).transpose(0, 2, 4, 5, 1, 3)[:, :, :, ::-1].reshape(a, b, h, s ** 3)
    B, C = cut(block), cut(cls)
    solid, wet = (C == SOLID) | (C == LEAF), C == WATER
    first = lambda m, v: np.take_along_axis(v, m.argmax(-1)[..., None], -1)[..., 0]
    many = solid.sum(-1) >= .4 * s ** 3
    sea = ~many & (solid.sum(-1) + wet.sum(-1) >= .4 * s ** 3) & wet.any(-1)
    depth = np.where(sea, s - wet.argmax(-1) // (s * s), 1).astype(np.uint8)  # layers of the cell up to the surface
    return np.where(many, first(solid, B), 0).astype(np.uint16), np.where(many, first(solid, C), np.where(sea, WATER, AIR)).astype(np.uint8), depth


def cut(world, origin, size, center, chunks=None):
    """All that can be seen of a landscape round a finely drawn part (origin, size in blocks): header and bytes for the renderer."""
    reach = (chunks or world.plan["chunks"]) * 16
    mid = [int(center[0]) // 16 * 16, int(center[-1]) // 16 * 16]
    steps = [(1, FINE), (2, MIDDLE), (4, reach)] if reach > MIDDLE else [(1, FINE), (2, reach)] if reach > FINE else [(1, reach)]
    steps = [(s, -(-half // 16) * 16) for s, half in steps]
    snow, stone = world.entry(_SNOW), world.entry(_STONE)
    chunkset, tops = {}, FLOOR + 16
    for c in world.chunks:
        x, z = c[0] * 16 - mid[0], c[1] * 16 - mid[1]
        if max(abs(x + 8), abs(z + 8)) <= reach + 24:
            chunkset[c] = x, z
            tops = max([tops] + [(k[1] - 256 if k[1] > 127 else k[1]) * 16 + 16 for k in world.data[c] if k[0] == 47])
    H = tops - FLOOR
    vols = []
    for s, half in steps:
        n = (2 * half + 32) // s
        vols.append((np.zeros((n, n, H // s), np.uint16), np.zeros((n, n, H // s), np.uint8), np.ones((n, n, H // s), np.uint8)))
    side = 2 * reach // 2
    heights = np.full((side, side), FLOOR, np.int16)
    biome = np.zeros((side // 2, side // 2), np.int32)
    kinds = np.zeros(0, np.uint8)
    for c, (x, z) in chunkset.items():
        B = np.zeros((16, 16, H), np.uint16)
        for sy in range(FLOOR >> 4, tops >> 4):
            part = world.section(c, sy)
            if part:
                y = sy * 16 - FLOOR
                B[:, :, y:y + 16] = part[0]
        if len(kinds) < len(world.names):
            kinds = np.array([kind(e["id"]) for e in world.names], np.uint8)
        C = kinds[B]
        w = C == SNOW
        if w.any():
            C[w] = AIR
            under = _shift(w, 2, 1, False) & ((C == SOLID) | (C == LEAF))
            B[under], C[under] = snow, SOLID
        w = C[:, :, 0] == AIR   # a chasm deeper than the lowest layer
        B[:, :, 0][w], C[:, :, 0][w] = stone, SOLID
        full = (C == SOLID) | (C == LEAF)
        top = np.where(full.any(2), H - full[:, :, ::-1].argmax(2), 0) + FLOOR
        for (s, half), (VB, VC, VD) in zip(steps, vols):
            if max(abs(x + 8), abs(z + 8)) > half + 16:
                continue
            b, k, d = _reduce(B, C, s)
            a, e, m = (x + half + 16) // s, (z + half + 16) // s, 16 // s
            VB[a:a + m, e:e + m], VC[a:a + m, e:e + m], VD[a:a + m, e:e + m] = b, k, d
        if -reach <= x < reach and -reach <= z < reach:
            a, e = (x + reach) // 2, (z + reach) // 2
            heights[a:a + 8, e:e + 8] = top.reshape(8, 2, 8, 2).max((1, 3))
            bio = world.biomes(c)
            if bio is not None:
                level = np.minimum((np.maximum(top, 63)[2::4, 2::4] + 64) >> 4, bio.shape[2] - 1)
                biome[a // 2:a // 2 + 4, e // 2:e // 2 + 4] = np.take_along_axis(bio[2::4, 2::4], level[..., None], 2)[..., 0]
    faces, seas, plants, inner = [], [], [], None
    box = [origin[0] - mid[0], origin[2] - mid[1]]
    box += [box[0] + size[0], box[1] + size[2]]
    for (s, half), (VB, VC, VD) in zip(steps, vols):
        axis = (np.arange(VB.shape[0]) * s + s / 2) - half - 16
        X, Z = np.meshgrid(axis, axis, indexing="ij")
        keep = np.maximum(abs(X), abs(Z)) < half
        if s == steps[-1][0]:
            keep &= np.hypot(X, Z) < reach
        own = None
        if inner:
            keep &= np.maximum(abs(X), abs(Z)) > inner
        else:
            own = (X > box[0]) & (X < box[2]) & (Z > box[1]) & (Z < box[3])
            keep &= ~own
        inner = half
        f, w, light = surface(np.where(VC == WATER, VD, VB), VC, s, keep, own, shift=(-(half + 16) // s,) * 2, dark=stone)
        for rows, to in ((f, faces), (w, seas)):
            rows = np.concatenate([rows, np.full((len(rows), 1), s, np.int32)], 1)
            rows[:, 0] = rows[:, 0] * s - half - 16
            rows[:, 1] = rows[:, 1] * s - half - 16
            rows[:, 2] = rows[:, 2] * s + FLOOR + (rows[:, 3] - 1 if to is seas else 0)
            to.append(rows)
        if s == 1:
            x, z, y = np.nonzero((VC == PLANT) & keep[:, :, None] & (light > 0))
            o = np.ones(len(x), np.int32)
            plants.append(np.stack([x - half - 16, z - half - 16, y + FLOOR, VB[x, z, y], o * 6, light[x, z, y], o, o, o], 1).astype(np.int32))
    head = {"mid": mid, "reach": reach, "steps": steps, "parts": {}, "missing": world.missing}
    body, start = [], 0
    for name, rows in (("faces", faces), ("sea", seas), ("plants", plants)):
        rows = np.concatenate(rows) if rows else np.zeros((0, 9), np.int32)
        tile = TILE * rows[:, 8]
        tx, tz = rows[:, 0] // tile, rows[:, 1] // tile
        order = np.lexsort([rows[:, 3], rows[:, 4], tz, tx, rows[:, 8]])
        rows, tx, tz = rows[order], tx[order], tz[order]
        out = np.zeros(len(rows), np.dtype([("p", "<i2", 3), ("b", "<u2"), ("e", "u1", 4)]))
        out["p"], out["b"] = rows[:, [0, 2, 1]], rows[:, 3]
        out["e"] = rows[:, [6, 7, 4, 5]]
        key = np.stack([rows[:, 8], tx, tz, rows[:, 4]], 1)
        new = np.ones(len(rows), bool)
        new[1:] = (key[1:] != key[:-1]).any(1)
        at = np.flatnonzero(new)
        end = np.append(at[1:], len(rows))
        head["parts"][name] = {"start": start, "count": len(rows), "groups": [
            [int(v) for v in (*key[a], a, b - a, rows[a:b, 2].min(), rows[a:b, 2].max() + rows[a, 8] * (rows[a:b, 7].max() if rows[a, 4] in (0, 1, 4, 5) else 1))] for a, b in zip(at, end)]}
        body.append(out.tobytes())
        start += len(body[-1])
    ids, cells = np.unique(biome, return_inverse=True)
    head["biomes"] = [world.numbers.get(int(i), "minecraft:plains") for i in ids]
    head["unknown"] = [int(i) for i in ids if int(i) not in world.numbers]
    for name, a in (("heights", heights.astype("<i2")), ("biome", cells.reshape(biome.shape).astype(np.uint8))):
        head["parts"][name] = {"start": start, "side": a.shape[0]}
        body.append(a.tobytes())
        start += len(body[-1])
    used = np.unique(np.concatenate([r[:, 3] for r in faces + plants]))
    head["blocks"] = {int(i): world.names[i] for i in used}
    return head, b"".join(body)


_SNOW = b"\x0a\x00\x00\x08\x04\x00name\x0e\x00minecraft:snow\x0a\x06\x00states\x00\x00"
_STONE = _SNOW.replace(b"\x0e\x00minecraft:snow", b"\x0f\x00minecraft:stone")


def write(path, head, body):
    h = json.dumps(head, separators=(",", ":")).encode()
    h += b" " * (-(len(h) + 4) % 4)
    Path(path).write_bytes(struct.pack("<I", len(h)) + h + body)


SHAPE = 3  # goes up when the file for the renderer changes


def prepare(take, chunks, own=(), say=print):
    """Wide landscape round a take, from the cache or from Mojang's server: {url, chunks} for the scene."""
    chunks = max(8, min(96, int(chunks)))
    if take.get("dimension", "overworld") not in ("overworld", "minecraft:overworld") or take.get("empty"):
        raise packs.PackError("Fernsicht gibt es nur für die Oberwelt")
    version = bds.installed_dir() and bds.installed_dir().name
    mid = [int(take["center"][0]) // 16 * 16, int(take["center"][-1]) // 16 * 16]
    rules = hashlib.sha1(b"".join((p.root / f).read_bytes() for p in own if p.kind == "bp" for f in sorted(p.files) if f.split("/")[0] in ("features", "feature_rules", "biomes", "worldgen", "structures", "blocks", "dimensions"))).hexdigest()[:8]
    place = hashlib.sha1(json.dumps([version, str(take["seed"]), mid, rules]).encode()).hexdigest()[:16]
    key = hashlib.sha1(json.dumps([SHAPE, place, chunks, take["origin"], take["size"]]).encode()).hexdigest()[:16]
    f = CACHE / f"{key}.bin"
    if not f.exists():
        folder = next((d for d in sorted(CACHE.glob(place + "-*")) if (d / "plan.json").exists() and int(d.name.rsplit("-", 1)[1]) >= chunks), None)
        if not folder:
            n = len(pieces(take["center"], chunks)) * PIECE * PIECE
            say(f"Fernsicht: Mojangs Server erzeugt {n} Chunks, das dauert etwa {max(1, round(n / 110 / 60))} Minuten, danach nie wieder …")
            folder = generate(CACHE / f"{place}-{chunks}", take["seed"], take["center"], chunks, own=own, say=say)
        head, body = cut(World(folder), take["origin"], take["size"], take["center"], chunks)
        write(f, head, body)
    return {"url": f"/far/{key}.bin", "chunks": chunks}
