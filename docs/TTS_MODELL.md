# TTS: Akustikmodell und Synthesizer

Text → Phonem-IDs → **FastSpeech2-artiges Akustikmodell** → rohe Log-Mel (22,05 kHz, 80 Bänder) → Vokoder → Wellenform.
Alles selbst implementiert und von Grund auf trainiert (keine vortrainierten Gewichte). Dateien:

| Datei | Inhalt |
|---|---|
| `stimme/tts/model.py` | `AcousticModel`, `build_acoustic_model`, `load_acoustic_model`, Längenregulierer, Verlust |
| `stimme/tts/data.py` | Dataset, Normierung, ID-Cache, Bucket-Batches, Hintergrund-Thread, Toy-Korpus für Tests |
| `stimme/tts/train_am.py` | Training (`train`), Export (`export`), Benchmark (`bench`) |
| `stimme/tts/synth.py` | `Synthesizer` (`load`, `from_components`, `synthesize`, `stream`), `ModelNotFoundError`, CLI |
| `stimme/tts/textsplit.py` | Absätze/Sätze/Klauseln, Pausen aus Interpunktion |
| `stimme/tts/eval_tts.py` | objektive Evaluation (siehe `docs/TTS_EVAL.md`) |
| `configs/tts_am_{main,fast,large}.json` | Modell-/Trainingskonfigurationen |

## 1. Konventionen

* **Eingabe** des Modells: `wrap_ids(text_to_ids(text))` = `<sp> … <sp>` (`stimme.tts.aligner.wrap_ids`), `PAD = 0`.
  Satzzeichen (`, . ? ! ; : -`) und `<sp>` sind eigene Symbole mit **gelernten Dauern** – so steuern sie die Pausen.
* **Dauern** (Aligner): ganze Mel-Frames (11,6 ms) je Symbol, Summe = Frames der Äußerung (`tts/dur.u16`, `dur_index.jsonl`).
  Der Dauer-Prädiktor arbeitet in `ln(1+Dauer)`; Inferenz: `expm1`, durch `speed` geteilt, **kumulativ gerundet**
  (Gesamtlänge und Rhythmus bleiben erhalten, kein Symbol fällt durch Runden auf 0 weg).
* **Normierung** (aus den Train-Frames, im Checkpoint-`meta` und als Buffer im Modell): Mel je Band z-normiert (`meta.json` des
  Daten-Agenten), Pitch = `ln(F0 [Hz])` z-normiert über stimmhafte Frames (stimmlos = 0 plus Stimmhaft-Flag), Energie = `ln(1+E)`
  z-normiert (E = L2-Norm des Betragsspektrums). `infer` gibt **rohe** Log-Mel zurück (denormalisiert) – der Vokoder erwartet das.
* **Checkpoint**: `{"config", "state_dict", "meta"}`; `load_acoustic_model` baut das Modell nur aus `config`. Trainings-Checkpoints
  tragen zusätzlich `train_state` (Rohgewichte, Optimizer, Schritt, Datenposition, Laufzeit); ihr `state_dict` sind die **EMA-Gewichte**,
  also direkt ladbar. Export: fp16-Matrizen, ca. 25 MB (`main`).

## 2. Architektur (`configs/tts_am_main.json`, 12,4 M Parameter)

```
ids ─ Embedding(64→256) + Sinus-Position ─ Encoder: 4 × FFT-Block (Pre-LN, 4 Köpfe, Conv-FFN k=5, 256→1024→256)
      │
      ├─ Dauer-Prädiktor (2 × Conv k=3 / 256, Linear) → ln(1+d)                       Verlust: MSE(ln(1+d))
      ▼
   Längenregulierer (searchsorted + gather, batch-fähig)  + Positionsmerkmale je Frame (rel. Position im Symbol, ln-Dauer,
      │                                                     Frames seit Beginn / bis Ende, je ≤ 8)
      ▼
   Reduktion r=2: zwei Frames → ein Decoder-Schritt (Konkatenation + Linear)   ⇒ Decoder arbeitet mit halber Sequenzlänge
      ├─ Pitch-Prädiktor  (2 × Conv k=3 / 128) → r × (ln-F0, Stimmhaft-Logit)     Verlust: MSE (nur stimmhaft) + BCE
      ├─ Energie-Prädiktor (2 × Conv k=3 / 128) → r × Energie                      Verlust: MSE
      │   Pitch/Energie auf Frame-Ebene, Einbettung per Conv k=3; Training: Teacher-Forcing, Inferenz: Vorhersage
      ▼
   Decoder: 4 × FFT-Block (Conv-FFN k=3, 256→768→256) → Linear(256→r·80) → [optional Postnet: 3 × Conv k=5]   Verlust: L1
```

