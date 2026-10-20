# TTS-Vokoder (Log-Mel -> Wellenform)

Neuronaler Vokoder, **komplett von Grund auf auf der CPU trainiert** (kein vortrainiertes Modell, nichts heruntergeladen).
Er wandelt rohe Log-Mels (`stimme.audio.features.tts_mel`-Konvention, 22,05 kHz, 80 Bänder, hop 256) in eine Wellenform um und ist
die Komponente mit dem grössten Einfluss auf „klingt natürlich“.

Dateien: `stimme/tts/vocoder.py` (Modell + Inferenz), `stimme/tts/losses.py`, `stimme/tts/train_vocoder.py`,
`scripts/vocoder_preview.py`, `configs/vocoder_main.json`, `tests/test_tts_vocoder.py`.

## 1. Architektur (Vocos-artig)

```
Log-Mel [B,T,80] -> feste Normierung (x+7)/2,5 -> Conv1d(80->D, k=7) -> LayerNorm
  -> N x ConvNeXt-1D-Block: Depthwise-Conv(k=7) -> LayerNorm -> Linear(D->3D) -> GELU -> Linear(3D->D) -> Layer-Scale(1/N) -> Residual
  -> LayerNorm -> Linear(D -> 3*513)   [log-Betrag | Re | Im], fp32                      (Kopf, lokal je Frame)
  -> Betrag = exp(min(.., ln 1000));  Phase = (Re, Im)/|(Re, Im)| = cos/sin(atan2(Im, Re))   (Modus "direct", Standard)
  -> iSTFT (n_fft 1024, hop 256, Hann, center=True)  -> Wellenform [B, (T-1)*256]
```

* **Phasen-Parametrisierung `model.phase`**:
  * `"direct"` (**Standard**, Vocos): je Frame ein (Re, Im)-Paar, Phase = `atan2(Im, Re)` – technisch als Normierung `(Re, Im)/|(Re, Im)|` (= `cos/sin(atan2)`, ohne `atan2`-Kosten
    und ohne Sprung bei ±pi im Netzausgang). Mathematisch identisch zur Vorgabe „cos/sin-Paar -> atan2“.
  * `"if"` (Option, **nicht empfohlen**): das Netz sagt den Phasenvorschub je Frame (Abweichung von der Bin-Mittenfrequenz) voraus, die Phase entsteht per `cumsum` über die Zeit
    (`phase[t,k] = pi*k + 2*pi*((k*t*hop) mod n_fft)/n_fft + cumsum_t u[t,k]`; Test: Betrag nur in Bin 40, u=0 -> stationärer Sinus exakt bei 40*sr/1024). Idee: die absolute Phase
    einer Harmonischen ist ein Integral über den F0-Verlauf, das ein lokales Faltungsnetz nicht berechnen kann, der Vorschub (= Frequenz) schon (GANSynth-Argument). **Messung dagegen**
    (Abschnitt 5, Memorier-Test): `direct` lernte die Harmonischen schneller/besser (Mel-L1 0,067 vs. 0,135; F0-Korrelation 0,99 vs. 0,79 nach ~550 Schritten) -> Standard bleibt `direct`.
    Die Kumulation geschieht in `compose()` nach dem Zusammensetzen der Chunks (Chunking bleibt exakt); Checkpoints speichern das Feld `phase`.

* **Längenkonvention**: `n_frames = len//256 + 1` (`tts_mel`) <-> Ausgabelänge `(T-1)*256`. Rundlauf STFT -> iSTFT ist bis 2e-5 identisch (Test).
* **Präzision**: Backbone unter bf16-Autocast (AMX). Der Residualstrom bleibt fp32 (Layer-Scale-Parameter sind fp32 -> Promotion).
  Kopf (Linear), exp, Normierung, iSTFT und alle Verluste laufen in fp32 (bf16-Rundung des Log-Betrags wäre ~0,04 nepers).
* **Eingangsnormierung**: fester Skalar-Shift/Skalierung (`in_mean=-7`, `in_std=2.5`; Mittel der echten Thorsten-Log-Mels ~ -7). Das ist keine
  Datensatznormierung im Sinne von ARCHITEKTUR.md §4 – der Vokoder bekommt weiterhin **rohe** Log-Mels.
* **Empfangsbereich**: `(1+N)*3` Frames je Seite (N=8: 27 Frames = 313 ms). Das macht das Chunking exakt (siehe unten).
* Wahl `dim=384, N=8` -> 7,93 M Parameter (`if`-Kopf: 7,74 M) (Begründung/Messungen: Abschnitt 6).

## 2. Inferenz-API

```python
from stimme.tts.vocoder import load_vocoder
voc = load_vocoder()                     # Standard: models/tts/vocoder.pt; fehlt sie: RuntimeWarning + Griffin-Lim-Fallback
wav = voc.mel_to_wav(logmel)             # [T,80] ndarray|Tensor (roh, ln) -> float32[(T-1)*256] in [-1,1]
wav = voc.mel_to_wav(logmel, f0)         # optional f0 [T] in Hz (0 = stimmlos); wirkt nur bei Modellen mit model.f0_cond (siehe unten)
voc.is_fallback, voc.sr (22050), voc.hop (256), voc.meta (Trainingsinfo)
load_vocoder(path, device="cpu", precision="bf16"|"fp32", chunk_frames=400, allow_fallback=True)
build_vocoder(cfg)                       # cfg = Checkpoint-config oder flaches Dict -> nn.Module, forward([B,T,80]) -> [B,(T-1)*256]
```

