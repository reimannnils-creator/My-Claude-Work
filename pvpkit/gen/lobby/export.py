"""Baut die 10 Arenen und schreibt sie als Skript-Daten (Quader je 64x64-Kachel) ins Behavior Pack.

Aufruf:  python3 export.py                  alle Arenen (nur geaenderte neu)
         python3 export.py vulkan eis       nur diese neu bauen
"""
import base64
import importlib
import json
import math
import os
import sys
from concurrent.futures import ProcessPoolExecutor

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from common import C, FY  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(HERE))
SCRIPTS = os.path.join(ROOT, "src", "BP", "scripts")
CACHE = os.path.join(ROOT, "gen", "cache")
ICONS = os.path.join(ROOT, "src", "RP", "textures", "ui", "pvpkit")
SIZE = 320                     # 20x20 Chunks; Rand (0 und 319) bleibt fuer die Barriere frei
HEIGHT = 200
ORIGIN_Y = 30
ORIGIN_Z = 4096
TILE = 64
MAXVOL = 32768
REVISION = 4

ARENAS = [
    ("himmel", "Himmelsthron"), ("sakura", "Kirschblüte"), ("nacht", "Titanennacht"),
    ("vulkan", "Feuerschlund"), ("eis", "Frostreich"), ("dschungel", "Dschungeltempel"),
    ("wueste", "Pharaonengrab"), ("atlantis", "Atlantis"), ("piraten", "Piratenbucht"), ("burg", "Königsburg"),
]

# Vorschaubild: (Auge, Ziel, Oeffnungswinkel), Nebel (Farbe, Beginn, Ende, Staerke), Himmel (oben, unten)
VIEW = ((C + 150, FY + 125, C + 205), (C, FY, C + 5), 58)
LOOK = {
    "himmel": (((188, 214, 255), 220, 900, 0.6), ((86, 140, 228), (205, 225, 250))),
    "sakura": (((243, 198, 218), 100, 600, 0.8), ((150, 170, 235), (250, 215, 230))),
    "nacht": (((40, 20, 66), 80, 500, 0.85), ((8, 4, 20), (52, 26, 80))),
    "vulkan": (((90, 28, 16), 120, 600, 0.8), ((24, 8, 8), (132, 44, 18))),
    "eis": (((190, 224, 245), 140, 700, 0.75), ((88, 130, 196), (214, 238, 250))),
    "dschungel": (((150, 196, 150), 130, 650, 0.7), ((96, 160, 214), (196, 228, 200))),
    "wueste": (((238, 196, 140), 150, 700, 0.7), ((104, 150, 214), (250, 214, 160))),
    "atlantis": (((62, 150, 168), 100, 600, 0.75), ((20, 74, 120), (110, 196, 204))),
    "piraten": (((236, 160, 120), 150, 700, 0.7), ((70, 92, 158), (250, 180, 120))),
    "burg": (((170, 190, 214), 170, 800, 0.65), ((98, 138, 206), (214, 224, 236))),
}

# brauchen Halt oder laufen weg: erst setzen, wenn alles andere steht
FRAGILE = ("short_grass", "fern", "poppy", "dandelion", "cornflower", "oxeye_daisy", "azure_bluet", "allium",
           "pink_tulip", "lily_of_the_valley", "pink_petals", "bamboo", "waterlily", "lantern", "soul_lantern",
           "iron_chain", "end_rod", "cave_vines_body_with_berries", "cave_vines_head_with_berries", "water",
           "flowing_water", "lava", "flowing_lava", "amethyst_cluster", "light_block_15", "deadbush", "dead_bush",
           "snow_layer", "torch", "soul_torch", "moss_carpet", "vine", "kelp", "seagrass")

PASSABLE = ("air", "short_grass", "fern", "poppy", "dandelion", "cornflower", "oxeye_daisy", "azure_bluet", "allium",
            "pink_tulip", "lily_of_the_valley", "pink_petals", "light_block_15", "moss_carpet", "deadbush", "dead_bush")
UNSAFE = ("air", "water", "flowing_water", "lava", "flowing_lava", "magma", "powder_snow", "cactus", "campfire",
          "soul_campfire", "fire", "soul_fire") + PASSABLE


def boxes_for(arr):
    """gierige Quader je Palettenindex; arr = 64x200x64-Ausschnitt."""
    out = []
    a = arr.copy()
    xs, ys, zs = np.nonzero(a)
    order = np.lexsort((xs, zs, ys))
    sx, sz = a.shape[0], a.shape[2]
    for i in order:
        x, y, z = int(xs[i]), int(ys[i]), int(zs[i])
        k = a[x, y, z]
        if not k:
            continue
        x1 = x + 1
        while x1 < sx and a[x1, y, z] == k:
            x1 += 1
        z1 = z + 1
        while z1 < sz and (a[x:x1, y, z1] == k).all():
            z1 += 1
        y1 = y + 1
        area = (x1 - x) * (z1 - z)
        while y1 < a.shape[1] and area * (y1 + 1 - y) <= MAXVOL and (a[x:x1, y1, z:z1] == k).all():
            y1 += 1
        a[x:x1, y:y1, z:z1] = 0
        out.append((x, y, z, x1 - x, y1 - y, z1 - z, int(k)))
    return out


