# STT-Akustikmodell: Conformer-CTC (Training, Export, Schnittstelle)

Stand: Implementierung und Tests fertig. Messwerte, Lernexperimente und die Konfigurationsempfehlung (`configs/stt_main.json`:
d=256, 12 Layer, **6x-Subsampling, BPE 256, ohne InterCTC**, 18,6 M Parameter) stehen in [`STT_BENCH.md`](STT_BENCH.md). Alles ist von Grund auf
gebaut (keine Fremdgewichte). Endgüte des Hauptlaufs ist zum Zeitpunkt dieser Doku noch **nicht** gemessen.

## Überblick

```
Log-Mel [B,T,80] (normalisiert) ─Subsampling (strided Conv1d, 80 Mel-Bänder = Kanäle)→ [B,T/s,d]
  → N × Conformer-Block (Macaron-FFN · Self-Attention mit RoPE · Depthwise-Conv · Macaron-FFN, Pre-LN)
  → LayerNorm → Linear → CTC-Logits [B,T',V]      (Blank = ID 0, BPE-Vokabular aus stimme.text.bpe)
        └ optional: InterCTC-Kopf nach Block N/2 (Hilfsverlust, hilft beim schnellen Anlaufen)
```

Dateien (`stimme/stt/`): `model.py` (Modell, `build_model`, `load_inference`, `ctc_loss_sum`), `data.py` (Memmap, Bucket-Batches,
Prefetch-Thread, synthetisches Test-Korpus), `augment.py` (SpecAugment, Tempo), `train.py`, `eval.py` (WER/CER, Greedy),
`export.py`, `bench.py` (Durchsatz-Mikrobenchmark). Konfigurationen: `configs/stt_*.json`. Tests: `tests/test_stt_model.py`,
`tests/test_stt_train.py`.

## Modell (`model.py`)

* **Frontend**: gestapelte `Conv1d(kernel 3, stride s_i)` mit SiLU, Mel-Bänder als Eingangskanäle, danach `Linear → d_model`.
  `strides` ist frei wählbar (`[2,2,2]` = 8x/80 ms, `[2,3]` = 6x, `[2,2]` = 4x, `[2,2,3]` = 12x). Ausgabelänge je Stufe `ceil(L/s)`
  (`out_len` im Rückgabewert). Das ist erheblich billiger als Conv2d-Subsampling.
* **Attention**: RoPE (`pos="rope"`), Key-Padding-Maske. Implementierung wählt automatisch: bis `attn_auto_T`=256 Encoder-Frames
  eine explizite bmm-Variante (auf der CPU schneller), darüber `F.scaled_dot_product_attention`.
* **Conv-Modul**: Pointwise+GLU → Depthwise-Conv (`conv_kernel`, ungerade) → Norm → SiLU → Pointwise. `conv_norm`:
  `"layer"` (Standard, framewise, trivial padding-korrekt), `"batch"` (selbst gebaute BatchNorm, Statistiken nur über gültige
  Frames, Laufstatistik für Inferenz) oder `"none"`. Vor der Depthwise-Conv wird das Padding auf 0 gesetzt, damit Randframes
  exakt wie bei einer einzeln verarbeiteten Äußerung gerechnet werden.
* **Padding-Invarianz** (getestet, fp32 < 1e-4): dieselbe Äußerung allein oder gepaddet im Batch liefert dieselben Logits.
* **InterCTC** (`inter_ctc_layer=k`): LayerNorm+Linear-Kopf nach Block k; Verlust mit Gewicht `optim.inter_weight` (0,3), optional erst ab
  `optim.inter_start_frac` der Trainingszeit. `inter_ctc_feedback=true` führt die Zwischen-Posteriors in den Strom zurück (Self-Conditioned CTC).
  **Im Hauptlauf aus**: In den Proxy-Experimenten verzögerte InterCTC das Verlassen des Blank-Plateaus (STT_BENCH.md §2).
* **Stochastic Depth** (`stochastic_depth=p`): Layer-Drop auf Batch-Ebene (spart Rechenzeit), linear steigend bis `p`. Standard 0.
* **Dropout**: `FastDropout` mit vorberechnetem Masken-Pool, im Residual-Add per `addcmul` fusioniert (nur Residual-Dropout, kein innerer
  FFN-Dropout). `F.dropout` (bernoulli_) kostete auf der CPU gemessen ~35 % der Schrittzeit, der Pool <1 %.
