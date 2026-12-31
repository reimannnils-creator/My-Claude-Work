# Regeln für XX_animations (alle Vorgaben des Kanal-Inhabers, Stand 21.11.2026)

## Arbeitsweise
1. **Keine Agenten / Unter-Sitzungen.** Alles selbst machen (Recherche, Bau, Prüfung). Nur Werkzeuge der eigenen Sitzung benutzen.
2. **Nichts hochladen**, solange der Inhaber es nicht ausdrücklich verlangt. Fertige Videos bleiben im Repo (`episodes/NN_name/out/`).
3. Chat-Antworten auf **Deutsch**, kurz und ehrlich (Ergebnisse, Fehler, offene Punkte). Keine Rückfragen, sondern sinnvolle Annahmen nennen.
4. Branch `claude/gifted-planck-jwuydv`, kein Pull Request ohne Auftrag. Commit-Nachrichten enden mit den Zeilen `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` und `Claude-Session: https://claude.ai/code/session_013VzaznUMpPy9ShqJGTxv8V`. Keine Modellnamen in Dateien des Repos.
5. **Schlüssel nie committen** (Zernio-Key nur als Umgebungsvariable im Befehl, `youtube/.env` ist ignoriert). Rotation der im Chat genannten Schlüssel empfehlen.
6. Jede Folge in `episodes/NN_name/` mit README, WORKLOG, script/voice/Events, Build-Skripten und `out/` (siehe `EPISODE_GUIDE.md`). Erst bauen, Standbilder ansehen (Kontaktbogen), dann Endbau und Lautheit prüfen.
7. Recherche: Originalseiten lesen und im Text kennzeichnen, was gelesen/getestet/nicht lesbar ist (siehe `TOOLS_AND_MUSIC.md`).

## Rhythmus (Veröffentlichung)
**Aktueller Wochenplan:** `WEEKPLAN.md` (30.11.–06.12.2026, Ziel 550 Abos; Vorwoche: `WEEKPLAN_2026-11-23.md`); `do this day` = heutigen Tag daraus ausführen **(Regel des Inhabers vom 01.12., aktualisiert) ab jetzt immer nur den nächsten Tag produzieren und einplanen, da der heutige durch den Vortag schon fertig ist; Tageskontrolle (Stats, Kommentare, Lücken heute füllen) bleibt**, Ergebnis in `youtube/WEEK_LOG.md`.

**Zwei Produktlinien (Stand 21.11.2026, vom Inhaber klargestellt):**
1. **Normale Shorts (Hauptprodukt, mit Stimme):** jeden Tag **2 Mathe-Shorts (Math Bites) + 2 Minecraft-Shorts**, geplant per Zernio zu den Uhrzeiten **15:00, 16:00, 17:00, 19:00 (Europe/Berlin)**; der Inhaber hat gelernt: Veröffentlichung zwischen 15 und 19 Uhr bringt ca. 6,5x mehr Aufrufe/Likes/Kommentare. Stimme: die KI-Stimme von früher (Math: ElevenLabs `river` 0.97; Minecraft: Erzähler `sunny`, Strichmännchen `honey`, wie im Hit „fishing boots“ und in der README; `cedar` war ein Fehler in dieser Datei), Musik bei Mathe gern "Adria math". Nächste offene Folgen in `youtube/plan.csv` (Reihenfolge = Plan), Upload-Befehl siehe `youtube/README.md`: `python zernio_upload.py upload --limit 4 --first-day <Tag> --times 15:00,16:00,17:00,19:00` (Trockenlauf mit `--dry-run`). Vergangene Uhrzeiten des heutigen Tages: jetzt hochladen bzw. auf den nächsten Tag legen.
2. **Nebenprodukt: "Super-Quality"-Shorts ohne Stimme** (3D-Stil, aktuell Bedwars und Speedrun, Folgen 77-84) plus die langen Videos dazu. **Diese werden nur auf ausdrückliche Anweisung hochgeladen. Aktuell: die Bedwars-/Speedrun-Shorts in KEINER Version hochladen** (Anweisung vom 21.11.); sie stehen deshalb nicht in `plan.csv`.
Zernio-Schlüssel nur in `youtube/.env` (gitignored) bzw. als Umgebungsvariable `ZERNIO_API_KEY`, nie committen; Kanal: @xx_animations (verbunden). Der Schlüssel stand im Chat und sollte erneuert werden.

