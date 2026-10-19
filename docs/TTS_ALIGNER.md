# TTS-Aligner: Phonemdauern aus CTC

Besitzer: Agent "TTS-Aligner". Code: `stimme/tts/aligner.py`, `stimme/tts/train_aligner.py`, `stimme/tts/extract_durations.py`,
Tests: `tests/test_tts_aligner.py`. Alles von Grund auf trainiert (kein vortrainiertes Modell, nichts heruntergeladen).

Zweck: Für **jede** Äußerung des Thorsten-Datensatzes exakte, robuste Phonemdauern in Mel-Frames (Summe == `n_frames`), die das
FastSpeech2-artige Akustikmodell als Trainingsziel verwendet. Die Dauergüte bestimmt direkt den Sprechrhythmus der Synthese.

## 1. Verbindliche Konvention (Schnittstelle zum Akustikmodell)

| Punkt | Festlegung |
|---|---|
| Eingabe des Akustikmodells | `wrap_ids(text_to_ids(text))` |
| `wrap_ids(ids)` (`stimme.tts.aligner.wrap_ids`) | `[SP] + ids + [SP]` mit `SP = stimme.text.phonemes.SP` (`<sp>`, ID 2). Anfangs-/Endstille bekommt dadurch eine eigene Dauer. `text_to_ids` setzt selbst keine Rand-`<sp>`. |
| Blank / `<pad>` | CTC-Blank = ID 0 = `<pad>` (ARCHITEKTUR §4: Blank = 0, echte Token ab 1). Die Aligner-Ausgabe hat daher `N_SYMBOLS` (= 64) Klassen, nicht 65. |
| Dauerdatei | `$STIMME_DATA/tts/dur.u16`: flaches little-endian-`uint16`-Memmap, Äußerungen in Manifest-Reihenfolge hintereinander |
| Index | `$STIMME_DATA/tts/dur_index.jsonl`: `{"id","offset","n","ok","conf","per"}`; `offset` in **Elementen**, `n = len(wrap_ids(text_to_ids(text)))` |
| Invarianten | `sum(dur) == n_frames` (Manifest), jede Dauer >= 1, Dauer 1 Frame = 11,6 ms |
| `ok` | `False` = Ausrichtung unsicher/fehlgeschlagen (Ursache in `dur_errors.jsonl`); Dauern sind dann nur Notnagel (gleichverteilt) bzw. unsicher – **Akustikmodell sollte diese Äußerungen auslassen** (`data.py` tut das über `require_ok`). |
| Marker/Pausen | `<sp>`/Interpunktion ohne hörbare Stille und Betonungszeichen `ˈ ˌ` haben **1 Frame** (kein eigener Klang); Pausen mit Stille bekommen die Stille-Frames. Näheres in Abschnitt 4. |

Weitere Ausgaben in `$STIMME_DATA/tts/`: `dur_errors.jsonl` (jede markierte Äußerung mit Ursache), `dur_report.json`
(Validierungszahlen), `dur_diag.json` (Konfidenz je Symbol und unsicherste Wörter = Hinweise für das G2P), `dur_plots/*.png`.

## 2. Modell (`aligner.py`)

Rohe Log-Mel `[B,T,80]` -> Mean/Std-Normalisierung (Buffer im Modell, aus `tts/meta.json`) -> Ausgabe `[B,T,N_SYMBOLS]` auf **voller Frame-Rate**
(86,1 fps, Stride 1 am Ausgang – CTC-Spitzen können frame-genau liegen):

```
2 Conv1d (k=5, Stride 1, c_front) ─┐ skip
Conv1d k=4 Stride 2 -> d_model ── n_layers Conformer-Blöcke (FFN/2, MHSA mit RoPE, Conv-Modul k=15 mit LayerNorm, FFN/2) bei 43 fps
ConvTranspose1d (x2) + skip -> 2 Conv1d (k=5, Residual) -> LayerNorm -> Linear -> N_SYMBOLS
```

* Keine rekurrente Schleife; Padding ändert gültige Frames nicht (Test `test_modellform_und_padding_invarianz`).
* Rechenkern bei halber Rate: halbiert die Kosten gegenüber Stride 1 durchgehend, ohne die Ausgangsauflösung zu verlieren.
* Standardkonfiguration im Code: `d_model=192, n_layers=4` (3,7 M Parameter). **Tatsächlich trainiert:** siehe Abschnitt 5 (CPU-Lage).
* Checkpoint: `{"config": {"model": {...}, "features": {...}}, "state_dict", "meta": {feat_mean, feat_std, n_symbols, blank, sp_id, val_per, ...}}`;
  `load_aligner(path) -> (Modell.eval(), meta)`, `build_aligner(cfg)`.

## 3. Training (`train_aligner.py`)

```
scripts/run_bg.sh aligner1 2 env OMP_WAIT_POLICY=PASSIVE nice -n 10 /home/user/.venv-stimme/bin/python \
    -m stimme.tts.train_aligner --run aligner1 --threads 2 --max-hours 0.75 --batch-frames 6000 --lr 2.5e-3 \
    --warmup-steps 100 --dropout 0.0 --d-model 128 --layers 3 --c-front 64
```

* Ziel = `wrap_ids(text_to_ids(text))` (inkl. `<sp>`, Interpunktion und Betonungszeichen als Token), alle Train-Äußerungen.
* Längensortierte Batches nach Frame-Budget (`--batch-frames`), Epoche 0 aufsteigend nach Länge (SortaGrad, hilft CTC aus dem Blank-Plateau),
  danach gemischte Batchreihenfolge. bf16-Autocast, CTC-Loss in fp32 (Summe/Zieltoken), AdamW, Gradienten-Clipping 5.
