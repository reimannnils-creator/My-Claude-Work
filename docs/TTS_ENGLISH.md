# English voice ("ljspeech")

A second, English TTS voice next to the German one ("thorsten"). Same architecture, same code, same rules: **every weight is
trained here from scratch or warm-started from our own German weights; no pretrained third-party model, no pronunciation
dictionary, no downloaded G2P**. Library code, public datasets and plain rule code are used.

| | German (default) | English |
|---|---|---|
| Voice id (`voice` field) | `thorsten` | `ljspeech` |
| Python | `Synthesizer.load()` | `Synthesizer.load(lang="en")` |
| CLI | `stimme tts "Guten Morgen"` | `stimme tts "Good morning" --lang en` |
| Weights | `models/tts/{am.pt,vocoder.pt,vocoder_sf.pt}` | `models/tts_en/{am.pt,vocoder_sf.pt}` |
| Data | Thorsten TV-2022.10-Neutral (CC0, 11.2 h, male) | LJSpeech 1.1 (public domain, 23.9 h, female), HF `MikhailT/lj-speech` |
| Input symbols | 64 phonemes from rule-based G2P | 37 **characters** (`a-z`, `'`, `<sp>`, `, . ? ! ; : -`) |

Status and honest limits are in section 8. **Nothing here was listened to by the author of this document (no audio output is
available in the build environment); every quality statement is a metric or a spectrogram, see section 7.**

## 1. Data (`scripts/prepare_tts_data.py --lang en`)

The German data pipeline was generalised, not forked: `--lang en --source ljspeech` reads `$STIMME_DATA/raw/ljspeech/*.parquet` and
writes `$STIMME_DATA/tts_en/` in exactly the format of `tts/` (`manifest.jsonl`, `wav22k.i16`, `mel.f16`, `f0.f16`, `energy.f16`,
`meta.json`; `docs/DATEN_TTS.md`). The German path (`--source thorsten`, the default) is unchanged and its shard caches stay valid.

* Source: `MikhailT/lj-speech` (CC-BY-4.0 packaging of the public-domain LJSpeech), 8 parquet shards, 3.8 GB, columns
  `file, spoken_text, normalized_text, audio`. `normalized_text` already spells out numbers and most abbreviations
  (`1835` -> `eighteen thirty-five`), so it is used as the transcript. The audio is already 22.05 kHz (no resampling).
* Result: **13 100 utterances, 23.92 h, nothing rejected** (filters: 0.8-20 s, 5-28 chars/s, not silent, not clipped). Splits by
  `sha1(id)`: 12 900 train / 100 val / 100 test. Utterances are 1.1-10.1 s (median 6.8 s), 15.2 chars/s.
* F0 (same tracker, range 55-400 Hz): voiced train frames mean **211.9 Hz**, std 51.5, p1 126.8, p99 355.0 Hz, 64.1 % voiced. The
  range check is fine: p99 is far below the 400 Hz ceiling, only 0.08 % of voiced frames are >= 395 Hz and 0.03 % <= 60 Hz.
* Loudness is much higher than Thorsten (mean RMS -23.7 dBFS vs -34.1); the vocoder sees raw log-mels, so no handling was needed.
* The raw parquet files and the `_work/` shard cache were deleted after conversion; `tts_en/` is 4.7 GB (wav 3.8, mel 1.2, f0/energy 0.015 each).
* Rebuild (3 min on 4 cores): download the 8 shards from
  `https://huggingface.co/datasets/MikhailT/lj-speech/resolve/main/data/full-0000N-of-00008-<hash>.parquet` into
  `$STIMME_DATA/raw/ljspeech/`, then
  `scripts/run_bg.sh prep_tts_en 4 nice -n 5 python scripts/prepare_tts_data.py --lang en --source ljspeech --stage all --workers 4`.

## 2. Text frontend (`stimme/text/frontend.py`, `stimme/text/en/`)

`stimme.text.frontend.get_frontend(lang)` returns a small `Frontend` object (symbols, `n_symbols`, `pad/unk/sp`, punctuation/pause ids,
`normalize`, `text_to_ids`, `source_hash`). `"de"` wraps the unchanged German modules, `"en"` the new English ones.
`stimme.tts.aligner.set_language(lang)` (or the `--lang` option of every training/eval CLI) selects it for the modules that call
`text_api()`; the default is German, so every old call behaves as before (the German frontend hash that keys the ID cache is
byte-identical, see `tests/test_tts_english.py`).

