# STT-Benchmark und Lernexperimente (Conformer-CTC auf 4 CPU-Kernen)

Alle Zahlen sind gemessen, nicht geschätzt. **Wichtiger Vorbehalt:** Während aller Messungen liefen auf derselben Maschine andere Agenten
(Datenaufbereitung, Vokoder-/Aligner-Training, LM-Bau), `loadavg` lag bei 10-14 auf 4 Kernen. Wand-Zeiten sind damit
stark verrauscht. Deshalb wird als Hauptmetrik **Audio-Sekunden je CPU-Sekunde** (`time.process_time`, Trainingsschritt inkl.
Vorwärts-/Rückwärtslauf, CTC, AdamW) angegeben; sie hängt kaum von der Kernzuteilung ab (aber noch von Cache/SMT-Konkurrenz,
Wiederholungen streuen ±5-10 %). Wo Messungen wiederholt wurden, steht die Spanne in Klammern.

Messaufbau (`python -m stimme.stt.bench`): ein Prozess je Messung, bf16-Autocast, Vokabular 512, Dropout 0,05, keine
InterCTC, Äußerungen à 15 s, Median über 5 Schritte nach 1-2 Warmup-Schritten; Zufallsdaten (Durchsatz hängt nicht vom Inhalt ab).
Basis = d_model 256, 12 Layer, 4 Köpfe, Conv-Kernel 15, Subsampling 8x, Batch 8000 Frames (80 s Audio), 1 Thread.

## 1. Durchsatz und Speicher

| Variante | Params | Audio-s je CPU-s | rel. zu Basis | Audio-s/s (Wand) | Spitzen-RSS | Messungen | Last |
|---|---:|---:|---:|---:|---:|---:|---:|
| base d256 L12 sub8 1T | 18.9 M | 79 (73-86) | 1.00 | 35 | 1.04 GB | 2 | 11.8 |
| threads=2 | 18.9 M | 66 (64-68) | 0.83 | 27 | 1.03 GB | 2 | 11.1 |
| threads=4 | 18.9 M | 50 (49-51) | 0.63 | 23 | 1.03 GB | 2 | 11.4 |
| d_model=192 (heads 4) | 10.7 M | 104 (99-108) | 1.31 | 44 | 0.82 GB | 2 | 12.1 |
| d_model=320 (heads 4) | 29.4 M | 61 (61-61) | 0.77 | 26 | 1.29 GB | 2 | 11.9 |
| layers=8 | 12.8 M | 109 (109-110) | 1.38 | 52 | 0.84 GB | 2 | 12.2 |
| layers=16 | 24.9 M | 60 (60) | 0.76 | 22 | 1.22 GB | 1 | 11.1 |
| sub=4 ([2,2]) | 18.7 M | 40 (39-42) | 0.51 | 17 | 1.29 GB | 2 | 12.1 |
| sub=6 ([2,3]) | 18.7 M | 66 (64-68) | 0.83 | 27 | 1.09 GB | 2 | 12.4 |
| sub=12 ([2,2,3]) | 18.9 M | 105 (103-107) | 1.33 | 47 | 0.93 GB | 2 | 13.0 |
| bf16 off | 18.9 M | 45 (43-48) | 0.57 | 20 | 1.28 GB | 2 | 12.6 |
| dropout 0 | 18.9 M | 79 (79) | 1.00 | 30 | 1.00 GB | 1 | 13.3 |
| conv_norm none | 18.9 M | 72 (72) | 0.91 | 23 | 1.02 GB | 1 | 13.4 |
| conv_norm batch | 18.9 M | 66 (66) | 0.83 | 21 | 1.05 GB | 1 | 14.1 |
| pos none | 18.9 M | 84 (84) | 1.06 | 31 | 1.03 GB | 1 | 13.7 |
| conv kernel 9 | 18.9 M | 83 (83) | 1.05 | 26 | 1.03 GB | 1 | 14.3 |
| conv kernel 31 | 18.9 M | 69 (69) | 0.87 | 24 | 1.03 GB | 1 | 14.0 |
| attn sdpa | 18.9 M | 70 (70) | 0.89 | 28 | 1.02 GB | 1 | 13.6 |
| sub4 attn sdpa | 18.7 M | 41 (41) | 0.51 | 16 | 1.28 GB | 1 | 13.3 |
| sub4 attn manual | 18.7 M | 42 (42) | 0.53 | 14 | 1.33 GB | 1 | 13.1 |
| InterCTC@6 | 19.0 M | 81 (81) | 1.02 | 28 | 1.04 GB | 1 | 13.4 |
| batch_frames=4000 | 18.9 M | 63 (63) | 0.79 | 30 | 0.86 GB | 1 | 9.9 |
| batch_frames=16000 | 18.9 M | 95 (95) | 1.20 | 42 | 1.33 GB | 1 | 9.8 |
| batch_frames=32000 | 18.9 M | 105 (105) | 1.33 | 45 | 1.95 GB | 1 | 11.1 |