* **Zeitbasierter LR-Plan:** 100 Schritte Warmup, danach Cosine über die Wall-Clock-Zeit (`--max-hours`), Boden 2 %.
* Atomare Checkpoints (`ckpt_last.pt` alle 5 min, `ckpt_best.pt` nach Val-PER), SIGTERM/SIGINT-sicher, `--resume` setzt Optimizer, LR-Plan, Epoche und Batchposition fort.
* Überwacht wird: CTC-Loss je Token und **Greedy-Phonemfehlerrate (PER)** auf Val (Levenshtein zwischen Greedy-CTC-Ausgabe und Zielsequenz / Zielänge).
* **Wichtig bei überlasteter CPU:** Mehrere OpenMP-Threads sind bei Überbuchung (hier Load 10-14 auf 4 Kernen) katastrophal langsam
  (2 Threads: ~1 000 Frames/s, 1 Thread oder `OMP_WAIT_POLICY=PASSIVE`: ~4 000 Frames/s). Deshalb `OMP_WAIT_POLICY=PASSIVE`.

## 4. Dauerableitung (`extract_durations.py`)

1. **Viterbi-Forced-Alignment** (eigene numba-Implementierung, CTC-Topologie mit Blanks, Zustände `2L+1`) über die ganze Äußerung.
   Getestet gegen Brute-Force-Aufzählung aller Pfade (`test_viterbi_entspricht_brute_force`, inkl. wiederholter Token).
2. **CTC ist spitzig – und bei einem noch jungen Modell "bündelig".** Jedes Token hat im Pfad ein Spitzen-Intervall `[s_i, e_i]` (meist 1-2 Frames),
   dazwischen Blank. Die Dauer ist **nicht** die Länge der Emission. Die naive Ableitung (Grenze = Mitte zwischen zwei Spitzen) und auch die Variante
   "Grenze mit größtem Mel-Fluss innerhalb der Spitzenlücke" (`--method flux`) scheitern an Spitzenbündeln: das Modell emittiert mehrere Token auf
   2-3 aufeinanderfolgenden Frames, die Lücken sind 0-1 Frame breit, und 30 % aller Sprach-Token bekamen <= 3 Frames (35 ms), 7,6 % genau 1 Frame.
3. **Standard: spitzen-verankerte Segmentierung (`--method dp`).** Ein DP (numba, ~4 ms je Äußerung) wählt alle Grenzen gemeinsam so, dass
   `Σ w_f·Fluss(Grenze) − Σ Dauerstrafe − Σ w_s·Abstand(Spitze, eigenes Segment) − Σ Stillestrafen` maximal wird:
   * **Mel-Fluss** (normiert, Mittel der |Mel-Differenz| der 2 Frames links/rechts): Phonemgrenzen sind spektrale Sprünge.
   * **Dauer-Prior** je Symbol (Log-Normal, sigma 0,55; Erwartungswerte aus der Phonetik gesetzt: lange Vokale 100 ms, kurze 65, Diphthonge 110, Plosive 70,
     Affrikaten 95, Frikative 85, Nasale 65, Liquide 60, Schwa 45, ʔ 35; **je Äußerung auf die Sprechdauer skaliert**, also relativ). Harte Mindestdauer 2 Frames.
     **Das ist Vorwissen, kein Messwert** – das Verhältnis lange/kurze Vokale in den Ergebnissen (Abschnitt 6) folgt deshalb zum Teil dem Prior und ist keine Bestätigung durch die Daten.
   * **Spitzen-Anker:** Abstand der CTC-Spitze vom eigenen Segment kostet `w_s = 0,12` je Frame (weich, nicht hart wie in der Lückenmethode) – das bindet die Segmente an die vom Modell
     erkannte Tokenidentität und -position und löst gleichzeitig die Bündel auf.
   * **Stille:** Stille Frames in Sprach-Token kosten (Plosive/Affrikaten ausgenommen: Verschlusslaut), nicht-stille Frames in Pausen-Token kosten. "Still" = Lautheit
     (ln Σ Mel-Beträge) unter 5. Perzentil + 30 % zum 90. Perzentil der Äußerung.
   * **Marker** (`ˈ ˌ`, stehen vor jedem Wort, keine eigene Akustik): genau 1 Frame. **Pausenartige Token** (`<sp>`, Interpunktion) ohne Stille: 1 Frame (kostet nichts, nimmt den Nachbarn fast nichts weg);
     mit Stille behalten sie die stillen Frames. **Anfangs-/Endstille** gehören dem `<sp>` des Wrappers (erstes Token beginnt bei Frame 0, letztes endet bei `n_frames`).
   * Garantiert: `sum == n_frames`, jede Dauer >= 1 (Sprach-Token >= 2), Reihenfolge monoton.
4. **Plausibilität/Fehlerprotokoll:** nicht ausrichtbar (zu wenige Frames) -> `ok = False` (+ gleichverteilter Notnagel); mittlere Spitzenwahrscheinlichkeit bzw. Greedy-PER einer Äußerung
   als **Ausreißer** (Median -/+ 3,5 robuste Sigma, nie schärfer als die absoluten Grenzen 0,35) -> `ok = False`; Warnungen (`ok` bleibt True): Sprach-Token > 1,16 s, > 30 % der Token mit Spitzenwahrscheinlichkeit < 0,1.
   Alles steht mit Ursache in `dur_errors.jsonl`; nichts wird stillschweigend verworfen. `dur_diag.json` listet Konfidenz je Symbol und die unsichersten Wörter (Phonemfolgen) als Hinweis auf G2P-Fehler.

@@ERGEBNISSE@@
