# Sprachmodell und CTC-Decoder (STT)

Dieses Dokument beschreibt das selbst implementierte Wort-n-Gramm-LM (`stimme/stt/lm.py`), den CTC-Decoder mit LM-Fusion
(`stimme/stt/decoder.py`), die Skripte zum Bauen und Abstimmen und die Messwerte. Es wird kein fremdes Modell verwendet; alle
Zähler und Wahrscheinlichkeiten stammen aus dem eigenen Training auf Wikipedia-DE und MLS-Train-Transkripten.

Dateien: `scripts/build_lm_corpus.py` (Korpus), `scripts/build_lm.py` (LM bauen), `scripts/tune_decoder.py` (Parameter suchen,
Benchmark), `stimme/stt/lm.py`, `stimme/stt/decoder.py`, `tests/test_lm.py`, `tests/test_decoder.py`.

## 1. Korpus (`scripts/build_lm_corpus.py`)

Quellen (alles unter `$STIMME_DATA/raw`):

* Wikipedia-DE (`wiki-00001/10.parquet`, Spalte `text`): Rowgroups in zufälliger Reihenfolge (fester Seed), bis das Wortziel erreicht ist.
  Absätze -> Sätze (Trennung an `.!?` + Grossbuchstabe; Abkürzungen, Initialen und Ordinalzahlen trennen nicht), danach harte Filter:
  nur Sätze mit Satzzeichen am Ende, ohne Vorlagenreste (doppelte Leerzeichen, `( )`, ` ,`), ohne Klammerreste, ohne Sonderzeichen
  (`% & § € / | [ ] …`, URLs), **kein einziges** Zeichen ausserhalb lateinischer Buchstaben/Ziffern/Standard-Satzzeichen (strenger als
  die geforderten >95 %; sonst entstehen durch die Normalisierung zerhackte Wörter wie „k benhavn“). Klammerinhalt wird entfernt.
  Danach `normalize_transcript`, 3-40 Wörter, kein Wort > 35 Zeichen, exakte Duplikate raus, höchstens 300 Sätze je Artikel.
* MLS-**Train**-Shards (`train-*.parquet`, nur Spalten `transcript` und `chapter_id`, kein Audio). Dev/Test werden nie geöffnet.
  Das LM sieht die Transkripte mit Gewicht 2 (Hörbuch-Domäne).
* Ziffern: `normalize_transcript` schreibt Zahlen derzeit nicht aus (Stub); Sätze mit Ziffern werden deshalb verworfen
  (automatische Erkennung über eine Testnormalisierung; sobald das Text-Frontend Zahlen ausschreibt, einfach neu laufen lassen).

Held-out (nie im Training): Wikipedia-Artikel mit `crc32(id) % 100 == 0` (ganze Artikel) und drei MLS-Train-Kapitel
(`crc32(chapter_id) % 8 == 6`: Kapitel 2360, 2430, 5256 – andere Bücher/Sprecher als der Rest, also ein Stellvertreter für das
buchfremde Dev/Test; die MLS-Train-Shards bestehen nur aus 25 Kapiteln).

Ergebnis (`$STIMME_DATA/text/`):

| Datei | Inhalt |
|---|---|
| `lm_wiki.txt` | 1 771 684 Sätze, 26,2 Mio Wörter |
| `lm_mls.txt` | 33 346 Zeilen, 1,03 Mio Wörter |
| `lm_corpus.txt` | Wiki + MLS 2x = 1 838 376 Zeilen, 28,3 Mio gewichtete Wörter (MLS-Anteil 7,3 %), 1,08 Mio Wortformen |
| `lm_heldout_wiki.txt` / `lm_heldout_mls.txt` | 18 792 Sätze (274 k Wörter) / 3 951 Zeilen (113 k Wörter) |
| `lm_vocab.txt` | `Wort<TAB>gewichteter Zähler`, absteigend (Zähler >= 2: 521 032 Wörter) |
| `lm_corpus_stats.json` | Statistik inkl. Verwerfungsgründe (3,5 Mio Kandidatensätze, davon 1,18 Mio wegen Ziffern verworfen) |

Laufzeit 292 s, ein Prozess, `nice -n 10`, wenige hundert MB RAM.

