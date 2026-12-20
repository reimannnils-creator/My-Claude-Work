"""Own Minecraft-style 16x16 textures v2: built on vanilla templates/materials (wool, leaves, ender pearl, nether star, mushroom stew),
recolored by brightness ramp + painted forms (Vanilla+ method of the minecraft-texture-artist skill). Output next to this file.
Run from XX_animations/: python3 textures_own/paint2.py  (needs assets/minecraft/textures from pipeline/download_textures.sh)."""
from PIL import Image
import pathlib, colorsys
HERE = pathlib.Path(__file__).resolve().parent
T = HERE.parent / 'assets/minecraft/textures'
def ld(n): return Image.open(T / n).convert('RGBA').crop((0, 0, 16, 16))
def hexc(h): return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))
def lum(p): return (0.3 * p[0] + 0.59 * p[1] + 0.11 * p[2]) / 255
def ramp(lst):
    cs = [hexc(c) for c in lst]
    def f(l):
        x = min(.999, max(0, l)) * (len(cs) - 1); i = int(x); a = cs[i]; b = cs[min(i + 1, len(cs) - 1)]; k = x - i
        return tuple(int(a[j] + (b[j] - a[j]) * k) for j in range(3))
    return f
def recolor(im, rp, lo=None, hi=None):
    """map brightness of template pixels onto ramp (normalised to template min/max)"""
    px = [(x, y) for y in range(16) for x in range(16) if im.getpixel((x, y))[3]]
    ls = [lum(im.getpixel(p)) for p in px]; mn, mx = min(ls), max(ls)
    out = im.copy()
    for (x, y), l in zip(px, ls):
        out.putpixel((x, y), rp((l - mn) / max(1e-6, mx - mn)) + (255,))
    return out
def shade_edges(im, outline):
    """dark outline around the silhouette (Vanilla item look) + top-left light"""
    W = 16; src = im.copy(); out = im.copy()
    def opaque(x, y): return 0 <= x < W and 0 <= y < W and src.getpixel((x, y))[3] > 0
    for y in range(W):
        for x in range(W):
            if not opaque(x, y) and any(opaque(x + dx, y + dy) for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))): out.putpixel((x, y), outline + (255,))
    return out
OUT_RED = hexc('#3a1018'); OUT_DK = hexc('#1d1d24')
def mask_from(rows, ch='X'):
    m = Image.new('RGBA', (16, 16), (0, 0, 0, 0))
    for y, r in enumerate(rows):
        for x, c in enumerate(r):
            if c != '.': m.putpixel((x, y), (255, 255, 255, 255))
    return m
def fill_from(mask, tex_im, light=1.0):
    out = Image.new('RGBA', (16, 16), (0, 0, 0, 0))
    for y in range(16):
        for x in range(16):
            if mask.getpixel((x, y))[3]:
                p = tex_im.getpixel((x, y)); out.putpixel((x, y), tuple(min(255, int(v * light)) for v in p[:3]) + (255,))
    return out
def lightshade(im):
    """Minecraft light from top left on filled forms"""
    src = im.copy(); out = im.copy()
    def op(x, y): return 0 <= x < 16 and 0 <= y < 16 and src.getpixel((x, y))[3] > 0
    for y in range(16):
        for x in range(16):
            p = src.getpixel((x, y))
            if not p[3]: continue
            f = 1.0
            if not op(x, y - 1) or not op(x - 1, y): f = 1.13
            if not op(x, y + 1) or not op(x + 1, y): f = .78
            out.putpixel((x, y), tuple(max(0, min(255, int(v * f))) for v in p[:3]) + (255,))
    return out
red = ld('block/red_wool.png'); white = ld('block/white_wool.png'); green = ld('block/green_wool.png'); yellow = ld('block/yellow_wool.png')
# 1 santa hat: painted form, fill = real wool textures
hat = mask_from([
 '................',
 '..........XXX...',
 '.........XXXXX..',
 '.........XXXXX..',
 '..........XXX...',
 '........XXXX....',
 '.......XXXXX....',
 '......XXXXXX....',
 '.....XXXXXXX....',
 '....XXXXXXXX....',
 '...XXXXXXXXX....',
 '..XXXXXXXXXXX...',
 '.XXXXXXXXXXXXX..',
 '.XXXXXXXXXXXXX..',
 '................',
 '................'])
img = fill_from(hat, red, 1.0)
for y in range(16):
    for x in range(16):
        if hat.getpixel((x, y))[3] and (y >= 12 or (y <= 4 and x >= 9)): img.putpixel((x, y), white.getpixel((x, y)))
