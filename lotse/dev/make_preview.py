# Baut eine Vorschau-Übersicht aus den CI-Screenshots (Simulator, -LotseDemo).
# Aufruf: python3 make_preview.py <ordner-mit-shots> <ausgabe.png>
import sys, os
from PIL import Image, ImageDraw, ImageFont

SHOTS, OUT = sys.argv[1], sys.argv[2]
BG = (250, 249, 246)        # Theme.canvas
INK = (21, 24, 30)          # Theme.ink
SUB = (107, 113, 128)       # Theme.inkTertiary

def font(size, bold=False):
    for p in ([
        '/usr/share/fonts/opentype/inter/Inter-SemiBold.otf' if bold else '/usr/share/fonts/opentype/inter/Inter-Regular.otf',
        '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf' if bold else '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf']):
        if os.path.exists(p):
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()

def shot(name, h):
    im = Image.open(os.path.join(SHOTS, name + '.png')).convert('RGB')
    w = round(im.width * h / im.height)
    im = im.resize((w, h), Image.LANCZOS)
    # abgerundete Ecken wie auf dem Gerät
    mask = Image.new('L', im.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, w - 1, h - 1], radius=round(h * 0.045), fill=255)
    return im, mask

rows = [
    ("Einführung beim ersten Start (iPhone)", [
        ("iphone-onboarding0", "Hallo"), ("iphone-onboarding1", "Privat zuerst"),
        ("iphone-onboarding2", "Modelle"), ("iphone-onboarding3", "Bilder"), ("iphone-onboarding4", "Name")], 760),
    ("Alltag (iPhone)", [
        ("iphone-empty", "Neuer Chat"), ("iphone-chat", "Chat"), ("iphone-studio", "Bild-Studio"),
        ("iphone-skills", "Skills"), ("iphone-settings", "Einstellungen")], 760),
    ("iPad", [("ipad-onboarding0", "Einführung"), ("ipad-chat", "Chat mit Seitenleiste"), ("ipad-studio", "Bild-Studio")], 700),
]

pad, gap, label_h, title_h = 60, 34, 46, 70
blocks = []
width = 0
for title, items, h in rows:
    ims = [(shot(n, h), cap) for n, cap in items if os.path.exists(os.path.join(SHOTS, n + '.png'))]
    w = sum(i[0][0].width for i in ims) + gap * (len(ims) - 1)
    width = max(width, w)
    blocks.append((title, ims, h))

height = pad + sum(title_h + h + label_h + pad for _, _, h in blocks)
canvas = Image.new('RGB', (width + 2 * pad, height), BG)
d = ImageDraw.Draw(canvas)
y = pad
for title, ims, h in blocks:
    d.text((pad, y), title, font=font(34, True), fill=INK)
    y += title_h
    x = pad
    for (im, mask), cap in ims:
        canvas.paste(im, (x, y), mask)
        d.rounded_rectangle([x, y, x + im.width - 1, y + h - 1], radius=round(h * 0.045), outline=(228, 226, 221), width=2)
        tw = d.textlength(cap, font=font(24))
        d.text((x + (im.width - tw) / 2, y + h + 12), cap, font=font(24), fill=SUB)
        x += im.width + gap
    y += h + label_h + pad
canvas.save(OUT, optimize=True)
print(OUT, canvas.size)
