# Super Joh Bros

Ein eigenes Jump'n'Run im Retro-Stil für den PC-Browser: offline spielbar, mit eigenem WebGL,
und mit Tastatur, Maus und Gamepad bedienbar. Figuren, Grafik, Musik und Level sind
selbst erfunden und werden komplett per Code erzeugt. Es gibt keine Bild- oder Audiodateien
und keine fremden Bibliotheken.

**Spielen:** `super-joh-bros-offline.html` öffnen. Das ist eine einzige Datei, die ohne Internet läuft.

## Inhalt
- **Joh** (Kind mit orangefarbener Bommelmütze) rettet seine Freundin **Lina** vor **Baron Grollhorn**.
- 4 Welten × 4 Level: Sonnental, Muschelküste, Frostgipfel, Glutberg. Dazu gehören Wiese,
  Höhle, Baumkronen, Unterwasser, Schnee/Eis, Lava und Burgen mit Bosskampf.
- Power-ups: Brezel (groß), Peperoni (Feuerbälle), Sternkeks (unbesiegbar),
  grünes Herz (Extraleben), 100 Taler = Extraleben.
- Fragekisten, Ziegel, versteckte Kisten, Ranken, Röhren mit Bonusräumen, Notenblöcke,
  Sprungfedern, bewegliche und fallende Plattformen, Eis, Wasser, Lava, Stacheln,
  Zwischenfahnen, Zielstange mit Höhenpunkten, Zeitbonus, Feuerwerk, Combo-Punkte.
- Gegner: Mopp, Schnecko (grün/rot, Häuschen kicken), Flatter, Stachli, Zacki,
  Kanonen-Kugeln, Fische, Glut, Wolki, Hammer-Gnom und der Boss Baron Grollhorn.
- Chiptune-Musik pro Thema und alle Soundeffekte werden per WebAudio synthetisiert.
- Spielstand mit freigeschalteten Leveln und Rekord, Levelauswahl, Einstellungen.

## Oberfläche
- Titelbild mit laufendem Level im Hintergrund, Weltkarte mit Vorschaubildern und Bestwerten.
- Optionen: Musik- und Effektlautstärke, Vollbild, gestochen scharfe Pixel, Bildschirmwackeln,
  Wetter-Partikel, Vignette, Röhrenfernseher-Effekt, FPS-Anzeige, frei belegbare Tasten, Spielstand.
- Anzeige im Spiel in eigener Pixel-Schrift: Leben, Punkte, Taler, Welt mit Fortschrittsbalken bis
  zum Ziel, Zeit, Power-up-Feld, Sternkeks-Timer, Boss-Lebensleiste und Einblendungen.
- Level-Einblendung, Ergebnisbildschirm nach jedem Level, Dialoge mit Schreibmaschinentext.
- Mehrschichtige Parallax-Hintergründe je Thema, Blätter, Schnee, Glut, Blasen, Lava-Licht.

## Steuerung (Standard, unter Optionen änderbar)
| | Tastatur | Gamepad |
|---|---|---|
| Laufen | ← → / A D | Stick / Steuerkreuz |
| Springen | Leertaste / K | A |
| Rennen + Feuer | Shift / J | X / B |
| Ducken / Röhre | ↓ / S | runter |
| Klettern | ↑ / W | hoch |
| Pause | Esc / P | Start |
| Ton aus | M | |

In Menüs: Pfeiltasten, Enter und Esc, oder die Maus.

## Aufbau
```
src/shell.html   HTML/CSS-Gerüst und Menüs
src/sprites.js   Pixel-Art-Atlas per Code   (SJB.buildSprites)
src/backdrops.js Parallax-Ebenen und HUD-Symbole (SJB.buildBackdrops)
src/font.js      eigene Pixel-Schrift       (SJB.Font)
src/hud.js       Anzeige, Bildschirme und Effekte in WebGL
src/audio.js     Synthesizer + Sequenzer     (SJB.Audio)
src/levels.js    16 Level als Textkarten     (SJB.LEVELS)
src/engine.js    WebGL-Renderer, Physik, Joh, Kisten, Items, Ablauf (SJB.Game)
src/enemies.js   Gegner und Boss             (SJB.ENTITY_FACTORIES)
src/main.js      Eingabe, Menü-Navigation, Optionen, Schleife, Spielstand
build.py         fügt alles zu super-joh-bros-offline.html zusammen
CONTRACT.md      Schnittstellen zwischen den Modulen
```
Neu bauen:
```bash
python3 build.py
```
