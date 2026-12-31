"""SVG -> Rasterbild fuer visot. Ohne torch, damit es auch in einem eng begrenzten Unterprozess laeuft:
python -m svgki.rastern < datei.svg > bild.rgb  (128 x 128 x 3 Bytes)"""
import io, sys
import numpy as np

def bild(svg, px=128):
    """rendert jedes SVG auf passenden Hintergrund: hell, bei fast weissen Motiven dunkel"""
    import resvg_py; from PIL import Image
    im = Image.open(io.BytesIO(bytes(resvg_py.svg_to_bytes(svg_string=svg, width=256, background=None)))).convert('RGBA'); s = max(im.size); q = Image.new('RGBA', (s, s), (0, 0, 0, 0)); q.paste(im, ((s - im.width) // 2, (s - im.height) // 2)); a = np.asarray(q, np.float32); w = a[..., 3:] / 255
    hell = float((a[..., :3].mean(-1) * w[..., 0]).sum() / max(1, w.sum())); g = 34 if hell > 225 and w.mean() < 0.9 else 255
    return np.asarray(Image.fromarray((a[..., :3] * w + g * (1 - w)).astype(np.uint8)).resize((px, px), Image.BOX))

def main():
    """fuer fremde SVGs: Speicher und Rechenzeit begrenzt"""
    import resource
    for art, wert in ((resource.RLIMIT_AS, 1 << 30), (resource.RLIMIT_CPU, 10), (resource.RLIMIT_FSIZE, 0)): resource.setrlimit(art, (wert, wert))
    px = int(sys.argv[1]) if len(sys.argv) > 1 else 128
    sys.stdout.buffer.write(bild(sys.stdin.buffer.read().decode('utf-8'), px).tobytes())
if __name__ == '__main__': main()