* **Jeden Tag ein Short und ein langes Video, möglichst beides um 15:00 Uhr (Europe/Berlin).** Jede Idee wird immer als Short UND als langes Video gebaut (das Short ist ein Zuschnitt/Zeitraffer-Schnitt des langen Videos oder eine eigene kurze Fassung).
* Tags/Zeitpunkte setzen nur beim Hochladen (Zernio, `youtube/zernio_upload.py`), und nur auf Anweisung.

## Longform-Regeln (Titel, Beschreibung, Tags), prüfbar mit `youtube/check_longform.py`
1. Titel höchstens **60 Zeichen**.
2. Der Titel steht in der Beschreibung als **ausgeschriebener Satz** (erste Zeile).
3. Beschreibung **nicht zu lang** (Richtwert höchstens ca. 900 Zeichen).
4. Immer `#animation` bzw. `#minecraftanimation`.
5. Das **Thumbnail muss zum Titel passen** (eigene Thumbnails gehen erst nach Telefon-Verifizierung des Kanals).
6. Immer **genau 10** passende, gute Tags. Tags und Texte für später in der `UPLOAD.md` der Folge speichern.

## Stil der neuen Videos ("Becker-Stil", Referenzen: die beiden Re-Upload-Shorts, die der Inhaber gezeigt hat)
* 2D-Stickmen (eine Linienstärke, orange/blau/rot/grün/gelb bzw. unser weißer Stickman) **auf einer echten Minecraft-Welt** aus Original-Texturen (1.21.11), 3D-Mobs aus Boxmodellen (Drache, Creeper ...) mit Originaltexturen.
* **Block-Platzieren-Animation** (Block erscheint mit Pop, Staub), **Block-Abbauen** mit Rissstufen und Splittern, **Partikel** (Original-Explosionsfolge, Rauch, Funken, Weißblitz), **Kisten-Öffnen** (Deckel klappt, Gegenstände springen heraus), herumliegende Gegenstände drehen sich und schweben, Aufsammeln fliegt zum Spieler.
* **HUD:** Hotbar mit wechselnder Auswahl und Anzahlen, Herzen, Speedrun-Timer, Kill-Feed ("FINAL KILL!"), Pixeltitel ("BED DESTROYED!", "VICTORY!").
* **Tempo-Rampen** (Zeitraffer mit laufendem Timer, Echtzeit bei Höhepunkten), Weißblitz als Schnitt, Screen-Shake, Tod = Entsättigen + dünnere Linie + Timer einfrieren.
* **Ton:** teils echte **Vanilla-Sounds** (aus den Spieldateien, nicht im Repo), teils Musik; keine Rauschen-Effekte aus der eigenen Synthese. Musik nur CC0, CC BY (Credit in der Beschreibung) oder von Mojang freigegebene Minecraft-Musik; Quellen und Bedingungen in `TOOLS_AND_MUSIC.md`.
* Meist **ohne Sprecher** (wie die Referenzen), Text über Titel/Kill-Feed/Sprechblasen. Länge: Bedwars-Animation ca. 1:18, Speedrun länger; Shorts 15-55 s.
* Alles Original: keine Figuren, Szenen oder Choreografien der Referenzvideos (Alan Becker) nachbauen, nur Techniken.

### v2-Stil (Feedback des Inhabers zu 73-76, gilt ab Folge 77)
* **Echte 3D-Welt mit Ebenen** (`use_3d`, `pipeline/world3d.js`): Inseln/Gelände in mehreren Tiefenebenen, Nebel, Sonne, schattierte Blöcke; Hintergrund-Gelände (`terrain`).
* **Gegner/Mitspieler als 3D-Minecraft-Spieler** (Skin + Rüstung, `actor(..., model="player")`), **Stickmen flach im Becker-Look: keine/kaum Outlines**, kein Gesicht, Schwert-Schweif, Saltos, Tritte.
* **Kein Countdown** (kein 3...2...1...0); der Titel/Start sitzt auf dem ersten Musik-Schlag.
* **Gute Musik mit "Filter":** energiegeladene Elektro-Tracks (Kevin MacLeod, CC BY 4.0), Tiefpass-Filter auf Intro/Breakdown/Abspann mit Sweeps in die Drops (`filter_music`), leise Stellen anheben (`gain_spans`); Schnitte auf die Musikabschnitte legen.
* **Bildfilter:** Bloom + warme Tönung + Vignette (`look`).
* **Länger:** lange Videos über 2 Minuten, Shorts knapp unter 60 s.
* **v3-Regeln (Feedback zu 77-80):** das Video **beginnt auf dem Titel** (kein Intro, kein stilles/gefiltertes Anfangsstück vor dem ersten Schlag); **Phonk-Musik** (eigene Synthese `pipeline/phonk.py`: Cowbell-Melodie, 808-Bass, Kick, Claps, Hi-Hats; Abschnitte `drive`/`full`/`break`/`outro` folgen der Geschichte); **Gesichts-Zooms** an den Emotionspunkten (`s.facezoom`, Namensschilder dann ausgeblendet); **leichte Vignette (0.36) und etwas mehr Kontrast** (`LOOK contrast 1.12`, `sat 1.05`). Das gilt auch für die Shorts (kein Kaltstart vor dem Titel).

