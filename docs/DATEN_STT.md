# STT-Daten: Merkmale, Datensatz, BPE

Stand: Aufbereitung von Multilingual LibriSpeech (MLS) Deutsch zu einem fertigen STT-Trainingsdatensatz plus selbst
implementiertem BPE-Tokenizer. Es wird **kein** vortrainiertes Modell verwendet oder geladen; alle Zahlen unten wurden
im Lauf gemessen.

## Module

| Datei | Inhalt |
|---|---|
| `stimme/audio/stt_features.py` | `stt_fbank(wav)`, `mel_filterbank()`, `quantize_fbank` / `dequantize_fbank`, `quant_meta()` |
| `stimme/text/bpe.py` | `BPETokenizer`, `CharTokenizer`, `load_tokenizer`, `token_stats`, CLI `python -m stimme.text.bpe train` |
| `scripts/prepare_stt_data.py` | Parquet -> `fbank.u8`, Manifeste, `meta.json` (resume-fähig, 2 Prozesse) |
| `tests/test_stt_features.py`, `tests/test_bpe.py` | Referenzrechnung, Quantisierung, Mini-Pipeline mit synthetischem Parquet, BPE-Tests |

## Merkmale (`stt_fbank`)

Konstanten aus `stimme.config.STT`: 16 kHz, `n_fft=512`, `win=400`, `hop=160`, 80 Mel-Bänder, 20-7600 Hz.

1. Reflect-Padding mit `n_fft//2` links und rechts, periodisches Hann-Fenster (400, mittig auf 512 aufgefüllt), rFFT.
2. Leistungsspektrum `|X|^2` (Wellenform float32 in [-1, 1], keine Vorbetonung, kein Dither).
3. Eigene Mel-Filterbank: Slaney-Mel-Skala (linear bis 1 kHz, darüber logarithmisch), 80 Dreiecke mit Spitzenwert 1
   (ohne Flächennormierung; so liegen weniger Werte am Floor), kein leeres Filter.
4. `ln(max(x, 1e-6))`.

`n_frames = len(wav) // 160 + 1` (identisch zu `torch.stft(center=True)`; getestet). Eine 2-D-Eingabe `[B, L]` liefert
`[B, n_frames, 80]`. Kein librosa/torchaudio.

### Quantisierung

Feste affine Abbildung, unabhängig von den Daten: `q = clip(round((x + 14.0) / 0.1), 0, 255)`, Rückweg
`x = q * 0.1 - 14.0` (darstellbar von -14,0 bis 11,5; der Floor `ln 1e-6 = -13,82` liegt darin).
Die Konstanten stehen in `stt/meta.json` unter `quant` (`q_min`, `q_step`). Fehler gegenüber den float32-Merkmalen (auf echten Äußerungen
nachgerechnet): im Mittel 0,025, maximal 0,050 (gleichverteilter Rundungsfehler, Schritt/2) - rund 100-mal kleiner als die Streuung der
Bänder (`feat_std` 3,2-4,8). Gegenüber einer float16-Speicherung liegt der mittlere Fehler ebenfalls unter 0,05 (Test).
Auf den echten Daten wird nichts abgeschnitten: Stichprobe über jeden 50. Frame des gesamten Datensatzes: größter Wert q=227 (8,7), kein Wert bei q=255;
der Floor `ln 1e-6` entspricht q=2.

## Datensatz `$STIMME_DATA/stt/`

