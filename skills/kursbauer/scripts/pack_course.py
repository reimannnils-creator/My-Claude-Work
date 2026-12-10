#!/usr/bin/env python3
"""Packt einen Kurs-Ordner zu einer better/vok-Datei. Prüft vorher mit validate_course.py.

Aufruf:  python3 pack_course.py <Ordner> [--out "Kursname"] [--force]
Ergebnis: <Kursname>.content.bettervok (nur Wortschatz) oder <Kursname>.lesson.bettervok (ganzer Kurs), je nach "type" in manifest.json.
Beide sind umbenannte ZIP-Dateien. --force packt auch bei Prüf-Fehlern (die App überspringt dann die betroffenen Wörter/Aufgaben).
"""
import json
import os
import re
import sys
import zipfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from validate_course import validate, AUDIO_EXT, load_json  # noqa: E402


def safe(name):
    s = re.sub(r"[^0-9A-Za-zäöüÄÖÜß _-]+", " ", name)
    return " ".join(s.split())[:40] or "Kurs"


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--") and not (sys.argv.index(a) > 0 and sys.argv[sys.argv.index(a) - 1] == "--out")]
    if not args:
        sys.exit(__doc__)
    folder = args[0]
    errors, notes, stats = validate(folder)
    for e in errors:
        print("FEHLER ", e)
    for n in notes:
        print("Hinweis", n)
    if errors and "--force" not in sys.argv:
        sys.exit("Nicht gepackt: erst die Fehler beheben (oder --force).")
    m = load_json(os.path.join(folder, "manifest.json"))
    typ = stats.get("typ", "content")
    m["format"], m["type"], m.setdefault("version", 1)
    m["format"], m["type"] = "bettervok", typ
    m.setdefault("version", 1)
    m["count"] = stats.get("woerter", 0)
    base = sys.argv[sys.argv.index("--out") + 1] if "--out" in sys.argv else safe(m.get("title", "Kurs"))
    base = re.sub(r"\.(content|lesson)\.bettervok$", "", base)
    out = f"{base}.{typ}.bettervok"
    n = 0
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("manifest.json", json.dumps(m, ensure_ascii=False, indent=1))
        z.write(os.path.join(folder, "content.json"), "content.json")
        if typ == "lesson":
            lp = os.path.join(folder, "lesson.json")
            if os.path.isfile(lp):
                z.write(lp, "lesson.json")
            adir = os.path.join(folder, "audio")
            if os.path.isdir(adir):
                for f in sorted(os.listdir(adir)):
                    if f.rsplit(".", 1)[-1].lower() in AUDIO_EXT:
                        z.write(os.path.join(adir, f), "audio/" + f)
                        n += 1
    size = os.path.getsize(out)
    print(f"Gepackt: {out} ({size / 1e6:.1f} MB), {stats.get('woerter', 0)} Wörter, {stats.get('aufgaben_gueltig', 0)} Aufgaben, {n} Sprachdateien")
    if size > 150e6:
        print("WARNUNG: über 150 MB, die App lehnt das ab. In mehrere Kurse teilen.")


if __name__ == "__main__":
    main()
