# alphart und visot

Zwei kleine KI-Modelle für SVGs, komplett von null: eigener Code, eigener Tokenizer, Start mit Zufallsgewichten.

- **alphart**: Text → SVG mit echten Ebenen, Grundformen und Bézierkurven (Skizzen, Icons, Logos, Monogramme, einfache Szenen)
- **visot**: SVG → Beschreibung im Format `{main_object="…"; details="…"}`, auf Deutsch oder Englisch

**Stand (27.12.2026):** Beide Modelle sind einmal trainiert, 2,85 Stunden auf zwei T4-Karten. visot liefert oft brauchbare Beschreibungen. alphart ist noch untertrainiert: Sterne, Äpfel, Fische und manche Buchstaben-Logos gelingen, Katzen, Fahrräder, Illustrationen und Szenen noch nicht. Die Gewichte liegen nicht im Repo.

## Messwerte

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

`app/alphart-visot.html` öffnen und darin `alphart.bin` und `visot.bin` wählen. Alles rechnet lokal. Die `.bin`-Dateien entstehen aus den trainierten Modellen mit:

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
