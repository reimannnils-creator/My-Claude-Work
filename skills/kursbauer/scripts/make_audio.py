#!/usr/bin/env python3
"""Erzeugt fehlende Sprachdateien für einen Kurs mit ElevenLabs und trägt sie in content.json und lesson.json ein.

Aufruf:
  python3 make_audio.py <Ordner> --list                      # nur anzeigen, was erzeugt würde (kostet nichts)
  python3 make_audio.py <Ordner> --voice <Stimmen-ID>        # erzeugen (braucht ELEVENLABS_API_KEY)
Optionen: --prefix <kurzname> (Dateinamen-Anfang, Standard: Ordnername), --model eleven_multilingual_v2

Was gesprochen wird: das Wort jedes Eintrags in content.json (audio), der Beispielsatz `ex[0]` (exAudio), und bei Aufgaben vom Typ listen in lesson.json der Text in
`speak` (falls angegeben) sonst `answer`. Nur, was noch keine Datei hat. Es gibt keinen Probelauf mit Erzeugung.
Der Schlüssel kommt nur aus der Umgebung, er wird nirgends gespeichert. Ohne Schlüssel: Texte mit --list holen und die Dateien mit
einem ElevenLabs-Werkzeug (z. B. creative_generate_speech) erzeugen, in audio/ unter dem angezeigten Namen ablegen.
"""
import json
import os
import re
import sys
import urllib.error
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lexicon  # noqa: E402


def slug(s):
    s = re.sub(r"[^A-Za-z0-9_-]+", "-", s).strip("-").lower()
    return s[:30] or "kurs"


def jobs(c, lesson, prefix, audio_dir):
    out = []
    for u in c.get("units", []):
        for e in u.get("entries", []):
            eid = str(e.get("id", "")).strip()
            word = lexicon.headword(dict(e, pos=e.get("pos") or "other", word=e.get("word") or e.get("term")), "la" if e.get("pos") == "verb" else "xx")
            if not eid or not word:
                continue
            if not e.get("audio") or not os.path.isfile(os.path.join(audio_dir, e["audio"])):
                out.append({"ref": e, "key": "audio", "name": f"{prefix}-{eid}.mp3", "text": word, "file": "content"})
            ex = e.get("ex")
            if isinstance(ex, list) and ex and str(ex[0]).strip():
                if not e.get("exAudio") or not os.path.isfile(os.path.join(audio_dir, e["exAudio"])):
                    out.append({"ref": e, "key": "exAudio", "name": f"{prefix}-{eid}-ex.mp3", "text": str(ex[0]).strip(), "file": "content"})
    for t in lesson.get("tasks", []):
        if t.get("type") == "listen":
            text = str(t.get("speak") or t.get("answer") or "").strip()
            if text and (not t.get("audio") or not os.path.isfile(os.path.join(audio_dir, t["audio"]))):
                out.append({"ref": t, "key": "audio", "name": f"{prefix}-{t['id']}.mp3", "text": text, "file": "lesson"})
    return out


def eleven(text, voice, model, key):
    req = urllib.request.Request(
        f"https://api.elevenlabs.io/v1/text-to-speech/{voice}?output_format=mp3_44100_64",
        data=json.dumps({"text": text, "model_id": model}).encode(),
        headers={"xi-api-key": key, "Content-Type": "application/json", "Accept": "audio/mpeg"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read()


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    opt = lambda n, default="": sys.argv[sys.argv.index(n) + 1] if n in sys.argv else default
    if not args:
        sys.exit(__doc__)
    folder = args[0]
    cpath, lpath = os.path.join(folder, "content.json"), os.path.join(folder, "lesson.json")
    c = json.load(open(cpath, encoding="utf-8"))
    lesson = json.load(open(lpath, encoding="utf-8")) if os.path.isfile(lpath) else {}
    prefix = slug(opt("--prefix", os.path.basename(os.path.abspath(folder))))
    audio_dir = os.path.join(folder, "audio")
    todo = jobs(c, lesson, prefix, audio_dir)
    total = sum(len(j["text"]) for j in todo)
    if "--list" in sys.argv:
        for j in todo:
            print(f"{j['name']}\t{j['text']}")
        print(f"# {len(todo)} Dateien, {total} Zeichen")
        return
    key = os.environ.get("ELEVENLABS_API_KEY", "").strip()
    voice = opt("--voice")
    if not key:
        sys.exit("ELEVENLABS_API_KEY ist nicht gesetzt. Entweder setzen, oder --list benutzen und mit einem ElevenLabs-Werkzeug erzeugen.")
    if not voice:
        sys.exit("--voice <Stimmen-ID> fehlt (aus dem Konto oder von Nils, nicht raten).")
    if not todo:
        print("Nichts zu tun: alle Sprachdateien sind da.")
        return
    os.makedirs(audio_dir, exist_ok=True)
    model = opt("--model", "eleven_multilingual_v2")
    done = 0
    for j in todo:
        try:
            data = eleven(j["text"], voice, model, key)
        except urllib.error.HTTPError as e:
            print(f"Abbruch bei {j['name']}: HTTP {e.code} {e.read()[:200]!r}")
            break
        if len(data) < 200:
            print(f"Abbruch bei {j['name']}: leere Antwort")
            break
        open(os.path.join(audio_dir, j["name"]), "wb").write(data)
        j["ref"][j["key"]] = j["name"]
        done += 1
        json.dump(c, open(cpath, "w", encoding="utf-8"), ensure_ascii=False, indent=1)   # nach jeder Datei sichern
        if lesson:
            json.dump(lesson, open(lpath, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"{done} von {len(todo)} Sprachdateien erzeugt.")


if __name__ == "__main__":
    main()
