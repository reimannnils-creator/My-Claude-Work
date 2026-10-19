# STT-Inferenz: Offline-Erkennung, Streaming, VAD

Module: `stimme/stt/recognizer.py` (Offline), `stimme/stt/streaming.py` (Live-Mikrofon), `stimme/stt/vad.py`
(Sprachaktivität/Endpointing), Tests: `tests/test_stt_inference.py`. Es wird kein vortrainiertes Modell geladen;
ohne selbst trainierte Gewichte starten die Module, `Recognizer.load` meldet dann klar `ModelNotFoundError`.

```
Audio (beliebige Rate, mono/stereo, float/int16)
  -> Mono, NaN->0, Resampling auf 16 kHz (scipy resample_poly)
  -> Segmenter (EnergyVAD + Endpointing): Segmente <= 16 s, an Pausen bzw. Energieminima getrennt, ohne Überlappung
  -> je Segment: DC entfernen, aktiven Pegel auf -25 dBFS normieren, stt_fbank, uint8-Quantisierungs-Roundtrip,
     (x - feat_mean) / feat_std, Conformer-CTC, log_softmax
  -> Beam-Search + n-Gram-LM (falls lm.bin vorhanden), sonst greedy
  -> Text, Wörter (Start/Ende/Konfidenz), Dauer, RTF
```

## Schnellstart

```python
from stimme.stt.recognizer import Recognizer, ModelNotFoundError

try:
    rec = Recognizer.load()                 # models/stt/{model.pt, bpe.json, [lm.bin]}
except ModelNotFoundError as e:
    print(e)                                # deutsche Meldung mit Hinweis auf das Training

r = rec.transcribe(wav, sr)                 # wav: np.ndarray (float32 [-1,1] oder int16), beliebige sr
print(r.text, r.duration_s, r.rtf)
for w in r.words:                           # NamedTuple: (text, start, end, confidence)
    print(w.text, w.start, w.end, w.confidence)

r = rec.transcribe_file("aufnahme.ogg")     # WAV/FLAC/OGG/Opus/MP3 (stimme.audio.io.load_audio)

s = rec.stream()                            # Live
for chunk in mikrofon():                    # bytes (int16 LE) oder np-Array, beliebig große Stücke
    for e in s.feed(chunk, 16000):          # Liste von Partial (meist leer)
        print("FINAL" if e.is_final else "partial", e.text)
for e in s.flush(): print("FINAL", e.text)  # letztes offenes Segment
result = s.finalize()                       # TranscribeResult der ganzen Sitzung
```

CLI-Demo/Benchmark (speist eine Datei wie ein Mikrofon ein und gibt Latenzen aus):
`python -m stimme.stt.streaming datei.wav [--model-dir DIR] [--chunk-ms 100] [--no-lm] [--threads N] [-q]`

## API

### `Recognizer`

| Aufruf | Bedeutung |
|---|---|
| `Recognizer.load(model_dir=None, use_lm=True, *, device="cpu", threads=None, bf16=None, beam_size=None, lm_weight=None, word_bonus=None, lm_path=None, **kw)` | Lädt Modell, Tokenizer, optional LM. `model_dir` darf ein Export-Verzeichnis (`MODELS/stt`), ein Trainingslauf-Verzeichnis oder eine `.pt`-Datei sein. |
| `transcribe(wav, sr=16000, *, vad=True, use_lm=None, beam_size=None, lm_weight=None, word_bonus=None) -> TranscribeResult` | Beliebig langes Audio. `vad=False`: feste Stücke <= `max_segment_s` (Grenzen an Energieminima). |
| `transcribe_file(path, **kw)` | Wie `transcribe`, liest die Datei. |
| `transcribe_segment(wav16, offset_s=0.0, *, final=True, words=True, ...) -> SegmentResult` | Ein 16-kHz-Segment (Kern von Offline *und* Streaming). `final=False`: greedy, ohne Wörter. |
| `segment(wav16, vad=True) -> [(start, ende)]` | Segmentgrenzen in Samples; identisch zur Streaming-Segmentierung. |
| `stream(**kw) -> StreamingSession` | Neue Sitzung; viele Sitzungen teilen sich ein Modell. |
| `log_probs(wav16) -> np.ndarray[T', V]` | Log-Posteriors eines bereits normierten Segments (80-ms-Frames). |
| `prepare_segment(wav16)` | DC/Pegel/Mindestlänge; `None` bei (praktisch) Stille. |
| `info()`, `warmup()`, `has_lm`, `stride_s` (=0,08), `decode_params` | Diagnose. |

