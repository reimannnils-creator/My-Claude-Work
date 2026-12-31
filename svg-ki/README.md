# alphart und visot

Zwei kleine KI-Modelle für SVGs, komplett von null: eigener Code, eigener Tokenizer, Start mit Zufallsgewichten.

- **alphart**: Text → SVG mit echten Ebenen, Grundformen und Bézierkurven (Skizzen, Icons, Logos, Monogramme, einfache Szenen)
- **visot**: SVG → Beschreibung im Format `{main_object="…"; details="…"}`, auf Deutsch oder Englisch

**Stand (28.12.2026):** Der Datensatz ist auf rund 12 Mio. unterschiedliche SVGs gewachsen und deutlich bunter. Das neue Training steht noch aus. Ein Kurztest in voller Größe (450 Schritte, gleiche Daten) ergab für alphart mit Muon 2,03 Prüfverlust gegenüber 2,43 mit AdamW. Die Messwerte unten stammen vom ersten Lauf am 27.12. (2,85 Stunden auf zwei T4-Karten). Damals: visot liefert oft brauchbare Beschreibungen, alphart ist untertrainiert. Die Gewichte liegen nicht im Repo.

## Messwerte (erster Lauf, alter Datensatz)

| | alphart | visot |
|---|---|---|
| Trainingsschritte | 11.810 | 14.851 |
| Prüfverlust (nie trainierte Beispiele) | 0,94 | 0,35 |

visot, Hauptobjekt wortgleich richtig auf 1.022 nie trainierten Beispielen (andere passende Wörter zählen als falsch):

| Art | Treffer |
|---|---|
| Szenen | 56 % |
| Logos mit Buchstaben oder Symbol | 49 % |
| Zwei Motive nebeneinander | 44 % |
| Einzelbilder (Zehntausende Motivnamen) | 18 % |
| Abstrakte Logos | 100 % |
| Alle zusammen | 35 % |

Auswendiglernen: 192 Skizzen von alphart zu acht Motiven, jede mit allen Trainingsskizzen desselben Motivs verglichen. Keine exakte Kopie, keine Fast-Kopie (Bildähnlichkeit über 0,95). Die Ähnlichkeit zur nächsten Trainingsskizze liegt im Median bei 0,60 bis 0,80, bei neuen Zeichnungen von Menschen bei 0,79 bis 0,91.

Die 8-Bit-Gewichte der Browser-App ändern Prüfverlust und Trefferzahl nicht (Stichprobe).

## Daten

3.562.202 echte Vorlagen (nach Aussortieren von Dubletten, Marken, Figuren und unpassenden Motiven; davon 14.399 nur zum Prüfen) plus 8.439.992 verschiedene farbige Varianten davon, zusammen 12.002.194 unterschiedliche SVGs.

| Echte Vorlagen | Stück |
|---|---|
| Icons und Emojis | 3.296.401 |
| Buchstaben und Ziffern | 137.478 |
| Skizzen (höchstens 300 je Motiv) | 103.500 |
| Cliparts | 24.823 |

Der Mischer (Rust) erzeugt die Varianten während des Trainings aus festen Nummern (gleiche Nummer, gleiches SVG) und setzt außerdem laufend neue Szenen, Logos, Monogramme und Paare zusammen, jeweils mit passendem deutschem und englischem Text. Quellen und Lizenzen: [QUELLEN.md](QUELLEN.md).

Datensatz neu bauen:

```bash
python daten/web.py svgfind-*.jsonl.zst | kurve-daten jsonl web/svgfind svgfind      # ebenso svgrepo
python daten/bauen.py ROH NODE_MODULES DS web 12000000
python daten/tokenizer.py kurve-daten DS
kurve-daten zaehle DS                                                              # prueft die Zahl der Varianten
```

## Aufbau

- `daten/`: SVGs einlesen, in Ebenen und Kurven zerlegen, gegen das Original prüfen, mischen
- `svgki/`: Tokensprache, Modelle (je rund 40 Mio. Parameter), Training (Muon für die Matrizen, AdamW für den Rest; im Kaggle-Lauf nimmt alphart vorerst nur AdamW, weil es mit Muon nach 3 Stunden schlechter war als das erste Modell), Zeichnen, Beschreiben
- `kaggle/`: Training auf zwei T4-Karten, eine je Modell
- `app/`: Browser-App mit eigener Rechen-Engine (WebAssembly)

## Im Browser benutzen

`app/alphart-visot.html` öffnen und darin `alphart.bin` und `visot.bin` wählen. Alles rechnet lokal. Sind beide geladen, sortiert visot die Entwürfe von alphart: nach der Wahrscheinlichkeit, mit der es im Bild das gewünschte Motiv erkennt, und nach der gewünschten Farbe. Die `.bin`-Dateien entstehen aus den trainierten Modellen mit:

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

## API auf eigenem Server

`python svg-ki/api/server.py alphart|visot` startet einen kleinen HTTP-Server auf 127.0.0.1 (Umgebung: `PORT`, `MODELL` = Pfad zur `modell.pt`). Er braucht `torch` (CPU genügt), `numpy`, `resvg-py` und `pillow`. Keys und Grenzen macht die vorgeschaltete API.
