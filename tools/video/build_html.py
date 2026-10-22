"""Pack the music video into ONE self-contained HTML file (scripts, data, subset fonts and the song inline).

    python build_html.py [--audio /path/song.mp3] [--out out/let_the_model_play.html]
Run with the song2 venv python (needs fontTools; brotli optional)."""
import argparse, base64, io, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ap = argparse.ArgumentParser()
ap.add_argument("--audio", default=os.path.join(HERE, "song2_v3.mp3"))
ap.add_argument("--out", default=os.path.join(HERE, "out", "let_the_model_play.html"))
a = ap.parse_args()

FONTS = [  # family, weight, path
    ("Inter", 500, "/usr/share/fonts/opentype/inter/Inter-Medium.otf"),
    ("Inter", 700, "/usr/share/fonts/opentype/inter/Inter-Bold.otf"),
    ("Inter", 800, "/usr/share/fonts/opentype/inter/Inter-ExtraBold.otf"),
    ("Inter", 900, "/usr/share/fonts/opentype/inter/Inter-Black.otf"),
    ("JetBrains Mono", 400, "/usr/share/fonts/truetype/jetbrains-mono/JetBrainsMono-Regular.ttf"),
    ("JetBrains Mono", 700, "/usr/share/fonts/truetype/jetbrains-mono/JetBrainsMono-Bold.ttf"),
]
UNI = "U+0020-007E,U+00A0-00FF,U+2013,U+2014,U+2018,U+2019,U+201C,U+201D,U+2022,U+2026,U+2190-2193"


def subset(path):
    from fontTools import subset as ss
    from fontTools.ttLib import TTFont
    opts = ss.Options(); opts.flavor = "woff2"
    try:
        import brotli  # noqa: F401
    except ImportError:
        opts.flavor = "woff"
    opts.layout_features = ["kern", "liga", "tnum"]
    f = TTFont(path); sub = ss.Subsetter(opts)
    sub.populate(unicodes=ss.parse_unicodes(UNI)); sub.subset(f)
    buf = io.BytesIO(); f.flavor = opts.flavor; f.save(buf)
    return buf.getvalue(), opts.flavor


faces = []
for fam, w, p in FONTS:
    if not os.path.exists(p):
        continue
    data, fl = subset(p)
    mime = "font/woff2" if fl == "woff2" else "font/woff"
    faces.append(f"@font-face{{font-family:'{fam}';font-weight:{w};src:url(data:{mime};base64,{base64.b64encode(data).decode()}) format('{fl}');}}")

html = open(os.path.join(HERE, "video.html"), encoding="utf-8").read()


def inline_script(m):
    src = m.group(1)
    p = os.path.join(HERE, src)
    if not os.path.exists(p):
        return ""  # optional scene file missing
    code = open(p, encoding="utf-8").read().replace("</script", "<\\/script")
    return f"<script>/* {src} */\n{code}\n</script>"


html = re.sub(r'<script src="([^"]+)"[^>]*></script>', inline_script, html)
audio = base64.b64encode(open(a.audio, "rb").read()).decode()
html = html.replace('src="song2_v3.mp3"', f'src="data:audio/mpeg;base64,{audio}"')
html = html.replace("</style>", "\n" + "\n".join(faces) + "\n</style>", 1)
# make sure the canvas fonts are ready before the first frame
html = html.replace("requestAnimationFrame(loop);\n  const st", "Promise.all(['500 20px Inter','700 20px Inter','800 20px Inter','900 20px Inter','400 20px \"JetBrains Mono\"','700 20px \"JetBrains Mono\"'].map((f) => document.fonts.load(f).catch(() => 0))).then(() => requestAnimationFrame(loop));\n  const st")
os.makedirs(os.path.dirname(a.out), exist_ok=True)
open(a.out, "w", encoding="utf-8").write(html)
print("wrote", a.out, round(os.path.getsize(a.out) / 1e6, 2), "MB; fonts:", len(faces))