* **Symbols** (`en/symbols.py`, 37): `<pad> <unk> <sp> , . ? ! ; : - ' a..z`. The first ten IDs equal the German ones, so `<sp>` = 2,
  the pause/punctuation ID sets, the `wrap_ids` convention (`<sp> ... <sp>`) and the duration format are shared. Input is
  *characters*: the model learns spelling -> sound itself (as in Tacotron-style character TTS). No dictionary, no G2P.
* **Normaliser** (`en/normalize.py`, written from scratch): cardinals/ordinals, years (`1984` -> `nineteen eighty four`, `2005` ->
  `two thousand five`), decimals, thousands separators, currency (`$5.50` -> `five dollars and fifty cents`, `$1.2M`), percent,
  times (`7:15 p.m.`, `7:00` -> `seven o'clock`), dates (`March 5th, 2023`, ISO and US numeric), fractions, ranges, units (`5 km`),
  temperatures, phone numbers, `#`, titles and abbreviations (`Mr. Dr. Prof. St. Gen. Messrs. etc. e.g. i.e. vs.`; `St.` = Saint before a
  name, Street after a word), symbols (`& @ + = %`), URLs/e-mails, acronyms and initials as letter names (`FBI` -> `eff bee eye`; words such
  as NASA stay words), Roman numerals after a capitalised name (`Henry VIII` -> `the eighth`), accents folded (`café` -> `cafe`),
  quotes dropped, brackets and dashes -> comma pauses, hyphens inside words -> space, punctuation runs merged. The output keeps
  upper case and capitalises sentence starts (the sentence splitter `textsplit.py` needs capitals); `to_chars` lower-cases when
  encoding. Letter names (`bee`, `see`) are *spellings*, not pronunciations.
* Behaviour on the training corpus: 0 `<unk>`, 0 digits left, 1347 of 13 100 transcripts change only because the normaliser expands
  `Mr.`, `i.e.`, `etc.`, `MSS.` etc. (as the speaker read them); 3 000 random-string fuzz inputs never raise.
* Heuristics with known limits: year-vs-quantity for 4-digit numbers (`1500 people` -> quantity, `in 1500` -> year), acronym
  spelling vs. word (fixed list of words), `St.`, long digit strings (>= 7 digits, no commas) are read digit by digit. Words the
  character model has never seen are spelled by the model's own guess; see section 8 for the measured effect.
* No exception list for irregular words was added: the evidence did not call for one (section 7).

## 3. Aligner (`train_aligner --lang en`)

Character-CTC aligner, same 1.29 M-parameter architecture as the German one. Only the output layer depends on the symbol inventory,
so `--init $STIMME_DATA/runs/aligner2/ckpt_best.pt` (the German aligner) copies 104 of 108 tensors (everything except `out.*` and the mel statistics, which come from
the English data). Settings: 0.85 h on 2 threads, batch 3 500 frames, lr 1e-3 (cosine on wall-clock time), checkpoints every 200 s.

| minutes | Val PER (greedy CTC, character level) |
|---|---|
| 5 | 35.5 % |
| 10 | 28.3 % |
| 15 | 24.3 % |
| 20 | 22.4 % |
| 25 | 20.0 % |
| 30 | 19.0 % |
| 35 | 17.1 % |
| 40 | 16.2 % |
| 45 | 15.9 % |
| **51 (end)** | **15.7 %** (test 15.1 %) |

The German aligner needed 75 min from scratch to reach 19.5 %; the warm-started English one passed that after ~30 min. (No
scratch-vs-warm aligner comparison was run; the claim is only "warm-started reached 15.7 % in 51 min".)
Durations (`extract_durations --lang en`, DP method, 392 s): 13 100 utterances, **13 063 ok**, 37 flagged (greedy PER > 0.35,
listed with reason in `dur_errors.jsonl`). Checks (`dur_report.json`): sums equal `n_frames`, lengths equal `len(wrap_ids(ids))`, no
gaps; real pauses are 18x quieter than speech frames (`<sp>`/punctuation energy 1.3 vs 24.6); sampled alignment plots look right
(`$STIMME_DATA/tts_en/dur_plots/`). The priors per symbol class are the German phonetic ones applied to letters (vowel letters 65 ms,
...), so the *shape* of per-letter durations is prior-driven, as documented in `docs/TTS_ALIGNER.md`.

## 4. Acoustic model (`train_am --lang en [--init models/tts/am.pt]`)