* **Chunking ohne Nähte**: Lange Mels werden in Kernstücke (`chunk_frames`=400, ~4,6 s) mit je `receptive_radius` Kontext-Frames zerlegt;
  nur die Kern-Spektren werden übernommen, zusammengesetzt und **einmal** invertiert. Wegen des endlichen Empfangsbereichs ist das Ergebnis
  gleich der Verarbeitung am Stück (fp32: Abweichung <= 1e-4 relativ, getestet für Chunk 40/64/100; bf16: nur Rundung). Kein Überblenden nötig.
* **Optionale F0-Konditionierung** (`model.f0_cond`, Standard **aus**): 3 zusätzliche Eingangskanäle `ln(f0/125)/0,25 | stimmhaft | bekannt` (F0 aus `tts/f0.f16`, an `mel_offset` ausgerichtet).
  Das Training würfelt F0 je Segment mit p=0,25 weg (`bekannt`=0) und verrauscht es (glatter Jitter ≤ 3 %), damit das Modell auch ohne F0 funktioniert (`mel_to_wav(mel)` ohne `f0`).
  Gedacht als Rückfallebene, falls der Vokoder die Tonhöhe allein aus dem Mel nicht lernt (siehe Abschnitt 8); das Akustikmodell müsste dafür sein vorhergesagtes F0 mitliefern.
* **Fallback**: ohne Checkpoint `GriffinLimVocoder` (`stimme.audio.features.griffin_lim`, 60 Iterationen), gleiche Schnittstelle, mit klarer
  deutscher Warnung (`RuntimeWarning`). `allow_fallback=False` wirft `FileNotFoundError`.
* **Checkpoint** (ARCHITEKTUR.md §6): `{"config": {"model": {...}, "features": {...}}, "state_dict": ..., "meta": {...}}`; die Inferenz baut das
  Modell nur aus `config`. `state_dict` enthält die **EMA-Gewichte**. Trainings-Checkpoints (`ckpt_last.pt`) enthalten zusätzlich `train_state`
  (Rohgewichte, Optimizer, Schritt, Zeit). Release: `python -m stimme.tts.vocoder export runs/NAME/ckpt_last.pt --out models/tts/vocoder.pt` (fp16, ~16 MB; nach Stufe mel `ckpt_best.pt`, nach Stufe gan `ckpt_last.pt`).

## 3. Verluste (`losses.py`)

| Verlust | Definition |
|---|---|
| Mel-L1 | L1 zwischen `tts_mel(y)` und `tts_mel(x)` (importiert, differenzierbar; 2 Randframes ausgelassen: dort wirkt das Segment-Padding) |
| MR-STFT | je FFT 512/1024/2048 (hop = n/4, Hann): spektrale Konvergenz `‖|X|-|Y|‖/‖|X|‖` + L1 der Log-Beträge, Mittel über die Auflösungen |
| Diskriminator (nur Stufe gan) | 3 Spektrogramm-Diskriminatoren (FFT 512/1024/2048, hop = n/2) auf dem Log-Betrag, je 5x Conv2d(3x9 / 3x3, 16 Kanäle, 3x Frequenz-Stride) + Ausgabe-Conv; Hinge (Standard) oder LSGAN; Feature-Matching (L1 über alle Zwischenschichten) |

Gesamtverlust Stufe `mel`: `15*MelL1 + 1*(sc+mag)`. Stufe `gan`: zusätzlich `1*adv + 2*fm` (Gewichte in `configs`, `loss.*`).
Es gibt bewusst **keinen** Wellenform-L1: Das Mel legt die Phase nicht fest, ein Wellenform-Loss würde zu gemittelter (dumpfer) Ausgabe führen.

## 4. Training (`python -m stimme.tts.train_vocoder`)

```
python -m stimme.tts.train_vocoder --run NAME --threads 2 --max-hours 3 [--resume] [--stage mel|gan] [--init CKPT]
        [--mel-source DIR] [--config configs/vocoder_main.json] [--set train.batch_size=32 model.dim=512 ...]
        [--data DIR] [--bench-steps N]        # N Schritte mit Zufallsdaten messen, JSON ausgeben
```

* **Daten/Ausrichtung**: `tts/{manifest.jsonl, wav22k.i16, mel.f16}` per Memmap. Segment bei Frame `k`: Wellenform-Samples
  `[k*256, (k+S)*256)` (S = 16384/256 = 64) mit den Mel-Frames `k..k+S` (S+1 Stück, Frame `t` ist auf Sample `t*256` zentriert). Das ist exakt die
  `n_frames = len//256+1`-Konvention; die Ränder sehen echten Kontext. Test + echte Daten: |Mel_aus_Wellenform - mel.f16| im Innern im Mittel 0,0012
  (nur float16-Rundung), bei 1 Frame Versatz > 0,3. Das Laden eines Batches (16 Segmente) kostet ~1 ms (inline, kein Worker nötig).
