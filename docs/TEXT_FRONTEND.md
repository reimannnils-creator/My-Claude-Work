# Text-Frontend (Normalisierung, Phoneminventar, G2P)

Regelbasiertes deutsches Sprach-Frontend **ohne gelernte Modelle und ohne externe Lexika** (kein espeak, keine
Phonemisierer-Pakete, nichts heruntergeladen). Es bestimmt direkt die Aussprachequalität des TTS: Alles, was hier falsch
ist, lernt das Akustikmodell als falsche Aussprache.

```
Rohtext ─ normalize ─▶ lesbarer Text (Wörter + . , ; : ! ? -) ─ to_phonemes ─▶ Symbole ─ encode ─▶ IDs (0 = <pad>)
                           │                                          ▲
                           └─ stt_norm.normalize_transcript ─▶ klein, nur a–z äöüß + Leerzeichen (STT-Ziele)
```

Dateien (alle Besitz des Text-Frontends): `stimme/text/{numbers,normalize,phonemes,g2p,stt_norm}.py`,
`stimme/text/data/*`, `tests/test_text_*.py`.

## 1. Schnittstellen

| Aufruf | Bedeutung |
|---|---|
| `normalize.normalize(text) -> str` | Rohtext → vorlesbarer Text. Idempotent, deterministisch, Großschreibung bleibt erhalten. |
| `phonemes.SYMBOLS`, `N_SYMBOLS` (=64), `PAD` (=0), `UNK`, `SP`, `SYMBOLS_SHA1`, `PUNCT_IDS`, `PAUSE_IDS`, `STRESS_IDS` | Inventar (Reihenfolge eingefroren, siehe 2.) |
| `phonemes.encode(symbole) / decode(ids) / decode_str(ids) / parse_ipa(str)` | Symbole ↔ IDs, IPA-Text → Symbole |
| `g2p.to_phonemes(normalisierter_text) -> list[str]` | Phonemsymbole (Format siehe 3.) |
| `g2p.text_to_ids(text) -> list[int]` | `= encode(to_phonemes(normalize(text)))` |
| `g2p.word_to_phonemes(wort) -> tuple[str, ...]` | Einzelwort (gecacht), `g2p.reload_lexicon()` nach Lexikonänderung |
| `stt_norm.normalize_transcript(text) -> str` | STT-Ziel/LM-Korpus (Ziffern, Abkürzungen, Akronyme → Wörter; klein; nur `a-zäöüß ` ) |
| `numbers.cardinal/ordinal/year/decimal/fraction/digits/roman_to_int` | Zahlen → Wörter (reine Funktionen) |

`to_phonemes` ruft bei Ziffern im Eingabetext automatisch `normalize` auf, so dass unnormalisierter Text nie zu `<unk>`
führt. Es gibt **kein BOS/EOS**; ein fehlendes Schlusszeichen ergänzt `to_phonemes` nicht (die Thorsten-Texte enden meist
mit `.`/`?`/`!`, das Synthese-Modul kann bei Bedarf `"."` anhängen).

## 2. Phoneminventar (64 Symbole)

Jedes Symbol ist ein Python-String. **Die Reihenfolge ist in trainierte Modelle eingebrannt: nie umsortieren, löschen
oder einfügen – neue Symbole nur am Ende anhängen.** `tests/test_text_phonemes.py` prüft Anzahl, feste Positionen und die
SHA-1-Prüfsumme (`e7bfb00360ff41de4fce81b91ca61823f218e401`).