Same FastSpeech2-style model (12.4 M parameters, `configs/tts_am_en.json` = `tts_am_main.json` with 4-minute checkpoints/validation).
Only `embed.weight` depends on the symbol inventory. `--init` copies every other tensor from the German `am.pt` (138 of 142);
mel/F0/energy statistics come from the English data (the predictors work in z-scored units, so the female pitch level is just a
different mean). The new embedding is initialised from the embeddings of similar German symbols (`<sp>`, punctuation, and
letter -> similar German phoneme, `train_am.EN_LETTER_INIT`); `--embed-init random` skips that.

**Warm vs scratch** (1 thread each, same seed/config, same wall time, 12 min; Val = 60 utterances, mel-L1 in ln units):

| | teacher-forced mel-L1 | free (synthesis-path) mel-L1 | F0 corr | dur MAE (frames) |
|---|---|---|---|---|
| scratch, 12.3 min | 0.646 | 0.954 | 0.45 | 1.35 |
| **warm start, 12.5 min** | **0.573** | **0.934** | **0.48** | **1.34** |

Warm start was chosen (the run directory `runs/am_en_scratch_cmp` is kept). 

**Run** (`am_en`, 2 threads after the comparison, ~6 000 frames/s; the 12-minute arms are part of the 2.27 h): 10 170 steps = 6.4 epochs of the 12 865
usable training utterances (35 of 13 100 dropped: aligner `ok = False`). Validation (60 utterances, EMA weights, every 4 min):

| trained | teacher-forced mel-L1 | free (synthesis path) mel-L1 | dur MAE [frames] | F0 corr |
|---|---|---|---|---|
| 0.5 h | 0.528 | 0.885 | 1.27 | 0.504 |
| 1.0 h | 0.505 | 0.857 | 1.23 | 0.532 |
| 1.5 h | 0.494 | 0.849 | 1.20 | 0.538 |
| **1.85 h (best, released)** | **0.4905** | **0.8472** | 1.19 | 0.533 |
| 2.27 h (end) | 0.490 | 0.850 | 1.19 | 0.517 |

**The model stopped improving after ~1.5 h**: the free-path mel-L1 is flat from 1.5 h on and the pitch correlation slowly falls (the pitch predictor starts to
over-fit, the decoder does not). The run was therefore stopped about 9 minutes early (`ckpt_best.pt`, step 8 246, is exported). More epochs of the same
configuration would not help; more data/capacity/regularisation might. Released file: `models/tts_en/am.pt` (24.98 MB, fp16, `meta["lang"] = "en"`).

**Test split (100 utterances, `eval_tts --lang en`; reference durations unless stated; mel-L1 in ln units):**
mel-L1 0.834 (free-path F0/energy), **MCD 6.08 dB**, F0 RMSE 3.45 st, F0 correlation 0.554, voiced accuracy 0.881, GV ratio 0.900 (generated/real,
< 1 = over-smoothing; 0.864 for free-running synthesis), free-running duration MAE 1.21 frames (14 ms; phones 1.02, pauses 2.0), free/real length ratio 0.955.
F0 per utterance, real vs neutral model: mean 207.6 vs 205.9 Hz, std 3.96 vs 2.65 st, frame-to-frame std 1.12 vs 0.68 st: **the neutral model's contour is
about a third too flat** (regression to the mean), which the "natural" preset corrects (section 7). German reference at the end of its (longer) run: free mel-L1 0.767,
F0 corr 0.63 – different speaker, not directly comparable.

## 5. Vocoder (`train_vocoder`, source-filter type `sf`)

Source-filter vocoder (`model.type = "sf"`, `docs/TTS_VOKODER.md` §10; 8.1 M parameters; it generates the harmonics from F0 and learns only the envelope and
phase). `configs/vocoder_sf.json` unchanged. Four sequential runs, each warm-started from the previous one, starting from the **German SF vocoder**
(`runs/vocoder_sfgan`; the F0 input is `ln(f0/125)`, the net adapted to 212 Hz in minutes):

