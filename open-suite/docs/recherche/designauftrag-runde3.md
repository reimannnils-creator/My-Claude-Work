# Designauftrag Runde 3 · Stand 20.12.2026

## Rückmeldung der Person (sinngemäß, wörtlich vorhanden im Chat)
- Alles wirkt schlecht und nach KI-Vibecode.
- Die Hintergrundgrafik in OpenHarness ist nicht exakt wie das Original.
- Die Chat-Eingabeleiste soll eckig sein.
- Es gibt keine Startanimation.
- Die Office-Apps sind schlecht.
- Es sollen vier mitgelieferte HTML-Elemente für OpenHarness genutzt werden, angepasst an das Farbschema: Chat-Eingabe („Chat inbox 1“), Dropdown-Menü („Dropdown Menu 3“), Ladezustand („Loading State 3“) und Toast („Toast 1“).
- Mehr Apple-Optik, 100-mal weniger KI-Look.
- Vorbild fürs Layout: das OpenCode-Hero-Video `terminal-landscape-light`.

## Eigene Befunde

### Hintergrundgrafik
Das Original liegt nicht vor. Weder im Projekt-ZIP (`Referenzen/` enthält nur die Textbeschreibung) noch unter den Uploads dieser Sitzung. Die SVG ist ein Nachbau aus der Beschreibung und kann deshalb nicht „exakt“ sein.
**Nötig:** Die Originaldatei als Anhang. Danach wird sie vermessen und Band für Band nachgebaut.

### OpenCode-Hero (13 s, 1344×840, selbst per ffmpeg in Einzelbilder zerlegt)
- Vollflächig fast schwarz, kein Glas, keine Rundungen.
- Mittig der Pixel-Schriftzug „opencode“: „open“ in Grau, „code“ in Weiß, eckige Blockbuchstaben.
- Darunter ein eckiges Eingabefeld auf Anthrazit mit einem 2-px-Akzentbalken links (Blauviolett).
- Unter dem Eingabetext steht die Zeile „Build · Claude Opus 5.5 OpenCode“ (Agent, Modell, Anbieter).
- Darunter links der Pfad mit Branch, rechts die Hinweise „shift+tab agents“ und „ctrl+p commands“, unten rechts die Version.
- Der Platzhalter („Ask anything… "Fix a TODO in the codebase"") wird mit Tippen ersetzt. Der Cursor ist ein weißer Block.
- Nach dem Senden wechselt die Ansicht in eine Sitzung:
  - Oben ein schmaler Tab mit dem Titel.
  - Nachricht im Block mit Akzentbalken.
  - Tool-Zeilen („Explored: 3 reads“) in Grau.
  - Diffs als flache Blöcke: Entfernen rot hinterlegt, Hinzufügen blau-grün hinterlegt, mit Zeilennummern.
  - Freigabe als eigener Block „Permission required“ mit Befehl und drei Wahlfeldern „Allow once · Always allow · Reject“, daneben „ctrl+f fullscreen · select · enter confirm“.
  - Statusleiste: Fortschrittsbalken, „esc interrupt“, Tokens (Prozent), „ctrl+p commands“.
  - Am Ende die Fußzeile der Antwort: Agent · Modell · Dauer · Tokens/s.
- **Übertragen:** Die Gestaltung ist flach, monochrom, eckig und von Text getragen. Die Bildschirmmitte gehört dem Wortzeichen und der Eingabe, und Hinweise zu Tastenkürzeln stehen immer sichtbar.

### Die vier mitgelieferten Elemente
| Element | Merkmale | Anpassung an OpenHarness |
|---|---|---|
| Chat inbox 1 | Komplett eckig. Eingabekarte auf `#1C1C1F` in einem 1-px-Rahmen, in dem ein WebGL-Shader (Silber/Violett) läuft. Plus-Knopf, eckiger Glasknopf zum Senden mit „Liquid“-Verlauf. Beim Löschen lösen sich die Zeichen als Pixelstaub auf. Der Platzhalter wird getippt und gelöscht. Dateichips über der Karte | Farben: Violett → Silber/Limette. Zeichen-Auflösung und Tipp-Platzhalter bleiben. Dateichips für Anhänge. Fokus, Entwurf und Anhänge bleiben beim Verschieben nach unten erhalten |
| Dropdown Menu 3 | Pille, die sich nach links zu einer Leiste mit Beschriftungen aufklappt. Strichzeichnungen in Handschrift-Optik, die sich beim Öffnen „zeichnen“. Hover-Animation je Symbol, farbiger Splash beim Klick | Für Nachrichten- und Chat-Aktionen (Kopieren, Wiederholen, Zurücksetzen, Löschen). Farbe je Aktion aus der Palette (Silber, Limette, Warnton) |
| Loading State 3 | Raster aus 11×11 Pixelquadraten, drei Wärmequellen umkreisen sich. Prozentanzeige mit Tabellenziffern, bei 100 % zerstreuen sich die Pixel und „your dashboard is ready“ erscheint buchstabenweise | Ladezustand für Modell-Downloads und die Wartezeit vor der ersten Antwort. Palette auf Schwarz/Silber/Limette begrenzen |
| Toast 1 | Eckige Karte oben rechts, Pixel-Haken, Meta-Zeile in Mono, Fortschrittsleiste aus Pixeln, die mit der Zeit verschwindet. Pausiert bei Hover und Fokus | Ersetzt die bisherigen Toasts |

### Offene Befunde in der eigenen Arbeit
1. **Runde Glasflächen überall.** Das sieht nach Standard-Glas-Vorlage aus. Apple setzt Liquid Glass nur auf die Bedienebene (Toolbars, Seitenleisten). Inhalte liegen flach darunter. In der Chat-Ansicht liegt Glas auf Glas.
2. **Die Chat-Eingabe ist nicht eckig,** und es gibt keinen Start. Beim Öffnen erscheint die Seite sofort.
3. **Neon-Limette überall.** Das verstärkt den KI-Look. Der Akzent sollte nur an wenigen Stellen sitzen (Sendeknopf, aktiver Eintrag, Fokus).
4. **Standard-Schriften und -Abstände.** Es fehlt eine eigene Typografie. Die Schriftgröße im Chat und die Zeilenlänge sind Standardwerte.
5. **Office-Apps:** Die Werkzeugleisten sind eine Aneinanderreihung von Kapseln ohne Apples Ordnung (Symbolleiste, Seitenleiste, Inspektor als feste Zonen mit festen Abständen). Außerdem fehlen Symbolik und Rhythmus.

## Vorgehen
1. Recherche (Agent A und B, bis 10 Uhr, Berichte in `agenten-runde3.md` und `apple-creator-studio-runde3.md`).
2. Eigener Abgleich der Ergebnisse mit den Elementen oben.
3. Umbau: erst OpenHarness (Start, Eingabe, Elemente), danach die Suite-Layouts.
