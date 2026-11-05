# Domnic Dash

Ein eigenes 3D-Endless-Runner-Spiel für den PC: Du steuerst **Domnic**, eine rollende Energie-Kugel,
über drei Spuren durch sechs Welten. Unterwegs sammelst du Splitter, zerstörst Bots, machst Tricks
und besiegst den Boss **VEKTOR**. Das Spiel läuft komplett **offline**. Es hat keine Werbung und keine Echtgeld-Käufe.

## Spielen

`dist/domnic-dash-offline.html` doppelklicken. Alles steckt in dieser einen Datei: eigene 3D-Engine, Grafik, Sound und Musik.
Die Datei braucht kein Internet und lädt nichts nach. Am besten in Chrome oder Edge spielen.

## Inhalt

- **13 Kugeln**, alle mit eigenem Material, animiertem Gesicht und eigener Fähigkeit: Domnic, Magma, Frost, Volt, Toxin, Chrom, Nebula, Aurum, Gridline, Disco, Prisma, Solaris und Phantom.
- **6 Zonen**, die während eines Laufs mit Zonen-Tor wechseln: Sonnenriff, Kristallschlucht, Neon-Boulevard, Glutwerk, Wolkenhain und Frostgipfel.
- **Gameplay:**
  - 3 Spuren, Sprung, Schrumpf-Roll, Homing-Angriff mit Ketten und Dash.
  - Federn mit Luft-Tricks, Schanzen, Speed-Pads und Loopings.
  - 4 Bot-Typen, über 50 Hindernis-Muster, alle auf Fairness geprüft.
- **Boss VEKTOR:** Minen, Laser, Überhitzen und eine Wisch-Folge (QTE), drei Treffer zum Sieg.
- **Power-ups:** Magnet, Schild, x2-Punkte, Dash-Füllung und Mega-Splitter. Vor dem Lauf gibt es Boosts (Turbostart, Schutzblase, Punkte-Turbo).
- **Meta-Systeme:**
  - 50 Missionen mit Rang-Multiplikator bis ×50.
  - 38 Erfolge, 7-Tage-Kalender und ein tägliches Glücksrad.
  - Lokale Rangliste mit Rivalen und Statistiken.
  - Shop mit Upgrades.
  - Tutorial beim ersten Start.
- **Sound:** 44 Effekte und 9 eigene Musikstücke, die der Code zur Laufzeit erzeugt.
- **Einstellungen:** Grafikqualität (niedrig bis ultra), Lautstärke, Kamerawackeln, FPS-Anzeige, Touch-Knöpfe, Vollbild.
- **Prüfungen:** Offline-Check und Mobil-/Touch-Check ergeben 0 Fehler und 0 Warnungen. Die Engine-Tests laufen mit 544 von 544 grün.

## Steuerung

| Aktion | Tastatur | Maus | Touch | Gamepad |
|---|---|---|---|---|
| Spur links / rechts | ← → oder A D | wischen (ziehen) | wischen | Steuerkreuz / Stick |
| Springen | ↑, W oder Leertaste | nach oben ziehen | nach oben wischen | A |
| Schrumpf-Roll (in der Luft: Schnellfall) | ↓ oder S | nach unten ziehen | nach unten wischen | B |
| Homing-Angriff | F, Enter oder J | Klick | Tippen | X |
| Dash (wenn die Leiste voll ist) | Shift, E oder Q | Klick auf die Dash-Leiste | Dash-Knopf | RB / RT |
| Pause | Esc oder P | Pause-Knopf | Pause-Knopf | Start |

Vollbild: Knopf in den Einstellungen oder F11 im Browser.

## Entwickeln

```bash
npm install
npm run build          # -> dist/domnic-dash-offline.html
npm run watch          # baut bei jeder Änderung neu
node tools/shot.mjs --html dist/domnic-dash-offline.html --out shot.png   # Headless-Screenshot
```

Den Aufbau und die Schnittstellen der Module beschreibt [`ARCHITECTURE.md`](ARCHITECTURE.md).

- `src/engine`: eigene WebGL-Engine (Mathe, Szene, Geometrie, Materialien, Schatten, Bloom)
- `src/core`: Kern (Curved-World-Shader, Eingabe, Spielstand, Events)
- `src/render`, `src/world`: Grafik-Pipeline, Zonen, Himmel, Strecke
- `src/art`, `src/fx`: Kugel-Skins, Bots, Hindernisse, Boss, Partikel
- `src/game`: Spiel-Logik
- `src/ui`, `src/meta`: Menüs, HUD, Missionen, Shop, Daily
- `src/audio`: prozedurale Musik und Sounds

Technik: eigene WebGL-Engine **DashGL** (`src/engine`, WebGL2 mit WebGL1-Fallback, siehe [`ENGINE.md`](ENGINE.md)). Es gibt keine fremden Bibliotheken und keinen lizenzierten Fremdcode. Texturen, Modelle, Sounds und Musik erzeugt der Code selbst. esbuild dient nur als Werkzeug beim Bauen und steckt nicht im Spiel.