* **Mel-Störungen (Augmentation)** am Eingangs-Mel (Ziel bleibt die echte Wellenform): Gauss-Rauschen (Std je Segment U(0, 0,12), p=0,8), Glättung entlang
  Frequenz und Zeit (`[a, 1-2a, a]`, a <= 0,3, p=0,35; simuliert die Überglättung eines FS2-Akustikmodells), schwacher Tilt (±0,05). Die Validierung misst
  sauber **und** mit fester Störung (Rauschen 0,08 + Glättung 0,15): `val_mel_l1`, `val_mel_l1_noisy`.
* **Zeitbasierter LR-Plan**: linearer Warmup (150–300 Schritte), danach Cosine über den Wall-Clock-Anteil `elapsed/(max-hours*3600)` auf 2 % (Stufe gan: 10 %).
  AdamW (6e-4, betas 0,9/0,99), Grad-Clip 10, EMA 0,999 (mit Aufwärmen). Nicht-endliche Schritte werden verworfen (>100 -> Abbruch mit `ckpt_diverged.pt`).
* **Läufe** (`runs/NAME/`): `log.txt`, `metrics.jsonl` (Zeile je ~30 s + Val), `ckpt_last.pt` (alle 8 min, atomar tmp+rename, SIGTERM-sicher, `--resume`:
  Optimizer, Schritt, verbrauchte Zeit, Datenposition über Seed+Schritt), `ckpt_best.pt` (bester `val_mel_l1 + 0,5*val_mel_l1_noisy`, nur EMA-Gewichte).
* **Stufe gan**: `--stage gan --init runs/mel/ckpt_best.pt`. Generator wie oben + Diskriminator (D-Update und G-Update mit den ersten `gan.d_batch`=8 Segmenten des Batches;
  D und G je lr 2e-4, betas 0,8/0,99). Nur sinnvoll nach Stufe mel (sonst lernt D gegen Rauschen).
* **`--mel-source DIR`** (Feintuning auf Mels des Akustikmodells): `DIR/mel.f16` hat **dasselbe Layout wie `tts/mel.f16`** (float16 `[Σ n_frames, 80]`, gleiche `manifest.jsonl`,
  gleiche `mel_offset`/`n_frames`, d. h. mit Referenzdauern/Teacher-Forcing erzeugt, rohe denormalisierte Log-Mel), optional `DIR/valid.u8` (1 Byte je Manifest-Zeile, 1 = vorhanden).
  Optional `DIR/f0.f16` (Layout wie `tts/f0.f16`): vom Akustikmodell vorhergesagtes F0 für F0-konditionierte Modelle.
  Je Segment wird mit Wahrscheinlichkeit `aug.mel_source_mix` (0,5) das vorhergesagte statt des gestörten echten Mels benutzt; das Ziel bleibt die echte Wellenform.
  Empfohlen: Stufe mel -> Akustikmodell trainieren -> Mels vorhersagen -> `--stage mel|gan --init ... --mel-source ... ` für 30–60 min.

## 5. Evaluation (`scripts/vocoder_preview.py`)

```
python scripts/vocoder_preview.py --ckpt runs/NAME/ckpt_best.pt --n 8 [--no-f0]   # -> $STIMME_DATA/preview/vocoder/ (nutzt GT-F0, wenn f0_cond)
python scripts/vocoder_preview.py --griffinlim --n 8                         # Baseline Griffin-Lim
```

Resynthese aus Ground-Truth-Mel (Val-Split) -> `<id>_orig.wav`, `<id>_resyn.wav`, `<id>.png` (0–11 kHz FFT 1024 und 0–4 kHz FFT 2048 für die Obertonstruktur; Original | Resynthese | Differenz in dB)
und `summary.json`. Metriken: `mel_l1`, `stft_sc`/`stft_mag` (MR-STFT), `f0_corr` (Pearson log-F0, `stimme.audio.f0`), `f0_vuv_agree`, `f0_err_cent`,
`harm_contrast_*` (mittlerer Pegelabstand Harmonische k·f0 zu Zwischenräumen, dB; `diff` = Resynthese - Original, ~0 gut, negativ = verschmierte Obertöne),
`harm_null_*` (dieselbe Messung bei falschem F0 = 1,37·f0, Grundniveau der Metrik – Maximum über 3 Bins vs. 1 Bin ist positiv verzerrt) und `harm_excess_*` (= Kontrast - Null;
die eigentliche Obertonstruktur, Resynthese ≈ Original ist gut),
`gv_ratio` (Std der Log-Mel über die Zeit, Resynthese/Original; < 1 = überglättet), `rtf`.

### Ergebnisse (echte Thorsten-Daten; ehrlich: nur Kurzläufe)

**Kurzlauf 10 min, 2 Threads, 384/8, Batch 16** (`--max-hours 0.17`, überbelegter Rechner, ~0,8–1 it/s). Val-Mel-L1 (EMA-Gewichte, 32 feste Segmente à 32768 Samples, Ground-Truth-Mel)
sinkt **stetig**, die Störungs-Variante (`_noisy`) folgt mit ~0,01 Abstand:

| Zeit | Schritt (ca.) | val_mel_l1 | val_mel_l1_noisy | val_sc | val_mag |
|---|---|---|---|---|---|
| 2 min | 115 | 0,473 | 0,479 | 0,803 | 0,862 |
| 4 min | 220 | 0,328 | 0,337 | 0,689 | 0,750 |
| 6 min | 340 | 0,287 | 0,296 | 0,631 | 0,711 |
| 8 min | 450 | 0,264 | 0,274 | 0,596 | 0,691 |
| 10 min | 551 | **0,257** | 0,266 | 0,583 | 0,685 |