| IDs | Symbole | Beispiele |
|---|---|---|
| 0–2 | `<pad>` `<unk>` `<sp>` | Auffüllung (CTC-/Attention-Padding), Unbekanntes, **Wortgrenze** |
| 3–9 | `,` `.` `?` `!` `;` `:` `-` | Pausen-/Satzzeichen (direkt aus dem Text) |
| 10–12 | `ˈ` `ˌ` `ʔ` | Hauptbetonung, Nebenbetonung (2. Glied von Komposita), Glottalverschluss |
| 13–18 | `p b t d k g` | *Pferd, Bad, Tisch, Dach, Kuh, Gas* |
| 19–27 | `f v s z ʃ ʒ ç x h` | *Fuß, Wald, Haus, Rose, Schule, Garage, ich, Buch, Hand* |
| 28–33 | `m n ŋ l ʁ j` | *Mann, Nase, lang, Land, Rose, Jahr* |
| 34–37 | `pf ts tʃ dʒ` | *Pfund, Zeit/Katze, deutsch, Job* (Affrikaten, **eigene Symbole**) |
| 38–45 | `iː yː uː eː øː oː ɛː aː` | lange Vokale: *Biene, Bühne, Hut, Weg, schön, Boot, Käse, Tag* |
| 46–54 | `ɪ ʏ ʊ ɛ œ ɔ a ə ɐ` | kurze Vokale, Schwa, vokalisiertes r: *Mitte, Hütte, Mutter, Bett, Köln, Stock, Mann, bitte, Lehrer* |
| 55–60 | `i y u e ø o` | kurze **gespannte** Vokale (unbetont, Fremdwörter): *Politik, Büro, Musik, Telefon, Auto* |
| 61–63 | `aɪ aʊ ɔʏ` | Diphthonge: *Zeit, Haus, Leute* |

Begründete Entscheidungen:

* **Affrikaten und Diphthonge als eigene Symbole**: eine Dauer, ein CTC-Token, kürzere Folgen (z. B. `ts` ist sehr häufig:
  z, tz, ts), der Aligner muss die Binnenstruktur nicht trennen.
* **Länge im Symbol** (`aː` ≠ `a`) statt separatem `ː`: kein Dauer-Token ohne eigene Akustik, Länge ist Teil der
  Vokalidentität.
* **Keine silbischen Konsonanten**: `-en` = `ə n`, `-er` = `ɐ`. Das Dauermodell lernt die Reduktion (ə wird sehr kurz);
  spart `n̩ l̩ m̩` und hält Regeln und Lexikon einfach.
* **`ɐ` für vokalisiertes r** in der Silbenkoda (*Uhr* `uːɐ`, *Wort* `vɔɐt`, *-er*); `ʁ` nur vor Vokal (*Rose*, *Ehre*).
  Einheitliche Konvention, die auch das Lexikon beim Laden erzwingt (`_fix_r`).
* **Kurze gespannte Vokale** `i y u e ø o`, weil in unbetonten offenen Silben von Fremdwörtern (Politik, Büro) ein
  anderer Klang als `ɪ ʏ ʊ ɛ œ ɔ` steht; sie vermeiden, dass das Modell dort Längen-/Qualitätsmittelwerte lernen muss.
* **`ʔ`** steht vor vokalischem Wort-/Morphemanfang (*und* `ʔʊnt`, *beachten* `bəˈʔaxtən`, *Theater*) – konsistent, damit
  das Modell den harten Einsatz als eigenes Segment lernt (Thorsten spricht ihn deutlich).
* **Betonung vor der Silbe** (IPA-Konvention): `ˈ` Hauptbetonung (genau eine pro Inhaltswort, keine bei Funktionswörtern),
  `ˌ` für die Hauptbetonungen weiterer Kompositumglieder.
* 64 = Zweierpotenz (Embedding-Tabellen, kompakt, im Zielbereich 55–70).
* Nicht enthalten: Nasalvokale (französische Fremdwörter → `aŋ`, `ɔŋ`), englische `θ ð æ w ɹ` (→ `s d ɛ v ʁ`), Glottalisierung
  im Wortinnern ausser an Morphemgrenzen.

## 3. Format der Phonemfolge

* Wörter werden durch `<sp>` getrennt, **ausser** vor/nach Satzzeichen: das Satzzeichen steht direkt hinter dem Wort und
  **ersetzt** die Wortgrenze (`haˈloː` `,` `ˈvɛlt` `!`). Kein führendes/abschließendes `<sp>`, keine zwei
  aufeinanderfolgenden Satzzeichen.
* Bindestrich im Wort (*Baden-Württemberg*) = ein Wort ohne `<sp>`, jedes Glied mit eigener Betonung
  (`ˈ` … `ˌ` …); ein allein stehendes ` - ` (Gedankenstrich) bleibt das Pausensymbol `-`.
