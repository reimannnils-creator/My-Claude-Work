# TTS-Evaluation (objektiv)

Hören ist hier nicht möglich; die Qualität wird deshalb über objektive Kennzahlen und Spektrogramm-PNGs bewertet.
Implementierung: `stimme/tts/eval_tts.py`. Aufruf:

```bash
OMP_NUM_THREADS=1 python -m stimme.tts.eval_tts --am models/tts/am.pt --split val --n 100 --tag am_main \
    [--vocoder neural|griffinlim|auto|none] [--prompts tests/data/prompts_de.txt] [--skip-wer]
```

Ausgabe: `$STIMME_DATA/eval/tts/<tag>/{metrics.json, report.md, val_*.png, prompt_*.png}`.
`--vocoder auto` nimmt `models/tts/vocoder.pt`, sonst Griffin-Lim (nur für Plumbing/RTF-Größenordnung, nicht für Qualität).

## Metriken

Alle Mel-Werte sind **roh** (natürlicher Logarithmus des Betrags-Mel, 80 Bänder, wie der Vokoder sie liest).

| Metrik | Definition | Lesart |
|---|---|---|
| `mel_l1` | mittlere \|Mel_gen − Mel_echt\| (ln-Einheiten) mit **Referenz-Dauern**, Pitch/Energie vorhergesagt (= Synthesepfad) | kleiner = besser; Stille und Sprache zählen gleich |
| `val_mel_l1_tf` (nur Training) | wie oben, aber Pitch/Energie aus den Referenzdaten (Teacher-Forcing) | Obergrenze dessen, was der Decoder bei perfekter Prosodie könnte |
| `mcd_db` | Mel-Cepstral-Distortion: Kosinusreihe der Log-Mel (`c_m = DCT-II/N`), m = 1..24, `(10/ln10)·sqrt(2·Σ Δc_m²)` je Frame | Größenordnung wie Literatur-MCD, aber **nicht** identisch mit WORLD-MCD (Mel- statt Mel-Cepstrum-Analyse); nur zum Vergleich zwischen eigenen Läufen |
| `dur_mae` / `_phone` / `_pause` | mittlerer absoluter Fehler der vorhergesagten (gerundeten) Dauern in Frames (1 Frame = 11,6 ms); getrennt für Phoneme und Pausensymbole (`<sp>`, Satzzeichen) | Pausendauern sind schwer vorhersagbar (große Streuung) |
| `len_ratio` | Gesamtdauer frei vorhergesagt / echt | ideal 1,0 |
| `f0_rmse_st`, `f0_corr` | RMSE in Halbtönen und Korrelation (ln-F0) auf Frames, die in Vorhersage **und** Referenz stimmhaft sind (GT-Dauern) | |
| `voiced_acc` | Übereinstimmung stimmhaft/stimmlos je Frame | |
| `gv_ratio_*` | Global-Variance-Verhältnis: mittlere zeitliche Varianz je Mel-Band (generiert) / (echt); `gtdur` = mit Referenz-Dauern, `free` = frei laufend; `_perbin` = Mittel der Verhältnisse je Band | **< 1 = Über-Glättung** (dumpfer Klang); um 1 ist gut, > 1 deutet auf Rauschen |
| `f0_{real,gtdur,free}_*` | je Äußerung: geometrisches Mittel [Hz], Std [Halbtöne], Std der Frame-zu-Frame-Änderung (`delta_std_st`, Konturlebendigkeit), stimmhafter Anteil; gemittelt über Äußerungen | Vorhersage-Kontur sollte Std/Delta-Std des Sprechers erreichen; zu glatte Kontur klingt monoton |
| Prosodie-Rauschen (`--noise-sweep`) | frei laufende F0-Std und Delta-Std sowie Längenverhältnis für `pitch_noise` ∈ {0; 0,1; 0,2; 0,3} (`dur_noise` = Hälfte) neben den echten Werten | Wert wählen, bei dem Std/Delta-Std dem Sprecher nahekommen (Standard im Synthesizer: 0) |
| Echtzeitfaktor | Rechenzeit / Audiodauer bei **1 Thread** (20 Prompts): Akustikmodell, Vokoder, gesamt | < 1 = schneller als Echtzeit |
| Round-Trip-WER | Prompt → TTS → `stimme.stt.recognizer.Recognizer` → WER/CER gegen `normalize_transcript(Prompt)` | nur wenn Recognizer **und** Gewichte existieren, sonst im Bericht als „übersprungen" mit Grund; mischt Fehler von TTS und STT |

Die F0-/Energie-Referenzen stammen aus dem eigenen F0-Tracker (`stimme.audio.f0`), nicht aus einem Fremdmodell; die Genauigkeit
des Trackers begrenzt damit auch die F0-Metriken.

## Spektrogramm-PNGs

`val_NN.png`: echtes Mel, Mel mit Referenz-Dauern, frei laufendes Mel und F0-Konturen (Hz) übereinander. Worauf achten:

* Harmonische Streifen in den unteren Bändern bei Vokalen (fehlen = zu glatt/unscharf),
* Frikativ-Energie oben (s, sch) und Plosiv-Lücken, klare Wortgrenzen/Pausen,
* frei laufende Länge ähnlich der echten, F0-Kontur nicht flach.

`prompt_NN.png`: freier Lauf für Prompts aus `tests/data/prompts_de.txt` (erster Chunk), ohne Referenz.

## Grenzen

* Mel-Abstände sagen wenig über Natürlichkeit; ein sehr niedriger Mel-L1 mit GV-Verhältnis ≪ 1 bedeutet „sicher, aber dumpf".
* Es gibt keinen Hörtest. Das Urteil „natürlich" bleibt ungeprüft, bis jemand das Ergebnis anhört.
* Val/Test haben je 120 Äußerungen desselben Sprechers; Streuung zwischen Äußerungen ist erheblich, Unterschiede < ~2 % sind nicht belastbar.

## Referenzwerte: Probelauf (15 min, 578 Schritte ≈ 1,3 Epochen, `main`, 100 Val-Äußerungen)

Zum Einordnen der Skala – **kein** Qualitätsziel; ein ausgetrainiertes Modell (~5 h) sollte deutlich darunter (Mel-L1, MCD) bzw. darüber (F0-Korrelation) liegen.

| Metrik | Probelauf |
|---|---|
| Mel-L1 (GT-Dauern) | 0,735 |
| MCD | 5,50 dB |
| F0-RMSE / -Korrelation | 2,85 st / 0,66 |
| GV-Verhältnis (GT-Dauern / frei) | 0,885 / 0,887 |
| Dauer-MAE (alle / Phoneme / Pausen) | 1,18 / 1,25 / 0,82 Frames |
| Längenverhältnis frei/echt | 0,955 |
| F0 echt: Std / Delta-Std | 3,7 / 1,3 st |
| F0 vorhergesagt: Std / Delta-Std | 2,7 / 0,86 st |
| RTF Akustikmodell (1 Thread) | 0,0115 |
