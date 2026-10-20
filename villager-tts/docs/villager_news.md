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