## 2. Sprachmodell (`stimme/stt/lm.py`)

### Modell

Interpoliertes **modifiziertes Kneser-Ney** (Chen/Goodman), Ordnung 3 (Ordnung 1-3 wählbar). Ein 4-Gramm ist bewusst nicht
umgesetzt: bei 18-Bit-Wort-IDs passt ein 4-Gramm nicht mehr in einen `uint64`-Schlüssel, und der Perplexitätsgewinn des Trigramms
gegenüber dem Bigramm (siehe Messwerte) liegt auf der MLS-Domäne schon nur bei wenigen Prozent.

* Vokabular: `<unk>`=0, `<s>`=1, `</s>`=2, danach die häufigsten Wörter (gewichtete Zähler). Alles Übrige wird beim Training
  zu `<unk>`. Maximal 2^18-1 IDs.
* Zählen in numpy: Satzstrom `<s> w … </s> <s> …` als `uint32`, gültige n-Gramm-Fenster (kein `<s>` ausser vorn, kein `</s>` ausser
  hinten) -> gepackte `uint64`-Schlüssel `w1<<36 | w2<<18 | w3` -> blockweise sortieren, Läufe zählen, Läufe verschmelzen
  (`argsort(kind="stable")` nutzt die sortierten Läufe). Kodierung der Texte blockweise per pyarrow-Hash (`index_in`).
* Zähler je Ordnung: Höchstordnung roh, darunter Fortsetzungszähler N1+(• w…) (Zahl verschiedener linker Nachbarn); n-Gramme, die
  mit `<s>` beginnen, behalten rohe Zähler. Quellen mit Gewicht `w` zählen ihre Fortsetzungs-Typen `w`-fach (gewichtete
  Fortsetzungszähler), nicht bloss die Rohzähler.
* Rabatte D1/D2/D3+ je Ordnung aus den Zähler-Zählern n1..n4 (`Y = n1/(n1+2 n2)` usw.), mit Rückfallwerten bei leeren Klassen.
* Interpolation: `p(w|h) = max(c-D,0)/c(h) + γ(h)·p(w|h')`, `γ(h) = (D1·N1(h•)+D2·N2(h•)+D3+·N3+(h•))/c(h)`;
  Unigramm-Ebene interpoliert mit der Gleichverteilung über alle Wörter ausser `<s>`.
* Darstellung wie bei KenLM: gespeichert wird je n-Gramm die *interpolierte* ln-Wahrscheinlichkeit; Abfrage:
  `stored(h,w)` falls vorhanden, sonst `bow(h) + ln p(w|h')` rekursiv. Backoff `bow(h)=ln γ(h)` (nach dem Pruning neu berechnet).
* **Pruning**: gewichtete Differenz (Seymore/Rosenfeld): je n-Gramm der Gewinn der Trainings-Log-Likelihood gegenüber dem
  Backoff, `c · ln(p / (γ·p_niedrig))`; n-Gramme unter der Schwelle `θ` fallen weg (Kontexte behaltener höherer n-Gramme bleiben).
  Danach werden die Backoff-Gewichte exakt neu normiert: `bow'(h) = (1 - Σ_behalten p(w|h)) / (1 - Σ_behalten p'_niedrig(w|h'))`
  (auf dem bereits gekürzten niedrigeren Modell gerechnet). Die Summe über das Vokabular bleibt dadurch 1 (Test und Messung unten).
* Bauablauf: `NGramLM.train_full(...)` (Zählen + Schätzen, ungekürzt, mit Pruning-Gewinnen) -> `.prune(theta)` -> `NGramLM`.
  `NGramLM.train(files, vocab_size, order, prune=θ)` fasst beides zusammen.

### Format (`lm.bin`, `np.savez_compressed`, Format `stimme-ngram-lm` v1)

`meta` (JSON in uint8: Ordnung, Rabatte, Schwellen, Trainingsdaten, Eintragszahlen), `vocab` (UTF-8, Zeilen), `uni_p`/`uni_bow`
(float32, dicht über alle IDs), `bi_keys` (uint64, sortiert), `bi_p`/`bi_bow` (float16), `tri_keys` (uint64, sortiert),
`tri_p` (float16). Werte sind natürliche Logarithmen. `NGramLM.load(path)` / `lm.save(path)`.

