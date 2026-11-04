# Domnic Dash

Ein eigenes 3D-Endless-Runner-Spiel für den PC: Du steuerst **Domnic**, eine rollende Energie-Kugel,
über drei Spuren durch sechs Welten. Unterwegs sammelst du Splitter, zerstörst Bots, machst Tricks
und besiegst den Boss **VEKTOR**. Das Spiel läuft komplett **offline**. Es hat keine Werbung und keine Echtgeld-Käufe.

## Spielen

| Variante | So geht's |
|---|---|
| **Browser (offline)** | `dist/DomnicDash.html` doppelklicken. Alles steckt in dieser einen Datei: Grafik, Sound, Schriften. Am besten Chrome oder Edge. |
| **Windows-Programm** | `release/Domnic Dash-win32-x64/Domnic Dash.exe` starten. Die Datei entsteht mit `npm run pack:win` im Ordner `desktop/`. |

## Steuerung

| Aktion | Tastatur | Maus | Touch | Gamepad |
|---|---|---|---|---|
| Spur links / rechts | ← → oder A D | wischen (ziehen) | wischen | Steuerkreuz / Stick |
| Springen | ↑, W oder Leertaste | nach oben ziehen | nach oben wischen | A |
| Schrumpf-Roll (in der Luft: Schnellfall) | ↓ oder S | nach unten ziehen | nach unten wischen | B |
| Homing-Angriff | F, Enter oder J | Klick | Tippen | X |
| Dash (wenn die Leiste voll ist) | Shift, E oder Q | Klick auf die Dash-Leiste | Dash-Knopf | RB / RT |
| Pause | Esc oder P | Pause-Knopf | Pause-Knopf | Start |

Desktop-Version: F11 schaltet Vollbild um.

## Entwickeln

```bash
npm install
npm run build          # -> dist/DomnicDash.html
npm run watch          # baut bei jeder Änderung neu
node tools/shot.mjs --html dist/DomnicDash.html --out shot.png   # Headless-Screenshot
```

Den Aufbau und die Schnittstellen der Module beschreibt [`ARCHITECTURE.md`](ARCHITECTURE.md).

- `src/core`: Kern (Curved-World-Shader, Eingabe, Spielstand, Events)
- `src/render`, `src/world`: Grafik-Pipeline, Zonen, Himmel, Strecke
- `src/art`, `src/fx`: Kugel-Skins, Bots, Hindernisse, Boss, Partikel
- `src/game`: Spiel-Logik
- `src/ui`, `src/meta`: Menüs, HUD, Missionen, Shop, Daily
- `src/audio`: prozedurale Musik und Sounds

Technik: three.js und esbuild. Alle Texturen, Modelle, Sounds und Musik erzeugt der Code selbst, es gibt keine externen Assets.