* **Pre-LN, kein Dropout** in den FFT-Blöcken (nur in den kleinen Prädiktoren): Dropout kostete auf der CPU durch `bernoulli_`
  ~16 % der Schrittzeit und bringt bei ~11 h Daten und < 100 Epochen nichts.
* **Padding-Invarianz** (getestet): Pad-Positionen sind in Attention (Bias) und Faltung (maskierte Eingabe) wirkungslos; das Ergebnis einer
  Äußerung ist im Batch identisch mit dem Einzelaufruf (Abweichung ~1e-6).
* **Ausgabeköpfe in fp32** (auch unter bf16-Autocast): Mel-, Dauer-, Pitch- und Energie-Ausgänge behalten volle Genauigkeit.
* `infer(ids, speed, pitch_shift, durations=None, dur_noise, pitch_noise, energy_noise, seed, return_aux)`:
  `speed` teilt die Dauern; `pitch_shift` addiert Halbtöne auf stimmhaften Frames (+12 = F0 ×2, getestet); `durations` erzwingt
  Referenzdauern (für Evaluation); `*_noise` = zeitlich geglättetes Rauschen (Hann ~16 Frames) auf ln-Dauer / Pitch / Energie
  für lebendigere Prosodie (Standard 0, **nicht auf Natürlichkeit geprüft**).

### Gegen Über-Glättung
L1 statt L2 (Median statt Mittel), Mel-L1 im **rohen** Log-Raum (Bandgewicht = Std_Band / Mittel-Std, damit der Fehler in ln-Einheiten
zählt, nicht in z-Einheiten), optionales Postnet (`tts_am_large.json`), optionaler **GV-Verlust** (`gv`: |Std_zeit(gen) − Std_zeit(echt)|
je Band und Äußerung, Gewicht 0,1 in den Konfigurationen; Wirkung ungetestet). Die Wirkung ist hier nur über das GV-Verhältnis (`docs/TTS_EVAL.md`)
messbar, nicht über das Gehör.

## 3. Daten (`data.py`)

* Eingaben: `manifest.jsonl`, `mel.f16`, `f0.f16`, `energy.f16` (Memmaps), `dur.u16` + `dur_index.jsonl`, Split laut Manifest
  (train / val 120 / test 120).
* **ID-Cache** `tts/ids.jsonl` (+ `ids_meta.json` mit Prüfsummen von Symbolliste, Texten und Text-Frontend-Quellen/Lexika): einmal `text_to_ids` + `wrap_ids` für alle
  Texte (~18 s), danach nur Lesen; ändern sich Symbole, Texte oder das Frontend, wird der Cache neu gebaut. **Achtung:** die Dauern des Aligners gelten
  für die IDs zum Zeitpunkt seiner Extraktion; weicht das Frontend inzwischen ab, meldet `load_corpus` verworfene Äußerungen (`ids_laenge_ungleich_dauern`).
* **Prüfungen beim Laden** (nichts wird stillschweigend verworfen, der Bericht nennt jede Ursache): Dauern vorhanden und `ok`, `len(ids) == n`,
  `sum(dur) == n_frames`, Länge 24–1100 Frames, ≤ 400 Symbole.
* **Batches**: je Epoche deterministisch (Seed, Epoche) gemischt, in Blöcken von 600 Äußerungen nach Länge sortiert, gefüllt bis
  `Batchgröße × längste Äußerung ≤ max_frames` (Padding eingerechnet; `main`: 5000 Frames ≈ 17 Äußerungen), Batches gemischt.
  Ein Hintergrund-Thread bereitet 3 Batches vor. Resume setzt exakt an (Epoche, Batch) fort.