### Abfrage

```python
lm = NGramLM.load("lm.bin")
lm.score(("<s>", "das"), "haus")       # ln p(haus | <s> das); höchstens die letzten order-1 Wörter zählen
lm.score_sentence(["das", "haus"])     # inkl. <s> und </s>
lm.perplexity("heldout.txt")           # {"ppl", "ppl_words", "n_words", "oov_rate", ...}
lm.normalization(("in", "der"))        # Σ_w p(w|h), sollte ≈ 1 sein
lm.has_word(w); lm.has_prefix(p)       # Lexikon-Abfragen (Präfixsuche per Bisektion), vom Decoder genutzt
```

Skalare Abfragen laufen über `np.searchsorted` auf den sortierten Schlüsseln (Cache je `(h1,h2,w)`), Perplexität und
Normalisierungsprüfung sind vektorisiert.

## 3. Decoder (`stimme/stt/decoder.py`)

```python
greedy_decode(logp[T,V], tokenizer) -> DecodeResult
CTCBeamSearch(tokenizer, lm=None, beam_size=24, lm_weight=0.5, word_bonus=1.0, token_prune=-10.0,
              top_k=20, oov_penalty=-5.0, oov_char_penalty=-0.5, use_bos=True, use_eos=True, early_oov=True).decode(logp)
CTCBeamSearch(...).stream()            # BeamStream: feed(logp_chunk), partial(), finalize()
DecodeResult(text, tokens, frames, score, am_score, lm_score, words)
```

`frames[i]` ist der Encoder-Frame des ersten Emissions-Frames von `tokens[i]` (beim Zusammenfassen alternativer Alignments gilt der
Frame des wahrscheinlichsten Beitrags; Ketten sind unveränderlich, daher widerspruchsfrei).

### Algorithmus

CTC-Prefix-Beam-Search über BPE-Token. Jeder Beam-Eintrag ist ein Token-Präfix (Trie-Knoten) mit `p_b` (Pfade, die auf Blank enden) und
`p_nb` (auf Nicht-Blank); pro Frame: Blank, gleiches Token wiederholen (bleibt im Präfix), Erweiterung um jedes Kandidaten-Token
(gleiches Token nur nach Blank). Kandidaten: `ln p > token_prune`, höchstens die `top_k` wahrscheinlichsten (ohne Blank). Danach bleiben
die `beam_size` besten Präfixe nach `ln(p_b+p_nb) + LM-Anteil`.

**LM-Fusion auf Wortebene.** Ein Wort ist abgeschlossen, sobald das nächste Token den Wortanfangsmarker `▁` trägt bzw. am Ende. Dann
kommt `lm_weight · ln p(wort | letzte zwei Wörter) + word_bonus` zum Präfix-Score; der Kontext beginnt mit `<s>`; am Ende
`lm_weight · ln p(</s> | …)`. Der LM-Anteil hängt nur vom Präfix ab (nicht vom Alignment) und wird je Knoten gecacht.

**Lexikon-Präfix (`early_oov`).** Wörter ausserhalb des LM-Vokabulars sind erlaubt: `lm_weight · ln p(<unk>|…) + word_bonus`
plus `oov_penalty`. Die Strafe wird aber **sofort** verbucht, wenn das offene Wort kein Anfang eines Vokabelworts mehr ist (Bisektion auf
der sortierten Wortliste), dazu `oov_char_penalty` je weiterem Zeichen. Ohne das verliert die Beam-Search Hypothesen mit korrekten Wörtern
gegen unbestrafte, noch offene Zeichenfolgen (das LM greift erst beim Wortende) – im Selbsttest sank die WER dadurch von 30 % auf
unter 2 % (siehe Messwerte). Die Zeichenstrafe verhindert das Verschmelzen mehrerer Wörter zu einem langen OOV-Wort bei hohem LM-Gewicht.

### Parameter