* Akronyme (`BMW`, `USA`) werden buchstabiert (`beː ʔɛm ˈveː`, Wortgrenze zwischen den Buchstaben, Betonung auf dem letzten).

```
Hallo, Welt!                 haˈloː,ˈvɛlt!
Am 3. Oktober feiern wir …   ʔam ˈdʁɪtən ʔɔkˈtoːbɐ ˈfaɪɐn viːɐ deːn ˈtaːk …
Um 14:30 Uhr …               ʔʊm ˈfɪɐtseːn ˈʔuːɐ ˈdʁaɪsɪç
Der BMW ist schnell.         deːɐ beː ʔɛm ˈveː ʔɪst ˈʃnɛl.
```

## 4. Normalisierung (`normalize.py`)

Pipeline: NFC → Zeichentabelle (Leerzeichen-Varianten, Anführungszeichen, Gedankenstriche, Apostrophe, Steuerzeichen) →
Zeilenumbrüche/Listenzeichen → URLs/E-Mails → Abkürzungen (`data/abbreviations_de.tsv`) → römische Zahlen (nur sicherer
Kontext) → Datum → Uhrzeit/Verhältnis → Brüche/Versionen/Bereiche → Dekaden (`90er`), `3-mal`, `5-jährig`, `CO2` →
Zahlen mit Währung/Einheit/Ordinal/Jahr/Telefon → Symbole → Zeichenfilter, Satzzeichen-Vereinigung.

Behandelt (Beispiele, siehe `tests/test_text_normalize.py` mit >500 Fällen):

| Klasse | Beispiel → Ergebnis |
|---|---|
| Kardinal/Dezimal/Tausenderpunkt | `1.234.567` → *eine Million zweihundertvierunddreißigtausendfünfhundertsiebenundsechzig*; `3,14` → *drei Komma eins vier* |
| Ordinal mit Kasusendung (Heuristik) | *am 3. Mai* → *am dritten Mai*; *der 3. Platz* → *der dritte Platz*; *in der 5. Klasse* → *fünften*; *des 3. Januar* → *dritten* |
| Datum | `19.10.2026` → *neunzehnter Oktober zweitausendsechsundzwanzig* (*am 19.10.* → *neunzehnten*), `2026-10-19`, `31.12.99` |
| Uhrzeit | `14:30 Uhr` → *vierzehn Uhr dreißig*; `1:30 h` → *eine Stunde dreißig Minuten*; `3:2` → *drei zu zwei* |
| Währung | `5,99 €` → *fünf Euro neunundneunzig*; `0,99 €` → *neunundneunzig Cent*; `3,50 €/kg` → *… pro Kilogramm*; `2 Mrd. €` |
| Einheiten (~110) | `120 km/h`, `20 °C`, `5 m²`, `16 GB`, `1 h` → *eine Stunde* (Singular/Plural, Genus) |
| Jahr vs. Menge | *im Jahr 1989* → *neunzehnhundertneunundachtzig*; *1500 Meter* → *tausendfünfhundert*; *2021* → *zweitausendeinundzwanzig* |
| `ein`/`eins`/`eine` | *1 Euro* → *ein Euro*; *1 Katze* → *eine Katze*; *Platz 1* → *eins*; *1 Uhr* → *ein Uhr* |
| Telefon/Kennziffern | `030 123456` → Ziffern einzeln mit Komma-Pausen; `+49 …` → *plus neunundvierzig* |
| Abkürzungen | `z. B.`, `usw.`, `bzw.`, `ca.`, `Dr.`, `Prof.`, `Nr.`, `Str.`/`Hauptstr.`, `u. a.`, `d. h.`, `etc.` (138 Einträge, **als TSV erweiterbar**) |
| Brüche/Bereiche | `1/2 Liter` → *ein halber Liter*; `10-12 Uhr` → *zehn bis zwölf Uhr*; `5 - 3` → *minus* |
| Symbole | `& + = @ # § % ° × ÷ ± ≈ ≤ ≥ © € $ £`, URLs/E-Mails (*Punkt, at, Schrägstrich*) |
| Akronyme/Initialen | bleiben groß (`BMW`, `J K Rowling`); das G2P/`stt_norm` buchstabiert sie |
| Unbekanntes | Emoji, kyrillisch/griechisch/CJK, Steuerzeichen → verworfen (griechische Buchstaben → *Alpha, Beta …*) |

