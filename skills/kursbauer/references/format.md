# Format: {kursname}.content.bettervok und {kursname}.lesson.bettervok

Beide Dateien sind **umbenannte ZIP-Dateien**. Im Ordner beim Bauen liegen dieselben Dateien lose; `scripts/pack_course.py` packt sie.

| Datei | .content.bettervok | .lesson.bettervok |
|---|---|---|
| manifest.json | ja | ja |
| content.json (Wortschatz / Wissen) | ja | ja |
| lesson.json (Aufgaben, Figuren, Antworten) | nein | ja |
| audio/*.mp3 (Stimme) | nein | ja |

`.content` = nur das, was man lernen soll. `.lesson` = ganzer Kurs mit Aufgaben, festgelegten Figuren, Antworten, Sprachdateien. Ohne eigene Aufgaben baut die App aus einem `.content` selbst Aufgaben zu **allen vorhandenen Formen**.

## manifest.json
```json
{ "format": "bettervok", "type": "lesson", "version": 1, "title": "Latein Lektion 12", "language": "la", "color": "green", "formTasks": false }
```
- `type`: `content` oder `lesson`. `language`: `la`, `grc`, `en`, `es`, `fr`, `it`, `pt` (Sprachkurse) oder ein Fach-Kürzel (`bio`, `ma`, `ge`, `ch` …, Wissens-Kurse). `color`: green, blue, purple, orange, red, teal.
- `formTasks: true` (nur bei `lesson`): die App ergänzt zu den eigenen Aufgaben die automatischen Formen-Aufgaben.

## content.json
```json
{ "units": [ { "title": "Lektion 12", "entries": [ { "id": "w001", "pos": "noun", "meaning": ["Freund"], "nomSg": "amicus", "gender": "m", "gen": "amici", "ex": ["Amicus venit.", "Der Freund kommt."] } ] } ] }
```
Jeder Eintrag (ein Wort) hat **nur, was es gibt**. Fehlt eine Form, wird sie nie abgefragt und nie erfunden. **Kein Semikolon**, keine Aufzählungszeichen, keine Zeilenumbrüche: jede Bedeutung und jede Form ist ein eigener Eintrag.

Pflicht: `id` (stabil, z. B. `w001`), `pos`, `meaning` (Liste), und das Wort selbst (siehe Tabelle). Optional: `ex` [Satz, Übersetzung], `mnemonic`, `audio`, `exAudio` (Dateiname in audio/).

`pos`: `noun`, `verb`, `adj`, `adv`, `prep`, `conj`, `pron`, `num`, `interj`, `other`.

| Feld | Bedeutung |
|---|---|
| nomSg | Nomen: Nominativ Singular |
| gender | Nomen: `m`, `f`, `n` (en kennt keins) |
| gen | Nomen: Genitiv Singular (la, grc) |
| plural | Nomen: Plural (en, es, fr, it, pt) |
| inf | Verb: Infinitiv |
| pres1 | Verb: 1. Person Singular Präsens (amo) |
| perf1 | Verb Latein: 1. Person Singular Perfekt (amavi) |
| aor1 | Verb Altgriechisch: 1. Person Singular Aorist |
| past, pp | Verb Englisch: Simple Past, Past Participle · es/fr/it/pt: `pp` = Partizip Perfekt |
| pret1 | Verb Spanisch, Portugiesisch: 1. Person Singular Pretérito |
| adj | Adjektiv als Liste. la/grc: `["pius","pia","pium"]` (m, f, n) · en: Grundform, Komparativ, Superlativ · es/fr/it/pt: `[m, f]` |
| word | alles ohne Beugung (Adverb, Präposition, Konjunktion, Zahl) und Begriffe in Wissens-Kursen |

Wissens-Kurse (Bio, Mathe, Geschichte …): `{"id":"b1","term":"Mitose","meaning":["Zellkernteilung"]}`.

### Was je Sprache gespeichert und abgefragt wird
- **Latein (la):** Nomen nomSg, gender, gen · Verb pres1 (amo), inf (amare), perf1 (amavi) · Adjektiv adj [m, f, n] · sonst word
- **Altgriechisch (grc):** Nomen nomSg, gender, gen · Verb pres1, inf, aor1 · Adjektiv adj [m, f, n]
- **Englisch (en):** Nomen nomSg, plural (nur wenn gefragt/unregelmäßig) · Verb inf, past, pp · Adjektiv adj [Grundform, Komparativ, Superlativ]
- **Spanisch (es):** Nomen nomSg, gender, plural · Verb inf, pres1, pret1, pp · Adjektiv adj [m, f]
- **Französisch (fr), Italienisch (it):** Nomen nomSg, gender, plural · Verb inf, pres1, pp · Adjektiv adj [m, f]
- **Portugiesisch (pt):** wie Spanisch

Die Tabelle steht auch in `scripts/lexicon.py` (gleich wie in der App). Mehr Sprachen werden in der App und dort ergänzt.

## lesson.json
```json
{ "tasks": [ { "id": "t001", "type": "write", "words": ["w001"], "prompt": "Genitiv von amicus?", "answer": "amici", "character": "fuchs", "level": 2, "tip": "Denk an -i.", "explanation": "…", "audio": "t001.mp3" } ] }
```
`words` = IDs aus content.json, die diese Aufgabe lehrt (Pflicht). Falsch gelöst → alle ihre Wörter werden Schwächen. Felder je Art:

| type | Pflichtfelder | Hinweis |
|---|---|---|
| choose | prompt, options (2–5), answer | answer steht in options |
| trueFalse | statement, yes (true/false) | prompt optional |
| gender | prompt, options, answer | meist ["m","f","n"] |
| forms | prompt, options, answer | Formen-Auswahl |
| oddOne | prompt, options, answer | answer = das, was nicht passt |
| listen | audio, options, answer | prompt optional |
| write | prompt, answer | Tippen, Tippfehler und Beiwerk wie Genus/Klammern sind erlaubt |
| parts | prompt, answer | mehrere Formen |
| numeric | prompt, answer (Zahl) | |
| explain | prompt, answer | freie Antwort |
| order | items (3–6, richtige Reihenfolge) | |
| sort | groups (2), items (4–8), itemGroups | |
| speak | | Sprechaufgabe |

Optional überall: `character` (piks, flitz, baer, fuchs, nuss, bruno, otti, rocco, tilda, hoppel), `tip` (Satz der Figur), `level` 1–3, `unit`, `explanation`, `audio`.

## audio/
mp3 (auch m4a, wav, aac), nur Dateinamen. `<kurs>-w001.mp3` Wort, `<kurs>-w001-ex.mp3` Beispielsatz, `<kurs>-t012.mp3` Aufgabe.

## Grenzen
5000 Wörter, 2000 Aufgaben, 150 MB je Datei. Alle IDs werden beim Import neu vergeben; Fortschritt anderer Kurse bleibt unberührt. Ungültige Wörter/Aufgaben werden übersprungen und gemeldet.
