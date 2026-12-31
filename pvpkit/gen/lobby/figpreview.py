"""Figuren einzeln rendern (Vorderansicht 3/4): python3 figpreview.py ausgabe fig1 fig2 ..."""
import sys, math
sys.path.insert(0, ".")
from voxel import Vox
from render import render
import figures as F
from himmel import GOLD
from PIL import Image

ST = ["andesite", "polished_andesite", "polished_diorite", "diorite", "calcite", "smooth_quartz", "white_concrete"]
GL = ("flat", "sea_lantern")
base = (60, 2, 60)
face = (0.35, 1.0)
FIG = {
    "knight": lambda v: F.knight(v, base, face, 36, ST, GOLD, ["blue_terracotta", "blue_concrete", "blue_concrete", "light_blue_concrete"], ["light_gray_concrete", "smooth_stone", "white_concrete"], GL),
    "angel": lambda v: F.angel(v, base, face, 34, ST, GOLD, ["light_gray_concrete", "calcite", "white_wool", "white_concrete"], GOLD, ["light_blue_concrete", "packed_ice", "white_concrete"], GL),
    "archer": lambda v: F.archer(v, base, face, 36, ST, ["green_terracotta", "green_concrete", "lime_terracotta", "moss_block"], ["brown_terracotta", "packed_mud", "sandstone"], ["dark_oak_wood", "stripped_dark_oak_wood", "spruce_planks"], GL),
    "wizard": lambda v: F.wizard(v, base, face, 32, ["blue_terracotta", "blue_concrete", "cyan_terracotta", "light_blue_terracotta"], GOLD, ["brown_terracotta", "packed_mud", "sandstone"], ["light_gray_wool", "white_wool"], ["spruce_wood", "stripped_spruce_wood"], ("flat", "pearlescent_froglight"), GL),
    "samurai": lambda v: F.samurai(v, base, face, 38, ["black_concrete", "deepslate_tiles", "red_nether_brick", "red_terracotta", "red_concrete"], ["yellow_terracotta", "gold_block"], ["black_wool", "gray_terracotta", "gray_concrete"], ["brown_terracotta", "packed_mud", "sandstone"], ["light_gray_concrete", "smooth_stone", "white_concrete"], GL),
    "fox": lambda v: F.fox(v, base, face, 34, ["brown_terracotta", "orange_terracotta", "orange_concrete", "orange_wool", "yellow_terracotta"], ["light_gray_concrete", "white_wool", "white_concrete"], ["black_concrete", "brown_concrete"], ("flat", "verdant_froglight"), ("flat", "ochre_froglight")),
    "koi": lambda v: F.koi(v, [(72, 25, 60), (68, 32, 60), (61, 33, 60), (54, 26, 60), (51, 16, 60), (52, 9, 60)], 6.0, ["light_gray_concrete", "white_wool", "white_concrete"], ["orange_terracotta", "orange_concrete", "orange_wool"], ["black_concrete", "gray_concrete"], seed=45),
    "lion": lambda v: F.lion(v, base, face, 20, ["deepslate", "tuff", "andesite", "stone", "polished_andesite", "diorite"], ["cobbled_deepslate", "tuff", "polished_tuff", "stone"], ("flat", "shroomlight"), ["yellow_terracotta", "gold_block"]),
}
tiles = []
for n in sys.argv[2:]:
    v = Vox(121, 90, seed=3)
    FIG[n](v)
    v.hollow()
    out = f"/home/claude/pvpkit/out/f_{n}.png"
    render(v, (60 + 24, 30, 60 + 56), (60, 20, 60), out, fov=50, size=(600, 600), fog=((188, 214, 255), 400, 900, 0.2))
    tiles.append(Image.open(out))
cols = min(4, len(tiles))
sheet = Image.new("RGB", (600 * cols, 600 * math.ceil(len(tiles) / cols)))
for i, t in enumerate(tiles):
    sheet.paste(t, (600 * (i % cols), 600 * (i // cols)))
sheet.save(sys.argv[1])
