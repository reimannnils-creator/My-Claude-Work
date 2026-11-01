"""Contact sheet of preview stills.   python3 contact_sheet.py <stills-dir> <out.png> [cols=6] [cell_width=300]"""
import glob
import sys

from PIL import Image, ImageDraw

d, out = sys.argv[1], sys.argv[2]
cols = int(sys.argv[3]) if len(sys.argv) > 3 else 6
w = int(sys.argv[4]) if len(sys.argv) > 4 else 300
files = sorted(glob.glob(d + "/t*.png"))
_first = Image.open(files[0])
h = int(w * _first.height / _first.width)
rows = (len(files) + cols - 1) // cols
sheet = Image.new("RGB", (cols * w, rows * h), (40, 40, 40))
for i, f in enumerate(files):
    im = Image.open(f).convert("RGB").resize((w, h), Image.LANCZOS)
    ImageDraw.Draw(im).text((8, 8), f.split("/")[-1][1:-4] + " s", fill=(255, 255, 255))
    sheet.paste(im, ((i % cols) * w, (i // cols) * h))
sheet.save(out)
print(out, sheet.size)