| Datei | Inhalt |
|---|---|
| `fbank.u8` | uint8-Log-Mels, konkateniert `[Σ n_frames, 80]` in der Reihenfolge train, dev, test (`np.memmap(..., dtype=np.uint8).reshape(-1, 80)`) |
| `train.jsonl`, `dev.jsonl`, `test.jsonl` | je Zeile `{"id", "text", "speaker", "n_frames", "offset"}`; `offset` = **Zeilenindex** (Frame) in `fbank.u8` (Byteoffset = `offset * 80`), global über alle Splits |
| `meta.json` | Quantisierung, `feat_mean`/`feat_std` je Band (nach Dequantisierung, nur Train-Frames), Stunden/Äußerungen/Sprecher je Split, Filter, Ablehnungsstatistik, Sprecherüberlappung, Durchsatz |
| `bpe_256.json`, `bpe_512.json`, `bpe_1024.json`, `bpe.json` (= 512) | Tokenizer, siehe unten; `bpe_stats.json` mit den Token-Statistiken |
| `prepare.log` | Fortschrittslog der Aufbereitung |

`text` ist mit `stimme.text.stt_norm.normalize_transcript` normalisiert (klein, nur `a-zäöüß` und einfache Leerzeichen).
Der Merge-Schritt berechnet den Text aus dem Rohtranskript neu, sodass alle Zeilen mit demselben Normalisierer entstehen,
auch wenn sich `stt_norm.py` während des Laufs ändert (Hash des Normalisierers in `meta.json`).

### Auswahl und Filter

* **Train**: alle Äußerungen der Shards `train-00004, -00017, -00030, -00043, -00056`, die alle Filter bestehen.
* **Dev/Test**: je 1000 zufällige Äußerungen (`numpy.random.default_rng(0)`) aus allen Äußerungen von `dev.parquet` / `test.parquet`,
  die **dieselben Filter** bestehen (die Auswahl ist deterministisch und unabhängig von Einheitengröße und Prozesszahl).
* Filter: Audiodauer 1,0-17,0 s (Metadaten und tatsächlich dekodierte Länge), Text nicht leer, 3-30 Zeichen/s (normalisierter Text),
  Rohtext nur aus `a-zäöüß`, Leerzeichen und Bindestrich (Äußerungen mit Apostroph u. ä. werden verworfen, sonst entstünden Wörter wie „geht s“).

## Befehle

```bash
# Aufbereitung (Hintergrund, 2 Prozesse, nice; resume-fähig: erneuter Aufruf setzt bei den unfertigen Einheiten fort)
scripts/run_bg.sh stt_prepare 2 nice -n 10 /home/user/.venv-stimme/bin/python scripts/prepare_stt_data.py
tail -f $STIMME_DATA/stt/prepare.log

# BPE 256/512/1024 lernen + Token-Statistik (bpe.json = 512)
/home/user/.venv-stimme/bin/python -m stimme.text.bpe train --sizes 256 512 1024 --default 512

# Tests
OMP_NUM_THREADS=1 /home/user/.venv-stimme/bin/python -m pytest tests/test_stt_features.py tests/test_bpe.py -q
```

Resume-Details: Die Parquet-Dateien werden in Einheiten zu 5 Row-Groups (ca. 500 Äußerungen) zerlegt; jede Einheit schreibt
`stt/parts/<split>__<shard>__<nnn>.{u8,jsonl,json}`, der `.json`-Marker entsteht zuletzt (atomar). Beim Neustart werden nur Einheiten
ohne Marker neu gerechnet. Danach fügt der Merge alles zu `fbank.u8` zusammen und löscht `parts/` (`--keep-parts` behält sie).

## BPE-Tokenizer (`stimme/text/bpe.py`)

* IDs: `0 = <blank>` (CTC), `1 = ▁` (U+2581, Wortanfangsmarker), `2..31 = a-z ä ö ü ß`, ab 32 die gelernten Merges in Lernreihenfolge.
  `n_vocab` zählt Blank mit (z. B. 512 = 1 + 1 + 30 + 480 Merges).
* Jedes Wort bekommt `▁` vorangestellt, Leerzeichen sind nur darin kodiert; `decode(encode(t)) == " ".join(t.split())`.
  Unbekannte Zeichen werden beim Kodieren übersprungen (`strict=True`: `ValueError`); die Eingabe muss normalisiert sein.