| run | stage / data | steps | wall time | val mel-L1 (real mel + real F0, EMA) |
|---|---|---|---|---|
| `vocoder_en_mel` | mel, real LJSpeech mels (+noise/blur augmentation), lr 4e-4 | 8 548 | 1.2 h (2 thr) | 0.193 at 2 min -> **0.160** |
| `vocoder_en_gan` | GAN (spectrogram discriminator), real mels | 3 991 | 0.95 h (2 thr) | 0.168 |
| `vocoder_en_am1` | GAN, 50 % acoustic-model mels (+ predicted F0) from a 1-h AM snapshot (`make_am_mels.py --lang en`) | 3 815 | 0.9 h (2 thr) | 0.169 |
| `vocoder_en_am2` | GAN, 50 % mels of the **final** AM | 3 197 | 0.6 h (3 thr) | 0.167 |

**Weight interpolation (the released file).** After `am2` the harmonic structure of the output on acoustic-model mels had dropped sharply while the
GAN-on-real-mels model was too clean (measured with `scripts/vocoder_preview.py --mel-source`, harmonic excess at the output's *own* F0; the recordings have 10.1 dB):

| vocoder | harm. excess own F0 [dB], on AM mels | mel-L1 vs recording, AM mels | MR-STFT sc |
|---|---|---|---|
| `vocoder_en_gan` (real mels only) | 14.1 (too comb-like) | 0.903 | 1.12 |
| `vocoder_en_am2` | 5.4 (noisy/smeared) | 0.815 | 0.87 |
| blend 0.3 gan + 0.7 am2 | 9.2 | 0.834 | 0.91 |
| blend 0.5 | 12.3 | 0.872 | 1.02 |
| **released: 0.35 gan + 0.65 am2** | **10.1** | 0.843 | 0.93 |

The two checkpoints share an initialisation (sibling fine-tunes), the metric moves smoothly and monotonically with the weight, and 0.35 reproduces the recording's
harmonic contrast on AM mels (10.10 vs 10.14 dB). **This choice was made by that one metric; it was not listened to.** The un-blended `runs/vocoder_en_am2/ckpt_last.pt`
is the alternative if the blend sounds worse (`python -m stimme.tts.vocoder export <ckpt> --out models/tts_en/vocoder_sf.pt`).

Released `models/tts_en/vocoder_sf.pt` (16.3 MB, fp16). Resynthesis of 12 validation utterances from real mel + real F0: mel-L1 0.171, MR-STFT sc 0.295 / mag 0.613,
F0 correlation 0.999 (9 cent error), voicing agreement 0.979, GV ratio 0.999, harmonic excess 11.2 dB at own F0 (recording 10.2), real-time factor 38x (1 thread).

## 6. Using it

```python
from stimme.tts.synth import Synthesizer
syn = Synthesizer.load(lang="en")                 # models/tts_en/{am.pt,vocoder_sf.pt}, "natural" preset
wav = syn.synthesize("It will rain in the north tonight.")   # float32, 22 050 Hz
```
`Synthesizer.load(model_dir=...)` reads the language from `am.pt`'s `meta["lang"]` (older German files have none -> `de`).
The "natural" preset is per language (`synth.NATURAL_PRESETS`).

```bash
stimme tts "The train to Boston leaves at seven fifteen." --lang en -o train.wav
curl -s localhost:8000/v1/audio/speech -H 'Content-Type: application/json' \
     -d '{"input": "Good morning!", "voice": "ljspeech", "response_format": "wav"}' -o good.wav
curl -s localhost:8000/v1/models      # "voices": ["thorsten", "ljspeech"], per-voice state in "voice_info"
```
* `voice` accepts `thorsten` (default) and `ljspeech`; **any other value is HTTP 400** (`code: unknown_voice`, the message lists the valid voices).
  This replaces the old behaviour of silently accepting arbitrary OpenAI voice names. Applies to `/v1/audio/speech` and `/v1/audio/speech/stream`; the
  response header `X-Voice` reports the voice used.
* The English engine loads lazily on first use. If `models/tts_en` is missing, `ljspeech` requests get HTTP 503 `tts_en_missing`; German is unaffected, and
  `/health` (`voices`) / `/v1/models` (`voice_info`) show per-voice state.
* Web UI: a "Stimme / Voice" selector above the text box. It switches the example sentences (English set for `ljspeech`), the text language attribute,
  and sends `voice` with each request; the choice is remembered in `localStorage`. Strings of the new control are bilingual/English, the rest of the UI is still German.

## 7. Evaluation

No audio was listened to. What was measured:

1. **Acoustic model** (section 4): mel-L1, MCD 6.08 dB, F0/duration errors, GV ratio on the test split.
2. **Vocoder** (section 5): resynthesis metrics on real mels, harmonic structure on AM mels, spectrogram PNGs (`$STIMME_DATA/preview/vocoder_en_final_{gt,am}/*.png`).
3. **Prosody calibration** (`scripts/calibrate_prosody.py`, 60 val texts, free-running; real recordings: F0 std 4.05 st, frame-to-frame std 1.21 st, voiced-frame energy std 0.68 z):

   | pitch_scale / pitch_noise | F0 std [st] | delta std [st] | | energy_scale | energy std |
   |---|---|---|---|---|---|
   | 1.0 / 0 (neutral) | 2.64 | 0.68 | | 1.0 | 0.58 |
   | 1.35 / 0.3 | 3.92 | 1.09 | | 1.3 | 0.75 |
   | 1.5 / 0.3 | 4.36 | 1.21 | | 1.5 | 0.87 |

   The "natural" preset for English is `pitch_scale 1.4, pitch_noise 0.3, energy_scale 1.15, dur_noise 0.15, speed_scale 0.96` (F0 std ~4.1 st and energy std ~0.66 match the
   recordings; `speed_scale` removes the 4.5 % too-fast total duration of the duration predictor, free/real length ratio 0.955-0.961 -> ~1.0). `speed_scale` is a new
   `SynthOptions` field (default 1.0, German unchanged). The German preset values were found by listening; these English values were set from statistics only.
4. **Intelligibility proxy without ears** (`scripts/roundtrip_aligner.py`): the English CTC aligner (trained on real speech only) is used as a crude character recogniser on
   the synthesis: greedy-CTC character error rate against the input text.

   | input | aligner PER |
   |---|---|
   | real recordings, 60 val utterances | 19.4 % |
   | **synthesis of the same 60 val texts** (104 chunks, final models, natural preset) | **23.5 %** (token-weighted) |
   | synthesis of 40 new prompts (`tests/data/prompts_en.txt`, 45 chunks; out of the LJSpeech domain: questions, dialogue, times, prices) | 27.9 % |

   So the synthesis is read by the aligner about 4 points worse than natural speech on in-domain text and 9 points worse on out-of-domain text. The result is almost
   independent of the vocoder (4 vocoders: 23.3-23.8 %), i.e. it measures the acoustic model/text side, not naturalness. Earlier snapshot for comparison: an AM after 1 h of training scored 27.2 % on the 40 prompts (final AM 27.9-28.4 %, i.e. no gain from the second hour - consistent with the validation plateau).
5. **Irregular words:** 31 irregular frequent words (`one said people enough through colonel yacht Wednesday island ...`) and 27 regular control words were synthesised in a carrier
   sentence and read back by the aligner: exact word hit 19 % vs 11 % (the aligner is a weak word-level reader at 15.7 % PER, but the irregular set is *not* worse than the control).
   **No evidence of a systematic irregular-word problem, so no exception list was added** (as asked, only on evidence). This does not prove the words sound right.
6. Speed: real-time factor 0.034 on one core (acoustic model 0.011, vocoder 0.022); `stimme tts` end to end 0.03.
7. Tests: `tests/test_tts_english.py` (32 tests, normaliser, symbols, frontend switch, German hash unchanged, aligner language switch, warm start, `Synthesizer(lang="en")`,
   language from model metadata, speed_scale, CLI option), new server tests (400 for unknown voices, 503 for missing English weights, per-voice engines, `/v1/models`, `/health`), one new
   UI test (voice selector). Whole suite: `pytest -q -m "not ui"` 1543 passed, 3 skipped; `pytest -m ui tests/ui/test_ui.py` 33 passed.

Four example sentences (natural preset, final weights) are written by the commands in the report; spectrograms look like clean voiced speech with plausible pauses, F0 mean 209-222 Hz.

## 8. Limits (read this)

* **Nothing was listened to.** Pronunciation of any word that is not frequent in LJSpeech is the model's own guess from its spelling. Expect errors for names, foreign words and
  unusual spellings (`Stimme` is read as an English word). Character input also means no stress/part-of-speech information: heteronyms (`read`, `lead`, `wind`) get one reading.
* **Single female speaker, one reading style:** LJSpeech is formal non-fiction read by one person; dialogue, questions and exclamations are rare in the data (the 6
  question marks in the first shard), so question intonation and expressiveness are weak. Out-of-domain prompts score worse in the round-trip proxy (27.9 % vs 23.5 %).
* The prosody predictors regress to the mean (neutral F0 std 2.6 st vs 4.0 st in the data) and saturate/over-fit after ~1.5 h; the preset compensates statistically (random smooth
  F0 noise and a contour stretch) - this is not learned expressiveness. `speed_scale 0.96` is a global tempo fix.
* Duration targets come from a weak aligner (15.7 % char PER, DP with phonetic *priors designed for German phoneme classes applied to letters*), so word-internal timing is
  approximate; silent letters and digraphs are spread over their letters.
* Normaliser limits (section 2). Numbers with more than 15 digits and digit strings of >= 7 digits without commas (phone numbers) are read digit by digit; `1500 people` is a quantity but `1500` after most other words is read as a year.
* The vocoder release is a **weight interpolation** chosen by one harmonic-structure metric (section 5); the plain `am2` checkpoint is the fallback.
* English weights are separate files (`models/tts_en/`); the server loads the English engine lazily (first request ~2 s). The UI chip row still shows only the German engine's state;
  per-voice state is in `/health` and the voice option labels (`weights missing`).
* The warm-started aligner/AM could carry German phonetic biases (e.g. embedding initialisation from German phonemes); a scratch AM was only run for 12 minutes (it was behind then),
  never to convergence, so the benefit of warm starting at the end of training is unmeasured.
* Parts verified only by metrics (not by ear): everything about audio quality, pronunciation, prosody and the choice of the vocoder blend and prosody preset.

## 9. Rebuild everything

```bash
cd /home/user/My-Claude-Work; PY=/home/user/.venv-stimme/bin/python; D=$STIMME_DATA
# 1 data (section 1), then:
scripts/run_bg.sh aligner_en 2 $PY -m stimme.tts.train_aligner --run aligner_en --threads 2 --max-hours 0.85 --lang en \
    --data-dir $D/tts_en --d-model 128 --layers 3 --c-front 64 --dropout 0 --batch-frames 3500 --lr 0.001 --ckpt-every-s 200 \
    --init $D/runs/aligner2/ckpt_best.pt                       # German aligner as warm start (any aligner with these shapes works)
$PY -m stimme.tts.extract_durations --ckpt $D/runs/aligner_en/ckpt_best.pt --lang en --data-dir $D/tts_en --threads 2 --plots 6
# 2 acoustic model (2 threads, 2.4 h) and, in parallel, 3 vocoder stage mel (2 threads, 1.2 h)
scripts/run_bg.sh am_en 2 $PY -m stimme.tts.train_am --config configs/tts_am_en.json --run am_en --threads 2 --max-hours 2.4 \
    --lang en --data $D/tts_en --init models/tts/am.pt
scripts/run_bg.sh vocoder_en_mel 2 $PY -m stimme.tts.train_vocoder --run vocoder_en_mel --threads 2 --max-hours 1.2 --stage mel \
    --config configs/vocoder_sf.json --data $D/tts_en --init $D/runs/vocoder_sfgan/ckpt_last.pt --set optim.lr=0.0004
# 3 vocoder: gan on real mels, then gan on acoustic-model mels (needs AM mels: scripts/make_am_mels.py --lang en --data $D/tts_en --ckpt $D/runs/am_en/ckpt_best.pt --out $D/runs/am_mels_en2)
scripts/run_bg.sh vocoder_en_gan 2 $PY -m stimme.tts.train_vocoder --run vocoder_en_gan --threads 2 --max-hours 0.95 --stage gan \
    --config configs/vocoder_sf.json --data $D/tts_en --init $D/runs/vocoder_en_mel/ckpt_last.pt
scripts/run_bg.sh vocoder_en_am2 3 $PY -m stimme.tts.train_vocoder --run vocoder_en_am2 --threads 3 --max-hours 0.6 --stage gan \
    --config configs/vocoder_sf.json --data $D/tts_en --init $D/runs/vocoder_en_am1/ckpt_last.pt --mel-source $D/runs/am_mels_en2
#    (am1 = the same command on mels of a 1-h AM snapshot, 0.9 h). Release = 0.35*vocoder_en_gan + 0.65*vocoder_en_am2 (EMA state_dicts averaged).
$PY -m stimme.tts.train_am export --run am_en --out models/tts_en/am.pt
$PY -m stimme.tts.vocoder export <blended ckpt, or $D/runs/vocoder_en_am2/ckpt_last.pt> --out models/tts_en/vocoder_sf.pt
```
Resume after a restart: `scripts/resume_all.sh` (uses `scripts/jobs_active.sh`, adds `--resume`).