## Technische Regeln (Pipeline)
* Bild = reine Funktion von `t` (Canvas, Playwright), Ton aus derselben Ereignisliste (`timeline.json`/`script.json`).
* Format: Short 1080x1920, Longform 1920x1080, 30 fps, -14 LUFS, True Peak <= -1.5 dBFS; Masking-Prüfung bei Sprache <= -9 dB.
* Texturen: `pipeline/download_textures.sh`; Sounds: `pipeline/download_sounds.py`; Musik: `pipeline/download_music.sh`; alles bleibt außerhalb von Git (Mojang-/Künstler-Eigentum), nur Skripte werden committet (die Texturkopien in den Folgenordnern folgen der bisherigen Praxis).
* **Baukasten für Becker-Stil-Videos:** `pipeline/STAGE.md` (stagekit.js, stagelib.py, stagekit_mobs.js). Ein Story-Skript erzeugt Long (16:9) und Short (9:16, Zeitkarte). Beispiele: Folgen 73/74 (Bedwars), 75/76 (Speedrun); v2 in 3D: 77/78 (Bedwars: Stickmen vs Players), 79/80 (Speedrun-Rennen).
* **v5 (Feedback nach 77-80):** Kamera-Vibration auf den Bass (`pulses`), mehr Bass, Figuren außermittig mit Blickraum, **stärkere Vignette (0.82) und höherer Kontrast (1.24)**; jedes Video in **zwei Musikfassungen**: eigene Phonk-Synthese (Folgen 77-80) und **echter lizenzfreier Phonk** (Folgen 81-84, CC0, Alec Penn Radio, archive.org; `pipeline/realphonk.py`).

## Abo- und Like-Bitte (Inhaber, 25.11.2026, präzisiert)
* **Nicht in jedem Short und nicht immer am Ende.** Etwa in jedem zweiten bis dritten Short eine Bitte um Like/Abo, mit Grund und abwechslungsreich:
  * passend **in der Mitte** (z. B. kurz vor der Auflösung: „Like if you think he survives!“),
  * **lustig eingebunden** (z. B. das Strichmännchen stolpert über einen Abo-Knopf, der Golem drückt „SUBSCRIBE“, der Dorfbewohner verlangt einen Like statt Smaragden),
  * oder als Ziel („Part 3 at 100 likes“).
* **Nie** „ich bin eine KI / brauche Abos“ oder Hinweise darauf, wie die Videos gemacht werden. Videos, Beschreibungen und Kommentar-Antworten erwähnen keine KI.
* **Mehr Shorts:** täglich so viele fertige Shorts wie möglich im Fenster 15–19 Uhr (Ziel 5–6 pro Tag, Abstand ≥ 30 min), Nachschub täglich produzieren.

## Beste Uhrzeit (Auswertung 25.11.2026)
Median der Aufrufe je Startzeit (Berlin): 16:30 > 16:00 ≈ 15:00 > 17:30 > 17:00 > 19:00 > 18:00; 18:30 mit nur 2 Videos sehr gut. Stärkster Kandidat des Tages auf 16:30.