* **bf16**: Aufrufer nutzt `torch.autocast("cpu", torch.bfloat16)`; Gewichte/Optimizer fp32; CTC-Verlust und Log-Softmax in fp32
  (`ctc_loss_sum`). Kein fp16.
* Initialisierung: Xavier, Blank-Bias des Kopfs +1.

### Schnittstelle (ARCHITEKTUR.md §5b, unverändert)

```python
from stimme.stt.model import build_model, load_inference
model, meta = load_inference("models/stt/model.pt", device="cpu")   # fp16-Datei -> fp32-Modell, .eval()
logits, out_len = model(x, x_len)    # x [B,T,80] bereits mit meta["feat_mean"/"feat_std"] normalisiert; log_softmax macht der Aufrufer
# model.subsampling (z. B. 8), model.vocab_size; Encoder-Frame = 10 ms * subsampling
```

Zusätze (abwärtskompatibel): `model(x, x_len, return_aux=True)` liefert zusätzlich `{"inter_logits": ...}`;
`load_inference(path, device, dtype)`; `build_model` akzeptiert die Vollkonfiguration `{"model": {...}}` oder nur den Modellteil.
Normalisierung: `x = (log_mel - meta["feat_mean"]) / meta["feat_std"]`. Für Inferenz-Speed `torch.autocast("cpu", torch.bfloat16)`
verwenden (AMX); Dev-Evaluation im Training läuft ebenfalls so.

Checkpoint: `{"config": {"model","features",("train")}, "state_dict", "meta"}`; `meta` enthält `feat_mean`, `feat_std`, `vocab_size`,
`subsampling`, `bpe_file` (`"bpe.json"`, im Exportordner mitkopiert), `bpe_src`, `q_min/q_step`, `n_params`, `dev` (CER/WER/CTC des letzten Evals), `step`,
`train_hours`.

## Daten (`data.py`, `augment.py`)

* Memmap auf `stt/fbank.u8`; Dequantisierung `x = q*q_step+q_min` und Normalisierung mit Mittel/Std aus `meta.json` in **einem** affinen Schritt.
* **Bucket-Batches**: nach Länge sortiert (mit ±`sort_jitter` Rauschen je Epoche), Frame-Budget `max_frames` (= B · längste Äußerung, inkl.
  Padding), Reihenfolge der Batches je Epoche gemischt. Äußerungen, für die CTC nicht machbar wäre (zu wenige Encoder-Frames für
  Token + Wiederholungen), werden schon beim Aufbau verworfen.
* **Deterministisch/resume-fähig**: Plan und Augmentierung hängen nur von (Seed, Epoche, Batch-Index) ab. Resume setzt exakt an
  (Epoche, Batch) fort (getestet: bitgleiche Batches nach Resume).
* **Prefetch-Thread** bereitet Batches in NumPy vor (Hauptthread rechnet währenddessen); im Training gemessen < 1 % Wartezeit.
* **SpecAugment** (Frequenz-/Zeitmasken) mit `strength` (0..1), das im Trainer von `strength_start` auf 1 gerampt wird
  (`augment.ramp` = Anteil der Trainingszeit): im Unteranpassungs-Regime mild beginnen. Optional **Tempo-Perturbation** auf
  Merkmalsebene (`tempo_prob`, `tempo_range`; Zeitachsen-Interpolation, billig, Standard aus).
* Kein Datenleck: Train/Dev/Test sind sprecherdisjunkt (Daten-Agent), `STTCorpus` lädt je Split nur dessen jsonl; Test prüft ID-Disjunktheit.

## Training (`train.py`)

```bash
scripts/run_bg.sh stt_main 2 python -m stimme.stt.train --config configs/stt_main.json --run stt_main --threads 2 --max-hours 6
# Fortsetzen nach Unterbrechung (gleicher Befehl + --resume); Overrides: --set optim.lr=0.0015 --set model.d_model=192
```

* **Zeitbasierter LR-Plan**: Fortschritt = verbrauchte Trainingszeit / `--max-hours` (über Resume kumuliert, Wall-Clock inkl.
  Eval/Checkpoints). Linearer Warmup (`warmup_frac`), dann Cosine bis `final_lr_frac`·lr. Das Training endet exakt nach `--max-hours`.
  `train.clock="cpu"` nutzt stattdessen CPU-Zeit/Threads (faire Vergleiche bei belasteter Maschine); `train.schedule_steps=N` einen
  schrittbasierten Plan (Tests).
