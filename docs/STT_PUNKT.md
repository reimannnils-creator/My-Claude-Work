# STT-Nachbearbeitung: Groß-/Kleinschreibung und Interpunktion

Modul `stimme/stt/punct.py`, Training/Eval `scripts/train_punct.py`, Tests `tests/test_punct.py`, Gewichte `models/stt/punct.pt`
(23,4 MB, fp16, inkl. Vokabular). Eigenes Modell, von Grund auf trainiert, keine Fremdgewichte.

Die STT-Ausgabe ist klein und ohne Satzzeichen (`das ist ein haus`). Ein Wort-Sequenz-Tagger macht daraus `Das ist ein Haus.`

## Verwendung

```python
from stimme.stt.recognizer import Recognizer
rec = Recognizer.load()                       # lädt models/stt/punct.pt automatisch, falls vorhanden
r = rec.transcribe(wav, sr)                   # punctuate=True ist Standard
r.text        # "Das ist ein Haus."          (formatiert)
r.text_raw    # "das ist ein haus"           (Original der STT)
r.words       # Original-Wörter + Zeitstempel, unverändert
rec.transcribe(wav, sr, punctuate=False)      # text == text_raw
```

* Ohne `punct.pt` bleibt alles wie vorher (`text == text_raw`, `punctuated == False`). Ein nicht ladbares Modell erzeugt nur eine Warnung.
* Der Gesamttext eines Audios wird in einem Zug formatiert (Kontext über Segmentgrenzen); `SegmentResult.text` wird danach
  anhand der Wortzahlen zurückgeschnitten, `SegmentResult.text_raw` hält das Original. Das Modell ändert **nie die Wortzahl**.
* Direkt: `Punctuator.load().restore("das ist ein haus")`, `.restore_words(list)`, `.tag(words) -> (case, punct)`,
  `.predict_proba(words)`; `Punctuator.available()`.
* Server: `POST /v1/audio/transcriptions` nimmt das Formularfeld `punctuate=true|false` (ohne Angabe: Standard der Engine = an).
  `verbose_json` enthält zusätzlich `text_raw`, wenn sich `text` davon unterscheidet. Ungültiger Wert: 400 `invalid_punctuate`.
* **Nicht angebunden:** Streaming (`StreamingSession`-Finals/Partials und WebSocket `/v1/realtime/stt`) liefern weiter den Rohtext;
  `finalize()` ebenfalls (`Recognizer.punctuate(result)` bzw. `punctuate_result(res, recognizer.punctuator)` formatiert ein
  `TranscribeResult` nachträglich, falls ein Aufrufer das braucht).

## Modell

Je Wort wird vorhergesagt (a) die Schreibung {klein, Initial groß, ALLES GROSS} und (b) das Satzzeichen danach
{keins, `,`, `.`, `?`, `!`}.

```
Wort -> Embedding der 30 000 häufigsten Wörter (d=128)  +  Σ gehashte Zeichen-n-Gramme (50 000 Buckets, 20 je Wort)
     -> Linear 192 + Positions-Embedding + Depthwise-Conv(k=5) -> 3 × Transformer-Encoder (Pre-LN, 6 Köpfe, FF 576)
     -> Kopf Schreibung (3) und Kopf Satzzeichen (5)
```

* n-Gramme: Ganzwort, Suffixe (2-8 Zeichen), Präfixe (3-5), gleichmäßig gewählte Innen-3-Gramme. Das trägt die Substantiv-Erkennung
  auch für unbekannte Komposita (`-ung`, `-heit`, `…haus`); 12,9 % der Trainings-Wörter liegen außerhalb der 30 000 Embeddings.
* 11,4 M Parameter (davon 10,2 M Embeddings), fp16 23,4 MB. Inferenz in Fenstern von 64 Wörtern (Schritt 40, gewichtetes Mittel
  der Überlappung), also beliebig lange Texte.
* Entscheidungsregeln nach dem Netz: Wort nach `. ? !` und erstes Wort werden mindestens Initial-groß; das **letzte Wort bekommt
  immer ein Satzzeichen** (Arg-Max über `. ? !`); optionaler Logit-Offset je Satzzeichen (`meta.punct_bias`, auf Dev getunt, unten).
* Geschwindigkeit (1 Thread, Last durch andere Jobs): **14 000-20 000 Wörter/s** (Anforderung ≥ 200).

## Trainingsdaten (`$STIMME_DATA/punct/`, `scripts/train_punct.py prepare`)

