"""Vorschau-Renderer: perspektivische Voxelbilder mit den Durchschnittsfarben der Vanilla-Texturen.

Zum Pruefen der Bauform (kein Spielbild: keine Texturmuster, kein echtes Licht).
"""
import json
import math
import os
import re

import numpy as np
from PIL import Image, ImageDraw

from voxel import is_see_through

RP = os.path.expanduser("~/.cache/packlab/vanilla/resource_pack")


def _load_json(path):
    text = open(path, encoding="utf-8").read()
    text = re.sub(r"^\s*//.*$", "", text, flags=re.M)
    return json.loads(text)


class Colors:
    def __init__(self):
        self.blocks = _load_json(RP + "/blocks.json")
        self.terrain = _load_json(RP + "/textures/terrain_texture.json")["texture_data"]
        self.cache = {}

    def avg(self, path):
        for ext in (".png", ".tga", ".jpg"):
            f = os.path.join(RP, path + ext)
            if os.path.exists(f):
                a = np.asarray(Image.open(f).convert("RGBA"), float)
                a = a[: a.shape[1]]
                w = a[..., 3] > 8
                if not w.any():
                    return (128, 128, 128)
                return tuple(a[..., :3][w].mean(axis=0))
        return None

    FIXED = {"grass_block": (110, 160, 62), "water": (52, 100, 200), "short_grass": (98, 150, 52),
             "fern": (86, 140, 50), "cherry_leaves": (235, 172, 198), "azalea_leaves": (92, 124, 46),
             "azalea_leaves_flowered": (112, 128, 68), "oak_leaves": (62, 120, 34), "mangrove_leaves": (72, 130, 36),
             "spruce_leaves": (52, 92, 52), "light_block_15": (0, 0, 0), "pink_petals": (240, 160, 200),
             "moss_block": (89, 110, 45), "moss_carpet": (89, 110, 45), "sea_lantern": (200, 232, 224),
             "end_rod": (250, 240, 225), "jungle_leaves": (72, 140, 34), "dirt_with_roots": (144, 104, 76),
             "dark_oak_leaves": (48, 96, 30), "acacia_leaves": (92, 130, 40), "birch_leaves": (96, 130, 70),
             "vine": (58, 108, 34), "kelp": (70, 120, 50), "seagrass": (60, 130, 60), "iron_chain": (60, 64, 80), "waterlily": (40, 110, 40)}

    def get(self, name):
        n = name.split(":")[-1]
        if n in self.cache:
            return self.cache[n]
        col = self.FIXED.get(n)
        if col is None:
            tex = self.blocks.get(n, {}).get("textures")
            if tex is None:
                for suf in ("_slab", "_stairs", "_fence", "_wall", "_carpet"):
                    if n.endswith(suf):
                        stem = n[: -len(suf)]
                        for cand in (stem, stem + "s", stem + "_planks", stem + "_block"):
                            if cand in self.blocks:
                                tex = self.blocks[cand].get("textures")
                                break
            if isinstance(tex, dict):
                tex = tex.get("up") or tex.get("side") or next(iter(tex.values()))
            if tex is not None:
                entry = self.terrain.get(tex, {}).get("textures")
                if isinstance(entry, list):
                    entry = entry[0]
                if isinstance(entry, dict):
                    entry = entry.get("path")
                if entry:
                    col = self.avg(entry)
        if col is None:
            col = (255, 0, 255)
            print("  (keine Farbe fuer", n, ")")
        self.cache[n] = col
        return col


EMISSIVE = ("sea_lantern", "glowstone", "shroomlight", "froglight", "end_rod", "lantern", "cave_vines", "beacon")


def shape(n):
    n = n.split(":")[-1]
    if n.endswith("_slab"):
        return (0, 1), (0, 0.5), (0, 1)
    if n.endswith("_fence") or n in ("iron_chain", "end_rod", "bamboo"):
        return (0.35, 0.65), (0, 1), (0.35, 0.65)
    if n.endswith("_wall"):
        return (0.25, 0.75), (0, 1), (0.25, 0.75)
    if "lantern" in n and n != "sea_lantern":
        return (0.3, 0.7), (0, 0.55), (0.3, 0.7)
    if n in ("poppy", "dandelion", "allium", "azure_bluet", "cornflower", "lily_of_the_valley", "oxeye_daisy",
             "pink_tulip", "short_grass", "fern", "hanging_roots", "amethyst_cluster", "cave_vines_body_with_berries",
             "cave_vines_head_with_berries"):
        return (0.25, 0.75), (0, 0.7), (0.25, 0.75)
    if n in ("pink_petals", "moss_carpet", "waterlily"):
        return (0, 1), (0, 0.1), (0, 1)
    return (0, 1), (0, 1), (0, 1)