## 4. Training (`train_am.py`)

```bash
scripts/run_bg.sh am_main 2 /home/user/.venv-stimme/bin/python -m stimme.tts.train_am \
    --config configs/tts_am_main.json --run am_main --threads 2 --max-hours 5            # [--resume]
python -m stimme.tts.train_am export --run am_main                                       # -> models/tts/am.pt (fp16)
python -m stimme.tts.train_am bench --config configs/tts_am_main.json --threads 1        # Schrittzeit mit Zufallsdaten
```

* Verlust: `1·Mel-L1 (+1·Postnet) + 1·Dauer + 0,5·Pitch + 0,1·Stimmhaft-BCE + 0,5·Energie + 0,1·GV`.
* AdamW (β = 0,9/0,98, Weight-Decay 0,01 ohne Bias/Norm), Spitzen-LR 1e-3, Grad-Clip 1,0, **zeitbasierter LR-Plan**: 500 Schritte
  Warmup, danach Cosine über den Anteil `verstrichene Zeit / (max-hours·3600)` bis 2 % der Spitze; Laufzeit inkl. Evaluation und
  Checkpoints zählt. EMA der Gewichte (Decay 0,999, mit Anlauf `(1+t)/(10+t)`).
* bf16-Autocast im Vorwärtslauf, Gewichte/Optimizer/Verluste fp32. Nicht endliche Gradienten überspringen den Schritt (Warnung im Log).
* Atomare Checkpoints (tmp + `os.replace`) alle 8 min und bei Ende; **SIGTERM/SIGINT**: Schritt beenden, Checkpoint, Export, Exit 0
  (getestet per Unterprozess). `--resume` stellt Rohgewichte, EMA, Optimizer, Schrittzähler, Datenposition und verbrauchte Zeit wieder her.
* Log alle ~30 s (`log.txt`, `metrics.jsonl`): Schritt, Epoche, Einzelverluste, LR, Grad-Norm, Frames/s, Rest; alle 6 min **Val**
  (60 Äußerungen, EMA-Gewichte): Mel-L1 (roh, ln) mit Teacher-Forcing und mit vorhergesagtem Pitch/Energie, Dauer-MAE, Längenverhältnis,
  F0-RMSE (Halbtöne), F0-Korrelation, Stimmhaft-Genauigkeit. `ckpt_best.pt` = bestes Val-Mel-L1 (Synthesepfad).

## 5. Synthesizer (`synth.py`, `textsplit.py`)

```bash
python -m stimme.tts.synth "Guten Morgen, ich hoffe, Sie haben gut geschlafen." -o out.wav [--speed 1.0] [--pitch 0] [--vocoder neural|griffinlim]
```

1. `split_paragraphs` (Leerzeile = Absatz; Zeilenumbruch ohne Satzzeichen vor Großbuchstaben = Punkt) → je Absatz `normalize` →
   Sätze (`split_sentences`) → Klauseln.
2. **Sätze**: Satzzeichenfolge `. ! ? …` gefolgt von Großbuchstabe/Ziffer/Öffner. Kein Satzende nach Abkürzungen (`z. B.`, `Dr.`, `ca.`, `usw.` nur vor
   Großbuchstabe), Initialen (`A. Merkel`), Ordnungszahlen/Datum (`3. Oktober`; `1989. Dann` trennt), Dezimal-/Uhrzeit-/URL-Punkten;
   Schlussanführungszeichen bleiben beim Satz, `?"` + Kleinbuchstabe setzt den Satz fort.
3. **Klauseln**: > 25 Wörter werden rekursiv an `, ; : –` balanciert geteilt (mind. 3 Wörter je Seite), sonst hart nahe der Mitte
   (bevorzugt vor Konjunktionen; Komma wird angehängt). Der **erste** Chunk ist auf 14 Wörter begrenzt (geringe Latenz bis zum ersten Audio).
   Fehlt am Chunk-Ende ein Satzzeichen, wird `.` angehängt (Intonation).