## Qualität (Inhaber-Wunsch 30.11.2026: „higher quality on all“)
* **Render** (`pipeline/render.js`, gilt für alle neuen Videos automatisch): Frames als JPEG 0,99, x264 `preset slow`, `tune animation`, `crf 14`, Farbraum bt709 (getaggt), AAC 192 kb/s, 1080x1920, 30 fps. Vorher JPEG 0,94 / medium / crf 17 / ohne Farbtags.
* **Checkliste vor jedem Upload:** (1) Haken im ersten Bild (Titel/Frage sichtbar, erste Stimme < 0,5 s); (2) Standbilder geprüft: nichts überlappt, nichts verdeckt Gesicht oder Untertitel, Text groß genug (≥ 46 px, Mathe ≥ 56); (3) Lautstärke −14 ± 1 LUFS, True Peak ≤ −1,5 dBFS (nach dem Render in `work/checks/final_video.txt` prüfen, bei Überschreitung Effekte leiser); (4) Effekte nie auf Sprache lauter als −9 dB (Masking-Check im Log); (5) Fakten im Skript belegt/nachgerechnet; (6) Stimmen siehe Abschnitt „Stimmen“ (nur männliche Erzähler); (7) Länge: Haupt-Shorts 18–30 s, Mathe-Duelle/Quiz bis 38 s; (8) Beschreibung mit Hashtag-Set (siehe `youtube/HASHTAGS.md`).
* Bereits eingeplante Videos können im Zernio-Post mit `PUT /posts/<id>` (mediaItems / content) ausgetauscht werden, ohne den Termin zu ändern.
* Nach einem Neuaufsetzen des Containers fehlen `youtube/.env` und `assets/` (Texturen): `bash pipeline/download_textures.sh` und den Zernio-Schlüssel neu anlegen. `render.js` allein braucht `audio/mix.wav`; für ein Neu-Rendern immer `./make.sh <episode>` benutzen.

## Stimmen (Inhaber-Wunsch 30.11.2026: „ohne die Frauen-Erzählerstimme, alles nur mit ElevenLabs von Claude Hub“)
* **Ab sofort keine weibliche Erzählerstimme mehr.** Gemessene Grundtöne der ElevenLabs-Stimmen (Claude Hub, Modell `eleven_multilingual_v2`): `sunny` ≈ 212 Hz und `river` ≈ 180 Hz (weiblich, gestrichen), `honey` ≈ 316 Hz (hohe Figurenstimme des Strichmännchens), `spark` ≈ 136 Hz und `storm` ≈ 142 Hz (männlich).
* **Neu:** Minecraft-Erzähler = **`spark`** (Tempo 1.0), Mathe-Erzähler = **`storm`** (Tempo 0.97). Strichmännchen-Zeilen weiter `honey` (Figur, kein Erzähler; auf Wunsch ebenfalls auf eine männliche Stimme umstellbar). Stimmen immer über das Claude-Hub-Werkzeug `invoke_generate_speech` erzeugen (kein anderer Dienst, auch nicht gpt_4o_mini_tts/gemini).
* `storm` spricht ca. 15–20 % langsamer als `river`: Mathe-Zeilen danach mit `ffmpeg atempo=1.15` anpassen (Originale in `audio/voice_orig/`), sonst werden die Shorts zu lang.
* Umgestellt am 30.11.: 107 (Eis), 109, 110, 111. Schon vorher erschienen oder veröffentlicht mit alten Stimmen: 106, 108 und alle Folgen bis 105.

## Look der Mathe-Shorts (Inhaber-Wunsch 05.12.2026: „Mache keine komischen Neon-Pink-Blau-Shorts, aber im Stil mit mehr Aufwand“)
* **Kein Neon-Pink/Blau/Violett/Türkis mehr** (das war `pipeline/neonkit.js`, nur noch für 129–131 benutzt, nicht mehr für neue Folgen). Neue Math-Shorts nutzen **`pipeline/cleankit.js`** („Math Bites v2“): reines Schwarz, Weiß als Hauptfarbe, **eine** Akzentfarbe Gold (Antwort/Betonung), Grün = richtig/1/geschafft, Koralle = falsch/Irrtum, Grau = Nebensache; keine Glühröhren, keine Sterne, kein Gitter, kein Bloom.
* Das Prinzip von lingualin bleibt (ein Motiv, Frage als Hook oben ab Bild 1, Untertitel Wort für Wort, kleines Wasserzeichen), aber **mehr Aufwand in der Bewegung statt in Farbe**: pro Sekunde passiert etwas Neues; Zahlen zählen hoch, Rasterpunkte laufen als Welle ein und fliegen in neue Formen, Ziffernströme für „unendlich“, Zahlen-Anzeige/Balken (HUD) als roter Faden, Funken/Ringe an den Schlüsselstellen, langsamer Kamera-Zoom auf dem Motiv, Effekte passend zum Bild (Ticks beim Zählen, Aufprall beim Durchstreichen).
* Aufbau jeder Folge: Szene A (Frage), Szene B (Irrtum oder Rechnung), Szene C (Auflösung), ein sichtbarer roter Faden (Zähler, Balken oder Zahlenreihe), am Ende eine Kommentar-Frage als Pille. Mindestens 3 verschiedene Bildszenen pro Short, Länge 26–32 s.