* **Wikipedia-DE** Shard 1 (zufällige 30 % der Artikel): 20,0 M Wörter, 1,22 M Sätze, 788 k Wort-Typen. Zeilen ohne `. ! ?` am Ende
  (Überschriften, Listen), Sätze mit Lücken (entfernte Vorlagen, Doppel-Leerzeichen), Initialen („J. R. R.“) werden verworfen;
  Klammern/Anführungszeichen entfernt; `: ; –` zählen als Komma, `…` als Punkt.
* Die Wörter werden wie bei der STT normalisiert (`stimme.text.stt_norm`: Zahlen als Wörter, Abkürzungen ausgeschrieben, Ordinalpunkt
  „3. Mai“ ist kein Satzende), **Ziel-Schreibung bleibt die des Originaltexts** (Zahlwörter klein; Bindestrich-Komposita je Teil;
  Akronyme, die `stt_norm` als Wort stehen lässt, z. B. NATO, sind Klasse „ALLES GROSS“, buchstabierte wie „be em we“ bleiben klein).
* **Thorsten** (`tts/manifest.jsonl`, Split `train`): 94 k Wörter, nur Satzzeichen (Schreibung maskiert, da dort alles klein steht), 8 % der Beispiele.
* MLS-Transkripte haben keine Satzzeichen und werden nicht genutzt.
* Beispiele: 12-64 aufeinanderfolgende Wörter, 70 % ab Satzanfang, 30 % mitten im Satz; abgeschnittenes Ende ohne Label (die Inferenz
  erzwingt dort ohnehin ein Zeichen). Rauschen: 10 % Wort-ID → „unbekannt“, 1 % Zufallswort.

## Training

`scripts/run_bg.sh punct1 1 nice -n 10 python scripts/train_punct.py train --run punct1 --threads 1 --max-minutes 45 --bs 96`

AdamW (lr 1,5e-3, Warmup 300 Schritte, Cosine über die **Zeit**), bf16-Autocast, 1 Thread, Checkpoint alle 3 min (atomar,
SIGTERM-sicher, `--resume`). Gemessen: **4150 Schritte, 45,0 min, ~5 600 Wörter/s** ≈ 15 M Wörter (0,75 Epochen), Trainings-Genauigkeit am Ende
Schreibung 0,963 / Satzzeichen 0,954 (mit Rauschen und maskiertem Ende).
Danach `eval --tune-bias` (Offsets nur auf Dev) und `export` (fp16 → `models/stt/punct.pt`).

## Auswertung (zurückgehaltene Daten; Eingabe = Originalwörter klein, also **ohne STT-Fehler**)

Test: 86 070 Wörter aus Wikipedia-Shard 10 (andere Artikel als im Training), und die 236 Thorsten-Val/Test-Sätze (1 838 Wörter).
Eingabe in Stücken von ~25-56 Wörtern (1-3 Sätze), Vorhersage über den echten Pfad (`Punctuator.tag`, inkl. erzwungenem Schlusszeichen
und Großschreibung nach Satzende).

| Maß | Wikipedia-Test | Thorsten-Test |
|---|---|---|
| Schreibung: Accuracy alle Wörter | **0,969** | – (Schreibung dort nicht auswertbar) |
| Accuracy ohne Satzanfangs-Wörter (Basis „alles klein“: 0,653) | **0,974** | – |
| Initial-groß (Substantive, Namen): P / R / F1 | 0,950 / 0,977 / 0,963 | – |
| Komma P / R / F1 | 0,806 / 0,624 / **0,703** | 0,476 / 0,444 / **0,460** (n=45) |
| Punkt P / R / F1 | 0,895 / 0,888 / **0,891** | 0,831 / 0,766 / **0,797** (n=218) |
| Fragezeichen F1 | 0,286 (n=12) | **0,000** (n=14) |
| Ausrufezeichen F1 | 0,000 (n=6) | 0,000 (n=4) |
| alle Satzzeichen, Mikro-F1 | 0,812 | 0,704 |
| Wörter ohne Fehler im Satzzeichen (Accuracy) | 0,965 | 0,939 |

Die Satzzeichen-Offsets (`[0, +0,25, -0,5, 0, 0]`, Dev: Wiki-Dev 40 765 Wörter + Thorsten-Val) brachten auf dem Test +0,006 (Wiki, alle F1
0,806 → 0,812) und -0,016 (Thorsten, 0,720 → 0,704): innerhalb des Rauschens, eher neutral.