Resynthese (`vocoder_preview.py`, 8 Val-Äusserungen, Ground-Truth-Mel, Mittel):

| | Schritte | mel_l1 | stft_sc | stft_mag | F0-Korr. | F0-Fehler (Cent) | stimmhaft-Übereinst. | Harmonik-Überschuss (Orig. 3,88 dB) | GV-Verh. |
|---|---|---|---|---|---|---|---|---|---|
| Griffin-Lim (Baseline, 60 Iter.) | – | 0,100 | 0,247 | 0,480 | 0,998 | 15 | 0,97 | 2,90 dB | 0,995 |
| neuronal `direct`, 10 min | 551 | 0,254 | 0,593 | 0,638 | -0,01 | 445 | 0,71 | 0,94 dB | 0,977 |
| neuronal `if`, 10 min | 408 | 0,280 | 0,639 | 0,661 | -0,09 | 583 | 0,66 | 0,61 dB | 0,973 |
| neuronal `if` + F0-Eingang (GT-F0), 10 min | 467 | 0,273 | 0,623 | 0,655 | -0,04 | 500 | 0,70 | 0,56 dB | 0,968 |
| dasselbe ohne F0 zur Inferenz | 467 | 0,275 | 0,632 | 0,655 | -0,14 | 577 | 0,69 | 0,48 dB | 0,980 |

**Bewertung (ohne Schönfärberei):** Nach 400–550 Schritten (~10 min) ist die **spektrale Hüllkurve plausibel** (Formanten, Frikative, Pausen, Lautstärkeverlauf in den PNGs unter
`$STIMME_DATA/preview/vocoder_t10*/` gut zu erkennen), die **Obertonstruktur ist noch nicht gelernt**: Im 0–4-kHz-Zoom zeigen alle Varianten einen **gleichmässigen Kamm konstanten Abstands**
(feste „Brumm“-Tonhöhe) statt der F0-Kontur des Originals; F0-Korrelation ~0, Harmonik-Überschuss < 1 dB (Original 3,9 dB). Auch die Stille am Anfang (digitale Stille im Original) wird noch
mit Restrauschen gefüllt. Griffin-Lim ist bei allen Betragsmetriken weit besser – erwartbar. Die drei Varianten (`direct`/`if`/`if`+F0) sind bei dieser Schrittzahl **nicht zu unterscheiden**
(Unterschiede liegen im Rauschen); der Kurzlauf kann die Frage „lernt das Netz F0-kohärente Obertöne?“ **nicht** beantworten (Erwartung, nicht gemessen: Vocos-artige Netze brauchen dafür
Zehntausende Schritte). Die Pipeline (Daten, Ausrichtung, Verluste, Val, Checkpoints, Resume, Vorschau) ist damit end-to-end auf den echten Daten verifiziert; die Qualität des Vokoders ist es nicht.

**Memorier-Test (kann die Architektur Obertöne überhaupt erzeugen?)** – 8 feste echte Val-Segmente (16384 Samples), kleines Modell (Breite 192, 4 Blöcke), nur Rekonstruktionsverlust
(15·Mel-L1 + MR-STFT), 300 s Wanduhr auf 1 Thread (überbelegter Rechner -> nur ~540–610 Schritte), Messung auf den trainierten Segmenten (kein Generalisierungstest):

| Phasenmodus | Schritte | mel_l1 | stft_sc | stft_mag | F0-Korr. | F0-Fehler | Harmonik-Überschuss (Orig. 3,70 dB) |
|---|---|---|---|---|---|---|---|
| `direct` | 536 | **0,067** | 0,336 | 0,545 | **0,991** | 32 Cent | **2,48 dB** |
| `if` | 608 | 0,135 | 0,345 | 0,582 | 0,79 | 52 Cent | 1,99 dB |

(Einzelmessung, ein Seed. Eine erste Momentaufnahme nach 150 s/~150 Schritten, 3 Prozesse parallel, sah umgekehrt aus: F0-Korrelation `direct` -0,14, `if` +0,46, `if`+F0 +0,12 –
die Reihenfolge kippt also mit der Schrittzahl; belastbar ist nur der Befund, dass `direct` nach ~550 Schritten klar vorne liegt.)
**Schluss:** Architektur und Verluste können Obertonstruktur mit korrekter Tonhöhe erzeugen (F0-Korrelation 0,99 beim Memorieren, nahe Griffin-Lim mit 0,998). Dass die 10-min-Läufe auf
ungesehenen Äusserungen keine Tonhöhe zeigen, ist daher eine Frage von Schrittzahl und Generalisierung (aus dem Mel auf F0-kohärente Harmonische schliessen), nicht der Ausdrucksfähigkeit.
Ob 3 h CPU-Training dafür reichen, ist **offen** und wird mit der Zwischenkontrolle in Abschnitt 9 entschieden. `if` wird deshalb nicht Standard.

