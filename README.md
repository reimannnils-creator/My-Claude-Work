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
| `templates/three-d-stage.js` | Template-Datei für „3D object“: 3D-Bühne zum Ziehen (Orbit), Zoomen und Umschalten der Form. Fehlt die Datei, nutzt `jelly.html` den eingebauten Fallback |

### Eigene Template-Dateien

Lege eine Datei in `templates/` an, die sich registriert (`window.JellyTemplates.meinName = { page(shell, esc, title) { … } }`), und binde sie in `jelly.html` per `<script src="templates/meinName.js">` ein. Als Vorbild dient `three-d-stage.js`.
