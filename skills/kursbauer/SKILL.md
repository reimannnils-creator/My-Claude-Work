---
name: kursbauer
description: Baut better/vok-Kurse als .content.bettervok (nur Wortschatz mit allen Formen) oder .lesson.bettervok (ganzer Kurs mit Aufgaben, Figuren, ElevenLabs-Stimme). Nutzen bei /kursbauer, "baue einen Kurs für better/vok", Vokabelkurs, Lektion.
---

# Kursbauer: Kurse für better/vok

Ergebnis: eine Datei, die Nils in better/vok unter Einstellungen → Kurse austauschen → „Datei wählen“ einliest.
- `{kursname}.content.bettervok`: nur der Wortschatz (alle Formen je Wort). Die App baut daraus selbst Aufgaben zu jeder Form. Für alle Nutzer.
- `{kursname}.lesson.bettervok`: ganzer Kurs mit Wortschatz, Aufgaben, festgelegten Figuren, Antworten, mp3-Stimme (Maxvok).

Beide sind umbenannte ZIP-Dateien. Das ganze Format steht in `references/format.md`, die Formen je Sprache in `scripts/lexicon.py`. **Lies `references/format.md`, bevor du baust.**

## Regeln für den Wortschatz (wichtig)
1. Ein Wort speichert **nur, was es gibt**: Wortart, Bedeutungen und je Sprache die Formen aus der Tabelle (Latein: nomSg, gender, gen · pres1, inf, perf1 · adj [m, f, n] …). Sonst nichts.
2. **Gibt es eine Form nicht, lässt du das Feld weg.** Nie erfinden, nie raten, nie „–“ oder „keine“ eintragen. Was fehlt, wird nie abgefragt. Unsicher? In der Antwort als „bitte prüfen“ nennen und weglassen.
3. **Kein Semikolon**, keine Aufzählungszeichen: jede Bedeutung ist ein eigener Listeneintrag, jede Form ein eigenes Feld.
4. Sprachen: la, grc, en, es, fr, it, pt. Wissens-Kurse mit `term` + `meaning`.

## Was diesen Skill besonders macht (nur .lesson)
1. **Jede Aufgabe sagt, welche Wörter sie lehrt** (`words` = Wort-IDs). Falsch gelöst → alle ihre Wörter werden Schwächen und kommen früher wieder. Ohne `words` wird die Aufgabe nicht importiert.
2. **Jede Aufgabe wählt ihre Figur** (`character`) und kann einen Satz der Figur mitbringen (`tip`).
3. **Sprachdateien:** Wörter, Beispielsätze und Hör-Aufgaben bekommen mp3, wenn ElevenLabs erreichbar ist.

## Ablauf (jeder Schritt ist ein Werkzeug-Aufruf)
1. **Klären** (eine Frage, nur wenn es fehlt): Sprache/Fach, Lektion/Thema, Umfang, Material, und ob nur Wortschatz (`content`) oder ganzer Kurs (`lesson`). Inhalte kommen aus dem Material von Nils; was nicht drinsteht und du nicht sicher weißt: „bitte prüfen“.
2. **Ordner anlegen:** `manifest.json`, `content.json`, bei `lesson` `lesson.json` und `audio/`. IDs `w001`, `w002` … (nie ändern, wenn der Kurs später wächst).
3. **Aufgaben bauen** (nur lesson): Jede Form, die ein Wort hat, mindestens einmal abfragen; jedes Wort in mindestens 2 Aufgaben verschiedener Art. Eine Aufgabe prüft EIN Ding; `words` nennt genau die nötigen Wörter (meist 1, Sätze 2–4). Falsche Optionen plausibel (gleiche Wortart/Endung), nie auch richtig. 13 Arten mischen, `level` 1–3, `explanation` für „Warum?“. Figuren: Fuchs Grammatik/Formen, Hoppel Hören/Sprechen, Nuss Zahlen, Bruno Wissen/Erklären/Sortieren, Rocco „Was passt nicht?“, Tilda Reihenfolge/Wiederholen, Otti Englisch, Bär Deutsch/Lesen, Flitz Tempo, Piks allgemein. Bei Genus/Formen nicht nach Formen fragen, die das Wort nicht hat.
4. **Prüfen:** `python3 scripts/validate_course.py <Ordner>` (gleiche Regeln wie die App). Fehler beheben.
5. **Sprachdateien** (lesson, wenn ElevenLabs verfügbar, siehe unten): `python3 scripts/make_audio.py <Ordner>`.
6. **Packen:** `python3 scripts/pack_course.py <Ordner> --out "<Kursname>"` → `<Kursname>.content.bettervok` bzw. `.lesson.bettervok`. Mit SendUserFile abliefern.
7. **Antwort (kurz, deutsch):** Zahl der Wörter, Aufgaben, Sprachdateien; was „bitte prüfen“ ist; so wird eingelesen.

## ElevenLabs: nutzen, wenn verfügbar
Verfügbar heißt: `ELEVENLABS_API_KEY` ist gesetzt, oder ElevenLabs-Werkzeuge (`creative_generate_speech`, `creative_list_voices`) sind da. Sonst `.lesson` ohne `audio/` bauen und in einem Satz sagen warum (die App spricht dann mit der normalen Stimme).
- Nie einen Schlüssel erfinden, nie Stimmen-IDs raten: Stimme aus der Liste des Kontos oder von Nils.
- Keine Probeläufe und Testgenerierungen. Erzeugt wird einmal, was der Kurs braucht (`make_audio.py <Ordner> --list` zählt vorher nur).
- Ohne Schlüssel mit Werkzeugen: Texte aus `--list`, je Text `creative_generate_speech`, Datei unter dem angegebenen Namen in `audio/` ablegen und im Eintrag/ der Aufgabe `audio`/`exAudio` setzen.
- Das Wort wird in der Sprache des Wortes gesprochen, nicht auf Deutsch.

## Grenzen
5000 Wörter, 2000 Aufgaben, Sprachdateien mp3/m4a/wav/aac, bis 150 MB je Datei. Größere Kurse in mehrere Dateien teilen (jede mit eigenem Titel).
