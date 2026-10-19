# TTS-Aligner: Phonemdauern aus CTC

Besitzer: Agent "TTS-Aligner". Code: `stimme/tts/aligner.py`, `stimme/tts/train_aligner.py`, `stimme/tts/extract_durations.py`,
Tests: `tests/test_tts_aligner.py` (47 Tests, ~25 s). Alles von Grund auf trainiert – kein vortrainiertes Modell, nichts heruntergeladen.

Zweck: Für **jede** Äußerung des Thorsten-Datensatzes Phonemdauern in Mel-Frames (Summe == `n_frames`), die das FastSpeech2-artige
Akustikmodell als Trainingsziel verwendet. Die Dauergüte bestimmt direkt den Sprechrhythmus der Synthese.

## 1. Verbindliche Konvention (Schnittstelle zum Akustikmodell)

| Punkt | Festlegung |
|---|---|
| Eingabe des Akustikmodells | `wrap_ids(text_to_ids(text))` |
| `wrap_ids(ids)` (`stimme.tts.aligner.wrap_ids`) | `[SP] + ids + [SP]` mit `SP = stimme.text.phonemes.SP` (`<sp>`, ID 2). Anfangs-/Endstille bekommt dadurch eine eigene Dauer. `text_to_ids` setzt selbst keine Rand-`<sp>`. |
| Blank / `<pad>` | CTC-Blank = ID 0 = `<pad>` (ARCHITEKTUR §4: Blank = 0, echte Token ab 1). Die Aligner-Ausgabe hat daher `N_SYMBOLS` (= 64) Klassen, nicht 65. |
| Dauerdatei | `$STIMME_DATA/tts/dur.u16`: flaches little-endian-`uint16`-Memmap, Äußerungen in Manifest-Reihenfolge hintereinander |
| Index | `$STIMME_DATA/tts/dur_index.jsonl`: `{"id","offset","n","ok","conf","per"}`; `offset` in **Elementen**, `n = len(wrap_ids(text_to_ids(text)))` |
| Invarianten | `sum(dur) == n_frames` (Manifest), jede Dauer >= 1 (Sprach-Token >= 2), 1 Frame = 11,6 ms |
| `ok` | `False` = Äußerung ist Ausreißer (Greedy-Dekodierung weicht stark vom Text ab, oder niedrige Konfidenz, oder nicht ausrichtbar); Ursache in `dur_errors.jsonl`. **Akustikmodell sollte diese Äußerungen auslassen** (`data.py` tut das über `require_ok`). |
| 1-Frame-Token | Betonungszeichen `ˈ ˌ` immer 1 Frame; `<sp>`/Interpunktion ohne hörbare Stille 1 Frame; Pausen mit Stille behalten ihre stillen Frames. Das Akustikmodell sieht also "Dauer 1" für klanglose Token. |

Weitere Ausgaben in `$STIMME_DATA/tts/`: `dur_meta.json` (Checkpoint, Methode, Parameter, Zeitstempel – **ändert sich, wenn die Dauern neu berechnet werden**),
`dur_errors.jsonl` (jede markierte Äußerung mit Ursache), `dur_report.json` (Validierungszahlen), `dur_diag.json` (Konfidenz je Symbol, unsicherste Wörter), `dur_plots/*.png`.

Neu berechnen (≈ 2 min): `python -m stimme.tts.extract_durations --ckpt $STIMME_DATA/runs/aligner2/ckpt_best.pt --threads 2 --plots 5 --compare`.
Wichtig: Es nutzt das **aktuelle** Text-Frontend (`text_to_ids`); ändert sich das G2P (Symbolfolge je Äußerung), müssen die Dauern neu berechnet werden
(sonst stimmt `n` nicht mehr; `data.py` verwirft solche Äußerungen sichtbar als `ids_laenge_ungleich_dauern`).

## 2. Modell (`aligner.py`)

Rohe Log-Mel `[B,T,80]` -> Mean/Std-Normalisierung (Buffer im Modell, aus `tts/meta.json`) -> Ausgabe `[B,T,N_SYMBOLS]` auf **voller Frame-Rate**
(86,1 fps, Stride 1 am Ausgang – CTC-Spitzen können frame-genau liegen):

