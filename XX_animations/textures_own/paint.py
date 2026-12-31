"""Own Minecraft-style 16x16 textures (hand-painted as pixel maps, Pillow only, no AI images). Run: python3 paint.py
Style: Vanilla+ (dark outline for items, light from top left, clusters instead of noise). Output: *.png next to this file."""
from PIL import Image
import pathlib
HERE = pathlib.Path(__file__).resolve().parent
OUTLINE = {(43, 13, 18, 255), (58, 111, 154, 255), (138, 90, 10, 255)}
def _mul(c, f): return tuple(max(0, min(255, int(v * f))) for v in c[:3]) + (255,)
def edge_shade(im, name):
    src = im.copy(); W, H = im.size
    def solid(x, y): return 0 <= x < W and 0 <= y < H and src.getpixel((x, y))[3] and src.getpixel((x, y)) not in OUTLINE
    for y in range(H):
        for x in range(W):
            p = src.getpixel((x, y))
            if not p[3] or p in OUTLINE: continue
            f = 1.0
            if not solid(x, y - 1): f *= 1.14
            if not solid(x - 1, y): f *= 1.08
            if not solid(x, y + 1): f *= .84
            if not solid(x + 1, y): f *= .9
            if (x * 7 + y * 13) % 11 == 0: f *= .95
            im.putpixel((x, y), _mul(p, f))
def save(name, rows, pal):
    assert len(rows) == 16 and all(len(r) == 16 for r in rows), (name, [len(r) for r in rows])
    im = Image.new('RGBA', (16, 16), (0, 0, 0, 0))
    for y, r in enumerate(rows):
        for x, ch in enumerate(r):
            if ch != '.': im.putpixel((x, y), tuple(int(pal[ch][i:i + 2], 16) for i in (1, 3, 5)) + (255,))
    edge_shade(im, name)
    im.save(HERE / (name + '.png'))
K = '#2b0d12'
RED = dict(K=K, R='#c8202a', r='#8c1520', L='#ec4a52', W='#f6f8fa', w='#c3cfda', d='#9aa8b6', Y='#ffd23f', y='#d9951a', G='#2f8a3a', g='#1d5a28', B='#6b3a1d', b='#8f5a2b', O='#e8923a', o='#b5601c', C='#d6b98c', Q='#fff3d6')
# santa hat (item)
save('santa_hat', [
 '................',
 '..........KKK...',
 '.........KWWwK..',
 '.........KWWwK..',
 '.........KKRKK..',
 '........KRLRRK..',
 '.......KRLRRRK..',
 '......KRLRRRrK..',
 '.....KRLRRRRrK..',
 '....KRLRRRRrrK..',
 '...KKRLRRRRrrK..',
 '..KWKKRRRRrrKK..',
 '.KWWWWWWWWWWWWK.',
 'KWWWWWWWWWWWwwwK',
 'KwwWWwWWWWwWwwwK',
 '.KKKKKKKKKKKKKK.'], RED)
# candy cane (item)
save('candy_cane', [
 '................',
 '.....KKKKK......',
 '....KWWRRRK.....',
 '...KWRRWWRRK....',
 '...KRRK.KRWK....',
 '...KWWK..KRK....',
 '........KWRK....',
 '........KRWK....',
 '........KRRK....',
 '........KWWK....',
 '........KRRK....',
 '........KWWK....',
 '........KRRK....',
 '........KWRK....',
 '.........KKK....',
 '................'], RED)
# present block faces (side + top), red/gold and green/gold
def present(name, base, dark, light, rib, ribd):
    pal = dict(K=K, a=base, d=dark, l=light, y=rib, Y=ribd)
    side = [
     'KKKKKKKKyyKKKKKK'.replace('K', 'd', 0),
    ]
    S = ['llllllllyYllllll'] * 1 + ['aaaaaaaayYaaaaaa'] * 5
    S = ['ddddddddddddddd1'.replace('1', 'd')] and []
    rows = []
    for y in range(16):
        r = ''
        for x in range(16):
            if y == 0 or y == 15 or x == 0 or x == 15: ch = 'd'
            elif x in (7, 8): ch = 'y' if x == 7 else 'Y'
            elif y in (7, 8) and False: ch = 'y'
            else: ch = 'l' if (y == 1 or x == 1) else ('a' if (x + y * 2) % 11 else 'a')
            r += ch
        rows.append(r)
    pal2 = dict(pal)
    img = Image.new('RGBA', (16, 16))
    for y, r in enumerate(rows):
        for x, ch in enumerate(r): img.putpixel((x, y), tuple(int(pal2[ch][i:i + 2], 16) for i in (1, 3, 5)) + (255,))
    # side: add horizontal ribbon band
    side = img.copy()
    for x in range(1, 15):
        for y in (7, 8): side.putpixel((x, y), tuple(int((rib if y == 7 else ribd)[i:i + 2], 16) for i in (1, 3, 5)) + (255,))
    side.save(HERE / (name + '_side.png'))
    top = img.copy()
    for x in range(1, 15):
        for y in (7, 8): top.putpixel((x, y), tuple(int((rib if y == 7 else ribd)[i:i + 2], 16) for i in (1, 3, 5)) + (255,))
    # bow
    for (x, y) in [(4, 4), (5, 3), (6, 4), (5, 5), (9, 4), (10, 3), (11, 4), (10, 5), (7, 4), (8, 4), (7, 5), (8, 5), (7, 3), (8, 3)]:
        top.putpixel((x, y), tuple(int((rib if (x + y) % 2 else ribd)[i:i + 2], 16) for i in (1, 3, 5)) + (255,))
    top.save(HERE / (name + '_top.png'))