* AdamW (β2=0,98, Weight-Decay nur auf Matrizen), Gradient-Clipping (5,0), Accumulation (`optim.accum`), **EMA** der Gewichte
  (`ema_decay` 0,999 mit Anlauf-Schedule); Eval und Export nutzen EMA. Verlust = CTC-Summe / Anzahl Ziel-Token (stabil bei variabler Batchgröße).
* **Checkpoints** atomar (tmp + rename): `ckpt_last.pt` alle `ckpt_every_min` (10) Minuten und beim Beenden (enthält Roh-Gewichte,
  Optimizer, Datenposition, RNG, verbrauchte Zeit), `ckpt_best.pt` bei bestem Dev-CER (nur EMA, direkt exportierbar). In beiden steht unter
  `state_dict` das EMA-Modell, also ist jeder Checkpoint mit `load_inference` ladbar.
* **SIGTERM/SIGINT**: aktueller Schritt wird beendet, `ckpt_last.pt` geschrieben, Exit 0 (`--resume` setzt fort).
* Logging alle ~30 s nach `log.txt`/stdout, `metrics.jsonl` (Typ `train`: Loss, LR, Grad-Norm, Audio-s/s, Datenwartezeit; Typ `eval`:
  Dev-CER/WER/CTC pro Token). Periodische Dev-Evaluation (EMA, greedy) auf 200 festen Dev-Äußerungen (erste nach `eval_first_min`,
  danach alle `eval_every_min` Minuten). Am Ende `summary.json` und bei regulärem Zeitende `DONE`.
* OpenMP: `train.py` setzt `OMP_WAIT_POLICY=PASSIVE` (vor dem torch-Import), falls nicht gesetzt. Bei überbuchten Kernen bricht
  der Durchsatz mit Spin-Wait sonst massiv ein (siehe STT_BENCH.md).

## Evaluation und Export

```bash
python -m stimme.stt.eval --ckpt $STIMME_DATA/runs/stt_main/ckpt_best.pt --split dev --threads 2 --examples 8   # greedy, je Sprecher
python -m stimme.stt.export --ckpt $STIMME_DATA/runs/stt_main/ckpt_best.pt                                     # -> models/stt/model.pt + bpe.json
```

* `stimme.stt.eval`: `wer(refs, hyps)`, `cer(refs, hyps)` (Korpus-Raten; Levenshtein bit-parallel mit Python-Ganzzahlen,
  Wort- und Zeichenebene, gegen DP getestet), `greedy_ids`, `evaluate(...)`. Die Greedy-Dekodierung ist bewusst eigenständig (nur Argmax).
* `export`: EMA-Gewichte → fp16, Trainings-/Optimizer-Zustand entfällt, `bpe.json` wird kopiert, `model_info.json` mit Größe
  (Ziel < 90 MB; d=256/L=12 ≈ 37-38 MB).

## Tests

`pytest tests/test_stt_model.py tests/test_stt_train.py` (≈ 1 min, 1 Thread): Formen/Längen für mehrere Strides,
Padding-Invarianz (Conv-Norm layer/batch/none, mit/ohne RoPE, mit InterCTC, fp32 und bf16), WER/CER inkl. Zufallsvergleich mit DP,
Greedy-Kollaps, Datenplan/Resume/Epochengrenze, SpecAugment, **CTC-Overfit** (winzige Daten in ~20 s auf 1 Thread Dev-CER < 10 %),
**Resume** (Gewichte nach Unterbrechung+Resume = ununterbrochener Lauf), SIGTERM-Checkpoint, Export-Roundtrip.

## Bekannte Grenzen

* Alle Aussagen zur Konfiguration beruhen auf kurzen Proxy-Läufen (kleines Modell, 12 CPU-Minuten, ein Seed je Variante) und Durchsatzmessungen
  auf einer stark belasteten Maschine; Endwerte (Dev-/Test-CER/WER) des Hauptlaufs sind offen.
* `torch.compile` brachte keinen Gewinn (statisch) bzw. kompilierte mit dynamischen Formen unbrauchbar lange; nicht verwendet.
* Die Greedy-Auswertung ist Argmax ohne LM; die Güte mit n-Gram-LM/Beam-Search misst der Decoder-Agent (`stimme.stt.decoder`).
* `--resume` setzt voraus, dass Daten-Konfiguration (`max_frames`, Seed, BPE, Korpus) unverändert bleibt; bei verlängertem `--max-hours`
  springt der LR-Plan (Fortschritt = Zeit / max-hours) entsprechend zurück.
