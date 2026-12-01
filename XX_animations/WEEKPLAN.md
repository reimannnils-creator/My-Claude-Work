# Wochenplan 30.11.–06.12.2026: Zwischenziel 520 Abonnenten / 190.000 Aufrufe (Gesamtziel: `PLAN_BIS_SILVESTER.md`, 660 Abos und 1 Mio Aufrufe bis 31.12.)

**So wird er benutzt:** Der Inhaber schreibt `do this day`. Dann den Tag unten abarbeiten **(seit 01.12., aktualisiert) ab jetzt immer nur den nächsten Tag vorproduzieren und einplanen, weil der heutige durch den Vortag schon fertig ist; Tageskontrolle bleibt**, `youtube/WEEK_LOG.md` ergänzen, committen, pushen, kurz auf Deutsch berichten. Alle Regeln aus `RULES.md` gelten (keine Agenten, nichts ohne Plan hochladen, keine KI-Erwähnung, Schlüssel nie committen). Uploads laufen über **Zernio** (`youtube/zernio_upload.py`, Schlüssel in `youtube/.env`, bei neuem Container aus dem Inhaber-Schlüssel neu anlegen).

## 1. Bilanz der Woche 23.–29.11. (Stand So 29.11. 17 Uhr)
- **Abos: 337 → 433 (+96)**, Aufrufe 95.503 → 139.187 (+43.700). Ziel 1.100 nicht erreicht (war nur mit einem Viral-Hit möglich), aber das Wachstum hat sich fast verdreifacht (vorher ≈ 11/Tag, jetzt ≈ 14–56/Tag).
- 39 Videos seit 22.11.: 38.606 Aufrufe, 591 Likes, 77 Kommentare.
- **Hit:** „POV: you mine diamonds with a wooden pickaxe“ **5.845 Aufrufe, 233 Likes, 14 Kommentare** (16:30, Like-Gag in der Mitte, 21 s). Die Folgen derselben Serie liegen bei 1.300–1.650 (Gold, Obsidian).
- **Gut:** Minecraft-Fortsetzungen und Wünsche (Never dig down 2: 1.585, Speer: 1.394, GTA: 1.338), Mathe-Debatten und -Fehler (1 = 2: 1.217, 6÷2(1+2): 1.005, 111111111²: 1.259).
- **Schlecht:** Wiederholungen/Doppel-Uploads (3–60 Aufrufe), Hilbert Part 2 (74, wohl als Wiederholung gewertet), Langvideos und Nebenprodukt-Langvideos (13–88). Langvideos sind gestrichen.
- **Beste Uhrzeiten:** 16:30 > 15:00/16:00 > 17:00 > 19:00 > 18:00.
- **Lager:** Keine fertigen normalen Shorts mehr übrig (nur das Langvideo 68). Ab jetzt muss jeden Tag produziert werden.

## 2. Feste Regeln für diese Woche
1. **Jeden Tag 4–5 neue Shorts produzieren und am selben oder nächsten Tag hochladen:** 2–3 Minecraft, 2 Mathe. Slots: **15:00 Mathe, 16:00 Minecraft, 16:30 stärkster Minecraft-Short, 17:30 Mathe, 19:00 Minecraft**. Spätestens um 14:30 einplanen.
2. **Serien statt Einzelstücke:** „POV: you mine …“ (Minecraft-Fakt + Missgeschick, 18–22 s, Gag in der Mitte), „Math: find the mistake / solve it in 3 s / think of a number“ (Mitmachen, Debatte).
3. Like-/Abo-Bitte in etwa jedem zweiten Short, abwechselnd in der Mitte als Gag oder am Ende mit Grund; Kommentarfrage fast immer.
4. Kommentare jeden Tag beantworten (`youtube/daily.py report`), Wünsche in die Ideenliste unten.
5. Nichts doppelt hochladen (`uploaded.json`, `daily.py scheduled`), keine Re-Uploads alter Videos.

## 3. Ideen-Pool (geprüfte Fakten, Java 1.21.11)
**Minecraft „POV: you mine …“**
- glass with your hand / a pickaxe: drops nothing (only Silk Touch)
- ice: becomes water (only Silk Touch keeps it)
- ancient debris with an iron pickaxe: nothing (needs diamond+)
- a spawner: only XP, never the block (not even with Silk Touch)
- a bee nest without Silk Touch: the bees attack, the nest is gone
- **500-Abo-Short:** „He finally got the netherite pickaxe!“ (Versprechen aus Folge 105)
- Fishing part 4 (Part 3 lag bei 1.235), Never dig straight up part 2
**Mathe**
- find the mistake: √(a²) = a, 0.5 = 1, the missing dollar
- solve it in 3 s: 8 ÷ 2(2+2), 2 + 2 × 2, half of 2 + 2
- think of a number: the 1089 trick, the 37 trick (three equal digits ÷ sum = 37)
- debate: 0^0, is 0 even?, 1 ÷ 0

## 3b. Stand und Ergänzungen vom Mo 30.11. (Inhaber-Wünsche)
* **Stimmen:** ab sofort nur männliche Erzähler (ElevenLabs über Claude Hub): Minecraft `spark`, Mathe `storm`; siehe `RULES.md`.
* **Mo 30.11. erledigt:** erst um 18 Uhr gestartet; 106 Glas (19:00), 108 1089-Trick (19:30), 107 Eis (20:00) eingeplant, Videos mit dem neuen, hochwertigeren Render ausgetauscht.
* **Di 01.12. schon eingeplant:** 109 (8÷2(2+2)) um 15:00, **110 Pickaxe-Tier-Liste** um 16:30 (neues Format), **111 Which is bigger?** um 17:30 (neues Format).
* **Hashtags:** drei Sets im Wechsel (siehe `youtube/HASHTAGS.md`), Auswertung am So 06.12.
* **Qualität:** neuer Render (crf 14, slow, bt709, JPEG 0,99), Checkliste in `RULES.md`.
* **Neue Formate in der Rotation:** Tier-Listen, Duelle, Wahr/falsch, „Wie viele Treffer?“ (Ideen-Pool in `WEEKPLAN_2026-12-07.md`).
* **Nächste Woche:** `WEEKPLAN_2026-12-07.md` (ab Mo 07.12. gilt dieser Plan).

## 4. Tage
| Tag | Produktion (neu) | Uploads |
|---|---|---|
| Mo 30.11. | **schon am 29.11. fertig produziert:** 106 POV glass, 107 POV ice, 108 1089-Trick, 109 8÷2(2+2); neu am Montag: 1–2 weitere | die 4 fertigen (15:00 Mathe 108, 16:00 Minecraft 107, 16:30 Minecraft 106, 17:30 Mathe 109) |
| Di 01.12. | POV ancient debris, Never dig straight up 2, Math 37-Trick, Math find the mistake √(a²) | 4–5 neue |
| Mi 02.12. | POV spawner, Fishing part 4, Math 0^0 (Debatte), Math missing dollar | 4–5 neue |
| Do 03.12. | POV bee nest, Wunsch aus den Kommentaren, Math 2+2×2, Math is 0 even? | 4–5 neue |
| Fr 04.12. | 2 Minecraft-Wünsche, 2 Mathe-Mitmach-Shorts; wenn 500 erreicht: Netherite-Short | 4–5 neue |
| Sa 05.12. | bestes Format der Woche fortsetzen (2 MC, 2 Mathe) | 4–5 neue |
| So 06.12. | Wochenbilanz + Plan, 2–3 Shorts | 3 neue |
