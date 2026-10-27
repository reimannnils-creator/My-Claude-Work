# Episode 03 – Math Bites #2: „π in Flüssen“

**Länge:** 51,0 s · **Format:** 1080×1920, 30 fps · **Stimme:** ElevenLabs `eleven_multilingual_v2`, `river`, speed 0.95 (ruhiger als Folge 1) · **kein Stickman**, Look wie Folge 1 (schwarz, gelb/hellgrün/rot/blau), langsamere Animationen, leise Glocken

**Kernaussage:** Teilt man die wirkliche Flusslänge durch die Luftlinie (*Sinuosität*), landen windende Flüsse oft bei etwa 3, nahe π. Das ist **kein Naturgesetz**, sondern eine Tendenz.

## Beispiele im Video (alle live aus Geometrie berechnet)
1. **Ein Fluss mit Sinuosität 1,76** (35,2 km Länge ÷ 20 km Luftlinie), gemessen an der gezeichneten Kurve.
2. **Gerader Kanal = 1,00.**
3. **Halbkreis-Pfad = π/2 ≈ 1,57** (Länge π·r pro Halbkreis, Fortschritt 2r).
4. **Wachsende Mäander:** sinus-generierte Kurve θ(s) = ω·sin(2πks). Das Verhältnis Länge ÷ Talstrecke ist **1/J₀(ω)** (Bessel-Funktion). Es erreicht **π bei ω ≈ 105,3°** (nachgerechnet; bei 106° wären es schon 3,22).
5. **Altarm (Oxbow Lake):** bei ω ≈ 120° berühren sich die Schleifenhälse (Abstand ≈ 9 px), der Fluss schneidet ab, die Schleife wird See.
6. **Zahlenstrahl** 1 bis 4: Kanal, Halbkreise, „winding rivers“ als Bereich um 3, π markiert.
7. **Abroll-Beweis:** Ein Kreis rollt einmal ab: Umfang = „3 Durchmesser und ein bisschen“.

## Skript und Storyboard

| Zeit | Zeile | Bild |
|------|-------|------|
| 0:00 | – | Titel **π IN RIVERS** |
| 0:01 | *„Take any river. Measure how far it really flows, from its spring to its mouth.“* | Fluss zeichnet sich, Zähler „river length“ läuft hoch (spring/mouth) |
| 0:06 | *„Then measure the straight line between those two points. Divide the first number by the second. That ratio is called sinuosity.“* | gestrichelte Luftlinie, `35,2 ÷ 20 = 1,76`, Wort **sinuosity** |
| 0:14 | *„A straight canal scores exactly one. A path made of half circles scores pi over two, about one point five seven.“* | Kanal 1,00 · Halbkreise π/2 ≈ 1,57 |
| 0:22 | *„Now let the bends grow. When the river swings about one hundred and five degrees away from straight, the ratio reaches pi.“* | ω 20° → 105°, Live-Verhältnis bis **L ÷ D = π ≈ 3,14** |
| 0:29 | *„Why does it stop near there? Because as a loop tightens, its neck pinches off. The river cuts a shortcut and leaves an oxbow lake.“* | Hals (rot), Abkürzung (grün), **oxbow lake** |
| 0:37 | *„So winding rivers often end up with a ratio near three. Not an exact law, just a balance between order and chaos.“* | Zahlenstrahl, „a tendency, not a law“, order ⇄ chaos |
| 0:45 | *„Pi hides wherever circles hide. Even in a river. Follow for more math, slowly.“* | abrollender Kreis, großes **π**, FOLLOW |

## Upload-Texte
**Titel:** `Is π hiding in every river? #shorts`

**Beschreibung:**
> Divide a river's real length by the straight line between its ends: that's its sinuosity. A canal scores 1, a path of half circles π/2, and winding rivers tend to land near 3. Not an exact law, but a beautiful balance of order and chaos.
> #math #pi #rivers #geometry #shorts

**Tags:** pi, river, meander, sinuosity, math shorts, geometry, oxbow lake

## Hinweise
- Die „Nähe zu 3“ bei realen Flüssen wird in der Literatur diskutiert (häufig im Zusammenhang mit Einsteins Aufsatz von 1926 zur Mäanderentstehung und Stølum 1996 genannt). Deshalb im Video bewusst: „often“, „near three“, „not an exact law“.
- Stimmzeilen neu erzeugen: Texte aus der Tabelle, `river`, speed 0.95 → `audio/voice/r1.mp3 … r7.mp3`. Bauen: `./make.sh 03_math_pi-in-rivers`.