Lesehilfe: „Audio-s je CPU-s“ = Trainings-Audiosekunden pro verbrauchter CPU-Sekunde (hoch = schnell). „rel.“ = Faktor zur Basiszeile.
Die Wand-Spalte (Audio-s/s) ist bei Last 10-14 nicht aussagekräftig.

Erkenntnisse:

* **bf16/AMX**: 1,75x schneller als fp32 (45 vs. 79 Audio-s/CPU-s). Reines bf16-Matmul erreicht 0,8-1,1 TFLOP/s je Thread, fp32 nur 45-140 GFLOP/s (8-18x langsamer).
* **Subsampling**: 4x kostet 2x die Zeit der 8x-Basis (0,51), 6x ca. 1,2x (0,83), 12x spart 25 % (1,33). Weniger als proportional, da Frontend,
  Optimizer, CTC und Datenpfad fest anfallen.
* **Breite/Tiefe**: d=192 (10,7 M) 1,31x, d=320 (29,4 M) 0,77x; 8 Layer 1,38x, 16 Layer 0,76x. Breitere Matmuls nutzen die AMX-Einheiten besser:
  +55 % Parameter (d=320 vs. 256) kosten nur ca. +30 % Zeit.
* **Batch**: 4000 Frames 0,79x; 8000 1,00; 16000 1,20; 32000 1,33 (Spitzen-RSS 0,86 / 1,04 / 1,33 / 1,95 GB). Größere Batches amortisieren
  Elementweises und Optimizer; Preis sind weniger Updates je Audiostunde (wichtig beim Anlaufen, siehe 3.).
* **Komponenten**: RoPE kostet ca. 6 % (`pos=none` 1,06), Conv-Kernel 9/15/31: 1,05/1,00/0,87, selbstgebaute maskierte BatchNorm 0,83 (langsamer als
  LayerNorm, daher nicht Standard), Poolmaske-Dropout ca. 0-12 % (`F.dropout` dagegen ~35 %, siehe unten), Attention: explizites bmm bis 256 Frames
  ca. 10 % schneller als der SDPA-Flash-Kernel, bei 375 Frames (4x) gleichauf, InterCTC kostet <3 % (innerhalb der Messstreuung).
* **Threads (CPU-Zeit-Effizienz bei Last)**: 1 Thread 79, 2 Threads 66 (0,83), 4 Threads 50 (0,63) Audio-s/CPU-s -> entspräche einem Speed-up von ca. 1,7x (2T) bzw. 2,5x (4T) bei freien Kernen.
  Bei etwas ruhigerer Maschine (loadavg 3,5, Hauptkonfiguration 6x, 12 000 Frames): 1 Thread 72 (Spitze 82), 2 Threads 97 (Spitze 109), 4 Threads 91 Audio-s/s
  (Wand) – mehr als 2 Threads lohnen bei geteilter Maschine nicht.