`TranscribeResult`: `text`, `words: list[Word]`, `duration_s`, `rtf` (Rechenzeit / Audiodauer), `segments: list[SegmentResult]`
(`start_s`, `end_s`, `text`, `words`), `compute_s`, `to_dict()` (JSON, `verbose_json`).
`Word` ist ein `NamedTuple(text, start, end, confidence)`: Zeiten in Sekunden absolut im Audio, Konfidenz 0..1.

**Dateien in `model_dir`:** Checkpoint `model.pt` (sonst `ckpt_best.pt`, `ckpt_last.pt`), Tokenizer `bpe.json` (sonst `meta["bpe_file"]`,
`meta["bpe_src"]`, `$STIMME_DATA/stt/bpe.json`), optional `lm.bin`, optional `decode.json`.
Fehlende Gewichte: `ModelNotFoundError` (Unterklasse von `FileNotFoundError`, Meldung nennt die gesuchten Pfade und das Training/Export);
fehlender Tokenizer: ebenfalls `ModelNotFoundError`; beschädigter Checkpoint, Vokabular-Mismatch: `ModelLoadError`.
Fehlendes `lm.bin`: Warnung, es wird greedy dekodiert.

**Dekodierparameter** (`beam_size`, `lm_weight`, `word_bonus`, `token_prune`), Vorrang: Aufruf-Argument > `decode.json` im Modellverzeichnis
> `meta["decode"]` im Checkpoint > Standard 24 / 0,5 / 1,0 / -10. Weitere optionale Schlüssel in `meta["inference"]`: `target_dbfs`,
`bf16`, `max_segment_s`.

### `StreamingSession` (`Recognizer.stream()`)

* `feed(chunk, sr=16000, *, dtype=None) -> Events`: `bytes` = int16 little-endian (mit `dtype="float32"` float32), numpy-Arrays
  (int16 werden skaliert, float erwartet [-1, 1]). Beliebige Chunk-Größen, auch mitten im Sample. Die Abtastrate darf sich in einer Sitzung nicht ändern.
  Rückgabe: Liste von `Partial(text, is_final, start_s, end_s, words, segment)`; `Events` verhält sich zusätzlich wie *ein* Partial
  (`.text`, `.is_final`, `.start`, `.end`: das wichtigste Ereignis), damit Aufrufer, die ein Ereignis pro `feed` erwarten, unverändert laufen.
* Zwischenergebnisse (`is_final=False`): greedy, etwa alle 0,5 s Audio, solange ein Segment offen ist; unveränderter Text wird unterdrückt.
  Der Abstand wächst adaptiv auf >= 2x der letzten Rechenzeit (höchstens ~50 % der Echtzeit für Zwischenergebnisse).
* Finals (`is_final=True`): pro abgeschlossenem Segment (Stille >= 0,7 s oder harte Grenze bei 16 s), Beam-Search + LM, mit Wörtern.
* `flush() -> Events`: schließt das offene Segment, beendet die Eingabe. `finalize() -> TranscribeResult`: Gesamtergebnis der Sitzung
  (alle Segmente, absolute Zeitstempel; ruft bei Bedarf `flush()`); `last_events` hält die Ereignisse des Abschluss-`flush`. Idempotent.
  Danach wirft `feed` einen `RuntimeError`, bis `reset()` aufgerufen wird.
* `reset()` verwirft Zustand/Puffer (Zeit beginnt wieder bei 0). `in_speech`, `audio_seconds`, `stats` (Rechenzeiten) zur Diagnose.
* Optionen: `endpoint_silence_s`, `max_segment_s`, `partial_interval_s`, `partial_min_s`, `emit_unchanged`, `adaptive`,
  `partial_max_s` (Zwischenergebnisse nur über die letzten N s des Segments: billiger, aber nur Textende), `use_lm`.
