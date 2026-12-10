#!/usr/bin/env python3
"""Prüft einen Kurs-Ordner (manifest.json, content.json, lesson.json, audio/) mit denselben Regeln wie die better/vok-App.

Aufruf:  python3 validate_course.py <Ordner> [--json]
Ausgabe: Fehler (Aufgabe/Karte würde in der App übersprungen), Hinweise, Zahlen. Exit 1 bei Fehlern.
"""
import json
import os
import re
import sys
import unicodedata

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lexicon  # noqa: E402

TYPES = ["choose", "trueFalse", "gender", "forms", "oddOne", "listen", "write", "parts", "numeric", "explain", "order", "sort", "speak"]
CHARS = ["piks", "flitz", "baer", "fuchs", "nuss", "bruno", "otti", "rocco", "tilda", "hoppel"]
AUDIO_EXT = {"mp3", "m4a", "wav", "aac"}
MAX_CARDS, MAX_TASKS = 5000, 2000
DROPPED = set("„“”\"'’‘.,!?;:()[]°")


def norm(s):
    s = unicodedata.normalize("NFC", str(s or "")).lower()
    s = "".join(ch for ch in s if ch not in DROPPED)
    return " ".join(s.split())


def clean(s):
    return str(s if s is not None else "").strip()


def number_value(raw):
    s = clean(raw).lower()
    if "=" in s:
        s = s.rsplit("=", 1)[1]
    s = s.replace(",", ".").replace("−", "-").strip()
    factor = 1.0
    if s.endswith("%"):
        factor, s = 0.01, s[:-1].strip()

    def frac(t):
        p = [x.strip() for x in t.split("/")]
        if len(p) != 2:
            return None
        try:
            a, b = float(p[0]), float(p[1])
        except ValueError:
            return None
        return None if b == 0 else a / b

    parts = s.split()
    try:
        if len(parts) == 2 and frac(parts[1]) is not None:
            whole = float(parts[0])
            f = frac(parts[1])
            return (whole + (-f if whole < 0 else f)) * factor
    except ValueError:
        pass
    if frac(s) is not None:
        return frac(s) * factor
    try:
        return float(s) * factor
    except ValueError:
        return None


def task_problem(t, card_ids):
    tid = clean(t.get("id"))
    if not tid:
        return "Eine Aufgabe hat keine id."
    name = "Aufgabe " + tid
    typ = clean(t.get("type"))
    if typ not in TYPES:
        return f"{name}: unbekannte Art „{typ}“."
    words = t.get("words") or []
    if not isinstance(words, list) or not words:
        return f"{name}: „words“ ist leer. Jede Aufgabe muss sagen, welche Wörter sie lehrt."
    for w in words:
        if w not in card_ids:
            return f"{name}: das Wort „{w}“ gibt es im Kurs nicht."
    ch = t.get("character")
    if ch is not None and clean(ch).lower() not in CHARS:
        return f"{name}: unbekannte Figur „{ch}“."
    prompt = clean(t.get("prompt"))
    answer = clean(t.get("answer"))
    if typ == "trueFalse":
        if not clean(t.get("statement")) or not isinstance(t.get("yes"), bool):
            return f"{name}: trueFalse braucht „statement“ und „yes“ (true/false)."
    elif typ in ("choose", "gender", "forms", "oddOne", "listen"):
        o = [clean(x) for x in (t.get("options") or [])]
        if not 2 <= len(o) <= 5:
            return f"{name}: „options“ braucht 2 bis 5 Einträge."
        if len({norm(x) for x in o}) != len(o):
            return f"{name}: „options“ enthält Doppelte."
        if any(not x for x in o):
            return f"{name}: „options“ enthält einen leeren Eintrag."
        if norm(answer) not in {norm(x) for x in o}:
            return f"{name}: „answer“ steht nicht in „options“."
        if not prompt and typ != "listen":
            return f"{name}: „prompt“ fehlt."
        if typ == "listen" and not clean(t.get("audio")):
            return f"{name}: listen braucht „audio“."
    elif typ in ("write", "parts", "explain"):
        if not answer or not prompt:
            return f"{name}: „prompt“ und „answer“ fehlen."
    elif typ == "numeric":
        if not answer or not prompt:
            return f"{name}: „prompt“ und „answer“ fehlen."
        if number_value(answer) is None:
            return f"{name}: „answer“ ist keine Zahl."
    elif typ == "order":
        i = [clean(x) for x in (t.get("items") or [])]
        if not 3 <= len(i) <= 6 or len(set(i)) != len(i):
            return f"{name}: order braucht 3 bis 6 verschiedene „items“ in richtiger Reihenfolge."
    elif typ == "sort":
        g = [clean(x) for x in (t.get("groups") or [])]
        i = [clean(x) for x in (t.get("items") or [])]
        ig = [clean(x) for x in (t.get("itemGroups") or [])]
        if len(g) != 2 or g[0] == g[1]:
            return f"{name}: sort braucht genau 2 verschiedene „groups“."
        if not 4 <= len(i) <= 8 or len(ig) != len(i):
            return f"{name}: sort braucht 4 bis 8 „items“ und je eine Gruppe in „itemGroups“."
        if any(x not in g for x in ig):
            return f"{name}: „itemGroups“ nennt eine Gruppe, die es nicht gibt."
        if len(set(ig)) != 2:
            return f"{name}: beide Gruppen brauchen mindestens ein Element."
    return None


