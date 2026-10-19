# TTS-Daten und Audio-Grundlage

Besitzer: Agent "Audio+TTS-Daten". Code: `stimme/audio/{io,features,f0}.py`, `scripts/prepare_tts_data.py`.
Verbindliche Konstanten stehen in `stimme/config.py` (`TTS`: 22 050 Hz, n_fft = win = 1024, hop = 256, 80 Mel-Bänder, 0–11 025 Hz).

## 1. Quelle

Thorsten-Voice **TV-2022.10-Neutral** (CC0), ein Sprecher (männlich), 12 451 Äußerungen, 44,1 kHz, 16-bit-WAV in 8 Parquet-Shards
(`$STIMME_DATA/raw/thorsten/train-0000X-of-00008.parquet`). Schema (mit pyarrow geprüft):

| Feld | Inhalt |
|---|---|
| `audio` | `{bytes: WAV (RIFF, PCM16, mono, 44,1 kHz), path}` |
| `id` | `dd01c488-…---<md5>` (eindeutig) |
| `text` | Transkript (siehe "Datenhinweise") |
| `microphone` | `good_rodePodcaster` (11 984) oder `bad_usbHeadset` (467) |
| `subset`, `style`, `speaker`, `language`, `comment`, `samplerate`, `durationSeconds`, `charsPerSecond`, `recording_year-month` | konstant bzw. Metadaten, werden nicht übernommen |

## 2. Verarbeitung (`scripts/prepare_tts_data.py`)

1. WAV dekodieren (`soundfile`), Resampling 44,1 → 22,05 kHz mit `scipy.signal.resample_poly` (Verhältnis 1:2, Kaiser-FIR β = 9,
   257 Taps, −6 dB bei 98 % der neuen Nyquist-Frequenz, > 60 dB Sperrdämpfung), danach **int16** (Skalierung 32768, gerundet).
   Die int16-Samples sind die Referenz: Mel, Energie und F0 werden aus genau diesen Samples berechnet.
2. Filter (Verworfenes steht in `rejected.jsonl` mit Grund): leerer Text; Dauer < 0,8 s oder > 20 s; Zeichen/s < 5 oder > 28;
   Spitze < 0,01 (stumm); mehr als 0,2 % Samples am Anschlag (Clipping); defektes Audio. Der Text wird NFC-normalisiert und
   Whitespace zusammengefasst, sonst unverändert (Groß-/Kleinschreibung und Interpunktion bleiben).
3. Merkmale je Äußerung: `tts_mel` (ln-Betrags-Mel), Energie, F0 (Abschnitt 5).
4. Splits: Äußerungen vom Mikrofon `good_rodePodcaster` nach `sha1(id)` aufsteigend sortieren; die ersten 120 → `val`, die nächsten 120 → `test`,
   alles übrige (inkl. aller Headset-Äußerungen) → `train`. Deterministisch, unabhängig von Reihenfolge und Parallelität.
5. Zusammenführen: Shards in Reihenfolge konkatenieren, Offsets neu berechnen, `meta.json` schreiben.

Der Lauf ist pro Shard resume-fähig (`_work/shard_XX/done.json`), nutzt höchstens 2 Prozesse mit `nice -n 10` und je 1 Thread.

## 3. Dateien in `$STIMME_DATA/tts/`

| Datei | Format | Inhalt |
|---|---|---|
| `wav22k.i16` | `np.memmap(int16)` `[Σ n_samples]` | alle Äußerungen konkateniert, 22 050 Hz; float = int16 / 32768 |
| `mel.f16` | `np.memmap(float16)` `[Σ n_frames, 80]` | `tts_mel` der Äußerung, **rohes** ln-Mel (nicht normalisiert) |
| `f0.f16` | `np.memmap(float16)` `[Σ n_frames]` | F0 in Hz, **0 = stimmlos**, 55–408 Hz |
| `energy.f16` | `np.memmap(float16)` `[Σ n_frames]` | L2-Norm des linearen Betragsspektrums je Frame (gleiche STFT wie das Mel) |
| `manifest.jsonl` | eine JSON-Zeile je Äußerung | siehe unten |
| `meta.json` | JSON | Statistiken, Mel-Mean/Std, Splits, Verworfenes, Filterparameter |
| `rejected.jsonl` | eine JSON-Zeile je verworfene Äußerung | `id, reason, text, microphone, …` |
| `_work/` | Zwischenergebnisse je Shard | darf nach dem Merge gelöscht werden (spart 2,2 GB) |

