# Villager-TTS

Eine Text-to-Speech-Engine, die **den Text wirklich spricht – mit der Stimme eines Minecraft-Villagers**: tief,
heiser, mit fallenden Tonhöhen-Gleitern, dazu die typischen Geräusche (idle, ja, nein, aua, Handel, Tod).

Zwei Modi:

* **`speech` (Standard, wenn Piper da ist):** Englisch spricht eine **eigene Villager-Stimme**: Piper, auf ~1600 echten
  Villager-Sprachzeilen des Villager-News-Add-ons nachtrainiert (`villagertts/data/voice_villager_en.*`). Deutsch:
  Piper (Thorsten) plus Umwandlung, deren Klangfarbe, Tonlage und Tempo auf denselben Zeilen trainiert sind.
  Stimmen `--voice villager | tief | hoch`; bei „?“ geht das Satzende nach oben, bei „!“ etwas.
  Details und Zahlen: [docs/villager_news.md](docs/villager_news.md).
* **`mumble`:** Das Gemurmel ohne Wörter (Silbenmuster aus dem Text), komplett ohne neuronale Modelle; so läuft auch
  die Browser-Version.

* **Reine Synthese, keine Samples.** Glottis-Pulse → Formantfilter → Rauschboden, alles in Python
  (`numpy` + `scipy`). Es wird nichts abgespielt, was aus dem Spiel stammt.
* **An den Original-Sounds vermessen.** Grundton, Formanten, Rauigkeit, Dauer und Langzeitspektrum der
  17 Villager-Sounds und der Zombie-Villager-Sounds wurden gemessen und die Stimme darauf
  optimiert (Details: [docs/akustik.md](docs/akustik.md)).
* **Deutsch und Englisch.** Silben, Vokalfarbe, Betonung, Zahlen und Satzzeichen werden aus dem Text
  abgeleitet – derselbe Text klingt immer gleich, anderer Text anders.
* **Ehrlich zur Grenze:** Beim Bauen konnte ich nicht hören; Qualität und Verständlichkeit sind gemessen (Spektrum, Tonhöhe, Spracherkennung), nicht gehört.