**GAN-Stufe (Rauchtest, 4,2 min, 2 Threads, ab dem 10-min-mel-Checkpoint)**: 110 GAN-Schritte (~0,44 it/s unter Last; die mel-Stufe lief unter gleicher Last mit ~0,9 it/s).
Hinge-D-Verlust 2,0 -> 1,7–1,9, G-Adversarial 1,0–1,2 -> 0,6, Feature-Matching 0,07 -> 0,18–0,26 (wächst mit dem lernenden D). Val: `val_mel_l1` 0,257 -> 0,303 (schlechter, bei GAN
erwartbar), MR-STFT (sc+mag) 1,267 -> 1,222 (besser), `val_mel_l1_noisy` 0,266 -> 0,309. Die Stufe läuft auf den echten Daten stabil (keine verworfenen Schritte); 110 Schritte sind
viel zu wenig, um Qualität zu beurteilen – das ist nur ein Funktionsnachweis. **Rechenzeit-Verhältnis** (Bench, 1 Thread, 384/8, Batch 16, `d_batch` 8): GAN-Schritt 1,04 CPU-s (Wand 1,5–1,7 s)
gegen Mel-Schritt 0,52 CPU-s (Wand 0,7–0,8 s) = **~2,0x**; 1 h GAN-Stufe entspricht daher ~30 min Mel-Rechenzeit bzw. ~1/2 der Schritte.


## 6. Benchmark und Konfigurationswahl

Messbedingungen (ehrlich): Der Rechner (4 Kerne) war während aller Messungen durch andere Agenten überbelegt (Load Average 6–11). Wandzeiten schwanken daher stark;
deshalb sind **Median, Min–Max und CPU-Zeit** (`process_time`, bei 1 Thread die verlässlichere Grösse) angegeben. Messungen mit 2 Threads waren unter dieser Last
unbrauchbar (256/6: 1,31 s Wandzeit bei 1,02 s CPU-Zeit; 384/8: 3,5 s) – Busy-Waiting der OpenMP-Threads (siehe Abschnitt 8). Aussagekräftig ist nur der 2-Thread-Echtlauf
(Abschnitt 5: ~0,9 it/s für 384/8 B16 unter Last).

**Trainingsschritt** (1 Thread, bf16-Autocast, Segment 16384 Samples, Batch 16, 6 Schritte nach 2 Aufwärmschritten; Verluste, Augmentation, EMA und Optimizer eingeschlossen):

| Konfiguration (Breite/Blöcke) | Parameter | Schritt Wandzeit Median (min–max) | CPU-Zeit/Schritt | Audio-s je s |
|---|---|---|---|---|
| 256/6 | 2,9 M | 0,34 s (0,32–0,47) | 0,33 s | 34,9 |
| **384/8** | 7,9 M | **0,56 s (0,53–0,68)** | 0,55 s | 21,2 |
| 512/8 | 13,6 M | 0,79 s (0,60–1,04) | 0,71 s | 15,1 |
| 512/10 | 16,8 M | 0,86 s (0,75–1,01) | 0,75 s | 13,9 |
| 384/8, Batch 8 | 7,9 M | 0,30 s (0,27–0,37) | 0,28 s | 20,1 |
| 384/8, Batch 32 | 7,9 M | 1,08 s (0,95–1,32) | 1,00 s | 22,1 |
| GAN-Stufe 384/8, Batch 16, erste D-Version (D-hop n/4) | 7,9 M + D | 2,44 s (1,89–2,75) | 1,66 s | 4,9 |
| GAN-Stufe 256/6, Batch 16, erste D-Version | 2,9 M + D | 2,04 s (1,75–2,26) | 1,49 s | 5,8 |
| **GAN-Stufe 384/8, Batch 16, aktuelle D-Version** (D-hop n/2, keine D-Gewichtsgradienten im G-Schritt) | 7,9 M + 0,2 M D | 1,53–1,70 s (1,28–1,92) | **1,04 s** | ~7,4 |
| (Gegenprobe Mel-Stufe, gleiche Sitzung) | 7,9 M | 0,72–0,83 s (0,63–0,98) | 0,51–0,55 s | ~15 |

(Parameterzahlen mit dem Standard-`direct`-Kopf; der `if`-Kopf hat 2 statt 3 Ausgabegruppen: 384/8 = 7,74 M.) Batchgrösse ändert den Durchsatz je Audiosekunde kaum
(B8 -> B32: 20 -> 22 Audio-s/s), kleine Batches liefern mehr Updates je Zeit -> **Batch 16**. Die GAN-Stufe kostete mit der ersten Diskriminator-Version ~3x einen Mel-Schritt
(Conv2d mit 16 Kanälen ist für AMX ineffizient); danach wurde die D-Zeitauflösung halbiert (hop = n/2: D fwd+bwd 0,65 -> 0,34 s bei B8) und beim G-Schritt auf D-Gewichtsgradienten verzichtet -> ~2x.

**Inferenz** (Echtzeitfaktor = Audiosekunden / Rechensekunde, 1 Thread, 6 s Audio, Median (min–max) aus 4 Läufen; gemessen mit dem `if`-Kopf, der `direct`-Kopf ist um ~1 % langsamer):

| Breite/Blöcke | bf16 (AMX) | fp32 |
|---|---|---|
| 256/8 | 52 (42–61) | |
| 384/6 | 50 (41–105) | |
| **384/8** | **46 (42–48)** | 20,6 (18–23) |
| 384/10 | 41 (27–42) | |
| 512/6 | 37 (24–41) | |
| 512/8 | 27 (22–28) | 13,9 (13–16) |
| 512/10 | 18,5 (17,7–19,3) | |