def encode(boxes):
    """48 Bit je Quader: x6 z6 y8 (dx-1)6 (dy-1)8 (dz-1)6 pal8 -> 8 Base64-Zeichen."""
    buf = bytearray()
    for x, y, z, dx, dy, dz, p in boxes:
        n = 0
        for val, bits in ((x, 6), (z, 6), (y, 8), (dx - 1, 6), (dy - 1, 8), (dz - 1, 6), (p, 8)):
            assert 0 <= val < (1 << bits), (val, bits)
            n = (n << bits) | val
        buf += n.to_bytes(6, "big")
    return base64.b64encode(bytes(buf)).decode("ascii")


def tiles(arr, names=None):
    res = []
    total = 0
    for tz in range(SIZE // TILE):
        for tx in range(SIZE // TILE):
            sub = arr[tx * TILE:(tx + 1) * TILE, :, tz * TILE:(tz + 1) * TILE]
            if not sub.any():
                continue
            bx = boxes_for(sub)
            if names:
                # erst Stehendes (von unten), dann Haengendes (von oben), Fluessiges zuletzt
                def key(b):
                    name = names[b[6]]
                    if "water" in name or "lava" in name:
                        return (2, -b[1])
                    if name in ("iron_chain", "lantern", "soul_lantern") or name.startswith("cave_vines"):
                        return (1, -(b[1] + b[4]), 1 if name.endswith("lantern") else 0)
                    return (0, b[1])
                bx.sort(key=key)
            total += len(bx)
            res.append([tx, tz, encode(bx)])
    return res, total


def yaw(x, z, cx, cz):
    return round(math.degrees(math.atan2(-(cx - x), (cz - z))), 1)


def find_spawns(v, names, want=8):
    """Freie, feste Plaetze im Ring um die Mitte, je Himmelsrichtung einer."""
    def name(x, y, z):
        return names[v.a[x, y, z]]

    def good(x, y, z):
        for dx in (-1, 0, 1):
            for dz in (-1, 0, 1):
                if name(x + dx, y, z + dz) in UNSAFE:
                    return False
        return all(name(x + dx, y + h, z + dz) in PASSABLE
                   for dx in (-1, 0, 1) for dz in (-1, 0, 1) for h in (1, 2)) and all(
            name(x, y + h, z) in PASSABLE for h in range(1, 7))

    out = []
    radii = [34, 36, 32, 38, 30, 40, 28, 42, 26, 44, 24, 46, 22, 48, 50, 52, 54, 56, 20, 58, 60]
    for k in range(want):
        base = 2 * math.pi * k / want + math.pi / want
        found = None
        for r in radii:
            for off in (0, 0.07, -0.07, 0.14, -0.14, 0.21, -0.21, 0.3, -0.3):
                x = int(round(C + r * math.cos(base + off)))
                z = int(round(C + r * math.sin(base + off)))
                for y in range(FY + 3, FY - 3, -1):
                    if good(x, y, z):
                        found = (x, y + 1, z)
                        break
                if found:
                    break
            if found:
                break
        if found:
            out.append(found)
    return out


def build(job):
    index, ident, name = job
    v, info = importlib.import_module(ident).build()
    v.a = v.a[:SIZE, :, :SIZE].copy()
    v.w = SIZE
    v.a[0], v.a[SIZE - 1], v.a[:, :, 0], v.a[:, :, SIZE - 1] = 0, 0, 0, 0
    v.hollow()
    for x, y, z in info["lights"]:                 # unsichtbare Lichtquellen an den Nebellichtern
        if v.inside(x, y, z) and v.empty(x, y, z):
            v.set(x, y, z, "light_block_15")

    pal = [(n, dict(st)) for n, st in v.pal]
    names = [n.split(":")[1] for n, _ in pal]
    assert len(pal) <= 256, len(pal)
    spawns = find_spawns(v, names)
    assert len(spawns) >= 6, (ident, "zu wenige Spawns", len(spawns))

    fragile_ids = np.array([i for i, n in enumerate(names) if n in FRAGILE], dtype=v.a.dtype)
    is_fragile = np.isin(v.a, fragile_ids)
    t_solid, n_solid = tiles(np.where(is_fragile, 0, v.a))
    t_frag, n_frag = tiles(np.where(is_fragile, v.a, 0), names=names)

    occ = np.nonzero(v.a.any(axis=1))
    diameter = int(max(occ[0].max() - occ[0].min(), occ[1].max() - occ[1].min()) + 1)
    blocks = int((v.a != 0).sum())
    origin = (index * 640, ORIGIN_Y, ORIGIN_Z)

    with open(os.path.join(SCRIPTS, f"arena_{ident}.js"), "w") as f:
        f.write("// Automatisch erzeugt von gen/lobby/export.py\n")
        f.write("export const PALETTE = " + json.dumps(pal, separators=(",", ":")) + ";\n")
        f.write("export const SOLID = " + json.dumps(t_solid, separators=(",", ":")) + ";\n")
        f.write("export const FRAGILE = " + json.dumps(t_frag, separators=(",", ":")) + ";\n")

    def world(x, y, z):
        return {"x": origin[0] + x + 0.5, "y": origin[1] + y, "z": origin[2] + z + 0.5}
    pts = []
    for x, y, z in spawns:
        s = world(x, y, z)
        s["yaw"] = yaw(x, z, C, C)
        pts.append(s)
    meta = {
        "id": ident, "key": ident, "name": name,
        "origin": {"x": origin[0], "y": origin[1], "z": origin[2]},
        "size": {"x": SIZE, "y": HEIGHT, "z": SIZE}, "spawns": pts, "killY": origin[1] + FY - 12,
        "lights": [world(*p) for p in info["lights"]], "blocks": blocks,
    }
    # Stichproben fuer den Servertest (nur feste Bloecke, je Sorte bis zu 3)
    sample = []
    rng = np.random.default_rng(index)
    for i, (n, st) in enumerate(pal):
        if i == 0 or names[i] in ("water", "flowing_water", "lava", "flowing_lava", "air"):
            continue
        pos = np.argwhere(v.a == i)
        if not len(pos):
            continue
        for x, y, z in pos[rng.choice(len(pos), min(3, len(pos)), replace=False)]:
            sample.append([int(x), int(y), int(z), n, st])

    # Vorschaubild fuer die Oberflaeche
    from PIL import Image
    from render import render
    fog, sky = LOOK[ident]
    big = os.path.join(CACHE, f"{ident}_total.png")
    render(v, *VIEW[:2], big, fov=VIEW[2], fog=fog, sky=sky, size=(1280, 720))
    Image.open(big).resize((320, 180), Image.LANCZOS).convert("RGB").save(os.path.join(ICONS, f"arena_{ident}.png"))

    info_line = (f"{ident}: {blocks} Bloecke, {len(pal)} Sorten, {n_solid}+{n_frag} Quader, Durchmesser {diameter}, "
                 f"{len(spawns)} Spawns")
    return {"meta": meta, "check": sample, "info": info_line}


def main():
    os.makedirs(CACHE, exist_ok=True)
    os.makedirs(ICONS, exist_ok=True)
    only = sys.argv[1:]
    jobs = []
    for index, (ident, name) in enumerate(ARENAS):
        if not os.path.exists(os.path.join(HERE, ident + ".py")):
            continue
        cached = os.path.join(CACHE, ident + ".json")
        if ident in only or (not only and (not os.path.exists(cached)
                             or os.path.getmtime(cached) < os.path.getmtime(os.path.join(HERE, ident + ".py")))):
            jobs.append((index, ident, name))
    with ProcessPoolExecutor(max_workers=max(1, min(len(jobs), os.cpu_count() or 1))) as pool:
        for job, res in zip(jobs, pool.map(build, jobs)):
            print(res["info"], flush=True)
            with open(os.path.join(CACHE, job[1] + ".json"), "w") as f:
                json.dump(res, f)

    done = []
    for ident, name in ARENAS:
        cached = os.path.join(CACHE, ident + ".json")
        if os.path.exists(cached):
            done.append((ident, json.load(open(cached))))
    with open(os.path.join(SCRIPTS, "maps.js"), "w", encoding="utf-8") as f:
        f.write("// Automatisch erzeugt von gen/lobby/export.py\n")
        for ident, _ in done:
            f.write(f'import * as {ident} from "./arena_{ident}.js";\n')
        f.write(f"export const MAP_REVISION = {REVISION};\n")
        f.write(f"export const TILE = {TILE};\n")
        f.write("export const ARENAS = " + json.dumps([d["meta"] for _, d in done], ensure_ascii=False,
                                                      separators=(",", ":")) + ";\n")
        f.write("export const DATA = { " + ", ".join(i for i, _ in done) + " };\n")
    with open(os.path.join(ROOT, "gen", "map_check.json"), "w") as f:
        json.dump({ident: d["check"] for ident, d in done}, f)
    print("Arenen:", len(done))


if __name__ == "__main__":
    main()