* Die Rechnung läuft **synchron** im Aufruf (ein `feed`, das ein Zwischenergebnis auslöst, blockiert 0,05-0,4 s): Server rufen es im Executor auf.
  Eine Sitzung ist intern gesperrt, aber nicht für paralleles Füttern gedacht.

**Konsistenz:** Offline und Streaming benutzen denselben `Segmenter` und dieselbe `transcribe_segment`. Gleiches Audio ergibt unabhängig von
Chunk-Größen identische Segmentgrenzen (Samples) und denselben Final-Text (getestet mit zufälligen Chunks bei 16 und 44,1 kHz).

### `vad.py`

* `EnergyVAD`: 25-ms-Hann-Fenster, 10-ms-Schritt, Energie im Sprachband 100-4000 Hz (dBFS). Rauschboden = 10. Perzentil der letzten 4 s
  (adaptiv, ohne Lookahead; Anlaufphase 0,2 s mit gedeckelter Schätzung -40 dB für Audio, das sofort mit Sprache beginnt).
  Hysterese: an bei Boden + 8 dB, aus bei Boden + 4 dB; zusätzlich absolut >= -55 dB (digitale Stille/Dither gilt nie als Sprache).
* `Segmenter`: Segment öffnet nach >= 120 ms Sprache (innerhalb 250 ms), endet nach 0,7 s Stille, Vorlauf 0,15 s / Nachlauf 0,2 s (nie in
  das Nachbarsegment hinein), harte Grenze bei 16 s mit Schnitt am (geglätteten) Energieminimum der letzten 4 s, Sprache läuft nahtlos weiter.
  `push()` ist chunk-unabhängig (getestet), verarbeitet Eingaben intern in 60-s-Blöcken (Speicher bei Stundenaufnahmen).
* `detect_speech(wav, sr, min_silence_s=0.3, pad_s=0.1) -> [(start_s, end_s)]` für Offline-Splitting.
* Konfiguration: `VADConfig`, `SegmenterConfig` (über `Recognizer(vad_config=...)` bzw. Konstruktorargumente).

## Hinweise für den Server (`/v1/realtime/stt`, `/v1/audio/transcriptions`)

* `Recognizer.load()` im Start-/Lazy-Pfad aufrufen und `ModelNotFoundError` abfangen (Meldung ist direkt anzeigbar).
* `session.feed(...)` im Executor/Threadpool aufrufen (synchrone Rechnung, bis ~1 s bei einem Final mit LM).
* Pro `feed` kommt eine `Events`-Liste: entweder über alle Elemente iterieren (vollständig) oder sie wie *ein* Partial lesen (`.text`,
  `.is_final`, `.start`, `.end`; liefert nur das wichtigste Ereignis, bei mehreren Ereignissen im selben `feed` gehen die übrigen verloren).
* **Sitzungsende:** `finalize()` liefert den Text der *ganzen* Sitzung, nicht nur des letzten Segments. Wer die Finals schon während der
  Sitzung gesendet hat, nimmt für das Ende `events = session.flush()` (nur die Finals des zuletzt offenen Segments) statt `finalize().text`,
  sonst wird der Gesamttext doppelt gesendet.
* `Word` hat `.text`/`.word`, `.start`, `.end`, `.confidence` und ist zugleich ein 4-Tupel; `TranscribeResult.to_dict()` ist JSON-fähig.

## Verhalten im Detail

* **Pegel:** je Segment wird der *aktive* Pegel (RMS der Rahmen innerhalb 25 dB unter dem 95-%-Perzentil) auf -25 dBFS gebracht
  (Median der MLS-Dev-Äußerungen: -25,2 dBFS, Streuung p10/p90 = -29,6/-21,4). Verstärkung -20..+30 dB, Spitze <= 0,98. Segmente mit
  aktivem Pegel < -58 dBFS werden nicht dekodiert (Ergebnis leer, keine Rechenzeit).
* **Merkmale wie im Training:** `stt_fbank` -> uint8-Quantisierungs-Roundtrip (`q_min`, `q_step` aus der Checkpoint-Meta) -> `(x - mean) / std`
  (`std` mindestens 1e-3, wie `stimme/stt/data.py`).
