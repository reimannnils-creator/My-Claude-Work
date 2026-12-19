# SprachKI – deutsche Sprach-KI (TTS) für schwache Rechner

Text → Sprache mit **8 Emotionen**, **8 Stimmen** und **Stimm-Klonen**. Die fertige Laufzeit braucht kein PyTorch,
nur `numpy` + `onnxruntime` + espeak-ng (über `espeakng-loader`).

**Stand:** Der gesamte Code ist fertig und Ende-zu-Ende getestet (Daten → Training → Export → Sprechen → Klonen).
**Das Modell ist noch nicht trainiert** – das Training wurde nach 300 Schritten abgebrochen, weil es auf der
Cloud-CPU ca. 6 Stunden gedauert hätte. Es soll auf dem eigenen PC laufen (siehe unten).

## Aufbau
| Datei | Zweck |
|---|---|
| `sprachki/text.py` | Text-Normalisierung (Abkürzungen, Datum, Uhrzeit), Lautschrift per espeak-ng 1.52, Satzteilung |
| `sprachki/audio.py` | Mel-Spektrogramm und inverse STFT in reinem NumPy, Audio laden/resampeln |
| `sprachki/model.py` | Akustikmodell, 15 Mio. Parameter: Text-Encoder, Dauer-Vorhersage, Flow-Matching-Decoder, Sprecher-Encoder |
| `sprachki/vocos.py` | Vocoder (Mel → Ton), vortrainierte Gewichte `charactr/vocos-mel-24khz` (MIT) |
| `sprachki/prep.py` | Datenaufbereitung |
| `sprachki/train.py` | Training (CPU oder GPU, jederzeit fortsetzbar) |
| `sprachki/export.py` | Export als ONNX-Paket inkl. der 8 Stimmen |
| `sprachki/runtime.py`, `__main__.py` | Laufzeit und Kommandozeile |
| `sprachki/klon_training.py` | genaueres Klonen mit Aufnahmen + Text |
| `werkzeuge/daten_laden.py` | lädt Daten und Vocoder (ca. 20 GB) |
| `werkzeuge/bewertung.py` | misst Verständlichkeit (Wortfehlerrate per Whisper), Stimm-Ähnlichkeit, Tempo |

## Auf dem eigenen PC trainieren
```bash
pip install torch numpy onnxruntime onnx phonemizer espeakng-loader soundfile scipy pyarrow
python werkzeuge/daten_laden.py --ziel arbeit
python -m sprachki.prep --raw arbeit/raw --hui arbeit/hui/others_Clean.zip --out arbeit/data
python -m sprachki.train --data arbeit/data --out arbeit/ckpt --steps 26000 --hours 24
python -m sprachki.export --ckpt arbeit/ckpt/last.pt --vocos arbeit/vocos/pytorch_model.bin --data arbeit/data --voices sprachki/stimmen.json --out modell
pip install faster-whisper && python werkzeuge/bewertung.py --modell modell --aus bewertung
```
Mit NVIDIA-Grafikkarte nimmt `train.py` sie automatisch (`Gerät: cuda`), dann sind mehr Schritte sinnvoll
(`--steps 100000`). Abbrechen ist jederzeit möglich; derselbe Befehl setzt bei `last.pt` fort.

## Benutzen
```bash
python -m sprachki "Hallo, schön dich zu sehen!" --stimme Clara --emotion amuesiert -o hallo.wav
python -m sprachki --liste
python -m sprachki "Das bin jetzt ich." --klonen meine_aufnahme.wav --name Nils -o ich.wav
```
Stimmen: Thorsten, Jonas, Konrad, Bruno, Clara, Marie, Helena, Greta.
Emotionen: neutral, amuesiert, wuetend, angewidert, betrunken, schlaefrig, ueberrascht, fluestern (`--staerke 0..1.5`).
Für sehr schwache Geräte `--schritte 3`.

## Ehrliche Grenzen
- „Nicht vom Menschen zu unterscheiden“ ist mit 31 Stunden Daten und einem 15-Mio.-Modell nicht zu erwarten.
  Realistisch ist klare, rauscharme, natürliche Sprache; wie gut, zeigt erst die Messung nach dem Training.
- Emotionen gibt es in den Daten nur von einem Sprecher (Thorsten). Auf den anderen Stimmen sind sie schwächer.
- Klonen aus einer kurzen Aufnahme trifft bei 79 Trainingssprechern die Stimmfarbe nur ungefähr.
  `klon_training.py` (Aufnahmen mit Text) ist genauer. Nur Stimmen klonen, deren Sprecher einverstanden sind.
- Die Zuordnung männlich/weiblich der 8 Stimmen beruht auf einer groben Tonhöhen-Schätzung und ist noch nicht per Ohr geprüft.

## Daten und Lizenzen
- Thorsten-Voice (`Thorsten-Voice/TV-44kHz-Full`, CC0): neutral + 7 Emotionen.
- HUI-Audio-Corpus-German „others/clean“ (`iqrabatool/hui-audio-corpus-german-other-dataset`), LibriVox-Sprecher.
  Stimmen-Zuordnung in `sprachki/stimmen.json`.
- Vocoder: Vocos (MIT).
