# Wochenplan 23.–29.11.2026: Ziel 1.100 Abonnenten am Sonntag

**So wird er benutzt:** Der Inhaber schreibt jeden Tag `do this day`. Dann:
1. Heutiges Datum (Europe/Berlin) bestimmen und den passenden Tag unten abarbeiten, von oben nach unten.
2. Am Ende das Ergebnis in `youtube/WEEK_LOG.md` eintragen (Zahlen, Uploads, Abweichungen).
3. Committen, pushen und kurz auf Deutsch berichten.

Es gelten alle Regeln aus `RULES.md`: keine Agenten, normale Shorts mit Stimme, das Nebenprodukt nur mit diesem Plan oder auf ausdrücklichen Wunsch, Schlüssel nie committen, kein PR.

## 1. Ausgangslage (Stand So 22.11.2026, aus Zernio)
- **337 Abonnenten**, 95.503 Aufrufe gesamt, 50 Videos.
- **Letzte 30 Tage:** 94.725 Aufrufe, 317 h Wiedergabe, Abos +379 / −46 = **netto +333 (≈ 11 pro Tag, ≈ 3,5 pro 1.000 Aufrufe)**.
- **Ziel:** +763 in 7 Tagen, also ≈ 109 pro Tag. Bei der bisherigen Umwandlung braucht das ≈ 220.000 Aufrufe in einer Woche, rund das 10-Fache der letzten Wochen.
- **Ehrliche Einschätzung:** Nur mit mehr Shorts und Fortsetzungen landen wir eher bei 500–650. Die 1.100 klappen nur, wenn ein bis zwei Shorts viral gehen (≈ 100.000+ Aufrufe). Der Plan maximiert genau diese Chance: mehr Versuche im erfolgreichsten Format, Fortsetzungen der Hits, Community-Wünsche und jeden Tag nachsteuern.

### Was bisher funktioniert (Analyse von 50 Videos)
| Format | Beispiele (Aufrufe) | Schluss |
|---|---|---|
| Minecraft-Humor, „Fail“, nachvollziehbar | Fishing boots **19.859**, Never dig straight up 6.255, Forgot pickaxe 3.503, Nether bed 2.776 | stärkstes Format, Fortsetzungen und Ähnliches bringen |
| Minecraft-Wissen mit Zahlen | Diamond level 4.958, Pickaxe tiers 4.412, Netherite level 1.431 | gut, besonders Stufen und Rankings |
| Persönlich, Abo-Bitte | My first video **8.732 (396 Likes, 26 Kommentare)** | die Abo-Bitte wirkt, Meilenstein-Shorts machen |
| Mathe | meist 1.000–2.800 (Top: 0.0001, Three nines, Chessboard rice) | stabil, aber 3–10x weniger als Minecraft; Debatten-Themen bringen Kommentare |
| Longform | 128 und 4 Aufrufe | lohnt sich gerade nicht, Fokus auf Shorts |
| Auffällig | „Fishing part 2“ nur **7 Aufrufe** | prüfen (Status/Sichtbarkeit in YouTube Studio), sonst neu als „Part 3“ |

### Community-Wünsche aus den Kommentaren (diese Woche umsetzen)
| Wunsch (Zitat) | Wird zu |
|---|---|
| @Biko_FF-11: „what if infinity buses witch each have infinity guests comes?“ | Mathe: **Hilbert's Hotel Part 2: infinitely many buses** (Primzahl-Potenzen-Trick) |
| Three nines: „9↑↑↑9↑↑↑9“, „9 pentated to 9…“, „hyperoperations“ | Mathe: **You asked: 9 pentated to 9** (Tetration → Pentation, Pfeilschreibweise) |
| @FreddyPizzeriaGolden: „You miss the spear“ | Minecraft: **Shift-craft part 2: the spear** (Speer aus 1.21.11) |
| @dannylumb6215: „I need an animation where you play GTA 6“ | Minecraft: **Minecraft but it's GTA** (eigene Parodie: Stadt, Auto-Verfolgung, Sterne; keine Rockstar-Logos/Assets) |
| @nothing111-o: „…boot is hard to get when you are fishing“ | Minecraft: **Fishing part 3: how rare are boots really?** (echte Angel-Wahrscheinlichkeiten; Fortsetzung des 19.859er-Hits) |
| @Robert-molert-productions: „Guess it in less than 3 seconds“ | Mathe: **Solve it in 3 seconds** (Mitmach-Format) |
| @Kaksksksks017: „…the number of 0 is ω“ | Mathe: **0.000…1 with ω zeros?** (Fortsetzung des Mathe-Hits Nr. 1) |
| @janetpalma6048: „Make him kill a zombie with a gun“ | fertig: Folge 53 (Crossbow), Montag |
| @janetfish552: Hockey / @ibrahimakhmad-j7o: Stack-Limit, Elytra | fertig: Folgen 39 / 38 / 37 |
| @VOLTRONE5-u4n: „who gets diamonds under dirt“ (Kritik) | Minecraft: **Never dig straight down part 2 (realistic edition)**, Sonntag |

