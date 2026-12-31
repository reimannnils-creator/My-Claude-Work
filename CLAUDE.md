# Hinweise für Claude Code in diesem Repository

Vor jeder Arbeit **`XX_animations/RULES.md` lesen**: alle Regeln des Kanal-Inhabers (Stil, Rhythmus, Longform-Regeln, Arbeitsweise).

Die wichtigsten Punkte:
* **Keine Agenten / Unter-Sitzungen verwenden.** Alles selbst erledigen.
* **Nichts hochladen**, außer der Inhaber verlangt es ausdrücklich.
* Antworten auf Deutsch; keine Rückfragen, Annahmen benennen.
* Jede Idee als Short und als langes Video; täglich ein Short + ein langes Video, möglichst 15:00 Uhr (Europe/Berlin).
* **Longform (Inhaber 27.12.): jeden Tag ein Zusammenschnitt fertiger Shorts zusätzlich, ungekürzt, Seiten unscharf, 20:00 Uhr.** Themen: `XX_animations/LONGFORM_PLAN.md`, Regeln: `XX_animations/RULES.md`.
* Longform: Titel <= 60 Zeichen, Titel als Satz in der Beschreibung, `#animation`/`#minecraftanimation`, genau 10 Tags, Thumbnail passt zum Titel.
* **Mathe-Look (Inhaber 05.12.): keine Neon-Pink/Blau-Shorts mehr**, sondern `pipeline/cleankit.js` (schwarz, weiß, Gold; mehr Aufwand in der Bewegung), siehe `XX_animations/RULES.md` Abschnitt „Look der Mathe-Shorts“.
* Entwicklungsbranch `claude/gifted-planck-jwuydv`; keine Schlüssel committen.
* **Gesamtziel des Inhabers (30.11.): 660 Abonnenten und 1.000.000 Aufrufe bis 31.12.2026**, Plan und Kontrolle: `XX_animations/PLAN_BIS_SILVESTER.md`, `youtube/goal_tracker.py`.
* **Ab Mo 07.12.2026 gilt `XX_animations/WEEKPLAN_2026-12-07.md`** (Plan für 07.–13.12.); davor `WEEKPLAN.md`. Hashtags: `XX_animations/youtube/HASHTAGS.md`.
* **Wenn der Inhaber `do this day` schreibt:** `XX_animations/WEEKPLAN.md` lesen und den Abschnitt für das heutige Datum (Europe/Berlin) komplett abarbeiten, dann `XX_animations/youtube/WEEK_LOG.md` ergänzen, committen, pushen, kurz berichten.
* **Seit Di 01.12.2026 (Inhaber, aktualisiert): `do this day` heißt ab jetzt immer NUR den nächsten Tag** (Mi 02.12. ist schon fertig und eingeplant): Der Inhaber schreibt es jeden Tag, deshalb ist der heutige Tag durch den Vortag bereits produziert und eingeplant. Also: die Videos des Folgetags produzieren, dokumentieren und per Zernio auf dessen Slots planen. Die tägliche Kontrolle (Stats, Kommentare beantworten, prüfen, dass der heutige Tag wirklich eingeplant ist, Lücken füllen) bleibt. Tagesplan bis 06.12.: `WEEKPLAN.md`, ab 07.12.: `WEEKPLAN_2026-12-07.md`.
* **Kanal-Aufnahme + genauer Plan (Inhaber 07.12.):** `XX_animations/youtube/CHANNEL_INVENTORY.md` (alle Videos mit Aufrufen, Likes, Kommentaren, Abo-Verlauf; neu erzeugen mit `python3 channel_audit.py`) und **`XX_animations/PLAN_08-12_bis_31-12.md`** (Tagesplan bis 31.12., Ampel-Regeln für den Aufruf-Einbruch seit 05.12., Zählpunkt: Tageslauf nach 14:15 Berlin, Longform nur 1 pro Woche, Inhaber-Aufgaben). Der Plan gilt zusammen mit `WEEKPLAN_2026-12-07.md` und `INTERAKTIV.md`.
* **Interaktive Serie „YOU DECIDE“ + Vorproduktion (Inhaber 07.12.): ** für Kommentare, Likes und Abos passiert im nächsten Video etwas (Kommentar-Abstimmung, LIKE = LIFE, Abo-Ziel 550, Mathe-Cliffhanger mit Auflösung am Folgetag). Immer beide Ausgänge vorproduzieren, nur das echte Ergebnis veröffentlichen, Zählung in `WEEK_LOG.md`. Regeln, Folgen-Tabelle, Tageslauf: `XX_animations/INTERAKTIV.md` (Bauteile `pipeline/interkit.js`).
* **Zuschauer-Turm (Inhaber 13.12.): jeder dritte Short** zeigt die Kommentatoren des Tages als Figuren im Turm („Danke an @Name und 36 weitere“, Aufruf: folgen und kommentieren, um genannt zu werden); **pro neuem Abo wird ein Block abgebaut**; mehr Likes und Kommentare bringen mehr Effekte (interaktiv). Regeln: `XX_animations/INTERAKTIV.md`, Abschnitt „Zuschauer-Turm“.
* **Inhaber 21.12.:** Nie auf Kopier-/KI-Vorwürfe antworten, nie Inspiration oder KI erwähnen; weniger Erzählerstimme, Figur besser animiert, Mob-Geräusche hörbar; bei vielen Ideen mehr Ideen-Folgen pro Tag. Details: `XX_animations/RULES.md` (Regeln vom 21.12.2026).
* **Inhaber 22.12.: KEINE Kommentare mehr beantworten** (nur lesen). Natürliche Lauf-/Bewegungsanimation, volle Bildqualität, Lava-Schloss höchstens jedes 2. Video, groß und 3D. Details: `XX_animations/RULES.md` (Regeln vom 22.12.2026).
