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

@@STATISTIK@@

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
(leise Frames werden stimmlos begünstigt), Verfeinerung per lokalem Maximum + parabolischer Interpolation, Entfernen stimmhafter Inseln < 3 Frames,
Median-Glättung (5) je stimmhaftem Abschnitt. `F0_VERSION` im Modul wird beim Parameterwechsel erhöht (steuert den Resume-Cache der F0-Stufe).

**Griffin-Lim** (`griffin_lim(logmel, n_iter=60) -> float32[(T−1)·256]`): Mel → lineares Betragsspektrum per NNLS (40 multiplikative Updates, Startwert
aus der normierten Transponierten, strikt nichtnegativ), danach Fast-Griffin-Lim (Momentum 0,99), deterministische Zufalls-Startphase (Seed 0).
Frames auf dem Log-Floor gelten als Stille.

**io** (`stimme/audio/io.py`): `load_audio(path_or_bytes, sr=None)` (WAV/FLAC/OGG/Opus/MP3 über libsndfile, ffmpeg-Notnagel; Mono-Mix per Mittelwert),
`resample(wav, sr0, sr1)` (`resample_poly`, ggT-Verhältnis, Kaiser-FIR), `save_wav` (16-bit PCM), `pcm16_to_float` / `float_to_pcm16`, `to_wav_bytes`.

## 6. Datenhinweise (für Text-, Aligner-, Akustik- und Vokoder-Agenten)

@@HINWEISE@@

## 7. Neuaufbau und Prüfung

```bash
cd /home/user/My-Claude-Work
# alles (Dekodieren -> F0 -> Zusammenführen -> Prüfen), 2 Prozesse, niedrige Priorität, im Hintergrund:
scripts/run_bg.sh prep_tts 2 nice -n 10 /home/user/.venv-stimme/bin/python scripts/prepare_tts_data.py --stage all
# einzelne Stufen:  --stage shards | f0 | merge | verify
# Tests (schnell, 1 Thread):
OMP_NUM_THREADS=1 /home/user/.venv-stimme/bin/python -m pytest tests/test_audio_io.py tests/test_audio_features.py tests/test_f0.py -q
```

Gemessene Laufzeit (geteilte Maschine, 2 Prozesse): @@LAUFZEIT@@
Ändert sich die Verarbeitung (Filter, Resampling, Mel), `VERSION` im Skript erhöhen; ändert sich der F0-Tracker, `F0_VERSION` in `f0.py` erhöhen,
dann rechnet die jeweilige Stufe neu. Danach `--stage merge` und `--stage verify`.