4. Je Chunk: IDs (`g2p.to_phonemes` → `phonemes.encode` → `wrap_ids`) → Akustikmodell → Vokoder → NaN/Inf bereinigen, Mittelwert abziehen + Hochpass 20 Hz,
   Randstille wegschneiden (Schwelle −45 dB re. lautestem 5-ms-Frame), **Lautheit** (RMS über aktive Frames −23 dBFS, Verstärkung so
   begrenzt, dass der Spitzenwert ≤ 0,95 bleibt: kein Clipping), 6-ms-Halb-Cosinus-Fades.
5. **Zusammensetzen**: 80 ms Stille vorn und hinten; Pause nach dem Chunk aus dem Satzzeichen: `.`/`!` 380 ms, `?` 400 ms, `:`/`;` 260 ms, `,` 170 ms,
   harte Teilung 100 ms, Absatz 800 ms (geteilt durch `speed`). Es gibt keine Überlappung, daher gilt exakt
   **`concat(stream(text)) == synthesize(text)`** (getestet; beide benutzen dieselbe Chunk-Planung).
6. Eingaben ohne sprechbaren Inhalt (leer, `!!!`, Emoji) liefern 0,1 s Stille und nie eine Ausnahme. `speed` ∈ [0,5; 2], `pitch_shift` ∈ [−12; 12] werden begrenzt.
7. Fehlen Gewichte: `ModelNotFoundError` (Unterklasse von `FileNotFoundError`) mit deutscher Meldung und Trainingsbefehl, getrennt für Akustikmodell
   (`models/tts/am.pt`) und Vokoder (`models/tts/vocoder.pt`; `vocoder="griffinlim"` als Notfall).

## 6. Benchmark (Schrittzeit, Zufallsdaten)

`python -m stimme.tts.train_am bench --config configs/tts_am_<name>.json --threads 1 --frames 8000 --steps 8`
(28 Äußerungen × 280 Frames, bf16-Autocast, Vorwärts + Rückwärts + AdamW; Mittel ± Std über 8 Schritte nach 3 Aufwärmschritten).
Die Maschine wurde von anderen Läufen mitbenutzt (Load 11–14 auf 4 Kernen während der ersten Messreihe, ~2,7 bei der zweiten): die Wanduhrzeit
der ersten Reihe ist um den Faktor ~2–2,7 aufgebläht und streut stark, die CPU-Zeit (`process_time`) ist der ungestörte Wert.

**Konfigurationen, 1 Thread, Last 11–14** (`large` und `r = 4` mit der Modellversion ohne Positionsmerkmale, ca. 3 % billiger):

| Konfig | Parameter | Schritt, Wanduhr [s] | CPU-Zeit/Schritt [s] | Frames/s (Wanduhr) | Frames/s (CPU-Zeit) |
|---|---|---|---|---|---|
| `fast` (4+4, k3, FFN 768) | 9,30 M | 2,22 ± 0,11 | 1,06 | 3530 | 7400 |
| **`main`** (Enc k5/1024, Dec k3/768) | 12,45 M | 2,43 ± 0,13 | 1,15 | 3230 (3060–3420) | 6830 |
| `large` (Enc/Dec k5/1024 + Postnet) | 15,78 M | 4,10 ± 0,29 | 1,45 | 1910 | 5400 |
| `main` mit r = 4 (nicht als Konfig abgelegt) | 12,62 M | 2,66 ± 0,15 | 0,87 | 2950 | 9000 |

**Threads und Batchgröße, `main`, Last ~2,7** (zweite Messreihe, gleiche Methode):

| Threads | Frames/Batch | Schritt [s] | Frames/s |
|---|---|---|---|
| 1 | 2800 | 0,49 ± 0,03 | 5770 |
| 1 | 4760 | 0,67 ± 0,03 | 7080 |
| 1 | 7840 | 1,02 ± 0,06 | 7690 |
| 2 | 7840 | 0,71 ± 0,13 | 10 980 (1,43×) |
| 3 | 7840 | 0,50 ± 0,04 | 15 720 (2,04×) |

