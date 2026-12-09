#!/usr/bin/env python3
"""Packt einen Kurs-Ordner zu einer better/vok-ZIP (course.json + audio/). Prüft vorher mit validate_course.py.

Aufruf:  python3 pack_course.py <Ordner> --out "Kurs.zip" [--force]
--force packt auch, wenn die Prüfung Fehler meldet (die App überspringt dann die betroffenen Aufgaben).
"""
import json
import os
import sys
import zipfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from validate_course import validate, AUDIO_EXT  # noqa: E402


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    if not args or "--out" not in sys.argv:
        sys.exit(__doc__)
    folder = args[0]
    out = sys.argv[sys.argv.index("--out") + 1]
    errors, notes, stats = validate(folder)
    for e in errors:
        print("FEHLER ", e)
    for n in notes:
        print("Hinweis", n)
    if errors and "--force" not in sys.argv:
        sys.exit("Nicht gepackt: erst die Fehler beheben (oder --force).")
    d = json.load(open(os.path.join(folder, "course.json"), encoding="utf-8"))
    d.setdefault("format", "bettervok-kurs")
    d.setdefault("version", 1)
    adir = os.path.join(folder, "audio")
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("course.json", json.dumps(d, ensure_ascii=False, indent=1))
        n = 0
        if os.path.isdir(adir):
            for f in sorted(os.listdir(adir)):
                if f.rsplit(".", 1)[-1].lower() in AUDIO_EXT:
                    z.write(os.path.join(adir, f), "audio/" + f)   # mp3/m4a sind schon komprimiert
                    n += 1
    size = os.path.getsize(out)
    print(f"Gepackt: {out} ({size / 1e6:.1f} MB), {stats.get('karten', 0)} Karten, {stats.get('aufgaben_gueltig', 0)} Aufgaben, {n} Sprachdateien")
    if size > 150e6:
        print("WARNUNG: über 150 MB, die App lehnt das ab. In mehrere ZIPs teilen.")


if __name__ == "__main__":
    main()
