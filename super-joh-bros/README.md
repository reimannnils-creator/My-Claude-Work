# Super Joh Bros

Ein eigenes Jump'n'Run im Retro-Stil für den Browser: offline spielbar, mit eigenem WebGL,
und auf iPad, iPhone und Desktop bedienbar. Figuren, Grafik, Musik und Level sind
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

## Steuerung
| | Tastatur | Touch | Gamepad |
|---|---|---|---|
| Laufen | ← → / A D | linke Hälfte: Finger ziehen | Stick / Steuerkreuz |
| Springen | Leertaste / Z / K | „Sprung“, rechts tippen, Stick hoch | A |
| Rennen + Feuer | Shift / X / J | „Renn/Feuer“, Stick ganz zur Seite | B / X |
| Ducken / Röhre | ↓ / S | Stick runter | runter |
| Klettern | ↑ / W | Stick hoch | hoch |
| Pause | P / Esc | ⏸ | Start |

## Aufbau
```
src/shell.html   HTML/CSS-Gerüst, Menüs, HUD, Touch-Knöpfe
src/sprites.js   Pixel-Art-Atlas per Code   (SJB.buildSprites)
src/audio.js     Synthesizer + Sequenzer     (SJB.Audio)
src/levels.js    16 Level als Textkarten     (SJB.LEVELS)
src/engine.js    WebGL-Renderer, Physik, Joh, Kisten, Items, Ablauf (SJB.Game)
src/enemies.js   Gegner und Boss             (SJB.ENTITY_FACTORIES)
src/main.js      Eingabe, Schleife, Menüs, Spielstand
build.py         fügt alles zu super-joh-bros-offline.html zusammen
CONTRACT.md      Schnittstellen zwischen den Modulen
```
Neu bauen:
```bash
python3 build.py
```