* **Segmentlänge 16 s** (Vorgabe war ~18 s): die Trainingsäußerungen sind 1-17 s lang (docs/DATEN_STT.md); länger würde das Modell
  außerhalb seiner Trainingslängen betreiben. Segmente < 0,5 s werden mit Stille aufgefüllt.
* **Wortzeitstempel:** `DecodeResult.frames` (erster Emissions-Frame je Token) x 80 ms; Wortbeginn = Frame des ersten Tokens (Wortmarker),
  Wortende = Frame des letzten Tokens + 1, höchstens bis zum nächsten Wortanfang. Wörter werden über `tokenizer.word_start` den Tokens zugeordnet;
  passt die Wortzahl nicht (z. B. Decoder normalisiert Text), wird proportional zur Zeichenzahl verteilt (Konfidenz dann 0).
* **Konfidenz:** je Token das Maximum der akustischen Posteriors an seinen Emissions-Frames, je Wort das geometrische Mittel. Nicht
  LM-korrigiert und nicht kalibriert: nur zum relativen Vergleich.
* **bf16:** `bf16=None` schaltet Autocast automatisch ein, wenn die CPU AMX/AVX512-bf16 hat (wie die Trainings-Evaluation).
* **Resampling:** `scipy.signal.resample_poly` mit Standard-Kaiser-Filter; inkrementell bit-genau gleich (`IncrementalResampler`,
  Abweichung < 2e-6, getestet für 8/11,025/22,05/32/44,1/48 kHz); Signale > 10 min werden blockweise resampelt.
  *Nicht* `stimme.audio.io.resample` (siehe Grenzen).

## Thread-Sicherheit und Locking

* Das Modell wird einmal geladen und von allen Aufrufern/Sitzungen geteilt.
* `Recognizer._model_lock` serialisiert den Modell-Forward (immer genau ein Forward; Torch nutzt dabei alle konfigurierten Threads).
  `_beam_lock` serialisiert Beam-Search-Decoder (Python, GIL-gebunden; Decoder-Objekte müssen nicht thread-sicher sein). Merkmale, Pegel,
  Resampling, VAD und Greedy laufen parallel in den Aufrufer-Threads. Getestet: 5 Threads offline, 4 parallele Streaming-Sitzungen,
  `max_active == 1`, Ergebnisse identisch zum Einzelaufruf.
* `torch.set_num_threads` ist prozessweit; `Recognizer.load(threads=N)` setzt es. Mit N parallelen Sitzungen konkurrieren alle um das eine
  Forward-Fenster: Latenz der Zwischenergebnisse ~ N x Einzelkosten.

## Latenz und Rechenzeit (gemessen)

Bedingungen: Maschine mit 4 Kernen, **von anderen Agenten stark ausgelastet (Load Average 10-15)**; Wandzeiten sind deshalb 2-3x zu pessimistisch,
CPU-Zeiten (`time.process_time`) sind verlässlicher. Modell: Conformer-CTC d=256, 12 Lagen, 19 M Parameter, 1 Thread, Zufalls- bzw.
7-Schritt-Gewichte (Rechenkosten sind gewichtsunabhängig; ein trainiertes Modell erzeugt mehr Text, was Greedy/Beam kaum ändert).

| Messgröße | Wert |
|---|---|
| Forward, CPU-Zeit, 1 Thread, fp32: 2 s / 5 s / 10 s / 18 s Audio | 45 / 49 / 82 / 141 ms |
| dieselben, Wandzeit unter Last | 121 / 80 / 176 / 297 ms |
| Merkmale (`stt_fbank`) 18 s | 9 ms |
| VAD + Segmenter | RTF 0,0023-0,005 (164 s Audio in 0,38 s) |
| Streaming-Sitzung 88,7 s Audio (6 MLS-Dev-Äußerungen, 100-ms-Chunks), gesamt | CPU-Zeit-RTF 0,106 (Wand-RTF 0,27 unter Last) |
| 152 Zwischenergebnisse (Ø Puffer ~8 s) | Ø 138 ms / max 403 ms Wandzeit (Kosten wachsen linear mit der Segmentlänge) |
| 10 Finals | Ø 209 ms / max 407 ms Wandzeit |
| 20-ms-Chunks statt 100 ms | CPU-Zeit-RTF 0,112, `feed` ohne Auslöser Ø 0,1 ms |