## 2. Feste Abläufe an jedem Tag
1. **Analyse (morgens):** `python3 youtube/zernio_stats.py --comments 50`; die Kanal-Insights gehen erst nach 09:00 Uhr Berlin, vorher kommt 429. Neue Abos, Aufrufe der Videos von gestern und die Top 3 der Woche in `youtube/WEEK_LOG.md` eintragen.
2. **Alle neuen Kommentare lesen.** Wünsche in die Tabelle oben eintragen und auf einen Tag legen.
3. **Kommentare beantworten** (Zernio-Inbox, als Kanal; nur kurze, freundliche Antworten mit einer Gegenfrage, kein Spam, keine Politik). Am Tag 1 den YouTube-Antwort-Endpunkt einmal testen; geht er nicht, steht eine Liste für den Inhaber im Bericht.
4. **Uploads des Tages** per `youtube/zernio_upload.py` im Fenster 15–19 Uhr einplanen. Vorher `--dry-run`, und vorher `youtube/STATUS.md` und die Zernio-Liste „scheduled“ prüfen, damit nichts doppelt hochgeht. Fehler vom 21.11.: Folgen, die schon von Hand hochgeladen waren, nicht nochmal hochladen.
5. **Produktion:** die neuen Shorts für die nächsten Tage bauen (Regeln: `EPISODE_GUIDE.md`, `RULES.md`). Normale Shorts mit Stimme (Mathe `river`, Minecraft Erzähler `sunny` + Strichmännchen `honey`) und **starkem Haken in Sekunde 1**. Am Ende eine Frage an die Zuschauer und eine Abo-Bitte („Follow for part 2“).
6. **Commit und Push**, `STATUS.md` aktualisieren, kurzer Bericht.

## 3. Tage
Zeiten Europe/Berlin. „neu“ heißt: diese Woche zu bauen. Die Fertig-Folgen stehen in `youtube/plan.csv` bzw. `youtube/STATUS.md`.

### Tag 0: So 22.11. (heute, schon erledigt bzw. offen)
- Eingeplant: Mo 23.11. 15:00 Langvideo 85, 16:00 Mathe 23, 17:00 Short 87, 19:00 Mathe 50; Di 24.11. 15:00 Langvideo 86.
- Short 88 (Speedrun, Aria Math) ist für Di 24.11. 17:00 eingeplant.
- **Offen beim Inhaber:** den doppelten Post „Fishing boots“ (heute 19:00, Zernio-ID `6b01e70efa36008616e00c62`) löschen oder mir das Löschen erlauben; die drei schon veröffentlichten Doppelungen in YouTube Studio entfernen oder lassen.

### Tag 1: Mo 23.11.: „Community-Montag“
| Zeit | Video | Status |
|---|---|---|
| 15:00 | Langvideo 85 Bedwars (Nebenprodukt) | eingeplant |
| 15:30 | **Minecraft 39 Hockey** (Wunsch @janetfish552) | eingeplant (23.11.) |
| 16:00 | Mathe 23: 0.999… = 1 | eingeplant |
| 17:00 | Short 87 Bedwars (Nebenprodukt) | eingeplant |
| 18:00 | **Minecraft 53 Crossbow** („kill a zombie with a gun“) | eingeplant (23.11.) |
| 19:00 | Mathe 50: 0! = 1 | eingeplant |
- **Produktion:** neu **Fishing part 3: how rare are boots really?** (Minecraft) und neu **Hilbert's Hotel Part 2: infinitely many buses** (Mathe). **Erledigt 23.11.:** Folgen 89 (25,5 s) und 90 (37 s).
- **Analyse:** „Fishing part 2“ mit 7 Aufrufen prüfen; die erste volle 30-Tage-Auswertung ins Log.
- **Kommentare:** Antwort-Endpunkt testen; jedem Wunsch-Kommentator antworten („Your idea is coming this week!“).