* **Überbuchung ist teuer.** Bei Last ~13 brauchte `fast` mit 2 Threads 16,5 s/Schritt (Standard-OpenMP), 8,3 s mit `OMP_WAIT_POLICY=PASSIVE`, aber nur 2,4 s mit
  1 Thread. Im Probelauf fiel der Durchsatz mit 2 Threads von ~8100 auf 400–600 Frames/s, sobald zwei weitere Trainings anliefen; 1 Thread schaffte unter derselben Last 6150–6400 Frames/s.
  `--threads` darf deshalb nur so groß sein wie die Zahl **freier/reservierter** Kerne.
* Batchgröße: 4760 statt 7840 Frames kostet nur ~8 % Durchsatz, liefert aber 1,65× mehr Updates je Rechenzeit; `main` nimmt deshalb 5000 Frames/Batch
  (≈ 17 Äußerungen). Dass das schneller konvergiert, ist eine Annahme (kleine Batches sind bei knappem Rechenbudget üblicherweise effizienter), **nicht gemessen**.
* Wirkung der CPU-Optimierungen (Mikro-Benchmark, 4 Blöcke, 42 × 140 Token, CPU-Zeit Vorwärts + Rückwärts): SDPA + Maske + Dropout 0,05 +
  Vollmaskierung 1,77 s → ohne Dropout und mit minimaler Maskierung 1,16 s → eigene Attention 1,00 s (−44 %). Conv-FFN k3/768 statt k5/1024: 0,71 s statt 1,00 s.
  `conv1d` und `unfold + Linear` waren gleich schnell.
* Hochrechnung (nicht gemessen): `main`, 5000-Frame-Batches, ~7000 Frames/s je Kern ⇒ 5 h mit 1 Kern ≈ 1,3·10⁸ Frames ≈ 37 Epochen (≈ 25 000 Schritte);
  mit 2 freien Kernen (≈ 11 000 Frames/s) ≈ 58 Epochen. Auf einer überbuchten Maschine entsprechend weniger.
* Inferenz (1 Thread, Last ~2): Akustikmodell RTF ≈ 0,012 (4 Prompts); der Vokoder dominiert die Synthesezeit.

## 7. Probelauf auf echten Dauern (15 min)

`configs/tts_am_probe.json` (= `main` mit Warmup 60, 8000-Frame-Batches), Aligner-Dauern von 09:12, 12 173 Train-Äußerungen (28 von 12 441 Äußerungen hatte der Aligner als
`nicht ok` markiert, sie werden verworfen und im Log genannt). Wanduhr 0,25 h = **578 Schritte ≈ 1,3 Epochen**. Die ersten 192 Schritte liefen mit 2 Threads (Durchsatz einbrechend, siehe oben), dann
SIGTERM (Checkpoint + Export sauber geschrieben) und `--resume` mit 1 Thread – das zeigt Resume und SIGTERM-Sicherheit auch am echten Lauf.

Val (60 Äußerungen, EMA-Gewichte, Referenz-Dauern; Mel-L1 roh in ln-Einheiten):

| Schritt | Min | Mel-L1 (Teacher-Forcing) | **Mel-L1 (Synthesepfad)** | Dauer-MAE [Frames] | F0-RMSE [st] | F0-Korr. | Stimmhaft-Acc. |
|---|---|---|---|---|---|---|---|
| 123 | 3,0 | 0,726 | 0,921 | 1,33 | 3,29 | 0,54 | 0,825 |
| 190 | 6,2 | 0,652 | 0,845 | 1,27 | 3,14 | 0,60 | 0,841 |
| 342 | 9,9 | 0,589 | 0,776 | 1,22 | 3,07 | 0,62 | 0,852 |
| 483 | 13,0 | 0,571 | 0,753 | 1,19 | 3,01 | 0,64 | 0,857 |
| 578 | 15,0 | 0,566 | **0,746** | 1,18 | 3,01 | 0,64 | 0,858 |

