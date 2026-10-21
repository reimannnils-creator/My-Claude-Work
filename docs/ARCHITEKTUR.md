# Stimme – Architektur & verbindlicher Modul-Vertrag

Deutsches **TTS (Text → Sprache)** und **STT (Sprache → Text)**, komplett von Grund auf gebaut:
**keine vortrainierten Modelle** (kein Whisper/Piper/Kokoro/XTTS/wav2vec/espeak-Gewichte …).
Alle Gewichte entstehen durch eigenes Training in diesem Repo. Erlaubt sind Bibliotheken
(PyTorch, NumPy, SciPy, soundfile, FastAPI …), freie Sprach-/Textkorpora als *Trainingsdaten*
und Werkzeuge ohne gelerntes Wissen (z. B. `ffmpeg` für Containerformate).

## 1. Randbedingungen (hart)

* Rechner: **4 CPU-Kerne (Intel Sapphire Rapids, AMX-bf16)**, 15 GB RAM, **keine GPU**.
  `torch.autocast("cpu", dtype=torch.bfloat16)` nutzt AMX: große Matmuls ~6× schneller als fp32,
  reale Layer ~1,5–3×. → breite Matmuls, große Batches, wenig speichergebundene Ops.
* Trainingsbudget: einige Stunden Wall-Clock, geteilt zwischen STT, TTS-Akustikmodell, Vokoder.
  Alles muss **klein, schnell konvergierend und resumable** sein.
* Python 3.13, venv: `/home/user/.venv-stimme` (`source` nicht nötig: `/home/user/.venv-stimme/bin/python`).
* Netz: nur über Proxy; HuggingFace-Datasets sind erreichbar (Rohdaten liegen schon unter `$STIMME_DATA/raw`).

## 2. Daten (Lizenzen sauber halten)

| Zweck | Quelle | Lizenz | Ort |
|---|---|---|---|
| TTS | Thorsten-Voice **TV-2022.10-Neutral** (1 Sprecher, 12 451 Äußerungen, ~11 h, 44,1 kHz, Rode-Mikro, „natural speech flow“) | CC0 | `raw/thorsten/*.parquet` |
| STT | **Multilingual LibriSpeech Deutsch** (Hörbücher, 16 kHz Opus): train-Shards 4,17,30,43,56 (~155 h), dev, test | CC-BY-4.0 | `raw/mls_de/*.parquet` |
| Sprachmodell/Text | Wikipedia-DE (Shards 1 und 10) + MLS-Transkripte | CC-BY-SA / CC-BY | `raw/wiki_de/*.parquet` |

Parquet-Schema MLS: `audio{bytes(opus/ogg),path}, transcript, speaker_id, chapter_id, id, audio_duration, …`
Thorsten: `audio{bytes(wav?),path}, id, text, durationSeconds, microphone, style …`
(Schemata vor Gebrauch mit pyarrow prüfen – nicht raten.)

## 3. Pipeline-Überblick

```
TTS:  Text ─normalize→ ─g2p→ Phonem-IDs ─FS2-Akustikmodell→ Log-Mel (22,05 kHz) ─Vokoder→ Wellenform
                                   ▲ Dauer/Pitch/Energie-Adaptor (Dauern aus CTC-Aligner)
STT:  Wellenform(16 kHz) ─Log-Mel→ Conformer-CTC (BPE) ─Beam-Search + n-Gram-LM + Lexikon→ Text
                                                       └→ (optional) Recasing/Interpunktion
Server: FastAPI (OpenAI-kompatibel) + WebSocket-Streaming + Web-UI;  CLI: `stimme tts|stt|serve`
```

Designentscheidungen (begründet, bitte nicht stillschweigend ändern – bei Abweichung dokumentieren):

* **TTS-Akustikmodell: FastSpeech2-artig** (nicht-autoregressiv, robust, schnell trainierbar). Dauern kommen aus einem
  separaten **CTC-Aligner** (Mel → Phonem-CTC, Viterbi-Forced-Alignment), Pitch (F0) und Energie als Varianz-Adaptor.
* **Vokoder: Vocos-artig** (ConvNeXt-Backbone auf Mel-Frames → STFT-Magnitude+Phase → iSTFT; Loss: Multi-Res-STFT + Mel-L1,
  GAN-Feintuning optional). Schnell auf CPU (Echtzeit ≫ 1). **Fallback: schnelles Griffin-Lim** (für frühe End-to-End-Tests).
* **STT: Conformer-CTC**, Subsampling 8× (80-ms-Frames), BPE-Vokabular (~512, selbst implementiert), SpecAugment,
  bf16-Training. Dekodierung: CTC-Prefix-Beam-Search mit **eigenem Kneser-Ney-n-Gram-LM** (Wikipedia+MLS-Text) und Lexikon.