### Tag 2: Di 24.11.: „Fortsetzungen“
| Zeit | Video |
|---|---|
| 15:00 | Langvideo 86 Speedrun (veröffentlicht) |
| 15:45 | Minecraft 37 Elytra (eingeplant 24.11.; 15:30 war beim Einplanen schon zu knapp) |
| 16:00 | Mathe 51: 1 = 2? Find the mistake (eingeplant) |
| 17:00 | Short 88 Speedrun (Nebenprodukt, eingeplant) |
| 18:00 | Minecraft 38 Stack limit (eingeplant) |
| 19:00 | Mathe 52: 111111111² (eingeplant) |
- **Produktion:** neu **You asked: 9 pentated to 9** (Mathe) und neu **Shift-craft part 2: the spear** (Minecraft). **Schon erledigt am 23.11.** (Folgen 94 und 91), Zeit dafür in GTA-Parodie und ω-Folge stecken. **Erledigt 24.11.:** Folge 95 „Minecraft, but it's GTA“ und Folge 96 „0.000…1 with ω zeros?“, beide für Fr 27.11. eingeplant.

### Tag 3: Mi 25.11.: „Hit-Fortsetzung“
| Zeit | Video |
|---|---|
| 15:00 | **neu Fishing part 3** (bester Slot für den stärksten Kandidaten), Folge 89, eingeplant am 23.11. |
| 16:00 | **neu Hilbert's Hotel Part 2**, Folge 90, eingeplant am 23.11. |
| 17:00 | Minecraft 47 Sword tiers (eingeplant 25.11.) |
| 18:00 | **neu Never dig straight down part 2 (realistic)**, Folge 93, vorgezogen und eingeplant am 23.11. |
| 19:00 | Mathe 55: 1/89 (eingeplant 25.11.) |
- **Produktion:** neu **Minecraft but it's GTA** (Minecraft, Parodie) und neu **Solve it in 3 seconds** (Mathe).
- **Zwischenbilanz:** Abos seit Montag; wenn Fishing part 3 über 5.000 kommt, sofort Part 4 einplanen.

### Tag 4: Do 26.11.: „Ihr habt gefragt“ (Inhaber: heute nur Videos mit Abo-Bitte)
| Zeit | Video |
|---|---|
| 15:00 | **neu Shift-craft part 2: the spear**, Folge 91 + Abo-Abspann (Video im geplanten Post am 26.11. getauscht) |
| 16:00 | **neu You asked: 9 pentated to 9**, Folge 94 + Abo-Abspann (getauscht) |
| 16:30 | **neu POV: obsidian with an iron pickaxe**, Folge 103 (Fortsetzung des Tageshits 99, Abo-Gag in der Mitte) |
| 17:00 | Minecraft 54 Obsidian + Abo-Abspann |
| 18:00 | **neu Solve it in 3 seconds (6 ÷ 2(1+2))**, Folge 92 + Abo-Abspann (getauscht) |
| 19:00 | Mathe 56: Pizza cuts + Abo-Abspann |
- **Produktion:** Abo-Abspanne 101 (Minecraft) und 102 (Mathe), `youtube/append_outro.sh`; neu Folge 103. Das Langvideo „Animating your strange comments #1“ ist **gestrichen**: Langvideos 85/86 kamen nur auf 13 bzw. 44 Aufrufe, Shorts bringen die Abos. Die Zeit geht in Shorts.