**Begründete Entscheidungen**

* **Anführungszeichen werden verworfen**: nicht gesprochen; Pausen vor/nach wörtlicher Rede stehen schon als `:`/`,` im Text.
  (Preis: `„Komm!“, sagte er` → `Komm! sagte er`, das Komma hinter `!` entfällt.)
* **Klammern → Komma-Pausen** (Einschub = kurze Pause + Intonationsneustart): `Berlin (Deutschland) ist` →
  `Berlin, Deutschland, ist`. Fußnotenverweise `[12]` verschwinden ganz.
* **Gedankenstrich → Pausensymbol `-`** (` - `); Bindestriche in Wörtern bleiben; hängende Bindestriche (*Umwelt- und …*)
  verlieren den Strich.
* **Satzzeichenfolgen → ein Zeichen** (`. ? !` vor `: ;` vor `,` vor `-`; `?!` → `?`, `...` → `.`/`,`, `!!!` → `!`).
* Zeilenumbrüche: Absatz (`\n\n`) → `.`, Aufzählungszeichen → `,`, einfacher Umbruch → Leerzeichen.
* Ein Zahlwort am Satzanfang wird großgeschrieben (*Fünfundzwanzig Äpfel*).
* `1.000` ist deutsch (Tausender), `3.14` (zwei Nachkommastellen) wird als Dezimalzahl gelesen.

## 5. G2P (`g2p.py`)

Reihenfolge pro Wort (`word_to_phonemes`, `lru_cache`):

1. **Lexikon** (`data/exceptions_de.tsv` 673 Einträge, `data/foreign_de.tsv` 359 Einträge; zusammen 1 025 Schlüssel): exakter Treffer, sonst Stamm + Endung
   (`-e -en -er -es -em -n -s -t -te -ten -st`, nicht bei Funktionswörtern und Stämmen < 4 Buchstaben). Einträge mit
   Großbuchstaben im Schlüssel sind groß-/kleinschreibungsabhängig (*Weg* `veːk` ≠ *weg* `vɛk`).
2. **Funktionswörter** (`data/function_words_de.txt`, 282 Wörter): Aussprache wie die Regeln, aber **ohne Betonungsmarke**
   (Artikel, Pronomen, Präpositionen, Hilfs-/Modalverben, Konjunktionen). Lexikoneinträge mit ausdrücklicher Betonung
   (z. B. `daˈtsuː`, `bəˈfoːɐ`) behalten sie.
3. **Einzelbuchstaben/vokallose Kürzel** → Buchstabennamen; **Akronyme** (Großbuchstaben, ≤ 6, nicht in Lexikon/Wortliste,
   Ausnahmen in `data/acronyms_pronounced_de.txt`) → buchstabiert.
4. **Bindestrich-Teile** → Glieder ohne `<sp>`.
5. **Zahlwörter** (`dreiundzwanzig`, `zweihunderttausend`, `zwanzigsten`): Zahlmorphem-Zerlegung mit Betonung auf dem ersten
   Glied (`ˈdʁaɪʔʊntˌtsvantsɪç`), Sonderformen (*vierzehn* `fɪɐtseːn`, *sechzehn*, *siebzehn*, *sechzig*, *siebzig*).
6. **Unbetontes Präfix** `be- ge- ver- er- zer- ent- emp-`, wenn der Rest ein bekanntes Wort ist (Wortliste, inkl. Flexion/
   Verbstamm); dann bekommt der Rest die Betonung (*verstehen* `fɛɐˈʃteːən`, *Gewissen* `gəˈvɪsən`, *beachten* `bəˈʔaxtən`).
   Schutz gegen Fehltreffer: kein Präfix vor Funktionswörtern (*Erden*), Digraph-Grenzen (*Beispiel*, *Geist*), `ch`
   (*Becher*), zu kurzen Resten (*beten*).