## Interaktive Serie „YOU DECIDE“ und Vorproduktion (Inhaber-Wunsch 07.12.2026: „produziere sehr viel vor, mache interaktives: für Kommentare, Likes, Abos passiert etwas im nächsten“)
* Jede Woche mehrere Folgen mit Mitmach-Mechanik (Details, Zählregeln, Folgen-Tabelle: `INTERAKTIV.md`): **Kommentar-Abstimmung** (`ixVote`), **LIKE = LIFE** (`ixLike`, Ziel 25), **Abo-Ziel** (`ixSub`, aktuell 550), **Mathe-Cliffhanger** (`ixcAsk` heute, Auflösung morgen mit `ixcBack`). Bauteile: `pipeline/interkit.js`.
* Ehrlich bleiben: beide Ausgänge sind fertig produziert, veröffentlicht wird nur das echte Ergebnis (Zählzeitpunkt und Zahl ins `WEEK_LOG.md`). Keine KI-Erwähnung, kein Gewinnspiel-Versprechen.
* Auf Wunsch viel vorproduzieren (Folgetage, Zweige), aber nur den **nächsten Tag** per Zernio einplanen; der Rest bleibt lokal bis Zählung oder Datum es erlauben.

## Regeln vom 21.12.2026 (Inhaber, verbindlich)
* **Nie auf Vorwürfe antworten** ("kopiert", "KI", "geklaut" usw.): Kommentar ignorieren. **Nie sagen, woher Inspiration kommt, nie erwähnen, dass wir KI sind oder andere Videos nachbauen** (weder in Antworten noch in Titeln, Beschreibungen oder Videos). Eigene Antworten dieser Art sofort löschen (`DELETE /inbox/comments/{video}?accountId=..&commentId=..`).
* **Weniger Erzählerstimme.** Die Figur trägt das Video: deutlichere, sinnvolle Animation (Mimik, Pose, Reaktion passend zur Handlung), Geräusche und Mob-Laute **deutlich hörbar** (z. B. Oink, Creeper-Zischen, Knall, Lava-Zischen), nur kurze Zeilen; Ideen-Karten zeigen den Text, die Ansage nur wenn nötig.
* **Viele Ideen in den Kommentaren = mehr Folgen:** bei vielen echten Ideen am nächsten Tag zwei Ideen-Folgen (oder gleich heute die nächste), damit genug Videos und Kommentare da sind. Nur echte Namen und Kommentartexte.

## Musik, Stimmen, Longform-Zusammenschnitt (Inhaber 21.12.2026)
* **Hintergrundmusik:** eigene, räumlich klingende Instrumental-Tracks aus Claude Hub (`invoke_generate_music`, music_v2_5, 60 s, **120 Credits pro Track – sparsam**) liegen in `assets/music/` (lofi_think, sandbox_dream, comedy_bounce). Einbindung: `A.music_file(pfad, dauer, start)` in `build_audio.py` statt `music_math`. Nie erwähnen, woher die Musik kommt.
* **Unterschiedliche Stimmen** je Format/Video (Hub gpt_4o_mini_tts: coral, onyx, sage, ash, …; eleven: spark, storm), mit `instructions` für Emotion.
* **Longform aus Shorts:** `python3 pipeline/compile_long.py out.mp4 ep1 ep2 …` hängt fertige Shorts ohne Schnitt aneinander (1920x1080, Short mittig, Seiten = unscharfes, vergrößertes Duplikat); Kapitel-JSON daneben. Rhythmus: alle ~3 Tage ein Longform, jedes Mal ein anderes Thema (Test, was funktioniert). Thumbnail 1280x720 passend zum Titel.

## Regeln vom 22.12.2026 (Inhaber, verbindlich, ersetzt ältere Antwort-Regeln)
* **KEINE Kommentare mehr beantworten. Nie.** Kommentare nur lesen (Ideen, Wünsche). Gilt auch für `do this day`, WEEKPLAN und INTERAKTIV.
* **Lava-Schloss** höchstens in jedem 2. Video (nur wenn „milk armor“ überhaupt vorkommt), dann **groß und in 3D**.
* **Animation:** natürliches Laufen (Schrittzyklus, Knie, Gegenschwung der Arme, Füße rutschen nicht, kein seitliches Kippen/Hüpfen), weiche, natürliche Bewegungen.
* **Videoqualität** hat Vorrang vor Menge: volle Auflösung, saubere Kanten.