* **OpenMP-Wartepolitik unter Last** (wichtig!): Bei loadavg 14 auf 4 Kernen lieferte 2 Threads mit Standard-Politik **7 Audio-s/s**, mit `OMP_WAIT_POLICY=PASSIVE`
  **31** (1 Thread: 27). Wiederholung bei loadavg ~5-6 (Hauptkonfiguration, 12 000 Frames, 2 Threads): Standard **21,3 s/Schritt = 6 Audio-s/s**,
  `GOMP_SPINCOUNT=20000` 4,0 s/Schritt (30 Audio-s/s), `PASSIVE` **1,8-1,9 s/Schritt (62-66 Audio-s/s)**. `train.py` setzt PASSIVE deshalb vor dem
  torch-Import selbst (per Umgebungsvariable überschreibbar). Bei wirklich freien Kernen kostet PASSIVE etwas Latenz je parallelem Bereich (nicht isoliert gemessen).
* **Überbuchung**: Bei insgesamt ca. 7 lauffähigen Threads auf 4 Kernen bekommt ein „2-Thread“-Prozess nur ca. **1,0 Kerne** (gemessen: CPU-Zeit/Wand-Zeit 0,97-0,99,
  `ps`: 100 %). Dann ist 2 Threads kaum schneller als 1 Thread (62-66 vs. 72-82 Audio-s/s bei 1 Thread, loadavg ~4). Der Hauptlauf profitiert von 2 Threads nur, wenn der
  Orchestrator ihm 2 Kerne tatsächlich freihält.
* **torch.compile**: Statische Form (Dropout 0): 225 s Kompilierzeit, danach 77 Audio-s/CPU-s, also **kein Gewinn** gegenüber eager (79).
  Mit dynamischen Formen (`dynamic=True`, Frame-Budget-Batches haben je Schritt andere B und T) war nach ~14 Minuten (1 Thread, belastet) noch kein erster
  Schritt fertig. Nicht verwendet (Messung wiederholbar mit `bench.py --compile 1`).
* **Dropout**: `F.dropout` (bernoulli_) verbrauchte 34 % der CPU-Zeit eines Schritts (Profil), der Masken-Pool in `FastDropout` <1 %.
  Gemessen mit 2 Threads: 84 Audio-s/s vorher, 128 (beste 140) nachher (Last in beiden Fällen moderat, aber nicht identisch).

### Reale Schleife

`train.py` mit der Hauptkonfiguration (6x, d=256, L=12, 12 000 Frames, **2 Threads**, loadavg 5-6, Prozess bekam ca. 1,0 Kerne): **54-67 Audio-s/s** über 10 Minuten
(inkl. EMA, Daten-Prefetch, Dev-Eval), Daten-Wartezeit 0 % (Prefetch-Thread reicht). Das entspricht ca. 55-65 Audio-s je CPU-s und passt zur Mikrobenchmark-Effizienz.
Während dieses 12-Minuten-Versuchs (Seed 1, LR-Plan auf 12 min gestaucht) blieb das Vollmodell erwartungsgemäß auf dem Blank-Plateau (CTC/Token 5,2, Dev-CER 100 %),
ohne Instabilität (Grad-Norm 1-2,5, kein NaN). Spitzen-RSS ca. 3,0 GB inkl. Memmap-Seiten (Modell/Aktivierungen ca. 1,3 GB).

### AMX-Auslastung (Operator-Mikrobenchmarks, 1 Thread, bester von 3 Läufen; `python -m stimme.stt.bench --probe`)