Manifest-Felder: `id, text, split (train|val|test), n_samples, wav_offset, n_frames, mel_offset` (laut ARCHITEKTUR.md §6) sowie
`duration` (s), `microphone`, `peak` (0–1), `rms_db` (dBFS über die ganze Äußerung), `clipped` (Anzahl Samples am Anschlag).
Es gilt immer `n_frames = n_samples // 256 + 1`; `mel_offset` gilt gleichermaßen für `mel.f16`, `f0.f16` und `energy.f16`.

```python
import json, numpy as np
from stimme.config import TTS_DATA
meta = json.load(open(TTS_DATA / "meta.json"))
E = [json.loads(l) for l in open(TTS_DATA / "manifest.jsonl", encoding="utf-8")]
wav = np.memmap(TTS_DATA / "wav22k.i16", dtype=np.int16, mode="r")
mel = np.memmap(TTS_DATA / "mel.f16", dtype=np.float16, mode="r", shape=(meta["n_frames"], 80))
f0 = np.memmap(TTS_DATA / "f0.f16", dtype=np.float16, mode="r", shape=(meta["n_frames"],))
e = E[0]
x = wav[e["wav_offset"]: e["wav_offset"] + e["n_samples"]].astype(np.float32) / 32768
m = mel[e["mel_offset"]: e["mel_offset"] + e["n_frames"]].astype(np.float32)      # [n_frames, 80]
pitch = f0[e["mel_offset"]: e["mel_offset"] + e["n_frames"]].astype(np.float32)   # Hz, 0 = stimmlos
```

`meta.json["complete"]` ist `true`, sobald auch F0 zusammengeführt ist; `meta["f0"]`/`meta["energy"]` enthalten dann die Statistik
über die **stimmhaften train-Frames** (`mean, std, min, max, log_mean, log_std, p1…p99`).

## 4. Statistik (aus `meta.json`)

| Größe | Wert |
|---|---|
| Äußerungen (behalten / verworfen) | 12 441 / 10 (too_short: 8, cps_too_low: 2) |
| Gesamtdauer | 11,19 h (888 349 036 Samples, 3 476 374 Frames) |
| Splits | train 12 201 (10,97 h), val 120 (0,11 h), test 120 (0,11 h) |
| Mikrofone | bad_usbHeadset: 467 (0,36 h), good_rodePodcaster: 11 974 (10,84 h) |
| Dauer je Äußerung | 0,83–8,72 s, Median 3,17 s, Mittel 3,24 s, p5 1,54 s, p95 5,16 s |
| Zeichen/s | Mittel 16,5, p5 13,6, p95 19,2, Min 5,0, Max 23,8 |
| Zeichen | 666 580 gesamt, 76 verschiedene |
| Pegel (RMS je Äußerung) | Mittel -34,1 dBFS, p5 -35,4, p50 -34,2, p95 -32,3 dBFS |
| Spitzenwert | Median 0,19, p95 0,30, Max 0,73; Äußerungen mit Clipping-Samples: 0 |
| Log-Mel (train, über alle Frames) | globaler Mittelwert -7,46, Std 2,41; je Band Mittel -9,60 bis -4,44, Std 1,41 bis 2,71 (`meta["mel_mean"]`, `meta["mel_std"]`) |
| F0 (stimmhafte train-Frames) | Mittel 128,9 Hz, Std 32,3 Hz, Median 120,1 Hz, p5 91,1, p95 191,2, Min 54,3, Max 407,8; ln-F0 Mittel 4,831, Std 0,233 |
| Stimmhafter Anteil | 53,4 % aller Frames |
| Energie (stimmhafte train-Frames) | Mittel 9,39, Std 6,34, Median 8,67, p5 0,92, p95 21,03; ln-Energie Mittel 1,93, Std 0,95 |

## 5. Merkmale im Detail