* **Kein Code-Transfer von Fremdmodellen**; alles selbst implementiert (Tokenizer, LM, Decoder, Aligner, Vokoder).

## 4. Konstanten (nur aus `stimme/config.py` importieren!)

* TTS-Audio: `sr=22050, n_fft=win=1024, hop=256, n_mels=80, fmin=0, fmax=11025`.
  Log-Mel = `ln(clamp(mel_magnitude, 1e-5))` (Betrags-Spektrogramm, Slaney-Mel mit Flächennormierung, `center=True` mit Reflect-Padding `n_fft//2` → `n_frames = n_samples//hop + 1`).
  Der Vokoder konsumiert **rohe** Log-Mels (keine Dataset-Normalisierung); das Akustikmodell normalisiert intern und denormalisiert am Ausgang.
* STT-Audio: `sr=16000, n_fft=512, win=400, hop=160, n_mels=80, fmin=20, fmax=7600`, natürlicher Log (+Floor 1e-6).
* CTC-Konvention überall: **Blank-ID = 0**, echte Token ab 1.

## 5. Öffentliche Schnittstellen (jeder Agent implementiert genau diese Signaturen)

### `stimme.audio`  (Besitzer: Daten-Agent TTS)
```python
audio.io.load_audio(path_or_bytes, sr: int | None=None) -> tuple[np.ndarray(float32, mono), int]   # Opus/FLAC/WAV, resample via scipy.signal.resample_poly
audio.io.save_wav(path, wav: np.ndarray, sr: int)                                                   # 16-bit PCM
audio.features.tts_mel(wav) -> torch.Tensor[n_frames, 80]     # wav: float32 [-1,1] bei 22050 Hz; n_frames = len//hop + 1
audio.features.stt_fbank(wav) -> torch.Tensor[n_frames, 80]   # wav bei 16000 Hz
audio.features.griffin_lim(logmel: Tensor[T,80], n_iter=60) -> np.ndarray   # Fallback-Vokoder (Mel→linear per pinv/NNLS, dann Fast-GL)
audio.f0.extract_f0(wav, sr=22050, hop=256) -> np.ndarray[n_frames]  # eigener F0-Tracker (z. B. YIN/pYIN-artig), 0 = stimmlos
```

### `stimme.text`  (Besitzer: Text-Agent; BPE/Transkript-Norm: Daten-Agent STT)
```python
text.normalize.normalize(text: str) -> str          # TTS-Frontend: Zahlen/Ordinale/Datum/Uhrzeit/Währung/Einheiten/Abkürzungen/Symbole → Wörter; Interpunktion .,;:!?- bleibt
text.phonemes.SYMBOLS: list[str]; PAD=0; N_SYMBOLS      # Spezial: <pad>, <unk>, <sp>(Wortgrenze), Interpunktion als Pausen-Symbole
text.g2p.to_phonemes(normalized_text: str) -> list[str]  # regelbasiertes deutsches G2P (+Ausnahmelexikon)
text.g2p.text_to_ids(text: str) -> list[int]             # = ids(to_phonemes(normalize(text)))
text.stt_norm.normalize_transcript(text: str) -> str     # STT-Ziele: klein, nur a-zäöüß + Leerzeichen, Ziffern→Wörter
text.bpe.BPETokenizer.train(texts, vocab_size)/.encode(str)->list[int]/.decode(list[int])->str/.save(p)/.load(p)   # ID 0 = Blank (CTC), eigenes BPE
```

### `stimme.stt`
```python
stt.recognizer.Recognizer.load(model_dir=None, use_lm=True) -> Recognizer        # Standard: MODELS/"stt"
Recognizer.transcribe(wav: np.ndarray, sr: int) -> TranscribeResult             # .text, .words[(wort,start_s,end_s,konfidenz)], .duration_s
Recognizer.stream() -> StreamingSession                                          # .feed(pcm16/float chunk, sr) -> Partial(text, is_final); .finalize() -> TranscribeResult
stt.lm.NGramLM (Kneser-Ney, Training aus Textdateien, Binärformat, score(words)); stt.decoder.CTCBeamSearch(lm, lexicon)
stt.eval: wer(refs, hyps), cer(refs, hyps)
```

### `stimme.tts`
```python
tts.synth.Synthesizer.load(model_dir=None, vocoder="neural"|"griffinlim", lang=None) -> Synthesizer       # Standard: MODELS/"tts"; lang="en": MODELS/"tts_en" (englische Stimme, docs/TTS_ENGLISH.md)
Synthesizer.synthesize(text: str, speed: float=1.0, pitch_shift: float=0.0) -> np.ndarray       # float32 mono @22050
Synthesizer.stream(text: str, **kw) -> Iterator[np.ndarray]                                    # satzweise Chunks für niedrige Latenz
Synthesizer.sr == 22050
```

