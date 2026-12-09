#!/usr/bin/env python3
"""Baut Test-ZIPs für den Linux-Lauf (course zip): echte Deflate-Dateien aus Python, damit der Swift-Entpacker gegen ein fremdes Programm geprüft wird."""
import json, os, random, sys, zipfile

out = sys.argv[1]
os.makedirs(out, exist_ok=True)
random.seed(7)

course = {
  "format": "bettervok-kurs", "version": 1, "title": "Latein Lektion 12 – Test", "subject": "la", "kind": "vocab", "color": "purple",
  "units": [
    {"id": "u1", "title": "Lektion 12", "cards": [
      {"id": "w1", "a": "amicus", "b": "Freund", "ex": ["Amicus venit.", "Der Freund kommt."], "pos": "Nomen", "gender": "m", "forms": "amici", "audio": "w1.mp3", "exAudio": "w1-ex.mp3"},
      {"id": "w2", "a": "amare", "b": "lieben", "pos": "Verb", "parts": ["amare", "amo", "amavi", "amatum"], "audio": "w2.mp3"},
      {"id": "w3", "a": "bonus", "b": "gut", "pos": "Adjektiv"},
      {"id": "w4", "a": "Ärger", "b": "Öl und Übung", "mnemonic": "Umlaute ÄÖÜ ß"},
      {"id": "w5", "a": "kaputt", "b": ""},
      {"id": "w1", "a": "doppelt", "b": "doppelt"}
    ]},
    {"id": "u2", "title": "Zahlen", "cards": [
      {"id": "w6", "a": "unus", "b": "eins", "audio": "fehlt.mp3"}
    ]}
  ],
  "tasks": [
    {"id": "t1", "type": "choose", "words": ["w1"], "prompt": "Was heißt amicus?", "options": ["Freund", "Feind", "Frau"], "answer": "Freund", "character": "fuchs", "tip": "Denk an Amigo.", "audio": "w1.mp3"},
    {"id": "t2", "type": "trueFalse", "words": ["w2", "w3"], "statement": "amare = lieben", "yes": True},
    {"id": "t3", "type": "gender", "words": ["w1"], "prompt": "Welches Genus hat amicus?", "options": ["m", "f", "n"], "answer": "m"},
    {"id": "t4", "type": "parts", "words": ["w2"], "prompt": "Ergänze die Stammform", "subject": "amare, amo, ___", "answer": "amavi", "character": "tilda"},
    {"id": "t5", "type": "order", "words": ["w1", "w2"], "prompt": "Ordne den Satz", "items": ["Amicus", "me", "amat"]},
    {"id": "t6", "type": "sort", "words": ["w1", "w3"], "prompt": "Nomen oder Adjektiv?", "groups": ["Nomen", "Adjektiv"], "items": ["amicus", "bonus", "servus", "malus"], "itemGroups": ["Nomen", "Adjektiv", "Nomen", "Adjektiv"]},
    {"id": "t7", "type": "listen", "words": ["w1"], "options": ["Freund", "Feind"], "answer": "Freund", "audio": "w1.mp3"},
    {"id": "t8", "type": "speak", "words": ["w1"], "prompt": "Sag das Wort"},
    {"id": "t9", "type": "numeric", "words": ["w6"], "prompt": "2 + 3", "answer": "5"},
    {"id": "t10", "type": "choose", "words": ["nix"], "prompt": "unbekanntes Wort", "options": ["a", "b"], "answer": "a"},
    {"id": "t11", "type": "zaubern", "words": ["w1"]},
    {"id": "t12", "type": "choose", "words": ["w3"], "prompt": "falsche Antwort", "options": ["gut", "schlecht"], "answer": "mittel"},
    {"id": "t13", "type": "explain", "words": ["w3"], "prompt": "Erkläre bonus", "answer": "bonus heißt gut", "character": "drache"}
  ]
}
mp3a = bytes(random.getrandbits(8) for _ in range(6000))
mp3b = (b"ID3" + bytes(range(256)) * 40)
mp3c = bytes(random.getrandbits(8) for _ in range(900))

with zipfile.ZipFile(os.path.join(out, "kurs.zip"), "w", zipfile.ZIP_DEFLATED) as z:
    z.writestr("course.json", json.dumps(course, ensure_ascii=False, indent=1))
    z.writestr("audio/w1.mp3", mp3a)
    z.writestr("audio/w1-ex.mp3", mp3b)
    z.writestr("audio/w2.mp3", mp3c)
    z.writestr("audio/unbenutzt.mp3", mp3c)
    z.writestr("audio/notiz.txt", "keine Sprachdatei")

# Ordner-ZIP (Finder packt oft „Ordner/…“) mit gespeicherten Dateien (Methode 0)
with zipfile.ZipFile(os.path.join(out, "kurs-ordner.zip"), "w", zipfile.ZIP_STORED) as z:
    z.writestr("Mein Kurs/course.json", json.dumps(course, ensure_ascii=False))
    z.writestr("Mein Kurs/audio/w1.mp3", mp3a)

# große Textdatei, Deflate Stufe 9 und 1 (dynamische und feste Huffman-Blöcke)
words = ["amicus", "bonus", "Freund", "gut", "und", "der", "die", "das", "Haus", "Hund"]
big = (" ".join(random.choice(words) for _ in range(400000))).encode()
for lvl in (9, 1, 6):
    with zipfile.ZipFile(os.path.join(out, f"gross{lvl}.zip"), "w", zipfile.ZIP_DEFLATED, compresslevel=lvl) as z:
        z.writestr("gross.txt", big)
open(os.path.join(out, "gross.sha"), "w").write(str(len(big)))
import hashlib
open(os.path.join(out, "gross.md5"), "w").write(hashlib.md5(big).hexdigest())

# kaputte ZIPs
with zipfile.ZipFile(os.path.join(out, "traversal.zip"), "w") as z:
    z.writestr("../evil.json", "{}")
data = bytearray(open(os.path.join(out, "kurs.zip"), "rb").read())
data[200] ^= 0xFF
open(os.path.join(out, "kaputt.zip"), "wb").write(bytes(data))
open(os.path.join(out, "kein.zip"), "wb").write(b"das ist kein zip" * 10)
with zipfile.ZipFile(os.path.join(out, "ohne-json.zip"), "w") as z:
    z.writestr("audio/a.mp3", b"x")
with zipfile.ZipFile(os.path.join(out, "falsch.zip"), "w") as z:
    z.writestr("course.json", json.dumps({"format": "anki", "title": "x", "units": []}))
print("ok")

# Beispielkurs des Claude-Skills „Kursbauer“: muss in der App ohne übersprungene Aufgaben ankommen
import subprocess
skill = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "..", "skills", "kursbauer")
if os.path.isdir(skill):
    subprocess.run([sys.executable, os.path.join(skill, "scripts", "pack_course.py"), os.path.join(skill, "beispiel", "latein12"),
                    "--out", os.path.join(out, "kursbauer.zip")], check=True, stdout=subprocess.DEVNULL)