**`tts_mel`** (`stimme/audio/features.py`): `center=True` mit Reflect-Padding 512, periodisches Hann-Fenster 1024, rFFT, Betrag
`sqrt(re² + im² + 1e-9)`, Slaney-Mel-Filterbank (80 Dreiecke, Flächennormierung `2/(f_hi − f_lo)`, 0–11 025 Hz, in numpy gebaut, kein librosa),
`ln(max(mel, 1e-5))`. `n_frames = len // 256 + 1`; Frame *t* ist auf Sample `t·256` zentriert. Digitale Stille ergibt exakt `ln(1e-5) = −11,513`.
`tts_mel` akzeptiert ndarray/Tensor (float32 oder int16) und `[B, N]`, bleibt differenzierbar. `tts_mel_energy` liefert Mel und Energie aus einer STFT.
Der Test `tests/test_audio_features.py` vergleicht `tts_mel` mit einer unabhängigen Schleifen-Referenz (max. Abweichung < 5e-4).

**Energie**: L2-Norm des Betragsspektrums (513 Bins) je Frame, float16.

**F0** (`stimme/audio/f0.py`, `extract_f0(wav, sr=22050, hop=256) -> float32[n_frames]`): eigener Tracker nach Art von Praat/pYIN.
Hochpass 45 Hz, Dezimierung auf 11 025 Hz, Frames (46 ms, Hann) auf `t·hop` zentriert, FFT-Autokorrelation mit Fensterkorrektur für alle Frames
vektorisiert, Abtastung auf einem log-F0-Gitter (48 Bins/Oktave, 55–400 Hz), Viterbi (numba, O(K·B) je Frame) über Gitterzuständen + "stimmlos"
mit Oktavkosten, Sprungkosten (höchstens 0,2 Oktaven je Frame, größere Sprünge nur über einen stimmlosen Frame) und Stimmhaft/Stimmlos-Kosten
(leise Frames werden stimmlos begünstigt), Verfeinerung per lokalem Maximum + parabolischer Interpolation, Entfernen stimmhafter Inseln < 6 Frames,
Median-Glättung (5) je stimmhaftem Abschnitt. `F0_VERSION` im Modul wird beim Parameterwechsel erhöht (steuert den Resume-Cache der F0-Stufe).

**Griffin-Lim** (`griffin_lim(logmel, n_iter=60) -> float32[(T−1)·256]`): Mel → lineares Betragsspektrum per NNLS (40 multiplikative Updates, Startwert
aus der normierten Transponierten, strikt nichtnegativ), danach Fast-Griffin-Lim (Momentum 0,99), deterministische Zufalls-Startphase (Seed 0).
Frames auf dem Log-Floor gelten als Stille.

**io** (`stimme/audio/io.py`): `load_audio(path_or_bytes, sr=None)` (WAV/FLAC/OGG/Opus/MP3 über libsndfile, ffmpeg-Notnagel; Mono-Mix per Mittelwert),
`resample(wav, sr0, sr1)` (`resample_poly`, ggT-Verhältnis, Kaiser-FIR), `save_wav` (16-bit PCM), `pcm16_to_float` / `float_to_pcm16`, `to_wav_bytes`.

## 6. Datenhinweise (für Text-, Aligner-, Akustik- und Vokoder-Agenten)

* **Texte sind überwiegend klein geschrieben.** 93,3 % der Transkripte beginnen mit einem Kleinbuchstaben, nur 6,8 % enthalten überhaupt Großbuchstaben
  (das Teilset ist so veröffentlicht). Interpunktion ist vorhanden (Satzende `.` 90 %, `?` 6,5 %, `!` 2,3 %, innen `, ; - – —`). Zahlen, Uhrzeiten und Abkürzungen stehen
  schon **in Wortform** ("zwanzig uhr fünfzehn", "a r d"). Text-Frontend und G2P dürfen sich nicht auf Großschreibung stützen; für Inferenz muss
  Eingabetext nach `normalize()` zu derselben Form kommen. Typografische Zeichen: `„ “ ‘ ’ – — ‒ é`.
* **Kurze Äußerungen.** 0,83–8,72 s (Median 3,17 s, 99 % ≤ 6,1 s); die 20-s-Grenze greift nie. Lange Sätze werden zur Inferenzzeit satzweise gesprochen.
* **Dauer ≈ 0,0564 · Zeichen + 0,22 s** (Korrelation 0,968, Reststreuung 0,28 s). Ausreißer sind buchstabierte Abkürzungen ("a r d", "t s m c") und Wiederholungen.
* **Pegel ist konstant und niedrig:** RMS im Mittel −34,1 dBFS (p5 −35,4, p95 −32,3), Spitze im Median 0,19, kein Clipping. Der Datensatz ist offenbar auf festen Pegel
  normiert; es wurde nichts zusätzlich normalisiert. Log-Mel liegt zwischen −11,51 (Floor) und etwa 0.