### `stimme.server` / `stimme.cli`
```
POST /v1/audio/speech          {input, voice="thorsten"|"ljspeech" (sonst HTTP 400), response_format="wav|pcm|mp3|opus|flac", speed}  -> Audio (mp3/opus/flac via ffmpeg-Subprozess)
POST /v1/audio/transcriptions  multipart: file, response_format=json|text|verbose_json                    -> {"text": ...}
WS   /v1/realtime/stt          binär PCM16-Mono-16kHz-Frames rein; JSON {type:"partial"|"final", text, ...} raus
GET  /  (Web-UI: Text eintippen → Sprache; Mikrofon → Text live)     GET /health   GET /v1/models
CLI: stimme tts "Text" -o out.wav | stimme stt datei.wav | stimme serve --port 8000 | stimme info
```
`stimme tts … --lang en` = englische Stimme. Text-Frontend je Sprache: `stimme.text.frontend.get_frontend(lang)` (de = Phoneme/G2P, en = Zeichen, docs/TTS_ENGLISH.md).
Server und CLI müssen **ohne trainierte Gewichte starten** (klare deutsche Fehlermeldung bzw. Fallback), damit sie unabhängig testbar sind.

## 5b. Schnittstellen zwischen den Trainings-/Inferenz-Modulen (verbindlich)

### STT
```python
# stimme/stt/model.py  (Besitzer: STT-Modell-Agent)
build_model(cfg: dict) -> torch.nn.Module        # Conformer-CTC; .subsampling:int (=8), .vocab_size:int
model(x: Tensor[B,T,80], x_len: LongTensor[B]) -> (logits: Tensor[B,T',V], out_len: LongTensor[B])   # x bereits mit feat_mean/std normalisiert; log_softmax macht der Aufrufer
load_inference(path, device="cpu") -> (model.eval(), meta: dict)      # meta: feat_mean[80], feat_std[80], vocab_size, subsampling, bpe_file, git/Trainingsinfo
# Checkpoint: {"config": {"model": {...}, "features": {...}}, "state_dict": ..., "meta": {...}}
# stimme/stt/decoder.py  (Besitzer: LM/Decoder-Agent)
@dataclass DecodeResult: text: str; tokens: list[int]; frames: list[int]  # Frame-Index (Encoder-Frames) des ersten Emissions-Frames je Token; score: float
greedy_decode(logp: np.ndarray[T,V], tokenizer) -> DecodeResult
CTCBeamSearch(tokenizer, lm: NGramLM | None=None, beam_size=24, lm_weight=0.5, word_bonus=1.0, token_prune=-10.0).decode(logp) -> DecodeResult
# stimme/stt/lm.py
NGramLM.load(path) / .save(path) / NGramLM.train(corpus_files, vocab_size, order=3, prune=...) ; .score(history: tuple[str,...], word: str) -> float (ln)
```
### TTS
```python
# stimme/tts/vocoder.py  (Besitzer: Vokoder-Agent)
build_vocoder(cfg) -> nn.Module   # forward(logmel[B,T,80]) -> wav[B,(T-1)*256]
load_vocoder(path=None, device="cpu") -> Vocoder;  Vocoder.mel_to_wav(logmel: np.ndarray|Tensor[T,80]) -> np.ndarray(float32)[(T-1)*256]
# stimme/tts/model.py  (Besitzer: TTS-AM-Agent)
build_acoustic_model(cfg) -> nn.Module;   load_acoustic_model(path, device="cpu") -> AcousticModel
AcousticModel.infer(ids: LongTensor[1,N], speed=1.0, pitch_shift=0.0, ...) -> logmel: Tensor[T,80]   # rohe Log-Mel (denormalisiert)
# Dauer-Format (Besitzer: Aligner-Agent), 1:1 zu text_to_ids(manifest.text), Summe == n_frames der Äußerung:
tts/dur.u16 (flaches uint16-Memmap)  +  tts/dur_index.jsonl: {"id", "offset", "n"}
tts/f0.f16 / tts/energy.f16: float16-Memmaps [Σ n_frames], an mel_offset ausgerichtet (Besitzer: Audio/Daten-Agent)
```
Länge der Vokoder-Ausgabe: `(T-1)*hop` (iSTFT mit center=True-Konvention, passend zu `tts_mel`: `n_frames = n_samples//hop + 1`).

## 6. Datenformate (`$STIMME_DATA`)

