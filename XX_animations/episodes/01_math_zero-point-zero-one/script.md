# Episode 01 – Math Bites #1: „0.000…1“

**Länge:** 41,7 s · **Format:** 1080×1920, 30 fps · **Stimme:** ElevenLabs `eleven_multilingual_v2`, Voice `river`, speed 1.05

**Kernaussage:** Unendlich viele Nullen und dann eine 1? Da gibt es kein „dann“, die Zahl ist exakt 0. Das Gegenstück: `0.999… = 1`. Dazwischen liegen die *Infinitesimalen*, die Grundlage der Analysis.

## Skript und Storyboard

| Zeit | Sprecher (englisch) | Bild |
|------|---------------------|------|
| 0:00 | – | Hook-Frame: riesiges **0.000…1** (gelb, die 1 in rot) |
| 0:00,5 | *„Zero point zero zero zero, with infinitely many zeros, and then a one at the end. How big is that number?“* | Die Zahl tippt sich ab: drei Nullen, dann eine Flut. Die Zeile zoomt raus, blaue Klammer „infinitely many zeros“. Die rote 1 poppt auf und wird von den nachströmenden Nullen aus dem Bild geschoben. Großes gelbes **?** |
| 0:07 | *„Trick question! Infinite zeros never end, so there's nowhere to put the one. That number is exactly zero.“* | Zahlenstrahl, Zoom auf 0 (×10 pro Nullstelle, Ticks 10⁻ⁿ rauschen vorbei). Die rote Eins flackert („wo?“), dann saugt die 0 sie auf: **0.000…1 = 0** (grün) |
| 0:14 | *„Now the weird part. Zero point nine nine nine, repeating forever, is exactly one.“* | **0.999…** läuft ins Unendliche, dann großes grünes **= 1** mit Funkenschlag |
| 0:19 | *„Here's why. One third is zero point three three three. Multiply by three, and you get zero point nine nine nine. But three thirds is also just… one.“* | Kuchen in drei Drittel (blau/grün/gelb), je „0.333…“, **×3**, Gleichungen `1/3 = 0.333…`, `3 × 0.333… = 0.999…`, `3/3 = 1`, am Ende Kreis leuchtet grün |
| 0:29 | *„The gap shrinks below any size you can name. That vanishing sliver is called an infinitesimal, and it powers all of calculus.“* | Balken mit rotem Spalt 0.1 → 0.01 → 0.001 → 0.0001 → „gap → 0“. Roter Punkt „dx“, Wort **infinitesimal**. Parabel y = x², Sekante wird zur Tangente (dx → 0, echte Live-Zahlen: Steigung 2 + dx), **dy/dx** |
| 0:36 | *„Next time: does pi hide inside every river? Follow for more math magic!“* | Blauer Fluss mäandert, gelbe gestrichelte Luftlinie, „length ÷ distance = π ?“, roter **FOLLOW**-Button |

Der gelbe Host-Stickman unten links denkt, zuckt mit den Schultern, zeigt und jubelt passend zu den Beats.

## Upload-Texte

**Titel:** `0.000…1 – The Number That Doesn't Exist 🤯 #shorts`

**Beschreibung:**
> Put infinitely many zeros after the decimal point, then a 1. How big is it? The answer is a classic trick of infinity, and it leads to 0.999… = 1 and the idea behind calculus: infinitesimals.
> Next episode: does π hide inside every river?
> #math #shorts #infinity #calculus #pi

**Tags:** math, mathematics, infinity, 0.999, calculus, infinitesimal, pi, math shorts, number theory, animation

## Technik

- **Stimme bleibt verständlich:** Effekte liegen in jeder Sprechzeile mindestens 9 dB unter der Stimme (Masking-Check in `build_audio.py`) und werden zusätzlich unter Sprache abgesenkt.
- **Ton ohne Rauschen:** keine Noise-Effekte im Mix. Nur Ticks, Pops, Dings und Glockenmusik (tonal). Die Tick-Fluten bei den Nullen/Neunen und beim Zoom sind auf mindestens 90 ms Abstand ausgedünnt, damit sie nicht wie Knistern klingen.

- Events (Zeiten der Nullen, Zoom, Kuchenstücke, …) stehen zentral in `build_audio.py`; `scene.js` und die Soundeffekte lesen dieselben Zeiten.
- Neu bauen: `./make.sh 01_math_zero-point-zero-one` (aus `XX_animations/`).
- Stimmzeilen neu erzeugen: Text aus der Tabelle, `eleven_multilingual_v2`, `river`, speed 1.05, als `audio/voice/m1.mp3 … m6.mp3` ablegen.

## Inhaltlicher Hinweis

Die Aussage „Flüsse mäandrieren mit einem Verhältnis von etwa π“ ist ein populärer Befund (Einstein 1926, Stølum 1996), aber keine exakte Regel. Der Teaser ist deshalb bewusst als **Frage** formuliert. In der Folge sollte klar werden: Mittelwert über viele Flüsse, kein Naturgesetz.
