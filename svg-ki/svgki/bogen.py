"""Kontaktbogen aus SVGs (nur zum Ansehen)."""
import io, resvg_py
from PIL import Image, ImageDraw
def png(svg, px):
    return Image.open(io.BytesIO(bytes(resvg_py.svg_to_bytes(svg_string=svg, width=px, height=px)))).convert('RGBA')
def bogen(items, pfad, spalten=10, px=96, text=True):
    h = px + (16 if text else 4); n = (len(items) + spalten - 1) // spalten
    im = Image.new('RGB', (spalten * (px + 8), n * h), 'white'); d = ImageDraw.Draw(im)
    for i, (s, t) in enumerate(items):
        x, y = (i % spalten) * (px + 8) + 4, (i // spalten) * h
        try: g = png(s, px); im.paste(g, (x, y), g)
        except Exception as e: d.text((x, y), 'ERR ' + str(e)[:20], fill='red')
        if text: d.text((x, y + px), str(t)[:px // 6], fill='#777')
    im.save(pfad)