Volle Evaluation (`eval_tts`, 100 Val-Äußerungen, EMA/fp16-Export; `$STIMME_DATA/eval/tts/am_probe/`): Mel-L1 0,735, **MCD 5,50 dB**, F0-RMSE 2,85 st, F0-Korrelation 0,66,
**GV-Verhältnis 0,885** (generiert/echt), Dauer-MAE 1,18 Frames (13,7 ms; Phoneme 1,25, Pausen 0,82), Längenverhältnis frei/echt 0,955. F0 (Mittel je Äußerung):
echt 125 Hz, Std 3,7 st, Delta-Std 1,3 st; vorhergesagt 124 Hz, Std 2,7 st, Delta-Std 0,86 st – die Kontur ist (wie erwartet) glatter und schmaler als beim Sprecher.
`pitch_noise` 0 → 0,3 hebt die F0-Std nur von 2,66 auf 2,91 st (Delta-Std 0,90 → 1,01); für die Std des Sprechers wären ~0,6 nötig.
Echtzeitfaktor Akustikmodell 0,0115, Ende-zu-Ende mit Griffin-Lim (30 Iterationen, kein neuronaler Vokoder vorhanden) 0,059. Round-Trip-WER: übersprungen (kein STT-Modell).

Spektrogramme (`val_*.png`): grobe Formant- und Energiestruktur, Wortgrenzen und Pausen stimmen mit dem Original überein, die F0-Kontur folgt der echten
Form; **harmonische Feinstruktur fehlt noch** (unscharfe Bänder in den unteren Frequenzen). Das ist nach 1,3 Epochen zu erwarten; die Zahlen belegen, dass die Pipeline
(Daten → Training → Export → Synthese → Evaluation) auf echten Daten lernt – **nicht**, wie der fertige Lauf klingt.

## 8. Empfehlung

`main` für ~5 h: 12,4 M Parameter, Epochenzahl und Kapazität ausgewogen; `fast` (+8 % Durchsatz, kleinerer Encoder) ist die Rückfallebene bei weniger als
ca. 3 h; `large` (+Postnet, k5-Decoder) kostet ~25 % Durchsatz und ist bei diesem Budget nicht zu empfehlen.

```bash
# 1 Thread ist unter geteilter Last die robuste Wahl (~7000 Frames/s, ≈ 37 Epochen in 5 h); mit 2 freien Kernen --threads 2 (≈ 58 Epochen)
OMP_WAIT_POLICY=PASSIVE scripts/run_bg.sh am_main 1 /home/user/.venv-stimme/bin/python -m stimme.tts.train_am \
    --config configs/tts_am_main.json --run am_main --threads 1 --max-hours 5
# Fortsetzen nach Abbruch: dasselbe Kommando mit --resume
python -m stimme.tts.train_am export --run am_main        # -> models/tts/am.pt
python -m stimme.tts.eval_tts --am models/tts/am.pt --split val --n 100 --tag am_main
```

## 9. Grenzen und offene Punkte

* **Natürlichkeit ist nicht gehört, nur objektiv gemessen.** Ob die Stimme gut klingt, entscheiden Dauern des Aligners, Vokoder und Training – nicht dieses Dokument.
* Ungetestet (nur implementiert): Wirkung des GV-Verlusts (Gewicht 0,1; im Probelauf liegt sein Wert bei ~0,04, also nur ein kleiner Beitrag), der Positionsmerkmale, des
  Prosodie-Rauschens, des Postnets und der kleineren Batches auf die Klangqualität. Das Pitch-/Energie-Modell regrediert auf den bedingten Mittelwert und liefert glattere
  Konturen als die echten Daten (Teacher-Forcing sieht verrauschte Werte); `eval_tts --noise-sweep` kalibriert das Rauschen.
* Die Dauern des Aligners sind der schwächste Teil der Kette (CTC-PER auf Val ~0,40, 79 % der Pausensymbole auf 1 Frame gestaucht); falsche Phonemgrenzen werden als
  unscharfe Übergänge gelernt und begrenzen den Decoder direkt.
* Einzelsprecher, kein Sprecher-/Stil-Embedding, keine Betonungssteuerung über die Phonemsymbole hinaus.
* Pausenlängen (`PAUSE_MS`) und Lautheitsziel sind Heuristiken, nicht aus Daten gelernt; Absatz- und Klauselpausen sind fest, der Satzrhythmus innerhalb
  eines Chunks kommt vom Dauer-Prädiktor.
* Der ID-Cache hängt vom Text-Frontend ab; er wurde während der Entwicklung einmal ungültig (Frontend-Änderung). Dauern und IDs müssen vom selben Frontend-Stand stammen.