> **Wichtig:** Beim Bauen konnte ich die Ergebnisse nicht anhören – die Qualität wurde mit Messungen
> (Spektrum, Tonhöhenverlauf, Rauigkeit, Dauer) gegen die Originale abgesichert, nicht mit dem Ohr.
> Falls dir etwas zu tief/hoch/schnell/rauschig vorkommt: [Stimme feinjustieren](#stimme-feinjustieren)
> oder mit `tools/fit_voice.py` an *deine eigenen* Referenz-Sounds anpassen.

## Schnellstart

```bash
cd villager-tts
pip install -e '.[speech]'  # Sprechen braucht piper-tts + pyworld; ohne: pip install -e .  (dann nur Gemurmel)
                            # Sprachmodelle (je ~60 MB) werden beim ersten Start nach ~/.cache/villager-tts geladen

python -m villagertts "Hallo Reisender! Ich habe frische Smaragde für dich." -o hallo.wav
python -m villagertts "Hello there, traveler!" --play          # abspielen, wenn ein Player da ist
python -m villagertts --event no -o nein.wav                    # nur ein Geräusch
python -m villagertts "Hallo" --mode mumble -o murmel.wav        # Gemurmel statt Sprache
python -m villagertts "Hast du Brot?" -o brot.ogg               # .ogg/.mp3/.flac über ffmpeg
```

**Im Browser:** [`web/dist/villager-sprache.html`](web/dist/villager-sprache.html) öffnen (Doppelklick genügt, braucht
Internet). Die Seite spricht mit derselben Villager-Stimme (Piper läuft im Browser, die Umwandlung als JavaScript-Port).
Dort lassen sich Wörter per Klick **betonen**, **laut** oder **leise** machen, dazu Tonlage, „Hmm“, Melodie, Tempo und
Lautstärke regeln und das Ergebnis als WAV speichern. Neu bauen: `node web/speech/build.mjs`.

**Offline (auch iPad):** [`web/dist/villager-sprache-offline.html`](web/dist/villager-sprache-offline.html) (~45 MB) enthält
alles – onnxruntime, Phonemizer (eSpeak, nur de/en) und beide Stimmen (8-Bit-gepackt, `tools/pack_model.py`; gleiche
Verständlichkeit wie das Original). Kein Netz nötig. Neu bauen:
`python tools/prepare_offline_assets.py ORDNER && node web/speech/build.mjs --offline ORDNER`.

**Minecraft – mit Villagern sprechen:** [`minecraft/villager_talk/`](minecraft/villager_talk) – Add-on (Sprechblasen,
Villager drehen sich zu dir, Villager-Stimme) + Brücke für den PC (Mikrofon → Whisper → Claude Haiku 5.5 → Villager-TTS,
Verbindung per `/connect`). Anleitung: `minecraft/villager_talk/bridge/LIESMICH.txt`. Der API-Key kommt nie ins Repo:
`python minecraft/villager_talk/bridge/build_bridge.py --key-file KEY --out DIR` baut das persönliche Paket.

Fertige Hörproben liegen in [`examples/`](examples) (`python examples/make_demos.py` erzeugt sie neu).

### Python

```python
from villagertts import VillagerTTS

tts = VillagerTTS(voice="villager", seed=0)           # lang="auto" erkennt de/en
speech = tts.synthesize("Hallo Reisender! Hast du Brot?")
speech.save("hallo.wav")                              # speech.samples = float32-Array, speech.sr = 44100
speech.play()

tts.event("yes", variant=1).save("ja.wav")            # ambient, yes, no, hurt, death, trade, celebrate
```

### Markup im Text

| Markup | Wirkung |
|---|---|
| `[yes] [no] [hurt] [death] [ambient] [trade] [celebrate]` | Villager-Geräusch (`[no 2]` wählt Variante 2; auch `[ja] [nein] [aua]`) |
| `[pause 300ms]` / `[pause 1.5]` | Pause (Millisekunden oder Sekunden) |
| `[pitch +3]` | Tonhöhe ab hier um 3 Halbtöne verschieben |
| `[speed 1.4]` | Tempo ab hier |
| `[volume 0.6]` | Lautstärke ab hier |
| `[reset]` | Pitch/Tempo/Lautstärke zurücksetzen |
| `GROSSBUCHSTABEN` | Schreien: höher, lauter, rauer |

Satzzeichen steuern die Melodie: `.` sinkt in Knarzen, `?` steigt (wie das „Handeln"-Geräusch des
Originals), `!` ist lauter und beginnt höher, `,` bleibt in der Schwebe, `...` zieht sich und stirbt ab.
Zahlen werden ausgesprochen (`3` → „drei"), `&`, `%` und Emojis werden behandelt.

## Stimmen

| Name | Beschreibung |
|---|---|
| `villager` | Standard, kalibriert auf die Original-Sounds (Ruheton ≈ 102 Hz) |
| `tief`, `hoch` | Sprache: 5 Halbtöne tiefer/höher, Klangfarbe mit (größerer/kleinerer Villager); Gemurmel: 80 Hz / 125 Hz |
| `baby` | Wie im Spiel: Villager-Sounds 1,5× schneller und höher (Tonhöhe, Formanten, Tempo) |
| `zombie` | Zombie-Villager: ≈ 80 Hz, sehr rauschig, knurrig, langsam (an die Zombie-Sounds angepasst) |
| `zombie-baby` | Baby-Zombie |
| `trader` | etwas höher, lebhaftere Melodie, Chorus |
| `elder`, `nitwit` | tiefer & knarziger / eintönig & grunzig |

`python -m villagertts --list-voices` zeigt alle. Eigene Stimmen: `--voice meine_stimme.json`.

## Stimme feinjustieren

Alle Stimmen sind ein `Voice`-Objekt mit akustischen Größen (siehe [`villagertts/voice.py`](villagertts/voice.py)).
Auf der Kommandozeile überschreibt `--set FELD=WERT` einzelne Felder:

```bash
python -m villagertts "Hallo" --set base_f0=120 --set floor=0.15 --set open_quotient=0.8 -o test.wav
```

| Wenn es… | dann |
|---|---|
| zu tief / zu hoch klingt | `base_f0` (Hz) oder `--pitch` (Halbtöne) |
| zu rauschig/körnig ist | `floor` und `breathiness` kleiner |
| zu „sauber" wirkt | `floor`, `jitter`, `shimmer`, `creak` größer |
| zu dumpf / zu hell ist | `brightness`, `bw2`/`bw3` und `shape` (F1–F4) |
| zu viel Konsonanten hat | `articulation` kleiner (0 = reines Brummen) |
| zu eintönig / zu wild ist | `melody` |
| zu schnell/langsam ist | `--speed` |

## Eigene Referenz-Sounds verwenden

Wenn du die Sounds deiner Spielversion hast (z. B. aus dem Resource Pack, `.ogg` → `.wav` per
`ffmpeg -i idle1.ogg idle1.wav`), kann sich die Stimme darauf kalibrieren:

```bash
python tools/fit_voice.py idle1.wav idle2.wav no1.wav yes2.wav ... -o meine_stimme.json
python -m villagertts "Hallo" --voice meine_stimme.json -o test.wav
```

Weitere Werkzeuge (brauchen `matplotlib`, teils `praat-parselmouth`):

| Werkzeug | Zweck |
|---|---|
| `tools/spectrogram.py a.wav b.wav -o bild.png` | Spektrogramm + Tonhöhenverlauf |
| `tools/compare.py "ambient:0=idle1.wav" -o v.png` | Original und Synthese übereinander |
| `tools/ltas_plot.py ref*.wav -o ltas.png` | Langzeitspektrum Original vs. Synthese |
| `tools/measure.py ORDNER` | Tabelle Original vs. Synthese (Tonhöhe, Formanten, HNR, Spektrum) |
| `tools/fit_events.py ORDNER` | Geräusche per Log-Mel-Abgleich an die Originale anpassen |
| `tools/dump_golden.py` | Referenzdaten für Ports (Browser-Version) |

## Lip-Sync / Timing

```bash
python -m villagertts "Hallo Reisender" --timeline -o x.wav      # JSON: Silbe, Start, Ende
```

`Speech.timeline` liefert dasselbe in Python: `[(label, start_s, end_s), …]` – für Mundanimation in Spielen.

## Für Add-ons / Resource Packs

`-o datei.ogg` schreibt Ogg-Vorbis (benötigt `ffmpeg`), mit `--sr 44100` wie die Spiel-Sounds. Mono, 16 bit.
Für Geräusche in `sounds.json`: `--event yes --variant 0 … -o yes1.ogg`.

## Wie es funktioniert

```
Text → [Markup/Zahlen/Sprache] → Silben (Regeln de/en) → Prosodie (Melodie, Tempo, Betonung)
     → Silben-Gesten (Onset · Kern · Coda) → Steuerkurven (Pitch, Stimme, Hauch, Formanten, …)
     → Quelle-Filter-Synthese → Nachbearbeitung → WAV/OGG
```

Mehr dazu, die gemessenen Werte und das Kalibrierverfahren: **[docs/akustik.md](docs/akustik.md)**.

## Tests

```bash
pip install pytest
python -m pytest -q            # ~80 Tests, ca. 1 Minute
```

Die Tests prüfen u. a.: Determinismus, Satzmelodie (Frage steigt, Aussage fällt), Tonhöhe der Stimmen,
Klickfreiheit, Zahlen/Markup, Zeitachse, Grenzfälle (leer, Unicode, Extremtempo, lange Texte) und
das spektrale Profil gegen die gemessenen Original-Werte.

## Grenzen

* Im Modus `mumble` gibt es kein verständliches Sprechen, nur Rhythmus, Melodie und Gemurmel.
* Im Modus `speech` ist die Sprache etwas weniger verständlich als normales TTS (Villager-Stimme!); `speech` braucht
  Piper und beim ersten Mal Internet für das Modell. Die Browser-Version kann nur `mumble`.
* Deutsch/Englisch haben Silbenregeln; andere Sprachen laufen über die englischen Regeln (klingt trotzdem „villagerig").
* „Genau wie das Original" heißt hier: spektral, in Tonhöhe, Rauigkeit und Dauer an den Originalen
  gemessen. Ob es *klingt* wie das Original, entscheidet dein Ohr – dafür gibt es die Regler und `fit_voice`.

## Lizenz

MIT (siehe `LICENSE` im Repository). Minecraft ist eine Marke von Mojang/Microsoft; dieses Projekt ist
nicht von Mojang oder Microsoft. Es enthält und verwendet keine Spiel-Audiodateien.
