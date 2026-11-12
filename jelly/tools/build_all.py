"""Baut alle Jelly-Animationen aus research/clawd-official und prueft sie."""
import os
import sys
import time
from multiprocessing import Pool

import numpy as np
from PIL import Image, ImageSequence

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import jellify as J  # noqa: E402

SRC = sys.argv[1]
DST = sys.argv[2]
SHADE = np.array([191, 105, 77])

NAMES = {
    '7bbe5052.gif': 'Jelly-Sailing-Loop.gif',
    'ac0fa108.gif': 'Jelly-Sailing.gif',
}


def out_name(src_name):
    return NAMES.get(src_name, src_name.replace('Clawd-', 'Jelly-'))


TRANSP = 255  # fester Transparenz-Index in jeder Frame-Palette


def to_p(f, opaque):
    """Exakte Palettierung (keine Quantisierung): jede Farbe bekommt einen Index."""
    vis = np.ones(f.shape[:2], bool) if opaque else f[..., 3] > 0
    rgb = f[..., :3].astype(np.uint32)
    key = (rgb[..., 0] << 16) | (rgb[..., 1] << 8) | rgb[..., 2]
    cols, inv = np.unique(key[vis], return_inverse=True)
    if len(cols) > 255:
        # Fallback: seltenste Farben auf die naechste haeufige abbilden
        counts = np.bincount(inv)
        keep = np.argsort(-counts)[:255]
        kc = np.stack([(cols[keep] >> 16) & 255, (cols[keep] >> 8) & 255, cols[keep] & 255], -1).astype(np.int32)
        ac = np.stack([(cols >> 16) & 255, (cols >> 8) & 255, cols & 255], -1).astype(np.int32)
        remap = np.argmin(((ac[:, None, :] - kc[None, :, :]) ** 2).sum(-1), axis=1)
        inv = remap[inv]
        cols = cols[keep]
    idx = np.full(key.shape, TRANSP, np.uint8)
    idx[vis] = inv.astype(np.uint8)
    pal = np.zeros((256, 3), np.uint8)
    pal[:len(cols), 0] = (cols >> 16) & 255
    pal[:len(cols), 1] = (cols >> 8) & 255
    pal[:len(cols), 2] = cols & 255
    pal[TRANSP] = (0, 255, 0)
    im = Image.fromarray(idx, 'P')
    im.putpalette(pal.flatten().tolist())
    if not opaque:
        im.info['transparency'] = TRANSP
    return im, len(cols)


def build(src_name):
    t0 = time.time()
    path = os.path.join(SRC, src_name)
    im, frames, durs = J.load_frames(path)
    H, W = frames[0].shape[:2]
    micro = (W, H) == (256, 224)
    unit = 1 if micro else 2
    bg = (255, 255, 255) if micro else None
    g = J.Grid(W, H, *J.detect_grid(frames, W, H))
    out = [J.convert_frame(f, g, unit, SHADE, bg) for f in frames]
    dst = os.path.join(DST, out_name(src_name))

    if src_name.endswith('.png'):
        Image.fromarray(out[0], 'RGBA').save(dst, optimize=True)
        check = np.array(Image.open(dst).convert('RGBA'))
        bad = int((check != out[0]).any(-1).sum())
        return src_name, out_name(src_name), 1, bad, time.time() - t0

    conv = [to_p(f, micro) for f in out]
    imgs = [c[0] for c in conv]
    max_cols = max(c[1] for c in conv)
    kw = dict(save_all=True, append_images=imgs[1:], duration=durs, disposal=2, optimize=False)
    if not micro:
        kw['transparency'] = TRANSP
    if 'loop' in im.info:
        kw['loop'] = im.info['loop']
    imgs[0].save(dst, **kw)

    # Pruefung: Ausgabe neu laden und gegen die berechneten Frames vergleichen
    re = Image.open(dst)
    t_out, re_frames = [], []
    t = 0
    for fr in ImageSequence.Iterator(re):
        t_out.append(t)
        re_frames.append(np.array(fr.convert('RGBA')))
        t += fr.info.get('duration', 0)
    bad = 0
    t = 0
    for i, f in enumerate(out):
        j = max(k for k, s in enumerate(t_out) if s <= t)
        a, b = f, re_frames[j]
        if micro:
            diff = (a[..., :3] != b[..., :3]).any(-1)
        else:
            vis_a, vis_b = a[..., 3] > 0, b[..., 3] > 0
            diff = (vis_a != vis_b) | (vis_a & (a[..., :3] != b[..., :3]).any(-1))
        bad += int(diff.sum())
        t += durs[i]
    loop_ok = re.info.get('loop') == im.info.get('loop')
    total_ok = sum(durs) == t
    return (src_name, out_name(src_name), len(out), 'abweichende Pixel:', bad, f'max {max_cols} Farben/Frame',
            round(time.time() - t0, 1), 'loop ok' if loop_ok else 'LOOP DIFF', 'dauer ok' if total_ok else 'DAUER DIFF')


if __name__ == '__main__':
    os.makedirs(DST, exist_ok=True)
    files = sys.argv[3:] or sorted(f for f in os.listdir(SRC) if (f.endswith('.gif') or f in ('Clawd-Still.png', 'Clawd-Cloud-still.png')))
    # grosse Dateien zuerst, damit die Kerne gleichmaessig ausgelastet sind
    files.sort(key=lambda f: -os.path.getsize(os.path.join(SRC, f)))
    with Pool(4) as p:
        for res in p.imap_unordered(build, files):
            print(*res, flush=True)