* Lernen: Wortfrequenz-Wörterbuch, inkrementelle Paarzähler mit Heap; Gleichstand -> kleinste ID zuerst (deterministisch,
  unabhängig von der Eingabereihenfolge; gegen eine naive Referenzimplementierung getestet).
* Kodieren: Merges nach Rang anwenden, Cache pro Wort.
* JSON (`version 1`): `{type, version, word_marker, blank_id, n_vocab, vocab[], merges[[l, r], ...]}`, atomar geschrieben, byte-stabil.
* Schnittstelle: `n_vocab` (= `vocab_size`), `token_to_id`, `id_to_token`, `word_start` (Bool je ID), `encode`, `decode`, `train`, `save`, `load`;
  `CharTokenizer` (32 IDs, ein Token je Buchstabe plus Wortmarker) und `load_tokenizer(path)` erkennen den Typ aus der Datei.

## Statistiken (gemessener Lauf, 2026-10-19)

Rohdaten: 5 Train-Shards = 37 297 Äußerungen, 155,4 h; dev 3469 Äußerungen (14,3 h), test 3394 (14,3 h).

| Split | Äußerungen | Stunden | Sprecher | mittl. Dauer | Wörter / Zeichen |
|---|---:|---:|---:|---:|---|
| train | 25 772 | **97,19** | 52 | 13,58 s | 717 068 / 4 413 256 |
| dev | 1000 | 3,74 | 30 | 13,45 s | - / 195 436 |
| test | 1000 | 3,78 | 30 | 13,61 s | - / 194 953 |

* `fbank.u8`: 37 694 760 Frames = 3 015 580 800 Byte (2,8 GiB).
* **Sprecherdisjunktheit geprüft** (alle Zeilen der Rohdateien, nicht nur die ausgewählten): train 52, dev 30, test 30 Sprecher; Schnittmengen
  train/dev = 0, train/test = 0, dev/test = 0.
* Train-Ablehnungen (von 37 297): zu lang (>17 s) 10 728, Apostroph/sonstige Zeichen 709, <3 Zeichen/s 84, >30 Zeichen/s 4; keine zu kurzen,
  keine leeren Texte, keine Dekodierfehler, keine Längenabweichung >0,25 s zwischen Metadaten und dekodiertem Audio.
* Dev-Kandidaten (von 3469): zu lang 916, Apostroph 93, <3 Zeichen/s 4 -> 2456 Kandidaten, davon 1000 gezogen.
  Test-Kandidaten (von 3394): zu lang 1056, Apostroph 84, <3 Zeichen/s 5 -> 2249 Kandidaten, davon 1000 gezogen.
* Stunden pro Sprecher (Train): Median 0,47 h, Maximum 12,5 h - **stark unausgewogen** (die Shards sind nach Sprechern geordnet,
  einige Sprecher dominieren). Dev: 0,07-0,18 h je Sprecher, Test: 0,01-0,20 h.
* `feat_mean` -8,2 bis -2,6, `feat_std` 3,2 bis 4,8 je Band (Train, nach Dequantisierung).
* Sprechrate: Dev/Test sprechen im Mittel schneller als Train (BPE-512: 5,1 vs. 4,5 Token/s bei ähnlichen Token pro Wort).

### Durchsatz

* Isoliert gemessen (1 Prozess, Opus-Dekodierung per soundfile): ca. 320-fache Echtzeit; Merkmalsberechnung (`stt_fbank`, 1 Thread) ca. 2000-fache Echtzeit.
  Die Dekodierung macht rund 85-90 % der Zeit aus.
* Gesamtlauf (2 Prozesse, `nice -n 10`, 104,6 h verarbeitetes Audio): **1768 s Verarbeitung + 55 s Merge = 30,4 min**, im Mittel 213-fache Echtzeit.
  Der Durchsatz sank im Lauf von ca. 500-fach (erste Minuten) auf ca. 210-fach, weil andere Agenten gleichzeitig Kerne belegten
  (Load Average 7 bis 15 auf 4 Kernen). Auf einem freien Rechner sind ca. 15 min zu erwarten.
