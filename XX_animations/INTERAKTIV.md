# Interaktive Serie „YOU DECIDE“ (Inhaber-Wunsch Mo 07.12.2026)

> Auftrag: „Produziere sehr viel vor und mache **interaktives**: für **Kommentare, Likes, Abos** passiert etwas im nächsten Video. Nimm dir Zeit, mach es perfekt.“

Bauteile: `pipeline/interkit.js` (Karten, Banner, Symbole). Alle Folgen tragen oben den Serien-Tag „YOU DECIDE ♥ 💬 🔔“ (Herz = Like, Sprechblase = Kommentar, Glocke = Abo).

## 1. Die vier Mechaniken
| Mechanik | Karte (interkit) | Was der Zuschauer tut | Was im nächsten Video passiert |
|---|---|---|---|
| **KOMMENTAR-ABSTIMMUNG** (Minecraft) | `ixVote` („COMMENT TO VOTE“, zwei Optionen, „MOST COMMENTS PLAYS NEXT / THE OTHER ONE COMES AFTER“) | schreibt die Option in die Kommentare | Gewinner (meiste Kommentare) kommt als Nächstes, Verlierer 1–2 Tage danach; Opener `ixPayoff` („YOU VOTED: …“) |
| **LIKE = LIFE** (Minecraft) | `ixLike` (Herzen füllen sich, „GOAL: 25 LIKES“, Ausgang Wasser / SPLAT) | liked das Video | Ziel erreicht → `survive` (154), sonst → `splat` (155); Banner „LIKE GOAL REACHED/MISSED“ |
| **ABO-ZIEL** (Minecraft) | `ixSub` (Glocke, Schloss, „SUB GOAL 550“) | abonniert | bei 550 Abos wird das fertige **Elytra-Special (156)** veröffentlicht; vorher bleibt es gesperrt (nie früher zeigen) |
| **MATHE-CLIFFHANGER** | `ixcAsk` (Frage, „COMMENT YOUR PICK“, „ANSWER IN THE NEXT VIDEO“) + Antwort mit `ixcBack` („YESTERDAY: …“) | kommentiert seinen Tipp | die Auflösung kommt am Folgetag (Monty Hall → 150, Schachbrett → 153) |

## 2. Ehrlichkeitsregeln (wichtig, sonst verliert der Kanal Vertrauen)
* **Beide Enden jeder Abstimmung / jedes Like-Ziels sind fertig produziert.** Veröffentlicht wird, was die **echte Zahl** ergibt, und zwar das Ergebnis vom Zählzeitpunkt (nicht „knapp gerundet“).
* Zähl-Protokoll **immer in `youtube/WEEK_LOG.md`** festhalten (Zahl, Zeitpunkt, Entscheidung). Beispiel: „148: 31 Likes um 12:05 → Ziel 25 erreicht → 154 survive“.
* **Kommentar-Abstimmung:** gezählt werden Kommentare unter dem Video, die die Option nennen (`daily.py report --all`, pro Kommentar-Autor einmal). Gleichstand → die Option mit dem früheren ersten Kommentar. Gewinner möglichst noch am selben Tag auf einen freien späten Slot (18:30 / 19:30), sonst am Folgetag; der Verlierer folgt 1–2 Tage später mit dem Opener „YOU VOTED …, THE OTHER ONE COMES NOW“ (Text im Opener anpassen, falls nötig).
* **Like-Ziel:** 25 Likes (Stand beim Tageslauf am nächsten Tag). Liegt das Video darunter → 155. Ziel wird bei Bedarf in der nächsten Staffel angepasst (nie während des Videos).
* **Abo-Ziel 550:** Stand per `daily.py report`. Sobald erreicht: 156 am nächsten freien 16:30-Slot, Opener „550 SUBSCRIBERS – UNLOCKED“. Das nächste Ziel (z. B. 600) gleich ankündigen.
* Nie mit Gewinnspielen, Geld oder „Abo-Pflicht“ werben; keine KI-Erwähnung; keine gekauften Zahlen.

## 3. Tageslauf mit Interaktion (zusätzlich zu `RULES.md`)
1. Zählen: Kommentare der offenen Abstimmungen, Likes der Like-Folge, Abo-Stand (Ziel 550).
2. Gewinner-/Ergebnis-Folgen aus der Tabelle unten auf den passenden Slot legen (`zernio_upload.py upload --only <ep> …`), die jeweils nicht gewählte Variante bleibt auf Lager (nichts wird gelöscht).
3. Neue Abstimmung / neue Folge der Kette für den nächsten Tag produzieren (die Gewinner-Folge endet immer mit der nächsten Abstimmung oder „You decide what comes next. Follow, and keep voting!“).
4. Ergebnis, Zahlen und Entscheidungen in `WEEK_LOG.md`.