**Ehrliche Einordnung**

* Schreibung und Punkt sind gut, **Komma mittel** (nur gut zwei Drittel F1; Kommasetzung ist auch für Menschen strittig, und Thorsten
  hat nur 2,5 % Kommas gegenüber 5 % in Wikipedia: der Wiki-Stil „zu viele Kommas“ schlägt dort als Präzisionsverlust durch).
* **Fragezeichen werden praktisch nicht erkannt** (Wikipedia enthält kaum Fragen: 12 `?` in 86 k Wörtern; Thorsten-Trainingsteil rund 750).
  W-Fragen („was hatte das zu bedeuten“) kommen mit P(?)≈0,9 durch, Ja/Nein-Fragen mit Verb am Anfang („hast du das gesehen“) bleiben
  mit P(?)≈0,2-0,5 oft Punkt. Ausrufezeichen gar nicht (Klasse zu selten). Mit n = 14 / 12 / 4-6 sind diese Zahlen statistisch dünn.
* Ein 5-minütiges Feintuning mit 30 % Thorsten und 15 % Fragesätzen (Lauf `punct2`) verbesserte Thorsten (alle F1 0,704 → 0,737, Frage
  0 → 0,11, eines von 14 getroffen), verschlechterte aber Wikipedia (alle F1 0,812 → 0,782, Schreibung 0,969 → 0,965) und wurde **nicht** übernommen.
  Ursache ist Datenmangel (gesprochene Sprache mit Fragen), nicht Modellgröße.
* Schreibfehler des Modells: seltene Komposita und Namen (`ordensgeistlicher` bleibt klein), Adjektive vs. Substantive
  („negative“ / „Negative“), vereinzelt Satzgrenzen mitten in einer Aufzählung.
* **Eingabe ohne STT-Fehler:** die echte STT (WER 37 % auf Dev) liefert Wortsalat; dann sind Groß-/Kleinschreibung und Interpunktion
  entsprechend schlechter (siehe Stichprobe unten). Nicht quantifiziert, da es für gesprochene Daten keine Referenz mit Satzzeichen gibt.
* Zahlen bleiben Wörter (`zwanzig`), es gibt keine Rückumwandlung in Ziffern, keine Anführungszeichen, Doppelpunkte, Klammern.

### Beispiele (Wikipedia-/Thorsten-Test, Eingabe wie von der STT)

```
EIN : nach dem tod von colonel greenough der sein leben lang gegen den verkauf des landes an sumner war begann sumner mit den vorbereitungen zum erwerb von noddles island
AUS : Nach dem Tod von Colonel Greenough, der sein Leben lang gegen den Verkauf des Landes an Sumner war, begann Sumner mit den Vorbereitungen zum Erwerb von Noddles Island.

EIN : peter in barishal die bischofsweihe mitkonsekratoren waren paulinus costa erzbischof von dhaka und joseph salvador marino apostolischer nuntius in bangladesch
AUS : Peter in Barishal, Die Bischofsweihe, Mitkonsekratoren waren Paulinus Costa, Erzbischof von Dhaka und Joseph Salvador Marino Apostolischer Nuntius. In Bangladesch.
REF : Peter in Barishal die Bischofsweihe, Mitkonsekratoren waren Paulinus Costa, Erzbischof von Dhaka, und Joseph Salvador Marino, Apostolischer Nuntius in Bangladesch.

EIN : durch die schlacht von sentinum zweihundertfünfundneunzig vor christus kam die ortschaft unter die herrschaft roms
AUS : Durch die Schlacht von Sentinum zweihundertfünfundneunzig vor Christus kam die Ortschaft unter die Herrschaft Roms.

EIN : nach borodins angaben war die übernahme politisch motiviert und gesetzwidrig
AUS : Nach Borodins Angaben war die Übernahme politisch motiviert und gesetzwidrig.

EIN : die kritik am voluntourismus bezieht sich zum einen auf verschiedene mögliche negative soziale kulturelle ökologische und ökonomische aspekte der reise zum anderen auch auf teilweise unseriöse korrupte anbieter
AUS : Die Kritik am Voluntourismus bezieht sich zum einen auf verschiedene, mögliche, negative, soziale, kulturelle, ökologische und ökonomische Aspekte der Reise zum anderen, auch auf teilweise unseriöse korrupte Anbieter.
REF : Die Kritik am Voluntourismus bezieht sich zum einen auf verschiedene mögliche negative soziale, kulturelle, ökologische und ökonomische Aspekte der Reise, zum anderen auch auf teilweise unseriöse, korrupte Anbieter.

EIN : redovino rizzardo ze es war ein italienischer ordensgeistlicher und römisch katholischer bischof von dourados
AUS : Redovino Rizzardo, ze Es war ein italienischer ordensgeistlicher und römisch katholischer Bischof von Dourados.
REF : Redovino Rizzardo ze es war ein italienischer Ordensgeistlicher und römisch katholischer Bischof von Dourados.

EIN : eigenartig an der gesamten burgfläche ist dass sie nicht eben war sondern einen höhenunterschied von zehn m hat
AUS : Eigenartig an der gesamten Burgfläche ist, dass sie nicht eben war, sondern einen Höhenunterschied von zehn m hat.

EIN : das tat ich immer im angesicht der kinder und enkel und des noch lebenden hans
AUS : Das tat ich immer im Angesicht der Kinder und Enkel und des noch lebenden Hans.
REF : das tat ich immer. im angesicht der kinder und enkel und des noch lebenden hans.     (Thorsten: Referenz ohne Schreibung)

EIN : es habe ein rotationssystem gegeben sagte der historiker
AUS : Es habe ein Rotationssystem gegeben, sagte der Historiker.

EIN : deswegen hat das für mich auch eine solche priorität
AUS : Deswegen hat das für mich auch eine solche Priorität.
```