* Spitzenbedarf an Plattenplatz während des Merge: Teildateien (3,0 GB) + `fbank.u8` (3,0 GB).

## BPE-Ergebnisse (gelernt auf den 25 772 Train-Transkripten, 717 068 Wörter)

Encoder: 3 Faltungen mit Stride 2 -> 80-ms-Frames (12,5 Frames/s), `T' = ceil(n_frames / 8)`. CTC braucht mindestens
`Token + Wiederholungen benachbarter gleicher Token` Frames. Lernzeit je Variante 8-14 s (einzelner Prozess, unter Last).

| Vokabular | Token/s Audio (Mittel / p50 / p95 / max) | Token pro Wort | Token/Frames Mittel | Token/Frames p95 | Anteil Token/Frames > 0,6 | CTC-unmöglich* |
|---|---|---:|---:|---:|---:|---:|
| 256 | 5,37 / 5,42 / 7,23 / 14,7 | 2,62 | 0,428 | 0,577 | **3,0 %** | 0,027 % |
| **512** (`bpe.json`) | 4,51 / 4,55 / 6,10 / 12,9 | 2,20 | 0,359 | 0,487 | **0,27 %** | 0,004 % |
| 1024 | 3,86 / 3,87 / 5,26 / 11,5 | 1,88 | 0,308 | 0,419 | **0,11 %** | 0 % |
| Zeichen (32) | 12,70 / 12,99 / 16,81 / 29,5 | 6,19 | 1,013 | 1,340 | 93,9 % | 61 % |

\* Anteil der Äußerungen, bei denen `Token + Wiederholungen > Encoder-Frames` (keine gültige CTC-Ausrichtung möglich).

Folgerungen: Zeichen-CTC ist bei 80-ms-Frames nicht trainierbar (12,7 Zeichen/s gegen 12,5 Frames/s); BPE-256 ist grenzwertig (jede
33. Äußerung über Token/Frames 0,6, einige unmöglich), 512 und 1024 lassen genug Luft. Auf Dev/Test liegt BPE-512 bei 5,1 Token/s (p95 6,5-6,6),
Anteil > 0,6: 0,2 % bzw. 0 %. Die Rohdaten stehen in `stt/bpe_stats.json`.

## Grenzen und offene Punkte

* **Train hat 97,2 h**, weil der geforderte 17-s-Filter 10 728 der 37 297 Äußerungen (29 %, ca. 58 h) entfernt - MLS-Äußerungen sind 10-20 s lang.
  Ohne Obergrenze (oder mit 20 s) wären es ca. 155 h; dazu müsste `MAX_DUR` in `scripts/prepare_stt_data.py` angepasst und der Lauf (ca. 30 min) wiederholt werden.
* Dev und Test unterliegen denselben Filtern, enthalten also keine Äußerungen >17 s (im Original-MLS-Test gibt es welche bis 20 s).
* Während des Laufs änderte der Text-Agent `stt_norm.py`/`normalize.py` (drei verschiedene Hashes in den Teilstatistiken). Der Merge hat alle Texte
  einheitlich mit der Endfassung neu berechnet; Ergebnis: für alle 27 772 Äußerungen identisch zu "Kleinbuchstaben, Bindestrich -> Leerzeichen"
  (MLS-Transkripte enthalten keine Ziffern/Satzzeichen). Ändert sich der Normalisierer später, genügt
  `python scripts/prepare_stt_data.py --refresh-text` (nur Texte, kein Audio), danach BPE neu lernen.
* Bindestrich wird zu Leerzeichen ("e-mail" -> "e mail"); Äußerungen mit Apostroph wurden verworfen (709 Äußerungen = 2,7 % der Train-Äußerungen mit passender Dauer).