* **Digitale Stille:** 2,66 % aller Frames (92 288 Frames in 10 212 Äußerungen) haben in allen 80 Bändern exakt den Floor −11,513, meist am Äußerungsanfang/-ende
  (Noise-Gate bzw. Nullen). Der Vokoder sieht dort harte Sprünge auf den Floor; das Akustikmodell lernt sie als Pausen.
* **Mikrofon:** 467 Äußerungen (0,36 h) stammen vom `bad_usbHeadset`. Pegel und mittleres Mel unterscheiden sich kaum von `good_rodePodcaster`
  (mittlere ln-Mel-Differenz über die Bänder 0,02, größter Bandunterschied 0,16); sie bleiben in `train`, sind aber nie in `val`/`test`. Wer sie ausschließen will: `microphone` im Manifest filtern
  (oder Neuaufbau mit `--exclude-mics bad_usbHeadset`, dann `split = "excluded"`).
* **Verworfen** wurden nur 10 Äußerungen: 8 kürzer als 0,8 s ("ja.", "bitte!", "was?", …) und 2 mit < 5 Zeichen/s ("mhm?", "aha."). Kein defektes Audio, keine leeren Texte, kein Clipping.
* **Fenster-Zuordnung für Crops** (Vokoder-Training): Mel-Frames `[a, a+T)` gehören zu den Samples `[a·256, (a+T−1)·256)` (Länge `(T−1)·256`, wie die Vokoder-Ausgabe).
  `tts_mel` auf einem herausgeschnittenen Crop weicht nur in den Randframes ab (Reflect-Padding statt echter Nachbarsamples).
* **F0 ist nicht fehlerfrei** (keine Ground-Truth vorhanden): Validierung gegen Synthetik (Abschnitt 7) und gegen ein einfaches YIN. Kurze stimmhafte Inseln (< 6 Frames) sind
  entfernt; an Stimmhaft-Rändern weicht F0 etwas stärker ab (Median 0,13 Oktaven Onset bzw. 0,09 Offset gegenüber 0,08 im Inneren). Für das Akustikmodell empfiehlt sich
  Interpolation über stimmlose Frames plus separates Voicing-Flag (`f0 > 0`).

## 7. Qualitätsprüfung (Ergebnisse)

**Mel / Datensatz**
* `tts_mel` gegen unabhängige float64-Schleifenrechnung (eigene Filterformeln, DFT je Frame): max. Abweichung 6e-5 (echte Äußerung), Test-Schwelle 5e-4.
* Gespeicherte Merkmale gegen Neuberechnung aus `wav22k.i16` (30 zufällige Äußerungen): max. Mel-Abweichung 0,0039 (float16-Rundung), Energie rel. 5e-4.
* Offsets lückenlos, Summen und Dateigrößen konsistent, IDs eindeutig, Split-Zählungen stimmen (`--stage verify`, 12 441 Äußerungen).
* Dauer gegen Zeichenzahl: Korrelation 0,968 (siehe Abschnitt 6). Spektrogramm-PNGs von 5 Äußerungen (4 val, 1 Headset) ohne Auffälligkeiten.

**Griffin-Lim** (Mel → GL-60 → Mel, 30 val-Äußerungen, 1 Thread): Mel-L1 im Mittel **0,096 ln-Einheiten** (p10 0,090, p90 0,103), Geschwindigkeit 6–11× Echtzeit
(je nach Maschinenlast; 10 s Audio ≈ 1–1,5 s). NNLS Mel → linear: relativer Fehler 0,3 % nach 40 Updates. Im Spektrogramm-PNG sind Original und Rundlauf praktisch nicht zu unterscheiden,
Abweichungen nur an Plosiv-Onsets. Das sagt nur etwas über Invertierbarkeit des Mels, nicht über die Hörqualität (Phasenartefakte/"Metallklang" sind für GL zu erwarten).

**F0-Tracker**, Synthetik (Randframes ausgenommen; Fehler gegen die wahre Frequenz):

