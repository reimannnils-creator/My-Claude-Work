#!/usr/bin/env python3
"""Prüft das ZIP, das Swift geschrieben hat, mit Pythons eigenem Leser."""
import json, sys, zipfile
z = zipfile.ZipFile(sys.argv[1])
bad = z.testzip()
names = sorted(z.namelist())
c = json.loads(z.read("course.json"))
ok = bad is None and names == ["audio/w1-ex.mp3", "audio/w1.mp3", "audio/w2.mp3", "course.json"] and c["format"] == "bettervok-kurs" and len(c["tasks"]) == 9
print(("  ok   " if ok else "  FEHL ") + "Python liest das ZIP aus Swift: " + ", ".join(names))
sys.exit(0 if ok else 1)