### Tag 5: Fr 27.11.: „Mitmachen“
| Zeit | Video |
|---|---|
| 15:00 | **neu Minecraft but it's GTA**, Folge 95 (eingeplant 24.11.) |
| 16:00 | **neu 0.000…1 with ω zeros?**, Folge 96 (eingeplant 24.11.) |
| 16:30 | **neu POV: you think the gold pickaxe is the best**, Folge 104 (POV-Serie nach dem Hit 99) |
| 17:00 | Minecraft 57 Pickaxe durability (eingeplant 27.11.) |
| 19:00 | Mathe 59: Odd numbers → squares (eingeplant 27.11.) |
- **Produktion:** Folge 104 (Langvideo gestrichen, siehe Tag 4). Container war über Nacht neu: `youtube/.env` (Zernio-Schlüssel) und die Texturen neu angelegt.

### Tag 6: Sa 28.11.: „Kommentar-Samstag“
| Zeit | Video |
|---|---|
| 15:00 | ~~Langvideo „Animating your strange comments #1“~~ (gestrichen 26.11.) -> bester neuer Short |
| 15:30 | Short-Schnitt 1 daraus |
| 16:00 | Mathe 60: 142857 |
| 17:00 | Minecraft 58 Furnace fuel |
| 19:00 | Mathe 63: Socks in the dark |
- **Produktion:** neu **Never dig straight down part 2 (realistic edition)** (Minecraft), neu **Meilenstein-Short** (Minecraft, „We are X subscribers – thank you, I animated your comments“, im Stil von „My first video“, mit Abo-Bitte; X = echte Zahl vom Samstag), neu **Gauss quiz** (Mathe).

### Tag 7: So 29.11.: „Bilanz“
| Zeit | Video |
|---|---|
| 15:00 | **neu Never sleep in the End** (Folge 98, eingeplant 25.11.) |
| 16:00 | **neu 0.000…1 with ω zeros?** |
| 17:00 | Short-Schnitt 2 aus dem Kommentar-Video |
| 18:00 | **neu Meilenstein-Short** |
| 19:00 | **neu Gauss quiz** (Folge 97, eingeplant 25.11.) |
- **Wochenbilanz:** Abos, Aufrufe, Top-Videos und was gewirkt hat. Dann den Plan für die nächste Woche schreiben: was gut lief, öfter machen.

## 4. Zusätzliche Hebel
0. **Neu (Inhaber 25.11.):** in etwa jedem zweiten bis dritten Short eine Like-/Abo-Bitte mit Grund, mal in der Mitte, mal lustig eingebunden, nicht immer am Ende (siehe RULES.md); nie KI erwähnen; mehr Shorts pro Tag (5–6).

1. **Shorts zusätzlich auf TikTok und Instagram Reels.** Zernio kann das, die Konten müssen aber zuerst im Zernio-Dashboard verbunden werden. Minecraft-Stickman-Shorts laufen dort oft sehr gut, und die Profil-Links bringen Abos.
2. **Bei jedem neuen Video einen Kommentar mit einer Frage anpinnen.** Das Anpinnen geht nur von Hand in YouTube Studio; Zernio schreibt den Kommentar, anpinnen muss der Inhaber.
3. **Serien-Titel** („Part 2“, „You asked:“) und ein Haken in der ersten Sekunde. Kein Intro-Vorspann.
4. **Nach dem Hochladen der Videos die Zahlen nach 24 h prüfen.** Ein Format mit mehr als 5.000 Aufrufen bekommt sofort eine Fortsetzung, Formate unter 800 werden zurückgestellt.
5. **Nicht** mehr als ca. 6 Uploads pro Tag, damit sich die Videos nicht gegenseitig die Reichweite nehmen.

## 5. Inventar (Stand 22.11.)
- **Fertige normale Shorts, noch nicht hochgeladen:**
  - Mathe: 51, 52, 55, 56, 59, 60, 63 (7 Stück)
  - Minecraft: 37, 38, 39, 47, 53, 54, 57, 58 (8 Stück)
  - Eingeplant sind schon Mathe 23 und 50.
- **Neu zu bauen diese Woche:**
  - Mathe (5): Hilbert 2, 9 pentated, 3 seconds, ω zeros, Gauss quiz
  - Minecraft (5): Fishing 3, Spear, GTA-Parodie, Dig straight down 2, Meilenstein
  - Kommentar-Langvideo plus 2 Shorts-Schnitte
- **Nebenprodukt** (eingeplant bzw. bereit): 85, 86, 87, 88. Alles andere aus 77–84 wird nicht hochgeladen.
