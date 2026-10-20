# PixelKlar – KI-Freisteller & Objektentferner

Desktop-Programm mit grafischer Oberfläche, das **Hintergründe per KI entfernt** und
**störende Objekte aus Fotos löscht**. Alle Berechnungen laufen lokal auf deinem Rechner,
Bilder verlassen den Computer nicht. Die KI-Modelle werden nur einmal beim ersten Einsatz
heruntergeladen.

![Bildschirmfoto](docs/screenshot.jpg)

## Funktionen

**Hintergrund entfernen**
- 13 KI-Modelle zur Auswahl: BiRefNet (Allgemein, Lite, Porträt, Hochauflösend, Feinstrukturen,
  Massive), BRIA RMBG 2.0, ISNet (Allgemein, Anime), U²-Net (Standard, Personen, Silueta, Mini)
- Doppelte Analyse (Test-Time-Augmentation) für stabilere Kanten
- Kantenverfeinerung am Originalbild (geführter Filter) für Haare und Fell
- Tonwerte (Schwarz-/Weißpunkt, Gamma), harte Kanten mit Schwelle, Maske umkehren
- Bereinigung: kleine Inseln entfernen, Löcher füllen, nur größtes Objekt, Kontur glätten
- Kante verschieben (schrumpfen/erweitern) und weiche Kante
- Korrekturpinsel „Behalten“, „Entfernen“, „Wiederherstellen“ mit Größe, Härte, Stärke
- Maske aus Datei laden oder speichern

**Neuer Hintergrund & Effekte**
- Transparent, Farbe (mit Farbfeldern inkl. Green-/Bluescreen), Farbverlauf (linear/radial),
  weichgezeichnetes Original, Schwarz-Weiß-Hintergrund (Farbakzent), eigenes Bild
  (füllen, einpassen, strecken, zentrieren, kacheln), Original mit Effekten
- Helligkeit/Sättigung des Hintergrunds, Helligkeit/Kontrast/Sättigung des Motivs
- Entfernung von Farbsäumen an halbtransparenten Kanten (Blur-Fusion-Schätzung)
- Schlagschatten und Bodenschatten (Farbe, Deckkraft, Weichheit, Versatz, Neigung, Höhe)
- Kontur/Sticker-Effekt (Farbe, Breite, Deckkraft, Kantenglättung)

**Objekte entfernen**
- Markieren per Objekt-Pinsel, Lasso, Zauberstab oder KI-Auswahl (ein Klick aufs Objekt)
- Füllen mit **LaMa** (beste Qualität), **MI-GAN** (schnell) oder klassisch (Telea, Navier-Stokes)
- Einstellbar: Markierung erweitern, weicher Übergang, Umgebung, Mindestausschnitt,
  getrennte Bereiche einzeln bearbeiten (hält auch große Fotos scharf)

**Auswahlwerkzeuge**
- **KI-Auswahl (Segment Anything)**: Plus-/Minuspunkte per Klick, Rechteck aufziehen
- GrabCut (ohne Download), Lasso, Zauberstab (Toleranz, zusammenhängend)
- Auswahl wahlweise zum Entfernen markieren, zum Vordergrund hinzufügen/abziehen oder als
  Vordergrund setzen; erweitern/schrumpfen, umkehren

**Ansicht, Export & Komfort**
- Ansichten: Ergebnis, Original, Vergleich mit Schieberegler, Maske, rote Überlagerung
- Zoomen/Verschieben, Transparenz als Schachbrett, Weiß, Schwarz, Grau oder Grün
- Rückgängig/Wiederholen für jeden Schritt (Anzahl einstellbar)
- Export als PNG, WebP (auch verlustfrei), TIFF, JPEG, BMP – mit Füllfarbe für Formate ohne Transparenz
- Auf Motiv zuschneiden (Seitenverhältnisse 1:1, 4:5, 16:9, …, Rand, unten ausrichten)
- Größe ändern (längste Seite, Breite, Höhe, Prozent) – kantenschonend skaliert
- Ergebnis mit Transparenz in die Zwischenablage, Bilder per Strg+V einfügen, Drag & Drop
- **Stapelverarbeitung** ganzer Ordner (inkl. Unterordner) mit allen Einstellungen
- Voreinstellungen als JSON speichern/laden, auch für die Kommandozeile
- GPU-Beschleunigung über ONNX Runtime (CUDA, DirectML, CoreML, ROCm), sonst CPU