def render(vox, eye, target, out, fov=60, size=(1600, 900), fog=((150, 185, 230), 250, 800, 0.85),
           sky=((88, 140, 225), (190, 215, 245)), ss=2):
    colors = Colors()
    a = vox.a
    names = [n for n, _ in vox.pal]
    skip = np.array([n.endswith(":air") or "light_block" in n for n in names])
    clear = np.array([is_see_through(n) for n in names])
    col = np.array([(0, 0, 0) if skip[i] else colors.get(n) for i, n in enumerate(names)], float)
    emis = np.array([any(e in n for e in EMISSIVE) for n in names])
    boxes = np.array([shape(n) for n in names], float)     # (p, 3, 2)

    eye = np.asarray(eye, float)
    fwd = np.asarray(target, float) - eye
    fwd /= np.linalg.norm(fwd)
    right = np.cross(fwd, (0, 1, 0))
    right /= np.linalg.norm(right)
    up = np.cross(right, fwd)
    W, H = size[0] * ss, size[1] * ss
    focal = (W / 2) / math.tan(math.radians(fov) / 2)

    occ = ~skip[a]
    opaque = occ & ~clear[a]
    faces = []
    for axis, sign, light in ((1, 1, 1.0), (1, -1, 0.5), (0, 1, 0.80), (0, -1, 0.66), (2, 1, 0.88), (2, -1, 0.72)):
        nb_op = np.roll(opaque, -sign, axis=axis)
        nb_id = np.roll(a, -sign, axis=axis)
        edge = [slice(None)] * 3
        edge[axis] = -1 if sign == 1 else 0
        nb_op[tuple(edge)] = False
        nb_id[tuple(edge)] = 0
        vis = occ & ~nb_op & ~(occ & (nb_id == a))
        # nicht volle Formen immer zeichnen
        partial = np.array([not np.allclose(b, ((0, 1), (0, 1), (0, 1))) for b in boxes])
        vis |= occ & partial[a] & ~nb_op
        pos = np.argwhere(vis)
        ids = a[vis]
        if not len(pos):
            continue
        b = boxes[ids]                       # (m,3,2)
        u, v = [k for k in range(3) if k != axis]
        corners = np.empty((len(pos), 4, 3))
        for c, (iu, iv) in enumerate(((0, 0), (1, 0), (1, 1), (0, 1))):
            corners[:, c, axis] = pos[:, axis] + b[:, axis, 1 if sign == 1 else 0]
            corners[:, c, u] = pos[:, u] + b[:, u, iu]
            corners[:, c, v] = pos[:, v] + b[:, v, iv]
        centre = corners.mean(axis=1)
        to_eye = eye - centre
        front = to_eye[:, axis] * sign > 0
        rel = corners[front] - eye
        ids, centre = ids[front], centre[front]
        cz = rel @ fwd
        ok = (cz > 0.5).all(axis=1)
        rel, ids, centre, cz = rel[ok], ids[ok], centre[ok], cz[ok]
        sx = W / 2 + (rel @ right) / cz * focal
        sy = H / 2 - (rel @ up) / cz * focal
        on = (sx.max(axis=1) >= 0) & (sx.min(axis=1) < W) & (sy.max(axis=1) >= 0) & (sy.min(axis=1) < H)
        sx, sy, ids, centre = sx[on], sy[on], ids[on], centre[on]
        dist = np.linalg.norm(centre - eye, axis=1)
        e = emis[ids]
        rgb = col[ids] * np.where(e, 1.18, light)[:, None]
        jitter = ((centre[:, 0].astype(int) * 73 + centre[:, 1].astype(int) * 179
                   + centre[:, 2].astype(int) * 283) % 11 - 5) / 110.0
        rgb = rgb * (1 + np.where(e, 0, jitter))[:, None]
        t = np.clip((dist - fog[1]) / (fog[2] - fog[1]), 0, 1) * fog[3]
        t = np.where(e, t * 0.35, t)
        rgb = rgb * (1 - t)[:, None] + np.array(fog[0], float) * t[:, None]
        faces.append((dist, np.stack([sx, sy], axis=2), np.clip(rgb, 0, 255).astype(np.uint8), e))

    grad = np.linspace(0, 1, H)[:, None]
    bg = np.array(sky[0], float) * (1 - grad) + np.array(sky[1], float) * grad
    img = Image.fromarray(np.repeat(bg[:, None, :], W, axis=1).astype(np.uint8), "RGB")
    draw = ImageDraw.Draw(img)
    glow = Image.new("RGB", (W // 8, H // 8), (0, 0, 0))
    gd = ImageDraw.Draw(glow)
    dist = np.concatenate([f[0] for f in faces])
    quads = np.concatenate([f[1] for f in faces])
    rgbs = np.concatenate([f[2] for f in faces])
    es = np.concatenate([f[3] for f in faces])
    order = np.argsort(-dist)
    quads_l = quads[order].reshape(-1, 8).tolist()
    rgb_l = [tuple(c) for c in rgbs[order].tolist()]
    for q, c, e in zip(quads_l, rgb_l, es[order].tolist()):
        draw.polygon(q, fill=c)
        if e:
            gd.polygon([p / 8 for p in q], fill=c, outline=c)
    from PIL import ImageChops, ImageFilter
    halo = glow.filter(ImageFilter.GaussianBlur(5 * ss / 2)).resize((W, H), Image.BILINEAR)
    img = ImageChops.screen(img, halo)
    img.resize(size, Image.LANCZOS).save(out)
    return len(dist)