| Operator (Form 1520 x K x N, d=256) | Messwert | Einordnung |
|---|---:|---|
| bf16 Matmul 256x1024 / 1024x256 / 256x256 | 831 / 806 / 1095 GFLOP/s | AMX, sehr gut |
| fp32 Matmul gleiche Formen | 59 / 45 / 142 GFLOP/s | 8-18x langsamer |
| `nn.Linear` 256->1024 autocast, Vor+Rückwärts | 104 GFLOP/s (bei 4096 Zeilen unbelastet: 560-620) | Casts, Transponierungen, Gradienten verwässern den Gewinn |
| Elementweises Add bf16 | 19 GB/s | speichergebunden |
| SiLU bf16 / LayerNorm bf16 | 5,6 / 5,5 GB/s | sehr schlecht (nicht fusioniert) |
| Depthwise-Conv1d k=15 | 1,0 GFLOP/s (bf16), 0,6 (fp32) | 3 Größenordnungen unter Matmul |
| SDPA-Flash CPU bf16 / manuelles bmm | 30 / 15 GFLOP/s | klein, aber nicht dominant |
| `F.dropout` bf16 | 0,15 GB/s | katastrophal (daher Masken-Pool) |

Profil eines Trainingsschritts (d=256, L=12, 8x, 1 Thread, belastet): Matmul-Familie (`mm`, `addmm`, `bmm`) zusammen nur ca. 31 % der CPU-Zeit,
Faltungen (Depthwise, Vor+Rückwärts) ca. 10 %, der Rest (ca. 55-60 %) sind elementweise Ops, Kopien/Casts (`copy_` 8 %), SiLU, LayerNorm-Rückwärts,
Softmax, Masken. Breite Matmuls laufen gut, alles Elementweise/LayerNorm/Depthwise ist teuer. Konsequenzen im Modell: wenige, breite Layer statt vieler schmaler;
Dropout als Pool-Maske mit `addcmul` in den Residual-Add fusioniert; keine inneren FFN-Dropouts; Attention-Variante je nach Länge.

## 2. Lernexperimente (echte Daten, Dev-CER pro Trainingszeit)

**Aufbau.** Gleicher Datenteil für alle Läufe: 45,0 h (11 901 Äußerungen) aus dem fertig aufbereiteten MLS-Material (die Daten-Pipeline lief noch, daher
Teilstück), Dev = 300 Äußerungen von 4 **sprecherdisjunkten** Held-out-Sprechern (200 feste davon werden ausgewertet, greedy, EMA-Gewichte, EMA-Zerfall 0,99).
Alle Läufe: Proxy-Modell **d=160, 8 Layer, 4 Köpfe** (5 M Parameter), 1 Thread, `train.clock=cpu` (Fortschritt = CPU-Zeit, fair trotz
Maschinenlast), **12 CPU-Minuten**, Batch 8000 Frames, LR 2e-3, Warmup 6 %, SpecAugment mild startend, Seed 1, Konfiguration `configs/stt_proxy.json`.
Proxy statt Hauptmodell, weil das Rechenbudget für 12-Minuten-Läufe des 19-M-Modells nicht reicht (es würde das Blank-Plateau, s. u., nicht verlassen).
Der Experimentkorpus wurde aus den bereits fertigen Teilstücken (`stt/parts`) des Daten-Agenten zusammengesetzt, BPE 256/512/1024 mit `stimme.text.bpe` auf
deren Text gelernt, Normalisierung aus den Trainings-Frames berechnet. Das ist nur ein Entwicklungs-Hilfsmittel; **weitere Experimente laufen direkt auf dem
fertigen `$STIMME_DATA/stt`** (Dev ist dort sprecherdisjunkt, `--data-dir` entfällt).