## Touch-Version für Tablet und Handy (empfohlen für Einsteiger)

**PixelKlar Touch** ist die supereinfache Variante mit großen Knöpfen:

1. **Foto auswählen** → wählen, ob der Hintergrund oder ein Objekt weg soll.
2. **Hintergrund weg:** passiert automatisch. Unten neuen Hintergrund antippen (durchsichtig,
   Farben, unscharf). Fehler mit dem Finger korrigieren: „Zurückholen“ oder „Wegradieren“.
3. **Objekt weg:** das Störende antippen (es wird rot markiert), dann **Wegmachen**.
   Kleine Dinge alternativ mit „Übermalen“ markieren.
4. **Speichern** oben rechts.

Bedienung: ein Finger malt bzw. tippt, **zwei Finger zoomen und verschieben**, doppelt tippen
(bei „Verschieben“) passt das Bild ein, **„Vorher“ gedrückt halten** zeigt das Original, der
Pfeil oben macht den letzten Schritt rückgängig.

- Als Datei: `web/dist/PixelKlar-Touch.html` (85 MB, offline; gut für PC und Android)
- Für Webserver: `python web/build.py --touch --hosted ORDNER` erzeugt eine Seite, die die
  KI-Dateien erst bei Bedarf lädt und im Browser zwischenspeichert (geeignet für iPad, da
  iPadOS lokale HTML-Dateien nicht ausführt).

## Offline-HTML-Version (ohne Installation)

Zusätzlich gibt es PixelKlar als **eine einzige HTML-Datei**, die komplett offline im Browser
läuft – ohne Python, ohne Installation, ohne Internet. Programm, KI-Laufzeit (ONNX Runtime
WebAssembly) und Modelle stecken in der Datei selbst:

| Datei | Größe | Enthaltene KI |
|---|---|---|
| `web/dist/PixelKlar.html` | 85 MB | ISNet (Freistellen, empfohlen), U²-Net Mini, MobileSAM (Klick-Auswahl), MI-GAN (Objektentfernung) |
| `web/dist/PixelKlar-Lite.html` | 45 MB | U²-Net Mini, MobileSAM, MI-GAN |

Einfach doppelklicken bzw. in Chrome, Edge, Firefox (ab 114) oder Safari (ab 16.4) öffnen.
Funktionen: Freistellen mit allen Masken-Einstellungen, Korrekturpinsel, KI-Auswahl per Klick und
Rechteck, Lasso, Zauberstab, Objektentfernung, alle Hintergrundarten mit Schatten und Kontur,
Vergleichs-/Masken-/Überlagerungsansicht, Rückgängig, Zuschnitt, Größe ändern, Export (PNG, WebP,
JPEG), Zwischenablage, Stapelverarbeitung als ZIP und Voreinstellungen.

Größere Modelle lassen sich über **Modelle → ONNX-Modell laden** von der Festplatte nachladen,
z. B. `lama_fp32.onnx` (beste Objektentfernung) oder `isnet-anime.onnx`. BiRefNet und BRIA RMBG 2.0
brauchen über 4 GB Arbeitsspeicher und laufen wegen der WebAssembly-Grenze nur in der
Desktop-Version. Bilder werden zum Bearbeiten auf maximal 4096 px (einstellbar bis 8192 px)
verkleinert.

Neu bauen (lädt fehlende Teile einmalig herunter, benötigt `pip install onnx onnxruntime`):

```bash
python web/build.py            # vollständige Version
python web/build.py --lite     # kleinere Version ohne ISNet
node web/tests/imgproc.test.js # Tests der Bildverarbeitung
node web/tests/e2e.mjs web/dist/PixelKlar.html   # Browser-Test (Playwright)
```

## Installation & Start