Alle Konfigurationen liegen weit über der geforderten Schwelle (5x); die Inferenz ist **nicht** der limitierende Faktor – das Trainingsbudget ist es. bf16 ist ~2,2x schneller als fp32.

**Empfehlung für einen ~4-h-Lauf auf 2 Threads: Breite 384, 8 Blöcke, Batch 16 x 16384 Samples** (`configs/vocoder_main.json`).
Begründung: 7,9 M Parameter genügen für eine Stimme; ein Schritt kostet ~0,55 CPU-s (bei 2 Threads ungestört geschätzt ~0,3 s – nicht ungestört gemessen –, unter Last gemessen ~1,1 s) -> ~30 k Schritte in 3 h Stufe `mel`
(unter Last ~10 k). 512/8 bräuchte 1,3x je Schritt, 256/6 liefert 1,6x mehr Schritte, aber weniger Kapazität; ohne Zeit für einen Gleich-Rechenzeit-Vergleich über Stunden
ist 384/8 der Mittelweg (bei ausreichender CPU wäre 512/8 der nächste Kandidat). Zeitaufteilung: **3 h Stufe `mel`, danach 1 h Stufe `gan`**
(GAN-Schritte sind ~2x teurer -> 1 h GAN ≈ 1/2 h Mel-Rechenzeit; reicht nur für ein Feintuning, siehe Abschnitt 8).

## 7. Tests

`tests/test_tts_vocoder.py` (23 Tests, ~40 s auf 1 Thread): iSTFT-Länge/Rundlauf, Modellformen/Endlichkeit, Betrag aus dem Log-Betrags-Kanal, Overfit auf 2 Segmenten
(Verlust < 50 % in 90 Schritten, ~3 s), Checkpoint-Rundlauf + fp16-Export, Chunking-Konsistenz für beide Phasenmodi (`if`/`direct`), Phasenvorschub-Formel
(Bin-Mitten-Sinus), Legacy-Config = `direct`, F0-Konditionierung (Modell, Chunking, NaN = unbekannt, Fehlerfall), F0-Augmentation, Eingabeprüfung,
Griffin-Lim-Fallback, Verluste/Diskriminator (Hinge, LSGAN), Augmentation + LR-Plan, Segment-Ausrichtung (synthetisch und – falls vorhanden – echte Daten, `skipif`),
`--mel-source`-Layout, Training + Resume + Stufe gan + Stufen-Mismatch, Training mit `f0_cond`, Bench-Modus.

## 8. Bekannte Grenzen / offene Punkte

* **Hören ist nicht möglich.** Alle Aussagen zur Qualität stützen sich auf Metriken und Spektrogramme. Griffin-Lim ist bei reinen Betragsmetriken (Mel-L1, MR-STFT)
  ein starker Gegner, weil es genau diese direkt optimiert; seine Schwäche (Phasenkohärenz -> „metallisch/phasig“) bildet keine dieser Metriken gut ab.
  Ein Vergleich nur über Mel-L1 unterschätzt daher den Vorteil eines (GAN-)trainierten Vokoders und überschätzt GL.
* **Wenig Rechenzeit**: ein 3-h-Lauf auf 2 Threads sind je nach Kernverfügbarkeit nur ~10 k (unter Last) bis ~30 k Schritte (Vocos: 1 M). Die Qualität hängt stark an der
  tatsächlich verfügbaren CPU; der LR-Plan ist zeitbasiert und bleibt auch bei wenigen Schritten konsistent.
* **OpenMP-Wartepolitik**: Bei überbelegten Kernen ist Busy-Waiting fatal (2 Threads: 0,29 it/s mit Standard-Spin vs. 0,95 it/s mit `OMP_WAIT_POLICY=PASSIVE`, gleiche Last).
  `train_vocoder.py` setzt `PASSIVE` per `setdefault` vor dem Laden von torch. Andere Trainer/Benchmarks sollten das ebenfalls tun, solange mehrere Agenten rechnen.
* **F0/Tonhöhe ist der Risikopunkt**: Nach 10 min (~500 Schritte) zeigt der Vokoder auf ungesehenen Äusserungen einen festen Kamm statt der F0-Kontur (siehe Abschnitt 5). Der Memorier-Test
  zeigt, dass die Architektur Tonhöhe kann; ob 3 h reichen, ist ungeprüft. Rückfallebenen sind implementiert, aber nur auf Funktion (Tests, 10-min-Lauf), nicht auf Wirkung geprüft:
  F0-Eingang (`model.f0_cond`, Daten `tts/f0.f16`) und `model.phase=if`. Weitere naheliegende Hebel: höheres Gewicht auf MR-STFT (`loss.w_stft`), zusätzlich FFT 4096 im MR-STFT.
* **GAN-Stufe**: `ckpt_best.pt` wählt nach Mel-L1; ein GAN-Feintuning verschlechtert Mel-L1 typischerweise leicht, obwohl es besser klingen soll (Phase/Rauschboden). Für Stufe gan daher
  **`ckpt_last.pt`** (EMA-Gewichte am Ende) exportieren, nicht `ckpt_best.pt`.