img = shade_edges(lightshade(img), OUT_RED); img.save(HERE / 'santa_hat.png')
# 2 candy cane: along the stick diagonal with a hook
cane = Image.new('RGBA', (16, 16), (0, 0, 0, 0))
pts = [(3, 14), (4, 13), (5, 12), (6, 11), (7, 10), (8, 9), (9, 8), (10, 7), (11, 6), (11, 5), (11, 4), (10, 3), (9, 2), (8, 2), (7, 3)]
for i, (x, y) in enumerate(pts):
    c = hexc('#e23b45') if (i // 2) % 2 == 0 else hexc('#f5f5f5')
    cane.putpixel((x, y), c + (255,)); cane.putpixel((x + (1 if i < 8 else 0), y + (0 if i < 8 else 1) if i < 11 else y), c + (255,)) if i < 11 else None
cane = shade_edges(lightshade(cane), OUT_RED); cane.save(HERE / 'candy_cane.png')
# 3 ornament: ender pearl template recolored
pearl = ld('item/ender_pearl.png')
orn = recolor(pearl, ramp(['#4a0a12', '#8f1620', '#c8202a', '#ec4a52', '#ffd6d6']))
for (x, y, c) in [(6, 1, '#c9961a'), (7, 1, '#ffd23f'), (8, 1, '#ffd23f'), (9, 1, '#c9961a'), (7, 0, '#8a5a0a'), (8, 0, '#8a5a0a')]: orn.putpixel((x, y), hexc(c) + (255,))
orn.save(HERE / 'ornament.png')
# 4 snowflake / 5 star from nether star
star_t = ld('item/nether_star.png')
snow = recolor(star_t, ramp(['#2f6c96', '#6fb8e8', '#bfe6ff', '#ffffff'])); snow.save(HERE / 'snowflake.png')
gold = recolor(star_t, ramp(['#8a5a0a', '#d9951a', '#ffd23f', '#fff3a0'])); gold.save(HERE / 'star.png')
# 6 hot chocolate: bowl template, brown chocolate + marshmallows + steam
bowl = ld('item/mushroom_stew.png')
cup = bowl.copy()
for y in range(16):
    for x in range(16):
        p = bowl.getpixel((x, y))
        if p[3] and p[0] > 120 and p[1] > 80 and p[2] > 70 and p[0] - p[2] < 90: cup.putpixel((x, y), tuple(int(v * m) for v, m in zip(p[:3], (.62, .45, .38))) + (255,))
for (x, y) in [(6, 5), (7, 5), (9, 6), (10, 6)]: cup.putpixel((x, y), hexc('#fff3e0') + (255,))
for (x, y, a) in [(6, 2, 200), (7, 1, 160), (9, 2, 200), (10, 1, 160)]: cup.putpixel((x, y), (235, 235, 240, a))
cup.save(HERE / 'hot_chocolate.png')
# 7 present blocks (wool base + ribbons from yellow/white wool)
def present(name, base, rib, sides=True):
    t = base.copy(); s = base.copy()
    for k in range(16):
        for y in (7, 8): s.putpixel((k, y), rib.getpixel((k, y)))
        for x in (7, 8): s.putpixel((x, k), rib.getpixel((x, k)))
        for y in (7, 8): t.putpixel((k, y), rib.getpixel((k, y)))
        for x in (7, 8): t.putpixel((x, k), rib.getpixel((x, k)))
    for (x, y) in [(5, 4), (4, 3), (6, 3), (10, 4), (9, 3), (11, 3), (5, 5), (10, 5), (6, 4), (9, 4), (7, 4), (8, 4)]: t.putpixel((x, y), rib.getpixel((x, y)))
    for (x, y) in [(5, 4), (10, 4), (7, 3), (8, 3)]: t.putpixel((x, y), tuple(int(v * .78) for v in rib.getpixel((x, y))[:3]) + (255,))
    for im in (t, s):
        for k in range(16):
            for (x, y) in ((k, 0), (0, k)): px = im.getpixel((x, y)); im.putpixel((x, y), tuple(int(v * 1.12) if v * 1.12 < 255 else 255 for v in px[:3]) + (255,))
            for (x, y) in ((k, 15), (15, k)): px = im.getpixel((x, y)); im.putpixel((x, y), tuple(int(v * .78) for v in px[:3]) + (255,))
    t.save(HERE / (name + '_top.png')); s.save(HERE / (name + '_side.png'))
present('present_red', red, yellow); present('present_green', green, white)
# 8 candy cane block: diagonal stripes from red/white wool
cb = Image.new('RGBA', (16, 16))
for y in range(16):
    for x in range(16):
        d = (x + y) % 8; src = red if d < 4 else white
        p = src.getpixel((x, y)); f = 1.0 if d not in (0, 4) else .9
        cb.putpixel((x, y), tuple(int(v * f) for v in p[:3]) + (255,))
cb.save(HERE / 'candy_cane_block.png')
# 9 christmas leaves: vanilla spruce leaves (tinted) + lights as small clusters
import random
leaf = ld('block/spruce_leaves.png'); rnd = random.Random(3)
cl = Image.new('RGBA', (16, 16)); tint = (97, 153, 97)
for y in range(16):
    for x in range(16):
        p = leaf.getpixel((x, y)); base = tuple(int(p[i] * tint[i] / 255) for i in range(3)) if p[3] else (14, 40, 22)
        cl.putpixel((x, y), base + (255,))
for (x, y, c) in [(3, 3, '#ffd23f'), (11, 2, '#ec4a52'), (7, 7, '#6fb8e8'), (2, 11, '#ec4a52'), (13, 10, '#ffd23f'), (8, 13, '#6fb8e8'), (14, 5, '#ffffff')]:
    cl.putpixel((x, y), hexc(c) + (255,)); cl.putpixel((x + 1, y), tuple(int(v * .72) for v in hexc(c)) + (255,))
cl.save(HERE / 'christmas_leaves.png')
print('painted v2')