7. **Komposita** (Viterbi über `data/wordlist_de.tsv`, 28 069 Wortformen aus Thorsten-Text und MLS-Transkripten; Fugen-s/-es/
   -n/-en/-e/-er; Mindestlänge 3, Häufigkeit ≥ 4, Kosten nach Häufigkeit, trennbare Präfixe `an- ab- aus- auf- vor- zu- un-` …):
   erstes Glied `ˈ`, weitere `ˌ`; jedes Glied wird für sich verarbeitet (Auslautverhärtung am Gliedende, `sp/st`→`ʃp/ʃt` am
   Gliedanfang, Glottalverschluss: *Hauptstadt* `ˈhaʊptˌʃtat`, *Staatsanwalt* `ˈʃtaːtsˌʔanvalt`, *Bundesregierung*).
8. **Regeln für ein Morphem**:
   * *Graphem-Tokenisierung*: `sch tsch chs ch ck ph pf qu th tz dt ng ss rh`, Doppelkonsonanten, Doppelvokale, `ie ei ai eu äu au`,
     Dehnungs-h (stumm, auch zwischen Vokalen: *sehen* `ˈzeːən`; nicht in `-heit/-haft`), j-Gleitlaut (*Nation* `naˈtsjoːn`,
     *Familie*, *Ferien*, *Studium*).
   * *Silbentrennung* nach Maximalonset mit deutschen Onsets (`pl bl fl kl gl pr br tr dr fr kr gr str spr schl schm schn kn gn ps zw` …).
   * *Vokalquantität* (betonte Silbe): lang bei offener Silbe, Dehnungs-h/Doppelvokal/`ie`, einem Einzelkonsonanten
     (auch am Wortende: *Tag*), `ß`; kurz bei Konsonantenhäufung, Doppelkonsonant, `ck tz sch ch x pf`; Sonderfälle: `uch`
     lang (*Buch, suchen*), `gt/bt` (*sagte, lebt*) leicht, alte Rechtschreibung (*muß, wußte*) über die Wortliste.
   * *Unbetonte Vokale*: `e` → `ə` (nachtonig/final), `-er` → `ɐ`, offene unbetonte `i u ü ö o` → gespannt kurz, geschlossene → ungespannt.
   * *Konsonanten*: Auslautverhärtung (`b d g v` → `p t k f`), `ich/ach`-Laut (`ç` nach i e ä ö ü Konsonant, `x` nach a o u au),
     `-ig` → `ɪç` (*wichtig*), `sp/st` am Morphemanfang → `ʃp/ʃt`, stimmhaftes `s` vor Vokal (nach stimmlosem Konsonant stimmlos),
     `qu` → `kv`, `ck` → `k`, `ph` → `f`, `th` → `t`, `v` → `f/v` (nativ/Fremdwort), `c y x` kontextabhängig, `ß ss` → `s`,
     `t+s` → `ts`, `ng nk` → `ŋ`, r-Vokalisierung in der Koda (`ɐ`).
   * *Betonung*: Suffixregeln (`-ion -ität -ieren -ier -ei -ur -ell -ant -ent -ist -ismus -ös -iv -al -ar -är -an -eur -ine -ose
     -ette -esse -anz -enz -ade -isch` (Silbe davor), `-ik` (Vorsilbe), `-ie/-ien/-ium` (Gleitlaut), `-ee`), sonst erste Silbe.
   * *Glottalverschluss* am Wort-/Morphemanfang und im Hiatus vor betontem Vokal.
9. **Fremdwörter/Eigennamen**: Lexikon (`foreign_de.tsv`, 359 Einträge: Anglizismen, Marken, Länder/Städte, häufige Vornamen,
   französische/lateinische Wörter, Einheiten- und Zahlwörter) und sonst dieselben Buchstabenregeln (deutsche Lesung).

