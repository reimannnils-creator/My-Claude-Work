#!/usr/bin/env python3
"""Prüft htmldungeons/reference gegen manifest.json (Dateien, SHA-256, Bildmaße, Videodauern, Zählziele).

Aufruf:  python3 htmldungeons/reference/verify_media.py
Pillow und ffprobe sind optional; ohne sie entfallen die Maß- bzw. Dauerprüfung.
"""
import hashlib
import json
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
man = json.loads((ROOT / "manifest.json").read_text(encoding="utf-8"))
errors, notes = [], []


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


try:
    from PIL import Image
except ImportError:
    Image = None
    notes.append("Pillow fehlt: Bildmaße werden nicht geprüft")
ffprobe = shutil.which("ffprobe")
if not ffprobe:
    notes.append("ffprobe fehlt: Videodauern werden nicht geprüft")

for e in man["images"]:
    p = ROOT / e["file"]
    if not p.is_file():
        errors.append(f"fehlt: {e['file']}")
        continue
    if sha256(p) != e["stored"]["sha256"]:
        errors.append(f"SHA-256 weicht ab: {e['file']}")
    if Image:
        with Image.open(p) as im:
            if im.size != (e["stored"]["width"], e["stored"]["height"]):
                errors.append(f"Bildmaße weichen ab: {e['file']} ist {im.size}")

total = official = 0.0
for e in man["videos"]:
    p = ROOT / e["file"]
    if not p.is_file():
        errors.append(f"fehlt: {e['file']}")
        continue
    if sha256(p) != e["stored"]["sha256"]:
        errors.append(f"SHA-256 weicht ab: {e['file']}")
    if ffprobe:
        out = subprocess.run([ffprobe, "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(p)],
                             capture_output=True, text=True).stdout.strip()
        if not out or abs(float(out) - e["stored"]["duration_s"]) > 0.5:
            errors.append(f"Dauer weicht ab: {e['file']} ({out or '?'} s)")
    total += e["stored"]["duration_s"]
    if e["rights_class"] != "third-party-editorial":
        official += e["stored"]["duration_s"]

n_img, n_vid = len(man["images"]), len(man["videos"])
print(f"Bilder: {n_img} (Soll 40) | Videos: {n_vid} Clips (Soll 5-30) | "
      f"Gesamt {total / 60:.1f} min, davon ohne Drittinhalt {official / 60:.1f} min (Soll ca. 20)")
# Soll-Werte sind nur Hinweise; Fehler gibt es nur bei Integritätsproblemen.
if n_img != 40:
    notes.append("Bildanzahl weicht vom Soll (40) ab")
if not 5 <= n_vid <= 30:
    notes.append("Clipanzahl liegt außerhalb von 5-30")
if total < 1200:
    notes.append("Gesamtdauer liegt unter dem Soll von ca. 20 min")
for n in notes:
    print("Hinweis:", n)
if errors:
    print(f"{len(errors)} Problem(e):")
    for m in errors:
        print("  -", m)
    sys.exit(1)
print("OK: alle Dateien stimmen mit dem Manifest überein")
