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
so `--init models-of-German-aligner` copies 104 of 108 tensors (everything except `out.*` and the mel statistics, which come from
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
TBD_AM_RESULTS

## 5. Vocoder (`train_vocoder`, source-filter type `sf`)

TBD_VOCODER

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

TBD_EVAL

## 8. Limits (read this)

TBD_LIMITS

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
# 3 vocoder: gan on real mels, then gan on acoustic-model mels (after the AM: scripts/make_am_mels.py --lang en)
...
$PY -m stimme.tts.train_am export --run am_en --out models/tts_en/am.pt
$PY -m stimme.tts.vocoder export $D/runs/vocoder_en_am2/ckpt_last.pt --out models/tts_en/vocoder_sf.pt
```
Resume after a restart: `scripts/resume_all.sh` (uses `scripts/jobs_active.sh`, adds `--resume`).