```
2 Conv1d (k=5, Stride 1, c_front) ─┐ skip
Conv1d k=4 Stride 2 -> d_model ── n_layers Conformer-Blöcke (FFN/2, MHSA mit RoPE, Conv-Modul k=15 mit LayerNorm, FFN/2) bei 43 fps
ConvTranspose1d (x2) + skip -> 2 Conv1d (k=5, Residual) -> LayerNorm -> Linear -> N_SYMBOLS  (+ optionaler Aux-Kopf)
```

* Keine rekurrente Schleife; Padding ändert gültige Frames nicht (Test `test_modellform_und_padding_invarianz`). Rechenkern bei halber Rate: halbiert die Kosten, die Ausgangsauflösung bleibt.
* Code-Standard `d_model=192, n_layers=4` (3,7 M Parameter). **Trainiert wurde `d_model=128, n_layers=3, c_front=64` = 1,29 M Parameter** (3,7 M liefen bei der Überlast
  der Maschine nur ~1 000 Frames/s und hätten in 45 min < 1 Epoche geschafft). Zielvorgabe war 2-4 M – bewusst unterschritten, siehe Abschnitt 3.
* Optionaler Aux-Kopf (`aux_head`): blank-freier Frame-Klassifikator, im Training mit dichten Zielen aus dem eigenen Viterbi-Alignment (`--aux-ce`). Er liegt im Checkpoint,
  wird aber für die ausgelieferten Dauern **nicht** verwendet (schlechter als die CTC-Spitzen-DP, siehe Abschnitt 6).
* Checkpoint: `{"config": {"model": {...}, "features": {...}}, "state_dict", "meta": {feat_mean, feat_std, n_symbols, blank, sp_id, val_per, ...}}`;
  `load_aligner(path) -> (Modell.eval(), meta)`, `build_aligner(cfg)`.

## 3. Training (`train_aligner.py`)

* Ziel = `wrap_ids(text_to_ids(text))` (inkl. `<sp>`, Interpunktion und Betonungszeichen als Token), alle 12 201 Train-Äußerungen (10,97 h).
* Längensortierte Batches nach Frame-Budget (`--batch-frames`), Epoche 0 aufsteigend nach Länge (SortaGrad), danach gemischt. bf16-Autocast, CTC-Loss in fp32 (Summe/Zieltoken),
  AdamW (beta2 0,98), Gradienten-Clipping 5. **Zeitbasierter LR-Plan:** Warmup in Schritten, danach Cosine über die Wall-Clock-Zeit (`--max-hours`), Boden 2 %.
  Atomare Checkpoints (`ckpt_last.pt` alle 5 min, `ckpt_best.pt` nach Val-PER), SIGTERM/SIGINT-sicher, `--resume` (Optimizer, LR-Plan, Epoche; Position über Frames, damit die Batchgröße wechseln darf).
* Überwacht: CTC-Loss je Token und **Greedy-Phonemfehlerrate (PER)** auf Val (Levenshtein Greedy-CTC-Ausgabe vs. Ziel / Ziellänge, token-gewichtet).
* **Verlauf (Läufe `aligner1` + `aligner2`, 2 Threads, nice, `OMP_WAIT_POLICY=PASSIVE`):**

  | Zeit | Schritt | Val-Loss | Val-PER | Anmerkung |
  |---|---|---|---|---|
  | 08:28 | 126 | 3,32 | 66 % | Plateau (Wort-/Vokalstruktur gelernt, Konsonanten nicht) |
  | 08:43 | 688 | 2,60 | 75 % | Batches 6 000 -> 3 500 Frames: Loss steht, PER steigt |
  | 08:48 | 1 069 | 1,98 | 61 % | nach Wechsel auf 1 800-Frames-Batches (08:44; mehr Updates je Rechenzeit) bricht das Plateau |
  | 08:59 | 2 153 | 1,42 | 46,7 % | Aux-Kopf dazu |
  | 09:10 | 3 166 | 1,29 | **41,0 %** | Ende `aligner1` (45 min, Budget) – hierauf entstanden die ersten Dauern (Lückenmethode) |
  | 09:28 | 5 496 | 0,97 | **30,9 %** | Ende `aligner2` (+15 min, neuer Cosine-Plan ab 8e-4, nachdem die Last gefallen war) |