| Lauf (alle 12 CPU-min) | Subsampling / BPE | InterCTC | Schritte | Audio gesehen | Dev-CER | Dev-WER | Dev-CTC/Token | Ende des Plateaus |
|---|---|---|---:|---:|---:|---:|---:|---:|
| `expP_s6b256_ni` | 6x / 256 | nein | 1211 | 22,6 h | **58,5 %** | 91,6 % | 3,36 | 6,8 min |
| `expP_s12b1024_ni` | 12x / 1024 | nein | 1986 | 37,2 h | 67,5 % | 89,5 % | 4,72 | 4,9 min |
| `expP_nointer` | 8x / 512 | nein | 1358 | 25,4 h | 69,9 % | 92,7 % | 4,37 | 7,4 min |
| `expP_s6b256` | 6x / 256 | @4 (0,3) | 1035 | 19,3 h | 82,2 % | 96,5 % | 4,29 | 8,9 min |
| `expP_base` | 8x / 512 | @4 (0,3) | 1318 | 24,6 h | 99,8 % | 100 % | 5,48 | nicht verlassen |
| `expP_deep_ni` | 8x / 512, d=112, 16 Layer | nein | 1081 | 20,2 h | 100 % | 100 % | 5,65 | nicht verlassen |

„Ende des Plateaus“ = erste Evaluation mit Dev-CER < 99 %. CTC/Token ist nur innerhalb eines Vokabulars vergleichbar.
Kurven (Dev-CER und Dev-CTC über CPU-Minuten): ![Kurven](stt_bench_curves.png)

**Beobachtungen und Deutung (mit Vorsicht).**

1. **Blank-Plateau.** Alle Läufe verharren zunächst bei CER 100 % (nur Blanks); der Ausstieg kam nach 5-9 CPU-Minuten (ca. 600-1000 Schritte, ca. 10-15 h
   Audio). Bei 12-Minuten-Läufen ist daher vor allem die *Geschwindigkeit des Anlaufens* messbar, nicht das Endergebnis. Für den 6-h-Lauf ist das Plateau
   (geschätzt 15-30 Minuten bei 2 Threads, abgeleitet aus der Schrittzahl der Proxy-Läufe) vernachlässigbar, aber **der größte Risikofaktor**: bleibt der Lauf darin hängen, geht Zeit verloren (siehe Kontrollpunkte unten).
2. **InterCTC verzögerte das Verlassen des Plateaus in beiden Paarvergleichen** (8x/512: 99,8 % vs. 69,9 %; 6x/256: 82,2 % vs. 58,5 %). Beide Paare
   unterscheiden sich nur durch InterCTC, aber Seed-Rauschen beim Plateau-Ausstieg ist nicht ausgeschlossen (je 1 Lauf). Konsequenz: Hauptlauf **ohne** InterCTC;
   `optim.inter_start_frac` erlaubt später einen verzögerten Start (nicht getestet).
3. **6x/BPE 256 schlägt 8x/BPE 512 bei gleicher CPU-Zeit klar** (58,5 % vs. 69,9 % Dev-CER), obwohl es pro Audiosekunde ca. 20 % mehr kostet
   (es sah 11 % weniger Audio). **12x/BPE 1024** ist ungefähr gleichauf mit 8x/512 (67,5 % vs. 69,9 %) bei 46 % mehr gesehenem Audio, bringt also
   keinen Vorteil pro Rechenzeit. Einschränkung: Einzelläufe (der Zeitpunkt des Plateau-Ausstiegs ist zufallsbehaftet), gemessen ist das frühe Lernen eines kleinen Modells; die Langzeit-Rangfolge kann abweichen.
4. **Tief und schmal (d=112, 16 Layer) startet deutlich langsamer** (Plateau nach 12 min nicht verlassen) – nicht empfehlenswert. Zusammen mit dem Benchmark
   (breite Matmuls sind effizienter) spricht alles für wenige breite Layer.
5. **Breite vs. Tiefe im Hauptmodell** (d=320/8 Layer vs. d=256/12 vs. d=192/16) wurde **nicht** trainiert (zu teuer); nur der Durchsatz ist gemessen (Tabelle).

## 3. Empfehlung für den Hauptlauf