* `tts/manifest.jsonl`: `{id, text, split: train|val|test, n_samples, wav_offset, n_frames, mel_offset}`
  `tts/wav22k.i16` (np.memmap int16, konkateniert), `tts/mel.f16` (memmap float16 `[Σ n_frames, 80]`), `tts/meta.json` (Statistik, Mel-Mean/Std, Splits).
  Split: ~120 Val, ~120 Test (deterministisch, nach ID-Hash), Rest Train.
* `tts/align/<id>.npy` bzw. `tts/durations.*`: Phonemdauern (Frames) je Äußerung (Aligner-Ausgabe), `tts/f0.f16`/`energy.f16` Frame-Ebene.
* `stt/{train,dev,test}.jsonl`: `{id, text(normalisiert), speaker, n_frames, offset}`, `stt/fbank.u8` (uint8-quantisiertes Log-Mel, Skalierung in `stt/meta.json`),
  `stt/bpe.json`. STT-Train ≈ 100–150 h, Dev/Test je ≤ 1000 Äußerungen (zufällig, fester Seed, sprecherdisjunkt zu Train).
* `text/lm_corpus.txt` (normalisiert, ein Satz pro Zeile), `text/*.arpa|*.bin` (LM).
* `runs/<name>/…`: Trainingsläufe (`log.txt`, `metrics.jsonl`, `ckpt_last.pt`, `ckpt_best.pt`, `stdout.log`, `pid`).

Checkpoint-Format: `torch.save({"config": dict, "state_dict": ..., "meta": {...}}, path)` – Inferenz rekonstruiert das Modell **nur** aus `config`.
Release-Gewichte (fp16/inference-only, klein genug für git, <90 MB je Datei) nach `models/stt/…` und `models/tts/…` exportieren.

## 7. Trainings-Konventionen (jeder Trainer)

`python -m stimme.<stt|tts>.train* --run NAME --threads N [--max-hours H] [--resume]`
* schreibt nach `runs/NAME/`; **atomare** Checkpoints (tmp + rename) mindestens alle ≤10 min; **SIGTERM-sicher**; `--resume` setzt Optimizer/Scheduler/Datenposition fort;
* `--max-hours` plant den LR-Schedule (Warmup + Cosine/One-Cycle) auf die **Zeit**, nicht auf Epochen; Wall-Clock-basiert, damit das Budget exakt genutzt wird;
* bf16-Autocast für Forward (Gewichte/Optimizer fp32, CTC-/STFT-Losses in fp32), `torch.set_num_threads(--threads)`;
* Logging: eine Zeile pro ~30 s (Step, Loss(es), LR, Samples/s, Restzeit) + `metrics.jsonl`;
* Datenlader: Memmap + längensortierte Buckets, kein Worker-Overhead der CPU frisst (max. 1 Worker oder inline).

## 8. CPU-Policy für Entwicklung (4 Kerne gehören allen!)

* Entwicklungs-/Smoke-Tests: **`OMP_NUM_THREADS=1`/`torch.set_num_threads(1)`**, Läufe ≤ 2 min, winzige Daten.
* Lange Läufe, Benchmarks > 2 min und **jedes echte Training** nur über `scripts/run_bg.sh <name> <threads> <cmd…>` und nur nach Absprache (Orchestrator vergibt Thread-Budgets).
* Nie mehr als 1 gleichzeitiger Datenaufbereitungs-Prozess pro Agent; `nice -n 10` für Datenjobs.

## 9. Qualität & Evaluation

* **STT:** WER/CER auf `stt/dev` (greedy und mit LM), getrennt nach Sprechern; Ziel: möglichst niedrig; ehrlich berichten.
* **TTS (objektiv, da Hören nicht möglich):** (a) Mel-Cepstral-Distortion/Mel-L1 auf Val mit Referenz-Dauern, (b) **Round-Trip-WER** (TTS → eigenes STT) auf `tests/data/prompts_de.txt`,
  (c) Global-Variance-Verhältnis (Über-Glättung), F0-Statistik (Mittel/Std/Konturvarianz), (d) Spektrogramm-PNGs visuell prüfen, (e) Echtzeitfaktor.
* Jede Komponente: **pytest-Tests**, CLI-Beispiel, Abschnitt in `docs/`.

## 10. Code-Konventionen

* Python ≥3.11, Typannotationen, keine Abhängigkeit von Netzwerkzugriff zur Laufzeit.
* Bezeichner Englisch; Docstrings/Kommentare/CLI-Texte/UI/Doku **Deutsch**, kurz und nur wo nötig.
* Jeder Agent besitzt **nur seine Pfade** (siehe Abschnitt 5); fremde Dateien nur lesen. Gemeinsames (config.py, pyproject.toml) nur nach Rücksprache/Minimaländerung.
* Keine Git-Commits durch Agenten (Orchestrator committet).
* Zufall deterministisch (feste Seeds), Pfade über `stimme.config`.