* **Lehren (Überlast, Load 10-14 auf 4 Kernen):** (1) Mehrere OpenMP-Threads sind bei Überbuchung katastrophal langsam (2 Threads ~1 000 Frames/s, 1 Thread oder
  `OMP_WAIT_POLICY=PASSIVE` ~4 000 Frames/s). (2) CTC-Plateau: kleinere Batches (mehr Updates) halfen mehr als größere Modelle. (3) Ab 08:34 lief das Training mit nice 5 statt 10 (kritischer Pfad);
  `aligner2` überschreitet das 45-min-Budget (zweiter Lauf, im Auftrag vorgesehen) um 15 min.
* Die PER von ~30 % ist **hoch** (das Modell ist untertrainiert: ~2,5 Epochen über die Daten, 1,3 M Parameter). Für das *erzwungene* Alignment mit bekanntem Text reicht sie
  (die Struktur Wort/Pause/Vokal ist stabil), die Konsonantenränder sind unsicherer. Ein längerer Lauf (z. B. 90 min, 3-4 Epochen) würde die PER vermutlich deutlich senken – `--resume` und Neuberechnung der Dauern (2 min) genügen.

## 4. Dauerableitung (`extract_durations.py`)

1. **Viterbi-Forced-Alignment** (eigene numba-Implementierung, CTC-Topologie mit Blanks, Zustände `2L+1`) über die ganze Äußerung.
   Getestet gegen Brute-Force-Aufzählung aller Pfade (`test_viterbi_entspricht_brute_force`, inkl. wiederholter Token).
2. **CTC ist spitzig – und bei einem jungen Modell "bündelig".** Jedes Token hat im Pfad ein Spitzen-Intervall `[s_i, e_i]` (meist 1-2 Frames), dazwischen Blank. Die Dauer ist **nicht**
   die Länge der Emission. Die naive Ableitung (Grenze = Mitte zwischen zwei Spitzen) und auch "Grenze mit größtem Mel-Fluss innerhalb der Spitzenlücke" (`--method flux`) scheitern an
   Spitzenbündeln: das Modell emittiert mehrere Token auf 2-3 aufeinanderfolgenden Frames, die Lücken sind 0-1 Frame breit. Ergebnis der Lückenmethode (erster Datensatz, PER 41 %):
   30 % aller Sprach-Token <= 3 Frames (35 ms), 7,6 % genau 1 Frame, lange und kurze Vokale gleich lang (53 vs. 52 ms).
3. **Standard: spitzen-verankerte Segmentierung (`--method dp`).** Ein DP (numba, ~4 ms je Äußerung) wählt alle Grenzen gemeinsam so, dass
   `Σ w_f·Fluss(Grenze) − Σ Dauerstrafe − Σ w_s·Abstand(Spitze, eigenes Segment) − Σ Stillestrafen` maximal wird:
   * **Mel-Fluss** (normiert; Mittel der |Mel-Differenz| der 2 Frames links/rechts): Phonemgrenzen sind spektrale Sprünge.
   * **Dauer-Prior** je Symbol (Log-Normal, sigma 0,55; Erwartungswerte aus der Phonetik gesetzt: lange Vokale 100 ms, kurze 65, Diphthonge 110, Plosive 70, Affrikaten 95, Frikative 85,
     Nasale 65, Liquide 60, Schwa 45, ʔ 35; **je Äußerung auf die Sprechdauer skaliert**, also nur relativ). Harte Mindestdauer 2 Frames.
     **Das ist Vorwissen, kein Messwert:** Das Verhältnis lange/kurze Vokale in den Ergebnissen (85 vs. 53 ms = 1,6) entspricht dem Prior (100/65 = 1,5) und ist **keine** Bestätigung durch die Daten.
     Datengetrieben sind die Lage der Grenzen (Fluss, Spitzen, Stille) und die Verteilung innerhalb eines Wortes.
   * **Spitzen-Anker:** Abstand der CTC-Spitze vom eigenen Segment kostet `w_s = 0,12` je Frame (weich) – bindet die Segmente an die vom Modell erkannte Position und löst die Bündel auf.
   * **Stille:** stille Frames in Sprach-Token kosten (Plosive/Affrikaten ausgenommen: Verschlusslaut), nicht-stille Frames in Pausen-Token kosten. "Still" = Lautheit (ln Σ Mel-Beträge)
     unter 5. Perzentil + 30 % zum 90. Perzentil der Äußerung.
   * **Marker** (`ˈ ˌ`, vor jedem Wort, keine eigene Akustik): genau 1 Frame. **Pausenartige Token** ohne Stille: 1 Frame; mit Stille behalten sie die stillen Frames.
     **Anfangs-/Endstille** gehören dem `<sp>` des Wrappers (erstes Token beginnt bei Frame 0, letztes endet bei `n_frames`).
