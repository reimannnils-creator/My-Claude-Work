# Domnic Dash

Ein eigenes 3D-Endless-Runner-Spiel für den PC: Du steuerst **Domnic**, eine rollende Energie-Kugel,
über drei Spuren durch sechs Welten. Unterwegs sammelst du Splitter, zerstörst Bots, machst Tricks
und besiegst den Boss **VEKTOR**. Das Spiel läuft komplett **offline**. Es hat keine Werbung und keine Echtgeld-Käufe.

## Spielen

`dist/domnic-dash-offline.html` doppelklicken. Alles steckt in dieser einen Datei: eigene 3D-Engine, Grafik, Sound und Musik.
Die Datei braucht kein Internet und lädt nichts nach. Am besten in Chrome oder Edge spielen.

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
