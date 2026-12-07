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
| 151 Kupfer (Gewinner-Variante) / 157 Smaragd (Gewinner-Variante) | Antwort auf 145 | siehe `episodes/` (falls vorhanden); nach Zählung |
| 152 Bedrock + TNT / 158 Bedrock + Diamantspitzhacke | Antwort auf 146 | siehe `episodes/` (falls vorhanden); nach Zählung |
| 156 Elytra-Special | Belohnung für 550 Abos | siehe `episodes/` (falls vorhanden); **gesperrt bis 550** |

Nummern ohne Ordner sind reserviert und werden beim nächsten Tageslauf gebaut.
