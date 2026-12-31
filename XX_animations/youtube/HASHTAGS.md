# Hashtag-Experiment (ab 30.11.2026, Inhaber-Wunsch)

Bisher überall `#shorts #minecraft` bzw. `#shorts #math` (+ `#minecraftanimation` im Titel). Ab Folge 106 rotieren drei Sets pro Kategorie
(Folgennummer mod 3, Definition in `make_plan.py` → `HASHTAG_SETS`), die letzte Beschreibungszeile jedes Shorts:

| mod 3 | Minecraft | Mathe |
|---|---|---|
| 0 | `#shorts #minecrafttips #minecraftfacts` | `#shorts #mathtrick #mentalmath` |
| 1 | `#shorts #minecraft #stickman #minecrafthumor` | `#shorts #mathpuzzle #brainteaser` |
| 2 | `#shorts #minecraftshorts #gamingfails #minecraftmemes` | `#shorts #mindblown #mathfacts #learnsomethingnew` |

* YouTube zeigt nur die ersten 3 Hashtags über dem Titel an, mehr als 15 werden ignoriert. Deshalb 3–4 pro Short, das wichtigste Wort zuerst.
* Titel: abwechselnd mit und ohne `#minecraftanimation` am Ende (Minecraft), damit man den Effekt sieht.
* Auswertung: `python youtube/hashtag_report.py` (Median der Aufrufe je Set, nur Folgen ab 106). Erst ab ca. 6 Videos je Set aussagekräftig → Auswertung am So 06.12. und So 13.12.
* Gewinner-Set wird in der Folgewoche für alle genommen und das schwächste durch ein neues ersetzt.
