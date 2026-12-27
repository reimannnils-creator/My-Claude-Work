# alphart und visot

Zwei kleine KI-Modelle für SVGs, komplett von null: eigener Code, eigener Tokenizer, Start mit Zufallsgewichten.

- **alphart**: Text → SVG mit echten Ebenen, Grundformen und Bézierkurven (Skizzen, Icons, Logos, Monogramme, einfache Szenen)
- **visot**: SVG → Beschreibung im Format `{main_object="…"; details="…"}`, auf Deutsch oder Englisch

**Stand:** Datensatz, Modelle und Training sind fertig geschrieben und klein getestet. Das große Training steht noch aus, deshalb liegen hier noch keine Gewichte.

## Daten

1.488.444 eindeutige SVGs nach dem Aussortieren von Dubletten und Markenlogos. Davon sind 6.007 nur zum Prüfen da und kommen nie ins Training.

| Teil | Stück |
|---|---|
| Skizzen | 894.037 |
| Icons und Emojis | 432.106 |
| Buchstaben und Ziffern | 137.478 |
| Cliparts | 24.823 |

Der Mischer (Rust) setzt daraus während des Trainings laufend neue Szenen, Logos, Monogramme und Paare zusammen, jeweils mit passendem deutschem und englischem Text. Quellen und Lizenzen: [QUELLEN.md](QUELLEN.md).

## Aufbau

- `daten/`: SVGs einlesen, in Ebenen und Kurven zerlegen, gegen das Original prüfen, mischen
- `svgki/`: Tokensprache, Modelle (je rund 40 Mio. Parameter), Training, Zeichnen, Beschreiben
- `kaggle/`: Training auf zwei T4-Karten, eine je Modell
- `app/`: Browser-App mit eigener Rechen-Engine (WebAssembly)

## Im Browser benutzen

`app/alphart-visot.html` öffnen und darin `alphart.bin` und `visot.bin` wählen. Alles rechnet lokal. Die `.bin`-Dateien entstehen nach dem Training mit:

```bash
python app/export.py modelle/alphart.pt modelle/alphart.bin
python app/export.py modelle/visot.pt modelle/visot.bin
```

Die Engine ist gegen PyTorch geprüft (gleiche Ergebnisse bis auf Rundung). Gemessen mit Modellen in voller Größe auf dem Entwicklungsrechner: rund 50 Tokens pro Sekunde, also ein typisches SVG in etwa 3 Sekunden.

## Auf der Kommandozeile (braucht trainierte Gewichte in `modelle/`)

```bash
python -m svgki.zeichne "rundes Logo mit einem Fuchs" --n 4 --aus bilder
python -m svgki.beschreibe bild.svg --sprache de
```