## 4. Folgen (Stand Mo 07.12.2026)
| Folge | Rolle | Status / Veröffentlichung |
|---|---|---|
| 144 Monty Hall Part 1 (Mathe) | Cliffhanger STAY / SWITCH | **eingeplant Di 08.12. 15:00** |
| 145 Where to find iron (Y 232 + Y 16) | Abstimmung **COPPER vs EMERALD** | **eingeplant Di 08.12. 16:00** |
| 146 POV Bedrock + Nokia | Abstimmung **TNT vs DIAMOND PICKAXE** | **eingeplant Di 08.12. 16:30** |
| 147 Chessboard squares Part 1 (Mathe) | Cliffhanger „wie viele Quadrate?“ | **eingeplant Di 08.12. 17:30** |
| 148 POV Fall + Wassereimer | **LIKE = LIFE**, Ziel 25 Likes | **eingeplant Di 08.12. 18:30** |
| 149 Elytra: Abo-Ziel 550 | **ABO-ZIEL** | **eingeplant Di 08.12. 19:30** |
| 150 Monty Hall: Auflösung | Antwort auf 144 (immer wechseln: 2/3) | fertig, Mi 09.12. 15:00 vorgesehen |
| 153 Schachbrett: Auflösung (204) | Antwort auf 147 | fertig, Mi 09.12. 17:30 vorgesehen |
| 154 Wassereimer: überlebt | Like-Ziel erreicht | fertig, nur bei ≥ 25 Likes auf 148 |
| 155 Wassereimer: Splat | Like-Ziel verfehlt | fertig, nur bei < 25 Likes auf 148 |
| 151 Kupfer (Y 48, Oxidation) | Antwort auf 145, Variante COPPER | fertig, nur wenn COPPER die Abstimmung gewinnt; sonst folgt es 1-2 Tage nach 157 |
| 157 Smaragd (nur Berge, je höher desto mehr) | Antwort auf 145, Variante EMERALD | fertig, nur wenn EMERALD gewinnt; sonst folgt es 1-2 Tage nach 151 |
| 152 Bedrock + TNT (Explosionswiderstand) | Antwort auf 146, Variante TNT | fertig, nur wenn TNT gewinnt; sonst folgt es 1-2 Tage nach 158 |
| 158 Bedrock + Diamantspitzhacke | Antwort auf 146, Variante DIAMOND PICKAXE | fertig, nur wenn DIAMOND PICKAXE gewinnt; sonst folgt es 1-2 Tage nach 152 |
| 156 Elytra-Special (Flug durch 5 Ringe) | Belohnung für 550 Abos | fertig, **gesperrt bis 550 Abos**; dann nächster freier 16:30-Slot |

Alle Nummern 150-158 sind gebaut (Stand Mo 07.12.). Nummern ab 159 sind frei; neue Folgen der Kette beim Tageslauf bauen (Gewinner-Folge endet mit „Follow, and keep voting!“ oder einer neuen Abstimmung).

## Zuschauer-Turm (Inhaber 13.12.): jeder dritte Short
Regel: **Jeder dritte Short** (zwei von sechs pro Tag, bei den Slots 3 und 6) ist ein „Zuschauer-Turm“-Short.
* **Kommentatoren als Figuren:** Die Kommentatoren des Tages (aus `daily.py report`, Namen ohne Spam/leere Kommentare) erscheinen als Figuren im Turm. Der Danke-Satz im Video: „Danke an @Name und 36 weitere“ (erste 3–5 Namen, Rest als Zahl).
* **Aufruf zum Mitmachen im Video selbst:** „Folge und kommentiere, um im nächsten Mal erwähnt zu werden.“ (Kommentar + Abo/Like = Chance auf die Nennung.)
* **Abo-Blöcke abbauen:** Pro neuem Abo des Tages wird im Video **ein Block abgebaut** (der Turm schrumpft/wird abgebaut, Zähler läuft mit Funken bei jedem Zehner). Die Zahl kommt aus dem Tageszuwachs (öffentliche Kanalseite, Messung morgens vor/nach dem Tag) und wird beim Rendern eingesetzt.
* **Mehr Likes und Kommentare bringen mehr:** Likes und Kommentare des Tages lösen zusätzliche Effekte aus (pro 10 Likes ein Bonus-Block/Beacon-Funken, pro 5 Kommentare eine weitere Figur im Turm). Immer interaktiv: Ziel für den nächsten Tag nennen („Noch X Likes, dann …“).
* **Daten und Ehrlichkeit:** Zuwachs pro Video nur geschätzt (nach Aufrufen verteilt), als „geschätzt“ kennzeichnen. Namen nur aus öffentlichen Kommentaren, keine privaten Daten, nichts Beleidigendes einblenden.
* **Umsetzung:** Szenen-Vorlage mit Parametern (Abo-Zahl, Likes, Kommentare, Namensliste) in `pipeline/interkit.js`; pro Tag nur ein Render und wenige neue Stimmzeilen (Zahlen). Protokoll in `youtube/WEEK_LOG.md`.