* **Streaming**: `mel_to_wav` ist zustandslos; für niedrige Latenz satzweise/Chunk-weise aufrufen (die Chunk-Logik ist exakt, ein zustandsbehafteter Frame-Stream ist nicht implementiert).
* **Vorhergesagte Mels** (Akustikmodell) sind der eigentliche Ernstfall: bis dahin kennt der Vokoder nur künstliche Störungen (Rauschen/Glättung/Tilt). Das Feintuning mit `--mel-source`
  ist die wichtigste noch ausstehende Qualitätsmassnahme.

## 9. Betrieb: empfohlener Ablauf (~4 h, 2 Threads)

```bash
cd /home/user/My-Claude-Work
# 1) Stufe mel: 3 h (LR-Plan läuft über die Zeit; --resume setzt nach Abbruch fort)
scripts/run_bg.sh vocoder_mel 2 /home/user/.venv-stimme/bin/python -m stimme.tts.train_vocoder \
    --run vocoder_mel --threads 2 --max-hours 3 --stage mel --config configs/vocoder_main.json
tail -f $STIMME_DATA/runs/vocoder_mel/log.txt          # Zeile je ~30 s, VAL alle 5 min
# Zwischenkontrolle (1 Thread, ~30 s) – Zielwerte siehe unten
/home/user/.venv-stimme/bin/python scripts/vocoder_preview.py --ckpt $STIMME_DATA/runs/vocoder_mel/ckpt_best.pt --n 8 --out $STIMME_DATA/preview/vocoder_mel
# 2) Stufe gan: 1 h ab dem besten mel-Checkpoint
scripts/run_bg.sh vocoder_gan 2 /home/user/.venv-stimme/bin/python -m stimme.tts.train_vocoder \
    --run vocoder_gan --threads 2 --max-hours 1 --stage gan --init $STIMME_DATA/runs/vocoder_mel/ckpt_best.pt
# 3) Export der Release-Gewichte (fp16)
/home/user/.venv-stimme/bin/python -m stimme.tts.vocoder export $STIMME_DATA/runs/vocoder_gan/ckpt_last.pt --out models/tts/vocoder.pt
```

**Entscheidungsregel nach ~45–60 min Stufe mel** (aus der Zwischenkontrolle): Erwartet werden `f0_corr` deutlich > 0,5 (Ziel > 0,9) und `harm_excess_resyn` > 2 dB (Original 3,9, Griffin-Lim 2,9).
Bleibt der Vokoder bei Tonhöhe ~0 und gleichmässigem Kamm (wie nach 10 min), ist das Netz mit Mel-Verlusten allein zu langsam: Lauf stoppen und mit `--set model.f0_cond=true`
(F0-Eingang; das Akustikmodell muss dann sein vorhergesagtes F0 an `mel_to_wav(mel, f0)` liefern) bzw. `model.phase=direct` als Gegenprobe neu starten.
Nach dem Akustikmodell: Feintuning mit `--mel-source` (Abschnitt 4) für 30–60 min vor oder statt der GAN-Stufe.

## 10. Quelle-Filter-Vokoder (`model.type = "sf"`)

**Motivation:** Der ConvNeXt-Vokoder (Abschnitte 1–9) muss Tonhöhe, Obertöne und Phase allein aus dem Mel erraten – das ist der Grund für den „robotischen“/buzzigen
Klang bei nur ~25 k + ~23 k Schritten. Der SF-Vokoder erzeugt die Obertonstruktur **explizit aus F0** und lernt nur noch Klangfarbe (Hüllkurve) und Phasenlage.
Dateien: `stimme/tts/vocoder.py` (`SFVocoderNet`, `harmonic_excitation`, `fill_f0`, `warm_start_backbone`), `configs/vocoder_sf.json`, Tests `test_sf_*` in `tests/test_tts_vocoder.py`.

```
F0 [B,T] (Hz, 0 = stimmlos) --fill_f0--> linear auf Sample-Rate --cumsum (float64)--> phi(n)
  e_h(n) = gate(n) * sum_{k<=K} sin(k*phi(n)) * [k*f0 < 10 kHz, weich]       (K <= 100, flach gewichtet, harm_pow=0)
  e_n(n) = weisses Rauschen
  E_h, E_n = STFT(e_h), STFT(e_n)   (n_fft 1024, hop 256, center=True, Hann; E_h auf Linienbetrag 1, E_n auf Leistung 1 normiert)
[Mel | ln f0 | stimmhaft] -> ConvNeXt-Backbone (wie oben, 8,1 M Param.) -> Kopf [dg_h | dg_n | Re | Im] je Bin (fp32)
  g_h = base(Mel) + 0,7 + dg_h;  g_n = base(Mel) - 0,5 + dg_n;  th = Winkel(Re, Im) (Start 0)
  S = exp(g_h) * e^{j th} * E_h + exp(g_n) * E_n  -> iSTFT -> [B, (T-1)*256]
```

* `base(Mel)` ist die aus dem Log-Mel auf 513 Bins zurückgerechnete Hüllkurve (`ln|S_b| ≈ Σ_m W[m,b] (ln mel_m − ln κ_m)`, Slaney-Normierung `κ`); damit startet das Modell
  **ohne Training** nahe am Ziel (Kalibrierung auf echten Val-Segmenten: Mel-L1 0,447 bei Bias −0,004 gegenüber ~4+ eines zufällig initialisierten ConvNeXt-Vokoders). Der Backbone lernt nur Korrekturen.