`configs/stt_main.json`: Conformer-CTC **d=256, 12 Layer, 4 Köpfe, FFN x4, Conv-Kernel 15, RoPE, LayerNorm im Conv-Modul**, **Subsampling 6x (`[2,3]`, 60 ms)**,
**BPE 256**, **kein InterCTC**, Dropout 0,05, SpecAugment (2 x 10 Bänder, 2 x ≤40 Frames, Stärke 0,3 -> 1 in den ersten 30 % der Zeit), AdamW
(β2 0,98, Weight-Decay 0,01), **LR 1,5e-3** (Warmup 3 %, Cosine auf 2 %), Clipping 5, **Batch 12 000 Frames (120 s)**, EMA 0,999. 18,6 M Parameter,
Export fp16 ca. 37 MB. **Abweichung von ARCHITEKTUR.md** (dort 8x/BPE ~512): begründet durch Abschnitt 2, Punkt 3; 8x/512 ist per
`--set model.strides=[2,2,2] --set data.bpe=bpe_512.json` jederzeit wählbar.

```bash
cd /home/user/My-Claude-Work
scripts/run_bg.sh stt_main 2 /home/user/.venv-stimme/bin/python -m stimme.stt.train \
  --config configs/stt_main.json --run stt_main --threads 2 --max-hours 6
# nach Abbruch/Neustart: denselben Befehl mit --resume anhängen (Daten-Konfiguration dabei nicht ändern)
```

* **Erwartung**: abhängig von der Kernzuteilung. Mit 2 tatsächlich freien Kernen ca. **105 Audio-s/s** (abgeleitet: Mikrobenchmark 6x, 2 Threads: 97-109 bei loadavg 3,5;
  8x-Messung bei fast leerer Maschine: 128) -> 6 h ≈ 2,3 M Audio-Sekunden ≈ **6-7 Epochen** über 97 h (3279 Batches je Epoche, ca. 19 000 Schritte).
  Bei Überbuchung wie während dieser Messungen (loadavg 5-6) real nur **55-65 Audio-s/s** -> 6 h ≈ 1,3 M s ≈ **3,5-4 Epochen**. Die zeitbasierte Planung beendet den Lauf in
  beiden Fällen pünktlich; mit weniger Epochen sollte `--max-hours` eher größer gewählt werden.
* **Speicher**: ca. 1,3-1,5 GB RSS (Modell, Aktivierungen) + bis 3 GB evictierbarer Page-Cache (Memmap). Checkpoints: `ckpt_last` ca. 300 MB, `ckpt_best` ca. 76 MB.
* **Kontrollpunkte** (Log `runs/stt_main/log.txt`, `metrics.jsonl`): Das Blank-Plateau (Dev-CTC/Token ≈ 5,2, CER 100 %) sollte nach spätestens ca. 40-60 Minuten verlassen
  sein (Schätzung aus den Proxy-Läufen; Dev-CER < 99 %, CTC/Token klar < 5). Falls nicht: Lauf stoppen und mit `--set optim.lr=0.0008` (oder `--set data.max_frames=8000`) neu starten.
  Eine Erwartung für spätere Dev-CER-Werte ist nicht belegt (nur Proxy-Läufe); der Verlauf in `metrics.jsonl` ist maßgeblich.
* Dev-CER wird alle 10 Minuten auf 200 festen Dev-Äußerungen (EMA, greedy) geschrieben (`eval` in `metrics.jsonl`); Export: `python -m stimme.stt.export --ckpt runs/stt_main/ckpt_best.pt`.

## 4. Reproduktion

```bash
# Batch-Durchsatz einer Variante (1 Messung = 1 Prozess)
OMP_WAIT_POLICY=PASSIVE python -m stimme.stt.bench --d_model 256 --layers 12 --strides 2,3 --threads 2 --batch_frames 12000
python -m stimme.stt.bench --probe --threads 1        # Operator-Mikrobenchmarks
# Lernexperiment (Proxy, 12 CPU-min, ohne InterCTC)
scripts/run_bg.sh expP_x 1 python -m stimme.stt.train --config configs/stt_proxy.json --run expP_x --threads 1 --max-hours 0.2 \
  --data-dir <Experimentkorpus> --set data.bpe=bpe_256.json --set 'model.strides=[2,3]'
```