Voraussetzung: **Python 3.10 oder neuer** ([python.org](https://www.python.org/downloads/);
unter Windows bei der Installation „Add Python to PATH“ anhaken).

**Windows:** Doppelklick auf `start.bat`
**Linux / macOS:** `./start.sh` im Terminal

Beim ersten Start wird eine eigene Python-Umgebung (`.venv`) angelegt und alles Nötige
installiert. Das dauert einige Minuten; danach startet das Programm direkt.

Manuell geht es so:

```bash
python -m venv .venv
# Windows: .venv\Scripts\activate    Linux/macOS: source .venv/bin/activate
pip install -r requirements.txt
python -m pixelklar            # Oberfläche
python -m pixelklar bild.jpg   # Oberfläche mit Bild öffnen
```

Unter Linux braucht Qt ggf. Systembibliotheken, z. B. auf Ubuntu/Debian:
`sudo apt install libegl1 libgl1 libxkbcommon0 libxcb-cursor0`.

## Kurzanleitung

**Hintergrund entfernen**
1. Bild öffnen (Strg+O), ins Fenster ziehen oder einfügen (Strg+V).
2. Rechts im Reiter **Freistellen** ein Modell wählen → **Hintergrund entfernen** (Strg+R).
   Empfehlung: *BiRefNet Allgemein Lite*; für schwache Rechner *U²-Net Mini*.
3. Kanten feinjustieren (Verfeinerung, Tonwerte, Kante verschieben, weiche Kante).
4. Fehler korrigieren: Pinsel **Behalten** (B) / **Entfernen** (E), die rechte Maustaste kehrt
   den Pinsel um. Oder KI-Auswahl (S) mit Ziel „Zum Vordergrund hinzufügen/abziehen“.
5. Reiter **Hintergrund**: Farbe, Verlauf, Unschärfe, eigenes Bild, Schatten, Kontur.
6. Reiter **Export**: Format, Zuschnitt, Größe → **Speichern unter …**

**Objekte entfernen**
1. Objekt markieren: KI-Auswahl (S), auf das Objekt klicken (oder Rechteck ziehen), Enter.
   Alternativ Objekt-Pinsel (O) oder Lasso (L).
2. **Markierte Bereiche entfernen** (Strg+E). Schatten des Objekts am besten mitmarkieren.

Tipp: Mit **Vergleich** (Taste 3) Original und Ergebnis nebeneinander prüfen, mit
**Überlagerung** (Taste 5) sieht man rot, was entfernt wird.

## Wichtige Tastenkürzel

| Taste | Funktion | Taste | Funktion |
|---|---|---|---|
| H | Hand (verschieben) | Strg+O / Strg+V | Öffnen / Einfügen |
| B / E | Pinsel Behalten / Entfernen | Strg+S | Schnell speichern |
| R | KI-Maske wiederherstellen | Strg+Umschalt+S | Speichern unter |
| O / Umschalt+O | Objekt markieren / radieren | Strg+R | Hintergrund entfernen |
| S | KI-Auswahl | Strg+E | Markierte Objekte entfernen |
| L / W | Lasso / Zauberstab | Strg+Z / Strg+Y | Rückgängig / Wiederholen |
| [ / ] | Pinsel kleiner / größer | Enter / Esc | Auswahl übernehmen / verwerfen |
| 1 – 5 | Ergebnis, Original, Vergleich, Maske, Überlagerung | Leertaste halten | Verschieben |
| Mausrad | Zoomen | Umschalt+Mausrad | Pinselgröße |

Alle Kürzel: Menü **Hilfe → Tastenkürzel**.

## Modelle

| Modell | Zweck | Größe | Hinweis |
|---|---|---|---|
| BiRefNet Allgemein Lite | Freistellen | 214 MB | empfohlener Standard |
| BiRefNet Allgemein / Porträt / HRSOD / DIS / Massive | Freistellen | je 928 MB | beste Kanten, langsam |
| BRIA RMBG 2.0 | Freistellen | 977 MB | **nur nicht-kommerziell** (CC BY-NC 4.0) |
| ISNet Allgemein / Anime | Freistellen | je ~170 MB | schneller, Anime für Illustrationen |
| U²-Net / Personen / Silueta / Mini | Freistellen | 4–168 MB | schnell |
| Segment Anything ViT-B / ViT-L | Auswahl per Klick | 112 / 326 MB | |
| LaMa | Objektentfernung | 198 MB | beste Qualität |
| MI-GAN | Objektentfernung | 27 MB | schnell |

Verwaltung unter **Extras → Modellverwaltung** (herunterladen, löschen, Ordner öffnen).
Downloads werden per Prüfsumme kontrolliert und können nach einem Abbruch fortgesetzt werden.

## Kommandozeile (ohne Oberfläche)

```bash
python -m pixelklar --cli fotos/ -o ausgabe/                       # ganzer Ordner
python -m pixelklar --cli bild.jpg -o out --modell isnet-general-use --hintergrund "#ffffff" --format JPEG
python -m pixelklar --cli bilder/ -o out --zuschneiden --seitenverhaeltnis 1:1 --rand 8
python -m pixelklar --cli bilder/ -o out --preset meine_einstellungen.json
python -m pixelklar --cli --modelle                                 # Modelle auflisten
python -m pixelklar --cli --laden birefnet-general-lite             # Modell vorab laden
```

Eine Voreinstellung erzeugst du in der Oberfläche über **Datei → Voreinstellung speichern**.

## GPU-Beschleunigung

Standardmäßig rechnet PixelKlar auf der CPU. Für deutlich mehr Tempo:

- **NVIDIA:** `pip uninstall onnxruntime && pip install onnxruntime-gpu` (CUDA/cuDNN nötig)
- **Windows, beliebige GPU:** `pip uninstall onnxruntime && pip install onnxruntime-directml`
- **macOS:** CoreML ist im normalen `onnxruntime` enthalten

Danach unter **Extras → Einstellungen → Rechengerät** auswählen (oder „Automatisch“ lassen).

## Speicherorte

- Modelle: Windows `%APPDATA%\PixelKlar\models`, macOS `~/Library/Application Support/PixelKlar/models`,
  Linux `~/.local/share/pixelklar/models` – änderbar in den Einstellungen oder über die
  Umgebungsvariable `PIXELKLAR_MODELS`.
- Einstellungen werden automatisch gespeichert (Qt-Einstellungen von „PixelKlar“).

## Fehlerbehebung

- **Download schlägt fehl:** Internetverbindung/Proxy prüfen und erneut versuchen – der Download
  wird fortgesetzt. Alternativ die Datei manuell in den Modellordner legen (Dateinamen siehe
  Modellverwaltung).
- **Speichermangel bei großen Modellen:** BiRefNet Lite, ISNet oder U²-Net verwenden.
- **Vorschau langsam bei sehr großen Fotos:** Kantenverfeinerung und Farbsaum-Entfernung kosten
  am meisten; für die Vorschau ggf. abschalten und erst vor dem Export aktivieren.
- **Linux: „Could not load the Qt platform plugin“:** siehe Systembibliotheken oben.

## Entwicklung & Tests

```bash
pip install -r requirements.txt pytest
python -m pytest            # Modelltests werden übersprungen, wenn Modelle fehlen
```

Aufbau: `pixelklar/core` enthält die gesamte Bildverarbeitung ohne GUI (Freistellen,
Maskenverfeinerung, Komposition, Inpainting, SAM, Auswahlwerkzeuge, Verlauf), `pixelklar/ui`
die Qt-Oberfläche, `pixelklar/cli.py` die Kommandozeile.

## Lizenzen

Programmcode: MIT. Modelle: BiRefNet (MIT), ISNet/DIS (Apache-2.0), U²-Net (Apache-2.0),
BRIA RMBG 2.0 (CC BY-NC 4.0, nur nicht-kommerziell), Segment Anything (Apache-2.0),
LaMa (Apache-2.0), MI-GAN (MIT). Die ONNX-Dateien stammen aus den Releases des
[rembg](https://github.com/danielgatis/rembg)-Projekts bzw. von Hugging Face.