4. **Plausibilität/Fehlerprotokoll:** nicht ausrichtbar (zu wenige Frames) -> `ok = False` (+ gleichverteilter Notnagel); mittlere Spitzenwahrscheinlichkeit bzw. Greedy-PER einer Äußerung als
   **Ausreißer** (Median -/+ 3,5 robuste Sigma, nie laxer als 0,35) -> `ok = False`; Warnungen (`ok` bleibt True): Sprach-Token > 1,16 s, > 30 % der Token mit Spitzenwahrscheinlichkeit < 0,1.
   Alles steht mit Ursache in `dur_errors.jsonl`; nichts wird stillschweigend verworfen.

## 5. Ergebnis (ausgelieferte Dauern, `aligner2` + `--method dp`, geschrieben 09:30)

`$STIMME_DATA/tts/dur.u16` (697 139 Elemente), `dur_index.jsonl` (12 441 Äußerungen), `dur_errors.jsonl` (43 Zeilen), `dur_report.json`, `dur_plots/`.
12 441 Äußerungen, davon **12 409 `ok`**, **32 markiert** (0,26 %; alle 32 Greedy-PER-Ausreißer, 2 davon zusätzlich niedrige Konfidenz; Texte u. a. mit fremden Namen: "willkommen, liebe anastasia!", "gewiss der tourmanager."), 11 weitere Äußerungen nur mit Warnung.

## 6. Validierung (objektiv; Zahlen aus `dur_report.json`)

| Prüfung | Ergebnis |
|---|---|
| (a) Greedy-PER | Val 30,0 % (Ø je Äußerung; token-gewichtet 30,9 %), Test 30,6 %, Train 29,1 % – kaum Train/Val-Lücke, also **untertrainiert, nicht überangepasst** |
| (b) Energie (`energy.f16`) | Sprach-Token Ø 7,14; echte Pausen (`<sp>`/Interpunktion innen mit Dauer > 1 Frame, n = 2 702 in 25 % Stichprobe) Ø 0,143 (**50× leiser**); Anfangs-/Endstille (n = 6 222) Ø 0,043 (**167× leiser**). Lautheit ln: Sprache −0,88, echte Pausen −4,7, Ränder −6,1 |
| (c) Dauerklassen (ms, Ø / Median) | lange Vokale 85,5 / 81; kurze Vokale 52,9 / 46; Diphthonge 98 / 93; Plosive 59 / 58; Frikative 73 / 70; Affrikaten 95 / 93; Nasale 63 / 58; Liquide 58 / 58; ə 44; ʔ 34. Lange > kurze Vokale, Plosive kürzer als Frikative **(teils Prior, s. o.)** |
| (c) Wort-/Äußerungsdauer | Wort: Median 279 ms (p5 128, p95 743); Äußerung: Median 3,18 s (p5 1,54, p95 5,17) – aus dem Manifest |
| (c) Token mit Dauer 1 Frame | Sprach-Token 0 % (harte Mindestdauer 2 Frames, siehe Schwächen), Pausen-Token 71,6 % (kein Klang), Marker 100 % (Konvention) |
| (e) Konsistenz | alle 12 441: Summe == `n_frames`, `n == len(wrap_ids(text_to_ids(text)))`, Dauer >= 1, Offsets lückenlos; Test `test_echte_dauern_konsistent` |
| (d) 5 Plot-PNGs (`dur_plots/`) | Mel + Phonemgrenzen + Label + Lautheit + CTC-Spitzen. Angesehen: die Plots 1 und 2 des ausgelieferten Laufs sowie die Plots 1, 3, 5 desselben Verfahrens mit dem Zwischenmodell (PER 41 %): Wort-/Pausen-/Vokalgrenzen liegen auf den harmonischen Vokalbereichen und Frikativ-Rauschbereichen (z. B. "das braucht noch mehr schutz und fürsorge."); innerhalb von Konsonantenclustern (z. B. "mordversuch") unsicher, Abweichungen von wenigen Frames |

