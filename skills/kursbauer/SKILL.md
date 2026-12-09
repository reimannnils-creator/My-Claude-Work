---
name: kursbauer
description: Baut große, fertige better/vok-Kurse als ZIP (Wörter, Aufgaben mit Wort-Markierung, Figuren, ElevenLabs-Sprachdateien). Nutzen bei /kursbauer, "baue einen Kurs für better/vok", Kurs-ZIP, Vokabelkurs mit Aufgaben.
---

# Kursbauer: Kurse für better/vok (Maxvok)

Ergebnis: eine `.zip`, die Nils in better/vok unter Einstellungen → Kurse austauschen → „Datei wählen“ importiert (braucht Maxvok).
Inhalt der ZIP: `course.json` (Karten + Aufgaben) und `audio/` (Sprachdateien). Das ganze Format steht in `references/format.md`.

## Was diesen Skill besonders macht
1. **Jede Aufgabe sagt, welche Wörter sie lehrt** (`words` = Karten-IDs). Die App nimmt das für die Personalisierung: macht jemand eine Aufgabe falsch, werden ALLE ihre Wörter zur Schwäche und kommen früher wieder. Ohne `words` wird die Aufgabe nicht importiert.
2. **Jede Aufgabe wählt ihre Figur** (`character`) und kann einen eigenen Satz der Figur mitbringen (`tip`).
3. **Sprachdateien:** Wörter, Beispielsätze und Hör-Aufgaben bekommen fertige Aufnahmen, wenn ElevenLabs erreichbar ist.

## Ablauf (jeder Schritt ist ein Werkzeug-Aufruf, nichts davon ist Theorie)
1. **Klären, was gebaut wird** (eine Frage, wenn es fehlt): Fach und Sprache (`subject`: la, en, fr, es, it, ma, de, bio …), Lektion/Thema, Umfang, Material (Vokabelliste, Foto, Buchseite). Inhalte kommen aus dem Material, das Nils liefert. Was nicht im Material steht und du nicht sicher weißt, markierst du in der Antwort als „bitte prüfen“, statt es zu erfinden.
2. **Karten bauen** (`units` → `cards`): `a` = Begriff in der Lernsprache, `b` = Bedeutung. Stabile IDs: `w001`, `w002` … (nie ändern, wenn der Kurs später erweitert wird). Zusatzfelder nur, wenn sie stimmen: `pos`, `gender`, `forms`, `parts`, `ex` (Satz + Übersetzung), `mnemonic`.
3. **Aufgaben bauen** (`tasks`): Faustregeln
   - Jede Karte steckt in mindestens 2 Aufgaben verschiedener Art (z. B. choose + write + listen).
   - Eine Aufgabe prüft EIN Ding. `words` nennt genau die Karten, die dafür gewusst sein müssen (meist 1, bei Sätzen und Gruppen 2–4).
   - Falsche Antwortmöglichkeiten sind plausibel (gleiche Wortart, ähnliche Endung), nie albern und nie auch richtig.
   - Mische die 13 Arten, nutze `level` 1–3 für leicht bis schwer, `explanation` für „Warum?“.
   - Figur passend wählen: Fuchs Grammatik/Formen, Hoppel Hören/Aussprechen/Sprechen, Nuss Zahlen, Bruno Wissen/Erklären/Sortieren, Rocco „Was passt nicht?“, Tilda Reihenfolge/Buchstaben/Wiederholen, Otti Englisch, Bär Deutsch/Lesen, Flitz Tempo, Piks allgemein.
4. **Prüfen:** `python3 scripts/validate_course.py <Ordner>`. Bei Fehlern erst beheben, dann weiter. Die Regeln sind dieselben wie in der App; was hier durchfällt, wird dort übersprungen.
5. **Sprachdateien** (wenn ElevenLabs verfügbar ist, siehe unten): `python3 scripts/make_audio.py <Ordner>`. Es erzeugt nur, was fehlt.
6. **Packen:** `python3 scripts/pack_course.py <Ordner> --out "<Kursname>.zip"` (prüft vorher noch einmal). Datei mit SendUserFile abliefern.
7. **Antwort (kurz, deutsch):** Zahl der Karten, Aufgaben, Sprachdateien; was „bitte prüfen“ ist; so importiert er sie.

## ElevenLabs: nutzen, wenn verfügbar
Verfügbar heißt: (a) die Umgebungsvariable `ELEVENLABS_API_KEY` ist gesetzt, oder (b) ElevenLabs-Werkzeuge (z. B. `creative_generate_speech`, `creative_list_voices`) sind in dieser Sitzung da. Dann erzeugst du die Sprachdateien. Sonst baust du das ZIP ohne `audio/` und sagst in einem Satz, warum (die App spricht dann mit der normalen Stimme).
- Erfinde nie einen Schlüssel und rate keine Stimmen-ID: Stimme aus der Liste des Kontos oder von Nils nehmen.
- Keine Probeläufe und keine Testgenerierungen. Erzeugt wird einmal, was der Kurs braucht (`make_audio.py --list` zählt vorher nur, ohne zu erzeugen).
- Mit Werkzeugen statt Schlüssel: Texte aus `python3 scripts/make_audio.py <Ordner> --list` holen, je Text `creative_generate_speech` aufrufen, die Datei unter dem angegebenen Namen in `audio/` ablegen.
- Dateinamen: `<kursname>-w001.mp3` für das Wort, `<kursname>-w001-ex.mp3` für den Beispielsatz, `<kursname>-t012.mp3` für Aufgaben. Das Wort wird in der Sprache von `a` gesprochen, nicht auf Deutsch.

## Grenzen (App)
Höchstens 5000 Karten und 2000 Aufgaben je ZIP, Sprachdateien mp3/m4a/wav/aac, ZIP bis 150 MB. Größere Kurse in mehrere ZIPs teilen (jede mit eigenem Titel). Alle IDs werden beim Import neu vergeben; Fortschritt anderer Kurse bleibt unberührt.