Einordnung: Zwischenergebnisse kommen alle ~0,55 s Audio (152 in 88,7 s); ihre Rechenzeit liegt bei ~10-15 % des Intervalls (CPU-Zeit) und
bleibt damit deutlich unter der Chunk-/Intervalldauer; unter Last (Wandzeit) stieg das einzelne `feed` mit Zwischenergebnis bis 0,4 s.
Offline-RTF auf 20 MLS-Dev-Äußerungen mit dem 7-Schritt-Checkpoint (greedy): 0,028 (Wand, unter Last).

**Beam-Search + LM (der größte Posten je Final):** reine Python-Beam-Search (`CTCBeamSearch`, beam 24) mit dem echten 3-Gramm-LM
`text/lm_w2.bin` (200 000 Wörter, 54 MB; Laden 8,8 s, ~540 MB RSS), 1 Thread, Last ~10, auf synthetischen Posteriors aus 8 echten
MLS-Dev-Transkripten (8-15 s, 49-96 BPE-Token): 365-1229 ms je Segment, Mittel 590-740 ms (zwei Läufe), **RTF 0,04-0,12**. Greedy auf
denselben Posteriors: < 7 ms. Die Latenz bis zum Final eines Satzes ist damit Endpoint-Stille (0,7 s) + Forward (0,1-0,2 s) + Beam-Search
(0,4-1,2 s) = **~1,2-2,1 s nach Sprachende** (unter Last, ohne LM ~0,85 s); `feed` blockiert während dieser Rechnung. Zwischenergebnisse sind
greedy ohne LM und kosten nur den Forward.
**Nicht gemessen:** Beam-Search-Zeit auf Posteriors eines *trainierten* Modells (zum Messzeitpunkt gab es nur einen 7-Schritt-Checkpoint).

## VAD: gemessene Robustheit (54 MLS-Dev-Äußerungen aus 18 Row-Groups; 24 davon mit Rauschen)

Referenz: Segmentierung der sauberen Äußerung; Maß: IoU der Sprach-Masken, Rauschen auf Äußerungs-RMS bezogen (SNR).

| Rauschen | SNR | IoU mittel / min | Segmente je Äußerung (sauber 1,8) |
|---|---|---|---|
| weiß | 20 / 10 / 5 / 0 dB | 0,97 / 0,95 / 0,90 / 0,68 (min 0,88 / 0,86 / 0,77 / 0,50) | 2,2 / 2,6 / 2,9 / 4,0 |
| rosa | 20 / 10 / 5 dB | 0,98 / 0,96 / 0,93 | 2,1 / 2,5 / 2,6 |
| 50-Hz-Brummen + Oberwellen | 10 / 0 dB | 0,96 / 0,89 | 2,5 / 2,9 |
| Stimmengewirr (6 Sprecher) | 20 / 10 dB | 0,96 / 0,96 | 1,6 / 1,7 |

Reines Rauschen (20 s, weiß -50/-35 dBFS, rosa -40, Brummen -40): 0 % als Sprache. Digitale Stille und Signale < 1 Rahmen: keine Segmente.
Synthetische Szenen (harmonisches Sprachsignal + Rauschen -70..-45 dB): Grenzen auf <= 0,25 s genau; 50-ms-Klick wird ignoriert;
Sprache bei -48 dBFS (Rauschen -75) wird gefunden.

## Grenzen

* **Energie-VAD, kein Sprachmodell des Signals:** laute nichtsprachliche Ereignisse (> 120 ms, > 8 dB über dem Rauschboden: Husten,
  Musik, Türknall, anhaltende laute Störung) gelten als Sprache; der Decoder liefert dann ggf. Wortmüll. Stimmengewirr wird nicht von Zielsprache getrennt.