| Signal | stimmhaft | Median-Fehler [Cent] | p95 [Cent] | Fehler > 50 Cent |
|---|---|---|---|---|
| Sinus 60 Hz | 100 % | 2,4 | 2,6 | 0,0 % |
| Sinus 100 Hz | 100 % | 0,0 | 0,1 | 0,0 % |
| Sinus 150 Hz | 100 % | 0,0 | 0,0 | 0,0 % |
| Sinus 300 Hz | 100 % | 0,0 | 0,0 | 0,0 % |
| Sinus 380 Hz | 100 % | 0,0 | 0,0 | 0,0 % |
| Obertonreihe 120 Hz (1/h) | 100 % | 0,1 | 0,1 | 0,0 % |
| starker 2. Oberton, 100 Hz | 100 % | 0,0 | 0,0 | 0,0 % |
| fehlende Grundwelle, 110 Hz | 100 % | 0,0 | 0,0 | 0,0 % |
| Glissando 80 -> 250 Hz | 100 % | 0,1 | 0,5 | 0,0 % |
| Glissando 300 -> 70 Hz | 100 % | 0,1 | 1,0 | 0,0 % |
| Vibrato 140 Hz, ±0,5 Halbton | 100 % | 1,1 | 6,8 | 0,0 % |
| 150 Hz + Rauschen, SNR 20 dB | 100 % | 0,5 | 1,4 | 0,0 % |
| 150 Hz + Rauschen, SNR 10 dB | 100 % | 5,2 | 10,7 | 0,0 % |
| 150 Hz + Rauschen, SNR 5 dB | 100 % | 9,6 | 26,5 | 0,0 % |
| 150 Hz + Rauschen, SNR 0 dB | 100 % | 14,3 | 50,2 | 5,4 % |
| weißes Rauschen | 0 % | - | - | - |
| Stille | 0 % | - | - | - |

Echte Äußerungen (alle 12 441, Endversion): Median 120,1 Hz, Mittel 128,9 Hz, ln-F0-Std 0,233, stimmhafter Anteil 53,4 % (pro Äußerung p1/p50/p99 = 0,27/0,53/0,69),
2,7 stimmhafte Abschnitte je Sekunde, Abschnitte ≥ 6 Frames. Sprünge > 0,3 Oktaven zwischen benachbarten stimmhaften Frames: 0,049 % (856 von 1,75 Mio.; ohne Bandbegrenzung
im Viterbi waren es 0,55 %). Vergleich mit einem einfachen YIN (CMNDF, Schwelle 0,15, 30 Äußerungen, gemessen mit Version 3 des Trackers; Version 4 entfernt nur zusätzlich kurze Inseln):
bei beidseitig stimmhaften Frames 99,2 % Übereinstimmung (< 6 %), Oktavfehler gegenüber YIN 0,1 %. Visuell (F0 und Vielfache über dem linearen Spektrum 0–1,5 kHz) liegen F0, 2·F0, 3·F0 auf den Oberton-Kämmen.
Geschwindigkeit: 70–300× Echtzeit je nach Last auf einem Kern (≥ 100× auf freiem Kern); für den kompletten Datensatz 4,5 min mit 2 Prozessen bei Last 10 auf 4 Kernen.

## 8. Neuaufbau und Prüfung

```bash
cd /home/user/My-Claude-Work
# alles (Dekodieren -> F0 -> Zusammenführen -> Prüfen), 2 Prozesse, niedrige Priorität, im Hintergrund:
scripts/run_bg.sh prep_tts 2 nice -n 10 /home/user/.venv-stimme/bin/python scripts/prepare_tts_data.py --stage all
# einzelne Stufen:  --stage shards | f0 | merge | verify
# Tests (schnell, 1 Thread):
OMP_NUM_THREADS=1 /home/user/.venv-stimme/bin/python -m pytest tests/test_audio_io.py tests/test_audio_features.py tests/test_f0.py -q
```

Gemessene Laufzeit (geteilte Maschine, 2 Prozesse): Dekodieren, Resampling, Mel und Energie (Stufe `shards`) 237 s; F0 (Stufe `f0`) 268 s; Zusammenführen und Statistik 13 s; Prüfung 5 s, zusammen rund 9 min für den kompletten Neuaufbau (11,2 h Audio) bei Maschinenlast 10 auf 4 Kernen.
Ändert sich die Verarbeitung (Filter, Resampling, Mel), `VERSION` im Skript erhöhen; ändert sich der F0-Tracker, `F0_VERSION` in `f0.py` erhöhen,
dann rechnet die jeweilige Stufe neu. Danach `--stage merge` und `--stage verify`.
