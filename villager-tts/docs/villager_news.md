# Training auf den Villager-News-Stimmen

Die Sprachstimme (`--mode speech` und die Browser-Seiten) ist auf die gesprochenen Zeilen des
**Villager-News-Add-ons** (Oreville Studios & Element Animation) trainiert. Das Add-on selbst ist nicht im
Repository; die Werkzeuge laufen auf deiner eigenen Kopie.

## Analyse

| | |
|---|---|
| Clips im Add-on | 2235 (Ogg, mono) |
| davon mit Untertitel | 2212 – die exakten Texte stehen im Add-on-Skript + `texts/en_US.lang` |
| Bürgermeister (Baby-Villager, ~450 Hz) | 213 Zeilen – per Stimmprofil + Dialog-Gruppe erkannt, **nicht** verwendet |
| Villager-Zeilen fürs Training | 1977 (davon 349 aus eigenen Dialogen als Testmenge zurückgehalten) |
| Tonhöhe (Median der Zeilen) | **259 Hz** |
| Tonlage je Satzart | „.“ −2,9 · „?“ −0,8 · „!“ +0,9 · „!!“ +2,7 · „!!!“ +3,2 · „…“ −3,5 Halbtöne |
| Melodie **innerhalb** eines Satzes | wie normale Sprache (0,93 × Piper) – das Lebhafte kommt von der Tonlage pro Satz |
| Tempo (stimmhafte Teile) | 1,35 × länger als Piper |
| Hauch (Aperiodizität) | über 2 kHz +0,05…+0,11, darunter −0,04 |

## Training

1. `tools/vn_dataset.py ADDON WORK` – Untertitel auslesen, Clips wandeln, Bürgermeister aussortieren,
   jede Zeile von Piper (en_US-ryan) sprechen lassen → paralleles Korpus.
2. `tools/train_vn.py WORK` – WORLD-Analyse beider Seiten, DTW-Ausrichtung (zweimal, das zweite Mal mit der
   schon umgewandelten Quelle), kleines neuronales Netz (MLP 150→192→192→30, numpy) bildet die
   Spektralhüllkurve (Mel-Cepstrum, ±2 Frames Kontext) von Piper auf die Villager ab; ~600 000 Frame-Paare.
3. `tools/vn_prosody.py WORK` – Tonlage je Satzart, Melodie, Tempo (Praat).
4. `tools/vn_calibrate.py WORK` – Tonlage Ende-zu-Ende an Trainingszeilen nachjustieren (+1,6 Halbtöne).

Ergebnis: `villagertts/data/vn_model.json` (1,6 MB). Python (`vocoder.py`) und Browser (`web/speech/villager_dsp.js`,
inkl. Port von WORLD-CheapTrick, bitgenau) rechnen dasselbe Netz.

## Ergebnis auf den zurückgehaltenen Test-Zeilen (30 Sätze, nie im Training)

| | vorher (Hand-Einstellung) | trainiert |
|---|---|---|
| Wortfehler (Whisper) | 10,4 % | 8,9 % |
| Hüllkurven-Abstand zu echt | 51,4 | 45,5 |
| Tonlage-Fehler, Median | +1,8 Halbtöne | −0,15 |

Das Netz wird zu 70 % pro Frame angewendet (`VN_DYNAMIC`); voll angewendet glättet es die Laute zu sehr
(Wortfehler 22 %). Einzelne Frames werden auf ±12 dB begrenzt (`VN_LIMIT`). Deutsch nutzt dasselbe Modell
(trainiert ist es auf der englischen Piper-Stimme); die Verständlichkeit blieb im Rahmen der Messgenauigkeit gleich.

Neu trainieren: die vier Schritte oben, danach `node web/speech/build.mjs` (und `--offline`).

## Eigene Villager-Stimme (Fine-Tuning, Englisch)

Die Umwandlung einer fremden Stimme kommt nur bis zu einem Punkt. Deshalb ist Piper selbst nachtrainiert:

* Start: `en_US-lessac-medium` (Checkpoint aus rhasspy/piper-checkpoints), 1592 saubere Villager-Zeilen
  (ohne Regieanweisungen, ohne die Test-Dialoge), CPU, Batch 8, ~13 min pro Epoche
  (`tools/vn_finetune.py`, Export `tools/vn_export.py`, Bewertung `tools/vn_eval.py`).
* Eingebaut ist Epoche 6 (val_mel 0,603), gepackt auf 8 Bit (`tools/pack_model.py`, 16 MB) in
  `villagertts/data/voice_villager_en.*`; beim ersten Start wird daraus die .onnx im Cache gebaut.
* Synthese mit etwas Variation (noise 0,3 / 0,8) – klingt lebendiger; dafür ist sie nicht mehr bitgenau
  reproduzierbar.
* Danach nur noch leichte Bearbeitung (`vocoder.restyle`): Stimme tief/hoch (Tonlage ±5 Halbtöne, Formanten
  ×0,90/×1,10), `[pitch]`, und das Satzende: „?“ gleitet auf +4 Halbtöne über die Satzmitte, „!“ auf +1
  (von sich aus fällt die Stimme am Satzende ~8 Halbtöne).

Zwischenstand Epoche 5 auf 20 Test-Zeilen: Hüllkurven-Abstand 43,7 (Umwandlung 45,5, Lessac roh 81,6),
Tonlage ~1 Halbton daneben; Wortfehler noch höher als bei den echten Zeilen (9 %), v. a. bei kurzen Ausrufen.
Weitere Epochen laufen; ein besserer Checkpoint wird einfach neu gepackt.

Einrichtung für das Training (einmalig): `pip install torch lightning onnxscript "setuptools<81"`; der
Wheel von piper-tts 1.8 enthält kein kompiliertes `monotonic_align` – ein numba-Ersatz (`core.py` mit
`maximum_path_c`) unter `piper/train/vits/monotonic_align/monotonic_align/` genügt; `--data.trim_silence false`
(pysilero-vad-Version passt nicht), `--model.mos_metric none`.