* **Anlauf/Sprünge des Rauschens:** stationäres Rauschen über ca. -32 dBFS (Sprachband) gilt in den ersten ~4 s als Sprache (Deckelung des
  Anfangsbodens bei -40 dB); ein plötzlicher Pegelsprung um > 8 dB wird bis zur Anpassung des Bodens (~4 s) als Sprache gewertet.
  Dauerhaft durchgehende Sprache ohne Pause über > 4 s hebt den Boden an (leise Wörter können dann abfallen).
* **Sehr leise Aufnahmen:** Sprachband-Energie < -55 dB bzw. aktiver Pegel < -58 dBFS wird nicht erkannt/dekodiert.
* **Wortzeitstempel sind CTC-Spitzen**, keine erzwungene Ausrichtung: typische Abweichung 1-2 Frames (80-160 ms); Wortende ist eine Näherung.
* **Zwischenergebnisse** sind greedy ohne LM, nicht präfix-stabil (Text kann sich rückwirkend ändern) und können vom Final abweichen.
  Ein Final erscheint erst nach 0,7 s Stille oder bei der 16-s-Grenze (Schnitt am Energieminimum, meist eine Wortlücke; bei Sprache ohne
  Lücke kann ein Wort geteilt werden). Kosten der Zwischenergebnisse wachsen linear mit der Länge des offenen Segments (ganzer Puffer wird neu dekodiert).
* **Satzzeichen/Groß-Kleinschreibung:** nicht vorhanden (Ziel-Alphabet `a-zäöüß` + Leerzeichen), Zahlen kommen als Wörter.
* **Fehler in `stimme/audio/io.py` (nicht von dieser Komponente):** `stimme.audio.io.resample` skaliert den Filter doppelt mit `up`
  (`_resample_filter` multipliziert mit `up`, scipy `resample_poly` tut es bei Array-Fenstern ebenfalls). Bei `up > 1` ist das Ergebnis
  um den Faktor `up` zu laut (gemessen: 44,1 -> 16 kHz Faktor ~158, 22,05 -> 16 kHz ~316, 8 -> 16 kHz Faktor 2; `up == 1` ist korrekt).
  Die STT-Inferenz umgeht das mit eigenem Resampling; die MLS-Trainingsdaten (16 kHz) sind nicht betroffen.
* `torch.set_num_threads` ist global; zwei Recognizer mit verschiedenen Threadzahlen im selben Prozess sind nicht möglich.

## Tests

`pytest tests/test_stt_inference.py` (52 Tests, ~25-65 s bei 1 Thread, je nach Last):
VAD (Stille, Rauschen, Klick, leise Sprache, Sprache ab Sample 0, Boden-Adaption, Chunk-Unabhängigkeit, harte Grenze, Endpoint-Latenz,
60-s-Blockverarbeitung), Resampler-Exaktheit, Pegelnormierung, Fehlerfälle beim Laden (kein Modell/Tokenizer/Checkpoint, Vokabular-Mismatch),
Recognizer mit Fake-Modell (Struktur, Eingabevarianten int16/Stereo/44,1 kHz, Lang-Audio, Wortzeiten/Konfidenz auf bekannten Posteriors,
Parameter-Overrides, Thread-Sicherheit), Streaming (Gleichheit zu Offline bei zufälligen Chunks 16/44,1 kHz, Bytes mit ungeraden Grenzen,
Lebenszyklus/Reset, parallele Sitzungen, Fehler im Zwischenergebnis, Puffergrenze), zufällig initialisiertes echtes Modell
(`build_model`, Plumbing inkl. bf16), echter Decoder + echtes LM auf sauberen Posteriors (`test_real_decoder_*`) und, falls vorhanden,
echte MLS-Dev-Daten (VAD; Merkmale des Recognizers == `fbank.u8` des Trainings, Abweichung 0,0 auf 2 Dev-Äußerungen, 100 % identische Werte) sowie ein echter Zwischen-Checkpoint unter `$STIMME_DATA/runs/*/ckpt_last.pt` (20 Dev-Äußerungen, gibt WER/CER/RTF aus;
mit dem 7-Schritt-Sanity-Checkpoint `exp_sanity`: WER 1,0 / CER 1,0 = leere Ausgabe, nur Plumbing-Nachweis, **keine** Qualitätsaussage).