| Parameter | Standard | Wirkung |
|---|---|---|
| `beam_size` | 24 | Zahl der Präfixe; Zeit wächst etwa linear |
| `lm_weight` | 0.5 | Gewicht des Wort-LM (0 = nur Akustik/Lexikon) |
| `word_bonus` | 1.0 | Bonus je Wort, gleicht die LM-Tendenz zu kurzen Äusserungen aus |
| `token_prune` | -10.0 | Tokens mit ln p unter der Schwelle werden nicht expandiert |
| `top_k` | 20 | Kandidaten-Tokens je Frame |
| `oov_penalty` | -5.0 | Strafe je OOV-Wort (in Score-Einheiten, nach `lm_weight`) |
| `oov_char_penalty` | -0.5 | Strafe je Zeichen ausserhalb des Lexikons |
| `use_bos` / `use_eos` | True | `<s>` als Kontext / `</s>`-Bewertung am Ende |
| `early_oov` | True | Lexikon-Präfix (siehe oben) |

Die Standardwerte sind **nicht** am echten Modell abgestimmt. Auf synthetischen Posteriors reagiert die WER stark auf `lm_weight`
(zu gross: Wörter verschmelzen); immer mit `scripts/tune_decoder.py` auf Dev-Posteriors des echten Modells nachstellen.
Der `Recognizer` übergibt nur `beam_size, lm_weight, word_bonus, token_prune`; die übrigen Parameter (`oov_penalty`, `oov_char_penalty`,
`top_k`) kommen sonst aus den Standardwerten – am besten `**decode.json` komplett durchreichen.

## 4. Abstimmen (`scripts/tune_decoder.py`)

Eingabe: npz mit `refs` und `logp_00000, …` (`save_logposteriors(path, [logp…], [ref…])`, `load_logposteriors`). Gitter oder
Koordinatensuche über `lm_weight`, `word_bonus`, `oov_penalty`, `oov_char_penalty`, `beam_size`; Ausgabe: WER-Tabelle, greedy-WER,
Beam-ohne-LM-WER, bestes Parameter-Set (JSON, direkt als `decode.json` für den `Recognizer` nutzbar).

```bash
python scripts/tune_decoder.py --logp dev_logp.npz --bpe $STIMME_DATA/stt/bpe.json --lm $STIMME_DATA/text/lm.bin \
    --n 300 --search coord --out decode.json
python scripts/tune_decoder.py --selftest                      # synthetische Daten, LM muss die WER deutlich senken
python scripts/tune_decoder.py --bench refs.txt --bpe … --lm …   # Echtzeitfaktor auf synthetischen Posteriors
```

## 5. Messwerte

Alle Zeiten auf einem **stark ausgelasteten** Rechner (Load ~10-12 auf 4 Kernen, geteilt mit Trainings-Läufen), also pessimistisch.

MESSWERTE_PLATZHALTER

## 6. Grenzen und offene Punkte

* **Keine echten WER-Werte**: ein trainiertes akustisches Modell lag beim Bau nicht vor. Die synthetischen Posteriors
  (Zeichen-Verwechslungen, kein realistisches Fehlerbild) taugen für Korrektheit, Geschwindigkeit und die Wirkung der Suchmechanik,
  nicht für eine WER-Prognose. `lm_weight`, `word_bonus`, `oov_penalty` müssen am echten Modell gesucht werden.
* **Ziffern**: wegen des Stub-Normalisierers fehlen ca. 1/3 der Wikipedia-Sätze (alle mit Ziffern). Neu bauen, sobald `normalize_transcript`
  Zahlen ausschreibt.
* **Domäne**: MLS-Held-out-Perplexität ist deutlich höher als die der Wikipedia (Hörbuch-Literatur, Namen, alte Schreibung, nur 25 Kapitel
  im Trainings-MLS). Mehr Gewicht auf MLS verschlechtert die Held-out-Perplexität wieder (siehe Messwerte).
* Der Decoder fasst Präfixe nur nach Token-Folge zusammen, nicht nach Text (verschiedene BPE-Segmentierungen desselben Textes belegen
  mehrere Beam-Plätze). Kein 4-Gramm. LM-Cache und Lexikon-Sortierung sind Python-Strukturen (ca. 0,2 s Aufbau beim ersten `has_prefix`).
* Eine numba-/C-Beschleunigung ist nicht eingebaut, weil die Python-Referenz bereits ein Vielfaches von Echtzeit erreicht.
