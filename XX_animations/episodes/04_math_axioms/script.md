# Episode 04 – Math Bites #3: „Axioms“

**Länge:** 57,9 s · **Format:** 1080×1920, 30 fps · **Stimme:** ElevenLabs `eleven_multilingual_v2`, `river`, speed 0.95 · **kein Stickman**, ruhig, mit drei Beispielen

**Kernaussage:** Axiome sind Startregeln, die man annimmt statt beweist. Ändert man eine, entsteht eine neue Mathematik.

## Die drei Beispiele
1. **Euklid:** Durch zwei Punkte geht genau eine Gerade.
2. **Peano:** „0 ist eine Zahl“ und „jede Zahl hat einen Nachfolger“ erzeugen 1, 2, 3, … und beweisbar `1 + 1 = 2`.
3. **Parallelenaxiom:** Zu einer Geraden gibt es durch einen Punkt genau eine Parallele. Daraus folgt: **Winkelsumme im Dreieck = 180°** (im Bild 50° + 60° + 70°, mit den Wechselwinkeln an der Parallelen). Ohne dieses Axiom: **Kugel**, ein Dreieck mit drei rechten Winkeln hat **270°** (Oktant aus den drei Achsenpunkten).

## Skript und Storyboard

| Zeit | Zeile | Bild |
|------|-------|------|
| 0:00 | – | Titel **AXIOMS** |
| 0:01 | *„Every proof stands on something. Mathematicians call these starting rules axioms: statements we accept without proving them.“* | Pyramide: gelbe Basis = **axioms**, blaue Blöcke = theorems, „accepted, not proven“ |
| 0:09 | *„Example one, from Euclid, over two thousand years ago: through any two points, there is exactly one straight line.“* | Punkte A, B, die eine Gerade entsteht, „exactly one line“ |
| 0:16 | *„Example two, the Peano axioms. Zero is a number. Every number has a next number. From just that, you can build one, two, three, and all of arithmetic.“* | 0 → next → 1 → 2 → 3 …, `1 + 1 = 2` |
| 0:27 | *„Example three: through a point beside a line, there is exactly one parallel line. That single rule makes the angles of every triangle add up to one hundred eighty degrees.“* | Gerade, Punkt P, Parallele, Dreieck, Winkelbögen 50/60/70°, Wechselwinkel bilden eine Gerade |
| 0:38 | *„Drop that rule, and you get a new world. On a sphere there are no parallels, and a triangle can have three right angles: two hundred seventy degrees.“* | „the parallel rule“ durchgestrichen, drehende Kugel, Dreieck mit drei 90°-Ecken, `90° + 90° + 90° = 270°` |
| 0:47 | *„Axioms are not facts about the universe. They are choices. Choose differently, and mathematics changes with you. Follow for more calm math.“* | axioms ≠ facts → **choices** → Gabelung „keep it: 180° / drop it: 270°“, FOLLOW |

## Upload-Texte
**Titel:** `What is an axiom? (3 examples) #shorts`

**Beschreibung:**
> Every proof stands on rules we simply accept: axioms. Three examples: Euclid's line, Peano's numbers and the parallel axiom, which decides whether a triangle adds up to 180° or 270°.
> #math #axioms #geometry #logic #shorts

**Tags:** axioms, euclid, peano, parallel postulate, non-euclidean geometry, sphere, math shorts

## Technik
Stimmzeilen: `river`, speed 0.95 → `audio/voice/a1.mp3 … a6.mp3`. Bauen: `./make.sh 04_math_axioms`. Die Kugel ist eine echte 3D-Projektion (Great Circles, Oktant-Dreieck aus (1,0,0), (0,1,0), (0,0,1)).