`to_phonemes` fügt `<sp>`/Satzzeichen nach 3. ein. Apostrophe im Wort werden ignoriert (*geht's* = *gehts*), Großschreibung
spielt nur bei Akronymen und gekennzeichneten Lexikonschlüsseln eine Rolle (die Thorsten-Texte sind kleingeschrieben, die
Aussprache ist daher bewusst gross-/kleinschreibungsunabhängig).

### Zahlen/Geschwindigkeit

12 451 Thorsten-Sätze (666 653 Zeichen, 19 717 Wortformen) werden in **5,6 s** (kalter Cache, 1 Thread, Maschine unter
Last) in 672 324 Phoneme gewandelt (0× `<unk>`). Ein Wikipedia-Ausschnitt (1 001 Artikel, 24 118 Sätze) liefert 3,05 Mio.
Phoneme in 31 s ohne `<unk>`. Ein Wort kostet kalt ≈ 0,3 ms, gecacht ≈ 0,4 µs.

## 6. STT-Normalisierung (`stt_norm.py`)

`normalize_transcript` = HTML/Wiki-Markup entfernen → `normalize` → Akronyme/Initialen als Buchstabennamen (*BMW* → *be em we*,
*J.* → *jot*; Wörter wie *NATO* nicht) → klein → alles ausser `a-zäöüß` zu Leerzeichen (Bindestrich trennt Wörter, Apostroph
verbindet: *geht's* → *gehts*; `é` → `e`, `ñ` → `n`) → Leerzeichen vereinheitlicht. Durchsatz auf Wikipedia-Text
**≈ 250 000 Zeichen/s** (Anforderung ≥ 50 000), Ausgabe immer in `[a-zäöüß ]*` (getestet auch mit Emoji, Markup, Surrogaten, Steuerzeichen).

## 7. Datenabgleich (gemessen, Stand dieser Version)

Gelesen wurde **nur** die Textspalte der Thorsten-Parquets bzw. die Transkriptspalte der MLS-Dateien.

**Normalisierung**

| Korpus | Zeilen / Zeichen | von `normalize` geändert | Tokens unverändert | Rest |
|---|---|---|---|---|
| Thorsten | 12 451 / 666 653 | 214 Zeilen (1,72 %) | 99,72 % | 105 Zeichen verworfen (`—`/`–`/`‒` 66 → `-`, Combining-Trema 14 (NFC), Anführungszeichen 25), 0 Ziffern |
| MLS | 44 160 / 8 511 281 | 53 Zeilen (0,12 %) | 100,00 % | nur `'n`/Mehrfach-Leerzeichen |
| Wikipedia-Stichprobe | 1 001 Artikel / 2 682 528 | – | 86,9 % | 25 569 Zahlen → **0 Ziffern** übrig; 0,92 % der Zeichen verworfen (v. a. Klammern → Kommas, Anführungszeichen, NBSP); 3 623 Akronym-Tokens (ISBN 416, US 242, USA 66 …) |

Thorsten und MLS enthalten **keine** Ziffern und sind weitgehend schon normalisiert (Thorsten kleingeschrieben, ohne
Zahlen). Die Änderungen dort sind hängende Bindestriche (*Umwelt- und …* → *Umwelt und …*), Gedankenstriche, Anführungszeichen
und Mehrfachzeichen (`!!!`). Offene Stellen laut Wikipedia-Stichprobe: 487 Muster `Kurzwort. klein` (v. a. römische Zahlen
`I. II. III. IV.` ausserhalb sicherer Kontexte, einzelne Initialen `C.` `A.`, `engl.`, `u.`).

**G2P-Pfade (Thorsten-Texte, normalisiert; 19 717 Typen, 97 255 Tokens)**

| Pfad | Tokens | Typen |
|---|---|---|
| Lexikon (inkl. Funktionswörter) | 22,0 % | 3,5 % |
| Lexikon + Flexion | 1,6 % | 1,5 % |
| Zahlwörter | 3,0 % | 1,4 % |
| unbetontes Präfix + Regeln | 5,7 % | 11,6 % |
| Kompositum-Zerlegung | 7,5 % | 22,5 % |
| Suffix (-bar/-sam/-los) + Regeln | 0,1 % | 0,4 % |
| Bindestrich-Teile | 0,8 % | 3,3 % |
| buchstabiert (Kürzel) | 0,7 % | 0,2 % |
| **reine Regeln (ohne Lexikon-/Morphologie-Sicherheit)** | **58,6 %** | **55,7 %** |

Davon enthalten 3,4 % aller Tokens (2 223 Typen) Muster, bei denen die Regeln erfahrungsgemäß unsicher sind
(Fremdwortbuchstaben `c q x y ph th ou ea oo`, `-ier/-eur/-age/-ette`, Konsonantenhäufungen, Wörter ≥ 14 Buchstaben
ohne Zerlegung). Der Rest der „reinen Regeln“ sind kurze native Wörter, bei denen die Regeln sehr zuverlässig sind.
Domänenlücke: 17,0 % der Thorsten-Tokens (59,2 % der Typen) fehlen in der MLS-Wortliste allein (MLS sind alte Hörbücher) –
darum wurde die ausgelieferte Wortliste aus **beiden** Korpora gebildet; reine Neologismen/Komposita bleiben das Hauptrisiko.

**Manuelle Prüfung** (eigene Deutschkenntnis, **kein** Muttersprachler-Hörtest): die ≈ 2 300 häufigsten Wortformen wurden
durchgesehen (0–640 vollständig, 640–1 560 und 1 560–2 300 überflogen); ~180 Ausnahmen und ~25 Regeländerungen
sind daraus entstanden (Funktionswörter, *da-/hin-/her-/zu-*Zusammensetzungen, Vokallängen vor `rt/rd/gt`, alte Rechtschreibung,
Präfix-/Komposita-Schutz). Von den 300 häufigsten Formen weichen 179 von der reinen Regelausgabe ab (136 nur durch fehlende
Betonungsmarke bei Funktionswörtern, 43 segmental). Eine Zufallsstichprobe von 220 Wortformen aus Rang 2 300–12 000
zeigte vor den letzten Korrekturen ≈ 5 % hörbar zweifelhafte Wörter (fast nur Betonung/Vokallänge; Eigennamen ausgenommen),
nachher geschätzt ≈ 3–4 %. Das ist eine Schätzung, keine Messung gegen Referenzlexikon.

## 8. Grenzen (ehrlich)

* **Keine echte Morphologie.** Komposita und Präfixe hängen an der Wortliste (28 k Formen). Unbekannte Komposita (*Einwegverpackungen*,
  *Rauchgasvergiftungen*) laufen als ein Wort durch die Regeln: falsche `sp/st`-Lesung an Fugen, fehlende Glottalverschlüsse,
  falsche Vokallänge in Gliedern, `ver-` im Wortinnern. Wortliste neu bauen und Lexikon ergänzen (siehe 9.) hilft direkt.
* **Betonung ist Heuristik.** Verben mit trenn-/untrennbaren Präfixen (*überlegen*, *umgehen*, *unterhalten*), Fremdwörter mit
  Endbetonung (-ik, -ie, -or), Wörter wie *Kartoffel*, *Banane* hängen am Lexikon; nur häufige sind drin. Kein Satzakzent.
* **Vokalquantität** vor `rt/rd/rs/ld/nd` ist lexikalisch (*Erde, Pferd, werden* lang, *Garten, Wort* kurz) – nur häufige Fälle im Lexikon.
* **Fremdwörter/Eigennamen/Englisch**: ca. 360 Einträge, sonst deutsche Lesung (*Charlotte*, *Gendarm*, russische Namen aus den MLS-Büchern
  werden holprig). Kein Spracherkennen im Satz, keine Nasalvokale, englische Laute nur approximiert.
* **Allophone**: nur `ɐ`/`ʁ`, kein stimmloses r, keine Schwa-Tilgung/silbischen Konsonanten (*haben* = `haːbən`), keine Reduktionsformen
  (*nen*, *ham*, *ne*) ausser über Lexikon; `d t`-Assimilation und Hauchlaute nicht modelliert.
* **Normalisierung ist kontextheuristisch**: Ordinalendungen aus Artikel/Präposition/Folgenomen (Fälle wie *„3. Platz belegte“*
  ohne Artikel → `-er`), `ein/eine/eins` nach Nomen-Endung, Jahr vs. Menge über Vorwort/Folgewort, `1/2` + Nomen immer Nominativ
  (*wir brauchen 1/2 Liter* → *ein halber Liter*), Verhältnis vs. Uhrzeit bei `12:10`, Tausenderpunkt vs. englische Dezimalzahl,
  `Fr.` (Frau/Freitag), römische Zahlen nur nach Regentennamen/Stichworten, kein Wochentags-/Zeitraum-Verständnis.
* **Akronyme**: Heuristik über Länge und Wortliste (*NEIN* wird als Wort gelesen, ein unbekannter grossgeschriebener Name mit ≤ 6 Buchstaben
  (*ELKE*) würde buchstabiert).
* **Alte Rechtschreibung** (*muß, daß, thun*) nur über Wortliste + Lexikon; seltene Wörter (*genoß*) sind einzeln eingetragen.
* Kein Hörtest möglich: Korrektheit der Aussprache ist an eigener Sprachkenntnis geprüft, nicht an einer Referenz.

## 9. Wartung und Erweiterung

* **Ausnahme ergänzen**: Zeile `wort<TAB>IPA` an `data/exceptions_de.tsv` (native/häufige) oder `data/foreign_de.tsv` (Fremdwörter, Namen)
  anhängen. IPA aus dem Inventar (aus 2.), `ˈ` Hauptbetonung, `ʔ` Glottalverschluss, `_` = `<sp>`; mehrbuchstabige Symbole werden
  gierig erkannt, ein Leerzeichen trennt (`t ʃ` statt `tʃ`). Coda-`ʁ` wird beim Laden zu `ɐ`. Inhaltswörter ohne Marke bekommen `ˈ` auf
  der ersten Silbe. Flexionsformen (`-e -en -er -es -n -s -t -te`) leitet der Code selbst ab. Schlüssel mit Großbuchstaben gelten nur bei
  exakt gleicher Schreibung. Danach `g2p.reload_lexicon()` (oder neu starten); ein Tippfehler im IPA bricht das Laden **laut** ab.
* **Funktionswort ergänzen**: Zeile in `data/function_words_de.txt`. **Abkürzung ergänzen**: Zeile in `data/abbreviations_de.tsv`
  (`Abkürzung<TAB>Ausschreibung<TAB>Flags`; Flags `E` Satzende, `e` Punkt nur am Textende, `D` nicht nach Ziffer, `P` nur nach Ziffer,
  `C` nur vor Großbuchstabe, `N` nur vor Ziffer). **Pronounced-Akronym**: `data/acronyms_pronounced_de.txt`.
* **Wortliste neu erzeugen** (nach neuen Textdaten): `python stimme/text/data/make_wordlist.py --min-count 3`
  (liest nur Thorsten-Text und MLS-Transkripte; enthält keine Aussprachen).
* **Nie** `SYMBOLS` umsortieren; Inventar nur am Ende erweitern und `tests/test_text_phonemes.py` (Anzahl/Prüfsumme) bewusst anpassen.
* Wichtig fürs Deployment: `stimme/text/data/` muss im Repo liegen (in `.gitignore` per `!stimme/text/data/` ausgenommen) und bei einem
  Wheel-Build in `package-data` stehen (`stimme = ["text/data/*"]`); im Editable-Install wird direkt aus dem Quellbaum gelesen.

## 10. Tests

`pytest tests/test_text_*.py` (≈ 1 000 Fälle, ≈ 17 s): Zahlen (100), Normalisierung (≈ 520: Datum, Uhrzeit, Währung, Einheiten, Zahlen,
Abkürzungen, Symbole, Sauberkeit, Idempotenz, Determinismus, Geschwindigkeit), Inventar (Eingefrorenheit/Prüfsumme), G2P (≈ 300: die genannten
Problemwörter, Funktionswörter, Regelwörter, Komposita, Zahl-/Einheitenwörter, Auslautverhärtung, `ich/ach`, Betonungsposition, Glottalverschluss,
Satzstruktur, Akronyme, Robustheit, Durchsatz 12 000 Sätze < 30 s) und STT-Normalisierung (Zeichensatz, Akronyme, ≥ 50 000 Zeichen/s).
Die G2P-Erwartungen sind eigene Ausspracheurteile (Duden-nah), keine Referenzdaten.


## Englisches Frontend

Seit der englischen Stimme gibt es `stimme/text/frontend.py` (`get_frontend("de"|"en")`) und `stimme/text/en/` (Zeichensymbole + Normalisierer von Grund auf, kein Wörterbuch). Das deutsche Frontend ist unverändert; Beschreibung, Heuristiken und Grenzen des englischen: `docs/TTS_ENGLISH.md` (Abschnitt 2).