* **Voicing:** F0-Lücken werden linear überbrückt, Ränder gehalten; das Gate ist der linear interpolierte Stimmhaft-Flag (Übergang über 1 Hop). Stimmlose Frames bestehen nur aus Rauschen (`E_h = 0`, getestet).
* **Chunking exakt wie beim ConvNeXt-Modell:** Anregung über die gesamte Äusserung (phasenkontinuierlich, Rauschen mit festem Seed), Filter-Parameter chunk-weise (`test_sf_vocoder_wrapper_...`).
* **API:** `load_vocoder(variant="sf")` lädt `models/tts/vocoder_sf.pt` (Modelltyp steht im Checkpoint); `voc.mel_to_wav(mel, f0=f0_hz)` – **ohne `f0` `ValueError`** (kein stiller Rückfall).
  `Synthesizer.load(vocoder="sf")` / `python -m stimme.tts.synth --vocoder sf`: `synth.py` reicht `aux['f0_hz']` aus `AcousticModel.infer(return_aux=True)` durch; dieses enthält `pitch_shift`, `pitch_scale` und `pitch_noise`
  (es wird nach deren Anwendung berechnet; Test `test_sf_vocoder_gets_f0_...`: +12 Halbtöne verdoppeln F0). Das alte `models/tts/vocoder.pt` bleibt unberührt, `vocoder_sf.pt` wird erst nach Freigabe Standard.
* **Warmstart:** `train.warm_start` (Config) lädt Blöcke/Normen und die 80 Mel-Kanäle des Embeddings aus einem ConvNeXt-Checkpoint (`vocoder_gan/ckpt_last.pt`: 78 Tensoren), Kopf und F0-Kanäle neu.
* **Training:** wie Abschnitt 4 (`--stage mel`, `--mel-source runs/am_mels2`). Zusätzlich: echtes F0 zu echten Mels, **vorhergesagtes F0 zu AM-Mels** (`mel_source_mix`); F0-Augmentation `augment_f0_sf`
  (glatte Verschiebung ≤ 1 %, Stimmhaft-Fehler: Löcher / Pseudo-Stimmhaft in ~7-Frame-Streifen); zufällige Anfangsphase je Segment. **Abweichung vom Standard:** Das AM-F0 weicht im Mittel um
  130–210 Cent vom F0 der Aufnahme ab (`am_mels2/meta.json`), seine Obertöne können also nicht zu denen der Zielwellenform passen; deshalb bekommen Segmente mit AM-Mel/-F0 nur den Mel-L1,
  der MR-STFT-Verlust nur die echten (`loss.stft_on_pred=false`).
* **Kosten:** Anregung ~0,2–0,45 s/Schritt (Batch 16, 1 Thread, bis zu 100 Harmonische) zusätzlich zum ~0,9 s Vorwärts+Rückwärts.

### Ergebnisse SF (Lauf `vocoder_sf`, Stufe mel, 1 h, 3 Threads, 7906 Schritte, Warmstart aus `vocoder_gan`; Export `models/tts/vocoder_sf.pt`)

Der Lauf wurde zweimal per SIGTERM/`--resume` mit geänderter Anregung fortgesetzt (Schritt 2702: `noise_flat`; Schritt 4778: `harm_fmax` 10 -> 8 kHz + `harm_jitter` 0,4 %); die Config steht in `configs/vocoder_sf.json`.
Val-Mel-L1 (echte Mels, EMA): 0,292 (140 Schritte) -> 0,243 (600) -> 0,221 (2,5 k) -> 0,189 (nach `noise_flat`) -> **0,1795** (Ende); alter Vokoder 0,109 (mel) / 0,125 (gan).

`scripts/vocoder_preview.py` (8 Val-Äusserungen, Mittel; Obertöne gemessen an Orig. = 3,88 dB):

| | Mel-L1 | stft_sc | stft_mag | F0-Korr. | F0-Fehler Cent | Harmonik-Überschuss (GT-F0) | Harmonik-Überschuss (Eigen-F0) |
|---|---|---|---|---|---|---|---|
| alt, GT-Mel | 0,1215 | 0,286 | 0,500 | 0,994 | 23 | 3,13 | 3,17 |
| **SF, GT-Mel + GT-F0** | 0,178 | **0,243** | 0,510 | **0,998** | **13** | 6,47 | 6,26 |
| alt, AM-Mel | 0,689 | 0,713 | 0,849 | 0,80 | 185 | 0,64 | 2,19 |
| **SF, AM-Mel + AM-F0** | **0,679** | **0,703** | **0,818** | 0,74 | 200 | 0,63 | **3,89** |

Lesart: Auf GT-Mels ist der SF-Vokoder beim Mel-L1 schlechter (Rauschanregung kann die zufälligen Pegelschwankungen der Aufnahme nicht nachbilden) und **zu harmonisch** (6,3 dB gegen 3,9 im Original: perfekterer Kamm als die Stimme).
Auf AM-Mels hat er saubere Harmonische bei seinem eigenen F0 (3,89 dB = Original; alter Vokoder 2,19 dB: verschmiert). Die Aufnahme-F0-Metriken (F0-Korrelation, Überschuss mit Aufnahme-F0) sind dort nicht aussagekräftig, weil das AM-F0 um ~200 Cent von der Aufnahme abweicht.
Hörtest steht aus.
