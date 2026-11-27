import sys, io, json, glob, os
import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright

ART = "/home/claude/my-claude-work/BetterVok/Resources/Art"
OUT = "/home/claude/svgtest/out"
N = 256
VBO = ["fz-crest", "fz-tail", "fz-wl", "fz-wr", "fz-wing"]

FIX = """(vbo) => {
  const svg = document.querySelector('svg');
  svg.setAttribute('width', %d); svg.setAttribute('height', %d);
  const els = Array.from(svg.querySelectorAll('[data-css-transform]'));
  for (const el of els) {
    if (el.hasAttribute('transform')) continue;
    const css = el.getAttribute('data-css-transform'); if (!css || css === 'none') continue;
    const org = (el.getAttribute('data-origin') || '0px 0px').split(/\\s+/).map(parseFloat);
    let ox = org[0] || 0, oy = org[1] || 0;
    const cls = (el.getAttribute('class') || '').split(/\\s+/);
    if (!cls.some(c => vbo.includes(c))) { const b = el.getBBox(); ox += b.x; oy += b.y; }
    el.setAttribute('transform', `translate(${ox} ${oy}) ${css} translate(${-ox} ${-oy})`);
  }
}""" % (N, N)

def shot(page, svg_text, fix):
    page.set_content('<html><body style="margin:0;background:#fff">' + svg_text + '</body></html>')
    if fix: page.evaluate(FIX, VBO)
    else: page.evaluate("() => { const s=document.querySelector('svg'); s.setAttribute('width',%d); s.setAttribute('height',%d); }" % (N, N))
    png = page.screenshot(clip={"x": 0, "y": 0, "width": N, "height": N})
    return np.asarray(Image.open(io.BytesIO(png)).convert("RGB")).astype(np.int16)

rows = []
with sync_playwright() as pw:
    b = pw.chromium.launch(); page = b.new_page(viewport={"width": N, "height": N})
    for path in sorted(glob.glob(ART + "/*.svg")):
        name = os.path.basename(path)
        ref = shot(page, open(path).read(), True)
        new = shot(page, open(OUT + "/" + name).read(), False)
        d = np.abs(ref - new).max(axis=2)
        bad = (d > 100).sum()                       # Pixel mit spürbarem Unterschied
        ink = (np.abs(ref - 255).max(axis=2) > 24).sum()   # Pixel mit Inhalt im Original
        rows.append((name, int(bad), int(ink), float(d.mean())))
        if bad > 0: Image.fromarray(np.concatenate([ref, new, np.clip(d*4,0,255).repeat(3,axis=1).reshape(N,N,3) if False else np.stack([np.clip(d*4,0,255)]*3,axis=2)],axis=1).astype(np.uint8)).save(f"/home/claude/svgtest/diff_{name}.png")
    b.close()
bad_files = [r for r in rows if r[1] > 0]
print(f"Dateien: {len(rows)}, mit Abweichung: {len(bad_files)}, perfekt: {len(rows)-len(bad_files)}")
for n, bad, ink, mean in sorted(rows, key=lambda r: -r[1])[:25]:
    if bad: print(f"  {n:28s} abweichende Pixel {bad:6d} von {ink:6d} Inhalt ({100*bad/max(ink,1):.2f} %)")
tot_bad = sum(r[1] for r in rows); tot_ink = sum(r[2] for r in rows)
print(f"gesamt: {tot_bad} abweichende Pixel von {tot_ink} Inhaltspixeln ({100*tot_bad/tot_ink:.3f} %)")
