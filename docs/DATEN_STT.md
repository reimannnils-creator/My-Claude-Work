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
Die Konstanten stehen in `stt/meta.json` unter `quant` (`q_min`, `q_step`). Fehler: maximal 0,05, im Mittel 0,025
(gleichverteilter Rundungsfehler); das ist gut ein Faktor 10 kleiner als die Streuung der Bänder (`feat_std` 2,8-4,6 pro Band im Rauchtest).
Auf den echten Daten lagen keine Werte außerhalb des darstellbaren Bereichs (Probe über 80 Äußerungen: Maximum 8,0).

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