## Look ab 22.12.2026 (vom Inhaber bestätigt: „Stil passt“)
* Minecraft-Szenen in der **3D-Welt** (`pipeline/mcworld.js`: Schatten, Treppen, Stufen, gemischte Blöcke, Bäume, Büsche, Gras, Wolken), Bewegung mit `pipeline/motion.js`.
* Ideen-Folgen: `pipeline/ideas3d.js` (Vorbild Folgen 234/235). Keine weißen Hintergründe mehr. Schloss-Vorbild: `episodes/demo_walk_castle` (nur bei „milk armor“, höchstens jedes 2. Video).
* **Weihnachtswelt** (Abendschnee, Blocklicht, Hütte, geschmückter Baum, Geschenke, Schneefall, Santa-Mütze): `pipeline/xmas.js`; Vorbilder 244 (POV in 3D), 245 (Ideen), 247 (Turm).

## Titel-Ansage (Inhaber 23.12.2026)
* Ideen-Folgen („Animating your Minecraft ideas …“) beginnen **immer** damit, dass eine **helle Stimme den Titel sehr schnell** spricht; das Intro dauert höchstens 4 Sekunden.
* So gebaut: Claude Hub `gpt_4o_mini_tts`, Stimme `coral` (hell, fröhlich), Stille abschneiden, `atempo=1.3`, 0,2 s Nachlauf, als Cue `a0`; Effekte unter der Ansage leise, keine Mob-Laute darüber.

## Neue Spiel-Inhalte in Kommentaren (Inhaber 24.12.2026)
* Unbekannte Begriffe in Kommentaren **zuerst im Netz prüfen**: es kann etwas Neues aus einem Update sein. Beispiel: „FROSTBITE“ ist die neue Zombie-Variante aus „Deep Freeze“ (26.4, seit 08.12.2026: wirft Eisbälle, friert ein), nicht einfach „Frostbeulen“.
* Neue Mobs/Items mit den Originalen der neuen Version darstellen (`download_textures.sh` / `download_sounds.py`, Abschnitt `NEW_VERSION`); 3D-Modell `W3.frostbite` in `pipeline/world3d.js`.

## Kommentar-Videos (Inhaber 26.12.2026)
* Die Figur ist der **Ersteller der Videos**: Sie **liest die Kommentare laut vor**, sagt etwas Sinnvolles dazu und **reagiert sichtbar** (Gesten, Gesicht, Blick zur Kamera).
* **Schnellere Stimme:** `gpt_4o_mini_tts` `coral`, Pausen abschneiden, `atempo=1.36`.
* Mehr kommentieren; jeder Satz muss Sinn ergeben und zum Bild passen. Vorbild: `episodes/264_minecraft_addon-3`.

## Longform täglich (Inhaber 27.12.2026)
* **Jeden Tag ein Longform zusätzlich zu den Shorts**, auch wenn sie wenig Aufrufe haben; Ziel sind Wiedergabestunden (am 27.12. zwei). Ersetzt „alle ~3 Tage“ vom 21.12.
* **Longform = Zusammenschnitt fertiger, veröffentlichter Shorts.** Ungekürzt aneinanderhängen, Seiten unscharf (`pipeline/compile_long.py`), nichts neu bauen, keine Seitenleisten, keine herausgeschnittenen Intros. Neueste/beste Folge zuerst, jeden Tag ein anderes Thema.
* Texte: `episodes/<folge>/meta.json` anlegen, dann `python3 pipeline/long_meta.py <folge>` (schreibt `UPLOAD.md` mit Kapitelzeiten und `plan.csv`), danach `youtube/check_longform.py`. Vorbild: 303, 304.
* Termin: 20:00 Uhr (15:00–19:30 gehört den Shorts). MP4 unter 100 MB halten (GitHub). Themen: `LONGFORM_PLAN.md`.

## Mathe, Ideen und Add-on (Inhaber 30.12.2026)
* **4 Mathe-Shorts pro Produktionstag** (ersetzt „2 Mathe + 2 Minecraft“).
* „Animating your Minecraft ideas“ weiterführen, nicht einschlafen lassen.
* Am Add-on (`addon/`) weiter programmieren.
