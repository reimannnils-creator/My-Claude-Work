"""Pack icon: villager face with a speech bubble, pixel art (32x32 grid, scaled to 256x256)."""
import sys
from PIL import Image

G = 32
img = Image.new("RGBA", (G, G), (0, 0, 0, 0))
px = img.load()


def rect(x0, y0, x1, y1, c):
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            if 0 <= x < G and 0 <= y < G:
                px[x, y] = c


# background: emerald green tile with darker frame
rect(0, 0, 31, 31, (31, 99, 52, 255))
for i in range(G):
    for j in range(G):
        if (i * 7 + j * 3) % 11 == 0:
            px[i, j] = (38, 116, 62, 255)
rect(0, 0, 31, 0, (18, 64, 33, 255)); rect(0, 31, 31, 31, (18, 64, 33, 255))
rect(0, 0, 0, 31, (18, 64, 33, 255)); rect(31, 0, 31, 31, (18, 64, 33, 255))

skin, skin_d, skin_l = (189, 139, 114, 255), (160, 110, 88, 255), (207, 160, 134, 255)
hair, brow, eye_w, eye_g = (74, 52, 36, 255), (58, 38, 26, 255), (235, 235, 235, 255), (41, 140, 63, 255)
robe = (110, 74, 48, 255)
# head (wide villager head, 12 wide x 14 high)
rect(4, 9, 17, 24, skin)
rect(4, 9, 17, 11, hair)          # hair band
rect(4, 12, 4, 13, hair); rect(17, 12, 17, 13, hair)
rect(6, 15, 9, 15, brow); rect(12, 15, 15, 15, brow)    # unibrow pieces
rect(6, 16, 7, 17, eye_w); rect(8, 16, 9, 17, eye_g)      # eyes
rect(12, 16, 13, 17, eye_g); rect(14, 16, 15, 17, eye_w)
rect(10, 15, 11, 22, skin_d)      # big nose
rect(9, 19, 12, 23, skin_d)
rect(10, 23, 11, 23, (130, 88, 70, 255))
rect(5, 22, 8, 22, skin_l); rect(13, 22, 16, 22, skin_l)
rect(6, 24, 15, 24, (140, 96, 76, 255))   # mouth line
rect(2, 25, 19, 31, robe)          # robe / shoulders
rect(9, 25, 12, 31, (92, 60, 39, 255))
# speech bubble
white, edge = (250, 248, 240, 255), (40, 40, 40, 255)
rect(17, 2, 30, 9, white)
rect(16, 3, 16, 8, white); rect(31, 3, 31, 8, white)
rect(17, 1, 30, 1, edge); rect(17, 10, 30, 10, edge)
rect(15, 3, 15, 8, edge); rect(31, 3, 31, 8, edge) if False else None
px[16, 2] = edge; px[16, 9] = edge; px[31, 2] = edge; px[31, 9] = edge
rect(17, 11, 18, 11, white); px[16, 12] = white; px[16, 11] = edge; px[19, 11] = edge; px[17, 12] = edge; px[15, 12] = edge
for x in (20, 23, 26):             # "..."
    rect(x, 5, x + 1, 6, (60, 60, 60, 255))
out = img.resize((256, 256), Image.NEAREST)
out.save(sys.argv[1] if len(sys.argv) > 1 else "pack_icon.png")
