# My-Claude-Work

## Jelly Design (`jelly.html`)

Lern-Klon einer Design-Oberfläche in **einer einzigen HTML-Datei**: kein Build, kein Server, einfach im Browser öffnen.
Maskottchen und Name: **Jelly** (Körper `#96CE40`, Schatten `#5C9422`). Dark- und Light-Mode (Sonne/Mond oben rechts).

### Echte KI per BYOK (Bring Your Own Key)

1. Oben auf **Demo mode** klicken (oder Avatar → *API key (BYOK)*).
2. Eigenen Anthropic-API-Key einfügen, *Test connection*, *Save*.
3. Fertig: Der Chat ruft jetzt die Anthropic-API **direkt aus dem Browser** auf (Streaming, Modell- und Effort-Auswahl der App werden verwendet).

- Ohne Key läuft eine Demo (Vorlagen + einfache Regeln, keine KI).
- Der Key bleibt im Browser (Standard: nur bis der Tab geschlossen wird; optional „Remember on this device“) und geht nur an die eingestellte API-URL.
- Die Vorschau läuft in einer Sandbox ohne Zugriff auf den Browser-Speicher der App, damit erzeugter Code den Key nicht auslesen kann.
- Im Unterricht: Key mit Ausgabenlimit verwenden und danach löschen.

### Dateien

| Datei | Inhalt |
| --- | --- |
| `jelly.html` | die komplette App (HTML, CSS, JavaScript, eingebettetes Logo und die wichtigsten Maskottchen-GIFs) |
| `jelly-assets/` | zugeschnittene Jelly-Animationen; ein Klick auf das Logo zeigt eine zufällige |
| `templates/*.js` | eigene Template-Dateien, die `jelly.html` bevorzugt (Fallback: eingebaute Version): `three-d-stage.js` (echtes Three.js-3D-Modell mit **Download GLB / STL**), `mobile-app.js` (klickbarer App-Prototyp), `color-type.js` (Paletten, Kontrast, Schriftpaare, Export), `slides-deck.js`, `animation-stage.js`, `resume-page.js`, `email-page.js` |

### Modell-Schleife (lange Läufe)

Mit echter KI (BYOK) zeigt der Schleifen-Button neben dem Mikrofon „Up to N rounds“. Nach deinem Prompt prüft das Modell sein Ergebnis selbst und verbessert es, bis es `DONE` antwortet, die Rundenzahl erreicht ist, 45 Minuten vorbei sind oder du Stop drückst. Überlastung (429/5xx) und Netzfehler werden bis zu 4× mit Wartezeit wiederholt, abgeschnittene Antworten werden einmal kompakt neu angefragt, und der Bildschirm bleibt wach.

### Eigene Template-Dateien

Lege eine Datei in `templates/` an, die sich registriert (`window.JellyTemplates.meinName = { page(shell, esc, title) { … } }`), und binde sie in `jelly.html` per `<script src="templates/meinName.js">` ein. Als Vorbild dient `three-d-stage.js`.
