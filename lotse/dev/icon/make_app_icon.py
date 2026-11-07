# Baut das App-Symbol (1024×1024, ohne Transparenz, ohne Rundung – iOS rundet selbst) aus Nils' Logo.
# Weiße Ecken und der helle Glasrand des Screenshots werden durch den passenden Hintergrundverlauf ersetzt;
# das Motiv selbst bleibt unverändert.
# Aufruf: python3 make_app_icon.py <logo.jpg/png> <AppIcon.png>
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

src = Image.open(sys.argv[1]).convert('RGB')
a = np.asarray(src).astype(float)
h, w, _ = a.shape
S = max(w, h)
yy, xx = np.mgrid[0:h, 0:w]

# Hintergrundpixel: hell genug (kein Motiv/Schatten), nicht weiß, nicht am Rand
lum = a.mean(axis=2)
dark = lum < 110
shape = Image.fromarray((dark * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(1 + 2 * 45))
near_shape = np.asarray(shape) > 0
inset = (xx > 40) & (xx < w - 40) & (yy > 40) & (yy < h - 40)
bg = inset & ~near_shape & (a.min(axis=2) < 235)

# Verlauf als quadratische Fläche in x, y anpassen (pro Farbkanal)
X = np.stack([np.ones_like(xx), xx / S, yy / S, (xx / S) ** 2, (yy / S) ** 2, xx * yy / S ** 2], -1)
coef = [np.linalg.lstsq(X[bg], a[..., c][bg], rcond=None)[0] for c in range(3)]
res = np.abs(np.stack([X[bg] @ coef[c] for c in range(3)], -1) - a[bg]).mean()
print('Verlauf-Abweichung (Mittel, 0–255):', round(float(res), 2))

# quadratische Leinwand aus Verlauf, Logo mittig darauf
off_x, off_y = (S - w) // 2, (S - h) // 2
gy, gx = np.mgrid[0:S, 0:S]
gx, gy = gx - off_x, gy - off_y
G = np.stack([np.ones_like(gx), gx / S, gy / S, (gx / S) ** 2, (gy / S) ** 2, gx * gy / S ** 2], -1).astype(float)
canvas = np.clip(np.stack([G @ coef[c] for c in range(3)], -1), 0, 255)

# Logo innerhalb eines leicht eingerückten Rundrechtecks übernehmen (weicher Übergang)
k, r = 9, int(0.27 * S)
m = Image.new('L', (w, h), 0)
ImageDraw.Draw(m).rounded_rectangle([k, k, w - 1 - k, h - 1 - k], radius=r, fill=255)
m = np.asarray(m.filter(ImageFilter.GaussianBlur(5))).astype(float)[..., None] / 255
region = canvas[off_y:off_y + h, off_x:off_x + w]
canvas[off_y:off_y + h, off_x:off_x + w] = a * m + region * (1 - m)

out = Image.fromarray(canvas.round().astype(np.uint8), 'RGB').resize((1024, 1024), Image.LANCZOS)
out.save(sys.argv[2])
print('gespeichert:', sys.argv[2], out.size, out.mode)