Zufällig gezogen (Seed 3), nicht ausgesucht; die Beispiele zeigen auch Fehler (Beispiele 2, 5, 6).

**Echte STT-Ausgabe** (MLS-Dev, `Recognizer.load(use_lm=False)`, Stichprobe von 6; Referenz hier nur zum Vergleich, die Wörter sind teils falsch erkannt):

```
RAW : niemand verheehlte sich die furchtbarer gefahr in der alle schwebten das schreckliche schicksaal das ihndrote vor erst gelang es ja immer noch mittels derreichen vorräte angepreßtem sauerst dav und outon eine gesunde luft in den zimmerern zu erhalten
OUT : Niemand verheehlte sich die furchtbarer Gefahr, in der alle schwebten das schreckliche Schicksaal, das ihndrote vor. Erst gelang es ja immer noch mittels derreichen Vorräte angepreßtem sauerst dav und Outon eine gesunde Luft in den Zimmerern zu erhalten.
```

Substantive werden auch bei verschriebenen Wörtern oft richtig groß geschrieben (Suffix-/Kontext-Merkmale); die Satzgrenzen bei fehlerhaftem Text sind unzuverlässiger.

## Dateien und Reproduktion

```
python scripts/train_punct.py prepare --max-words 20000000 --frac 0.3        # ~2 min, $STIMME_DATA/punct/{train.npz,words.txt,feats.npy,eval.pkl}
scripts/run_bg.sh punct1 1 nice -n 10 python scripts/train_punct.py train --run punct1 --max-minutes 45 --bs 96 [--resume]
python scripts/train_punct.py eval --run punct1 --tune-bias                   # Metriken + 10 Beispiele, schreibt runs/punct1/eval.json
python scripts/train_punct.py export --run punct1                             # -> models/stt/punct.pt
pytest tests/test_punct.py                                                    # 25 Tests, ~2 s; echtes Modell nur als skipif-Smoke-Test
```

`punct.pt`: `{"config", "state_dict" (fp16), "vocab" (30 000 Wörter), "meta" {steps, train_minutes, punct_bias, eval}}`,
mit `torch.load(weights_only=True)` ladbar. Checkpoints/Logs: `$STIMME_DATA/runs/punct1/` (`punct2` = verworfenes Feintuning).

## Bekannte Grenzen / mögliche nächste Schritte

* Fragezeichen/Ausrufezeichen: braucht gesprochene Textdaten mit Interpunktion (z. B. Untertitel, Dialog-Korpora) oder Prosodie-Merkmale.
* Streaming-Finals/WebSocket formatieren noch nicht (siehe oben); der Aufruf ist `rec.punctuator.restore_words(words)` je Final,
  Kontext über Finals hinweg wäre besser.
* Rückumwandlung von Zahlwörtern in Ziffern, Anführungszeichen, Doppelpunkt (aktuell als Komma gelernt).
* Das Modell wurde nicht auf echten STT-Fehlern trainiert (nur leichtes Wort-Rauschen); ein Training auf STT-Hypothesen der MLS-Daten
  hätte keine Interpunktions-Referenz.