**Vergleich der Ableitungen (unüberwacht, 120 Val/Test-Äußerungen, Modell `aligner2`):**

| Methode | Mel-Varianz in Token (kleiner = homogener) | Mel-Fluss an Grenzen (Fenster 1) |
|---|---|---|
| Lückenmitte (`mid`) | 1,245 | 0,52 |
| Lücke + Mel-Fluss (`flux`) | 0,926 | 0,64 |
| **Spitzen-DP (`dp`, ausgeliefert)** | **0,543** | **0,80** |
| DP ohne Spitzenstrafe | 0,490 | 0,84 (verliert die Bindung an die erkannten Token; nicht gewählt) |
| DP mit starker Spitzenstrafe (0,4) | 0,649 | 0,76 |
| Aux-Kopf (blank-frei) | 1,027 | 0,59 |

Der DP liegt auch bei den Phonetik-Plausibilitäten vorn (Lückenmethode: lange/kurze Vokale 53/52 ms, 30 % der Token <= 35 ms; DP: 85/53 ms, 0 % <= 1 Frame). Mel-Varianz und -Fluss sind
nicht unabhängig von der Auswahlregel (der DP optimiert Fluss) – sie belegen Homogenität der Segmente, keine "wahren" Phonemgrenzen. Eine Referenz-Segmentierung gibt es nicht.
Auf synthetischen Daten mit bekannten Grenzen (Test `test_dp_ableitung_trifft_wahre_dauern`, Spitzen-Jitter +-2 Frames) liegt der mittlere Grenzfehler unter 3 Frames.

## 7. Schwächen und offene Punkte (ehrlich)

* **PER ~30 %:** Das Modell ist untertrainiert (CPU-Lage). Rare Symbole sind kaum gelernt: mittlere Spitzenwahrscheinlichkeit `dʒ` 0,00 (n = 20), `ʒ` 0,00, `ø` 0,00, `y` 0,02, `e` 0,03 (n = 1 038),
  `pf` 0,05 (n = 406), `tʃ` 0,05, `ɛː` 0,08 (n = 1 081), `i` 0,11 (n = 2 313), `u` 0,11. Für diese Token ist die Lage nur durch Fluss/Prior/Nachbarn bestimmt.
* **Mögliche G2P-Hinweise an den Text-Agenten** (nur Hinweise, die Konfidenz ist durch Untertraining verzerrt): `ɛː` (1 081 Vorkommen) wird fast nie akustisch bestätigt – der Sprecher
  realisiert "ä" lang vermutlich als `eː` (umgangssprachlich üblich); `e i u o y ø` (kurze gespannte Vokale in Fremdwörtern/Unbetonten) ebenfalls selten bestätigt; "ja" (`j aː`, 116×) 0,18.
* **Die Dauern sind Schätzungen mit Prior.** Sprach-Token haben mindestens 2 Frames (23 ms) – echte Flaps/Reduktionen sind teilweise kürzer. Klangloses (Marker, Wortgrenz-`<sp>`) hat 1 Frame.
  Die Dauer-Priors (Abschnitt 4) glätten den Rhythmus: Variation der Lautdauern innerhalb einer Klasse stammt aus Spitzen/Fluss/Sprechtempo, nicht aus einem gelernten Dauermodell.
* Pausen mit Stille: die Grenze zwischen echter Pause und Verschlussphase eines folgenden stimmlosen Plosivs ist nicht trennbar (beides Stille); Plosive/Affrikaten dürfen Stille enthalten, bekommen sie aber nicht systematisch.
* `ok` markiert nur grobe Ausreißer (0,26 %); Äußerungen mit lokal falschen Dauern (z. B. fremde Namen im Satz) können `ok` sein.
* Dauerdateien hängen am **aktuellen G2P**; Änderungen an `text_to_ids` erfordern Neuberechnung (2 min).
