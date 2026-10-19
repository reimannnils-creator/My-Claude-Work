#!/usr/bin/env python3
"""Baut htmldungeons.html: fügt src/style.css, src/css/*.css und src/js/*.js (in Namensreihenfolge) zu EINER Datei zusammen.

Nur Python-Standardbibliothek. Prüft am Ende, dass die Datei keine Links/URLs und keine externen Ressourcen enthält.
Aufruf:  python3 htmldungeons/build.py
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "src"
OUT = ROOT / "htmldungeons.html"


def main():
    css = (SRC / "style.css").read_text(encoding="utf-8")
    for f in sorted((SRC / "css").glob("*.css")):
        css += f"\n/* ---- {f.name} ---- */\n" + f.read_text(encoding="utf-8")
    parts = []
    for f in sorted((SRC / "js").glob("*.js")):
        parts.append(f"// ---- {f.name} ----\n" + f.read_text(encoding="utf-8"))
    js = "\n".join(parts)
    body = (SRC / "body.html").read_text(encoding="utf-8")
    html = (
        "<!DOCTYPE html>\n<html lang=\"de\">\n<head>\n<meta charset=\"utf-8\">\n"
        "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no\">\n"
        "<title>HTML Dungeons</title>\n<style>\n" + css + "\n</style>\n</head>\n<body>\n" + body +
        "\n<script>\n\"use strict\";\n(function(){\n" + js + "\n})();\n</script>\n</body>\n</html>\n"
    )
    problems = []
    for pat, why in [
        (r"https?:", "URL-Schema"),
        (r"//[a-z0-9-]+\.[a-z]{2,}/", "Domain-Pfad"),
        (r"\bhref\s*=\s*[\"']", "href-Attribut"),
        (r"<a[\s>]", "Link-Element"),
        (r"<link\b", "link-Element"),
        (r"\bsrc\s*=\s*[\"'](?!data:)", "externes src"),
        (r"@import", "CSS-Import"),
        (r"\burl\(\s*[\"']?(?!data:|#)", "CSS-url"),
        (r"\bimport\s*\(", "dynamischer Import"),
        (r"\bfetch\s*\(", "Netzwerkzugriff"),
        (r"XMLHttpRequest|WebSocket|EventSource|sendBeacon", "Netzwerkzugriff"),
    ]:
        for m in re.finditer(pat, html, flags=re.I):
            line = html.count("\n", 0, m.start()) + 1
            problems.append(f"Zeile {line}: {why}: {html[max(0, m.start() - 30):m.end() + 30]!r}")
    if problems:
        print("ABBRUCH, unerwünschte Inhalte gefunden:")
        for p in problems[:30]:
            print("  ", p)
        sys.exit(1)
    OUT.write_text(html, encoding="utf-8")
    import shutil, subprocess, tempfile
    if shutil.which("node"):
        with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False, encoding="utf-8") as tf:
            tf.write("\"use strict\";\n(function(){\n" + js + "\n})();\n")
        r = subprocess.run(["node", "--check", tf.name], capture_output=True, text=True)
        Path(tf.name).unlink()
        if r.returncode != 0:
            print("SYNTAXFEHLER im JS-Bündel:\n" + r.stderr[:2000])
            sys.exit(2)
    print(f"OK: {OUT.name} geschrieben, {len(html.encode('utf-8')) / 1024:.0f} KB, {html.count(chr(10))} Zeilen")


if __name__ == "__main__":
    main()