present('present_red', '#c8202a', '#7a1119', '#e8454d', '#ffd23f', '#d9951a')
present('present_green', '#2f8a3a', '#1a5226', '#4dad5a', '#f6f8fa', '#c3cfda')
# ornament (item)
save('ornament', [
 '................',
 '.......KK.......',
 '.......KYK......',
 '......KKYKK.....',
 '.....KYYYYYK....',
 '......KKKKK.....',
 '.....KLLRRRK....',
 '....KLWLRRRrK...',
 '....KLLRRRRrK...',
 '....KRRRRRRrK...',
 '....KRRRRRrrK...',
 '....KRRRRrrrK...',
 '.....KRRrrrK....',
 '......KKKKK.....',
 '................',
 '................'], RED)
# gingerbread man (item)
save('gingerbread_man', [
 '................',
 '.....KKKKK......',
 '....KBBBBBK.....',
 '....KBWBWBK.....',
 '....KBBBBBK.....',
 '.....KKBKK......',
 '..KKKKBWBKKKK...',
 '.KBBBBBBBBBBBK..',
 '.KBWBBBWBBBWBK..',
 '..KKKKBBBKKKK...',
 '.....KBWBK......',
 '....KBBBBBK.....',
 '....KBBKBBK.....',
 '...KBBK.KBBK....',
 '...KKK...KKK....',
 '................'], dict(RED, B='#a8642c', W='#fff3d6'))
# hot chocolate mug (item)
save('hot_chocolate', [
 '................',
 '.....w..w.......',
 '......w..w......',
 '.....w..w.......',
 '..KKKKKKKKK.....',
 '..KQQQQQQQKKKK..',
 '..KBBBBBBBK..K..',
 '..KBBbBBBBK..K..',
 '..KRRRRRRRK..K..',
 '..KRLRRRRRKKKK..',
 '..KRLRRRRrK.....',
 '..KRRRRRRrK.....',
 '..KRRRRRrrK.....',
 '..KrrrrrrrK.....',
 '...KKKKKKK......',
 '................'], dict(RED, Q='#fff3d6', B='#5a2f16', b='#7a4422', w='#c3cfda'))
# snowflake (item)
save('snowflake', [
 '................',
 '.......KK.......',
 '...K...WW...K...',
 '..KWK..WW..KWK..',
 '...KWK.WW.KWK...',
 '....KWKWWKWK....',
 '..K..KWWWWK..K..',
 '.KWWWWWWWWWWWWK.',
 '.KWWWWWWWWWWWWK.',
 '..K..KWWWWK..K..',
 '....KWKWWKWK....',
 '...KWK.WW.KWK...',
 '..KWK..WW..KWK..',
 '...K...WW...K...',
 '.......KK.......',
 '................'], dict(RED, K='#3a6f9a', W='#e9f6ff'))
# star (item)
save('star', [
 '................',
 '.......KK.......',
 '......KYYK......',
 '......KYYK......',
 '.....KYYYYK.....',
 '.KKKKKYYYYKKKKK.',
 '..KYYYYYYYYYYK..',
 '...KYYYYYYYYK...',
 '....KYYLYYYK....',
 '....KYYYYYYK....',
 '...KYYYKKYYYK...',
 '...KYYK..KYYK...',
 '..KYYK....KYYK..',
 '..KKK......KKK..',
 '................',
 '................'], dict(RED, L='#fff3a0', Y='#ffd23f', K='#8a5a0a'))
# candy cane block (tileable diagonal stripes)
im = Image.new('RGBA', (16, 16))
cols = [(200, 32, 42), (236, 74, 82), (246, 248, 250), (203, 213, 224)]
for y in range(16):
    for x in range(16):
        d = (x + y) % 8
        c = cols[0] if d in (0, 1) else cols[1] if d == 2 else cols[2] if d in (4, 5, 6) else cols[3]
        if d == 3: c = cols[0]
        if d == 7: c = cols[3]
        im.putpixel((x, y), c + (255,))
im.save(HERE / 'candy_cane_block.png')
# christmas leaves (block): spruce green with lights
import random
rnd = random.Random(7)
im = Image.new('RGBA', (16, 16)); greens = [(23, 74, 36), (31, 98, 46), (40, 120, 56), (24, 84, 40), (16, 58, 28)]
for y in range(16):
    for x in range(16): im.putpixel((x, y), rnd.choice(greens) + (255,))
for (x, y, c) in [(3, 3, (255, 210, 63)), (11, 2, (232, 69, 77)), (7, 7, (110, 170, 255)), (2, 11, (232, 69, 77)), (13, 10, (255, 210, 63)), (8, 13, (110, 170, 255))]:
    im.putpixel((x, y), c + (255,)); im.putpixel((x + 1, y), tuple(int(v * .7) for v in c) + (255,))
im.save(HERE / 'christmas_leaves.png')
print('painted')