def load_json(path):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def validate(folder):
    """Ordner mit manifest.json, content.json, (lesson.json) und audio/. Rückgabe: Fehler, Hinweise, Zahlen."""
    errors, notes = [], []
    folder = folder if os.path.isdir(folder) else os.path.dirname(folder)
    mpath, cpath, lpath = (os.path.join(folder, n) for n in ("manifest.json", "content.json", "lesson.json"))
    for p in (mpath, cpath):
        if not os.path.isfile(p):
            return ["Es gibt keine " + os.path.basename(p) + " in " + folder], [], {}
    try:
        m = load_json(mpath)
        c = load_json(cpath)
        lesson = load_json(lpath) if os.path.isfile(lpath) else {}
    except ValueError as e:
        return [f"Eine JSON-Datei ist nicht gültig: {e}"], [], {}
    if m.get("format") not in (None, "bettervok"):
        errors.append(f"format ist „{m.get('format')}“, erwartet „bettervok“.")
    typ = clean(m.get("type")) or ("lesson" if lesson else "content")
    if typ not in ("content", "lesson"):
        errors.append("type ist „content“ oder „lesson“.")
    if not clean(m.get("title")):
        errors.append("Dem Kurs fehlt der „title“.")
    lang = clean(m.get("language")).lower()
    is_lang = lang in lexicon.LANGUAGES
    if not lang:
        errors.append("manifest.json braucht „language“ (" + ", ".join(lexicon.LANGUAGES) + " oder ein Fach-Kürzel wie bio, ma, ge).")
    units = c.get("units")
    if not isinstance(units, list) or not units:
        errors.append("content.json hat keine „units“.")
        return errors, notes, {}

    audio_dir = os.path.join(folder, "audio")
    audio_files = set(os.listdir(audio_dir)) if os.path.isdir(audio_dir) else set()
    for f in sorted(audio_files):
        if f.rsplit(".", 1)[-1].lower() not in AUDIO_EXT:
            notes.append(f"audio/{f}: wird übersprungen (nur mp3, m4a, wav, aac).")
    if typ == "content" and audio_files:
        notes.append("Eine .content-Datei enthält keine Sprachdateien. Für Sprache und Aufgaben type „lesson“ benutzen.")

    ids, entries, used_audio = {}, 0, set()
    missing_forms = {}
    for ui, u in enumerate(units):
        for ei, e in enumerate(u.get("entries") or []):
            e = dict(e)
            if clean(e.get("term")) and e.get("pos") is None:
                e["pos"], e["word"] = "other", clean(e["term"])
            eid = clean(e.get("id")) or f"u{ui}e{ei}"
            if eid in ids:
                errors.append(f"Wort-ID „{eid}“ kommt doppelt vor (das zweite wird übersprungen).")
                continue
            p = lexicon.problem(e, eid, lang if is_lang else "xx")
            if p:
                errors.append(p + " (wird übersprungen)")
                continue
            ids[eid] = lexicon.headword(e, lang)
            entries += 1
            if is_lang:
                for key, idx in lexicon.ASKED.get((lang, e["pos"]), []):
                    if not lexicon.asked_value(e, key, idx):
                        missing_forms[(e["pos"], key, idx)] = missing_forms.get((e["pos"], key, idx), 0) + 1
            for key in ("audio", "exAudio"):
                if clean(e.get(key)):
                    used_audio.add(clean(e[key]))
                    if clean(e[key]) not in audio_files:
                        notes.append(f"Wort {eid}: Sprachdatei „{e[key]}“ fehlt in audio/ (das Wort bleibt, ohne Aufnahme).")
    if entries > MAX_CARDS:
        errors.append(f"Mehr als {MAX_CARDS} Wörter: in mehrere Kurse teilen.")
    if entries == 0:
        errors.append("Im Wortschatz gibt es keine gültigen Wörter.")
    for (pos, key, idx), n in sorted(missing_forms.items(), key=lambda x: str(x)):
        notes.append(f"{n} Wörter der Art „{pos}“ haben keine Form „{key}{'' if idx is None else '[' + str(idx) + ']'}“. Das ist in Ordnung, wenn es sie wirklich nicht gibt (sie wird dann nie abgefragt). Sonst ergänzen, nichts erfinden.")

    tasks = lesson.get("tasks") or []
    ok_tasks, covered, kinds = 0, set(), {}
    if tasks and typ != "lesson":
        errors.append("Aufgaben gehören in eine .lesson-Datei (manifest.json: type „lesson“).")
    if len(tasks) > MAX_TASKS:
        errors.append(f"Mehr als {MAX_TASKS} Aufgaben: der Rest würde ignoriert.")
    seen = set()
    for t in tasks[:MAX_TASKS]:
        tid = clean(t.get("id"))
        if tid in seen:
            notes.append(f"Aufgabe {tid}: id kommt doppelt vor.")
        seen.add(tid)
        aud = clean(t.get("audio"))
        if aud:
            used_audio.add(aud)
        p = task_problem(t, set(ids))
        if p is None and clean(t.get("type")) == "listen" and aud not in audio_files:
            p = f"Aufgabe {tid}: die Sprachdatei „{aud}“ fehlt in audio/."
        if p:
            errors.append(p + " (wird übersprungen)")
            continue
        if aud and aud not in audio_files:
            notes.append(f"Aufgabe {tid}: Sprachdatei „{aud}“ fehlt in audio/.")
        ok_tasks += 1
        covered.update(t["words"])
        kinds[t["type"]] = kinds.get(t["type"], 0) + 1
        if len(t["words"]) > 6:
            notes.append(f"Aufgabe {tid}: {len(t['words'])} Wörter. Eine Aufgabe sollte wenige Wörter prüfen, sonst wird jeder Fehler zu breit gewertet.")
    if tasks and covered != set(ids):
        notes.append(f"{len(set(ids) - covered)} Wörter haben keine eigene Aufgabe (die App baut für sie die üblichen).")
    once = [w for w in ids if sum(1 for t in tasks if w in (t.get('words') or [])) == 1]
    if tasks and once:
        notes.append(f"{len(once)} Wörter stecken nur in einer Aufgabe. Besser sind mindestens zwei verschiedener Art.")
    unused = sorted(f for f in audio_files if f not in used_audio and f.rsplit('.', 1)[-1].lower() in AUDIO_EXT)
    if unused:
        notes.append(f"{len(unused)} Sprachdateien werden nirgends benutzt (werden nicht importiert).")
    stats = {"typ": typ, "sprache": lang, "woerter": entries, "aufgaben_gueltig": ok_tasks, "aufgaben_gesamt": len(tasks), "sprachdateien": len(audio_files), "arten": kinds}
    return errors, notes, stats


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    if not args:
        sys.exit(__doc__)
    errors, notes, stats = validate(args[0])
    if "--json" in sys.argv:
        print(json.dumps({"errors": errors, "notes": notes, "stats": stats}, ensure_ascii=False, indent=1))
    else:
        for e in errors:
            print("FEHLER ", e)
        for n in notes:
            print("Hinweis", n)
        if stats:
            print("Zahlen: ", stats)
        print("OK" if not errors else f"{len(errors)} Fehler")
    sys.exit(1 if errors else 0)


if __name__ == "__main__":
    main()
