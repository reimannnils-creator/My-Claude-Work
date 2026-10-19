# Akustik: wie der Villager-Klang entsteht

Dieses Dokument beschreibt (1) was an den Original-Villager-Sounds gemessen wurde, (2) wie die Synthese
aufgebaut ist und (3) wie die Stimme auf die Messwerte kalibriert wurde.

## 1. Was am Original gemessen wurde

Referenz waren die 17 Villager-Sounds (`idle1-3`, `yes1-3`, `no1-3`, `hit1-4`, `haggle1-3`, `death`) und die
6 Zombie-Villager-Sounds des Spiels (Version 26.3). Sie wurden **nur analysiert** (Tonhöhe, Formanten, Spektrum,
Rauigkeit, Dauer) – die Audiodateien sind nicht Teil des Repositorys und werden nirgends abgespielt.

**Überraschungen gegenüber dem, was man erwartet** („hmm" mit geschlossenem Mund, nasales Summen):

| Eigenschaft | Messung am Original |
|---|---|
| Ruheton | **≈ 95–110 Hz** – tiefe Männerstimme, nicht 170 Hz |
| Tonhöhenverlauf | Jeder Laut **fällt**: Start bei 160–250 Hz (idle ≈ 190–205, „yes"-Bogen bis 250–300, hit 200–250), Abfall in ≈ 0,25 s auf den Ruheton. Nur „haggle" (Handel) **steigt** (idle 96→88 / 118→149 / 165→253 Hz) |
| Vokal | Offenes „uh/ah": Median **F1 ≈ 840, F2 ≈ 1580, F3 ≈ 2550, F4 ≈ 3400 Hz** – kein geschlossener Nasal |
| Rauigkeit | HNR **1,3–8,9 dB** (Mittel 4,5), Jitter 0,9–3,3 %, Shimmer 8–21 % → heiser, rau |
| Rauschboden | breitbandig ≈ **25 dB unter** dem Formant-Plateau bis über 9 kHz (körnig) |
| Grundtonbereich | Nur der Grundton ist stark (Linie bei ≈ 100 Hz); **zwischen ≈ 130 und ≈ 500 Hz ist fast nichts**, mit einer tiefen Kerbe bei ≈ 220–240 Hz (in *allen* Sounds, unabhängig vom Grundton) |
| Dauer | idle 0,5–0,8 s, yes 0,2–0,8 s, no 0,3–0,45 s, hit 0,15–0,2 s, haggle ≈ 0,3 s, death ≈ 0,3 s (−30 dB) |
| Hüllkurve | Anstieg ≈ 60 ms, Plateau, Abklingen ≈ 100–150 ms |

Zombie-Villager: Grundton **≈ 50–85 Hz**, HNR −1…+5 dB (fast nur Rauschen/Knurren), 1–2 s lang, Impulse (Vocal Fry)
mit ≈ 25–40 Hz sichtbar.

![Langzeitspektrum](langzeitspektrum.png)

*Langzeitspektrum der 17 Original-Sounds (grau, Mittel schwarz) gegen die Synthese. Oberhalb 350 Hz weicht die
Synthese im Mittel um ≈ 2,7 dB RMS ab (oberhalb 500 Hz: 1,4 dB); im Tiefenbereich (Grundton/Kerbe) ≈ 10 dB.*

![Original vs. Synthese](vergleich_original_synthese.png)

*Spektrogramm + Tonhöhe: je Paar oben das Original, unten die Synthese (`tools/compare.py`).*

### Original gegen Synthese (`python tools/measure.py <Ordner>`)

| Sound | f0 Original (Hz) | f0 Synthese | F1 / F2 / F3 Original | F1 / F2 / F3 Synthese | HNR Orig. | HNR Synth. |
|---|---|---|---|---|---|---|
| idle1 | 184 → 103 | 160 → 100 | 843 / 1577 / 2179 | 814 / 1619 / 2511 | 7.1 | 5.0 |
| idle2 | 188 → 93 | 140 → 92 | 823 / 1358 / 2941 | 809 / 1632 / 2524 | 8.9 | 3.3 |
| idle3 | 205 → 95 | 208 → 95 | 835 / 1426 / 2350 | 815 / 1629 / 2496 | 3.0 | 6.1 |
| yes1 | 240 → 96 | 234 → 99 | 929 / 1812 / 2616 | 808 / 1614 / 2476 | 1.6 | 6.7 |
| yes2 | 305 → 91 | 256 → 96 | 809 / 1788 / 2687 | 808 / 1609 / 2487 | 5.3 | 7.3 |
| no1 | 158 → 91 | 113 → 85 | 741 / 1914 / 2244 | 804 / 1612 / 2479 | 2.0 | 4.9 |
| no2 | 108 → 100 | 116 → 104 | 842 / 1685 / 2243 | 808 / 1625 / 2491 | 3.8 | 2.8 |
| hit2 | 236 → 228 | 233 → 231 | 948 / 1975 / 2552 | 821 / 1652 / 2584 | 6.8 | 4.1 |
| hit3 | 256 → 226 | 241 → 227 | 817 / 1575 / 2768 | 831 / 1655 / 2697 | 3.6 | 2.5 |
| haggle1 | 249 → 168 | 254 → 173 | 830 / 1349 / 2189 | 796 / 1623 / 2502 | 2.8 | 4.8 |
| haggle2 | 149 → 118 | 151 → 128 | 841 / 1484 / 2460 | 793 / 1615 / 2500 | 5.1 | 5.4 |
| haggle3 | 96 → 87 | 101 → 90 | 841 / 1444 / 1997 | 803 / 1644 / 2497 | 6.5 | 4.5 |

(Auszug; f0 = 95. → 5. Perzentil der stimmhaften Frames, Formanten = Median, Praat/Burg.) Mittel über alle 17:
HNR 4,5 dB Original vs. 4,0 dB Synthese, mediane Formanten 841/1577/2552 vs. 811/1625/2500 Hz. Die Synthese hat
*einen* Formantsatz – das Original variiert je Laut (F2 1350–2000 Hz); diese Vokalfarbe holt der Text über die
Buchstaben.

## 2. Aufbau der Synthese

```
Glottis-Puls (Rosenberg, Open-Quotient ≈ 0,94 → fast sinusförmig, "behaucht")
   │   + Jitter, Shimmer, Vocal Fry (abwechselnd schwächere Perioden), Growl (Amplitudenmodulation)
   ├─ 6. Ordnung Hochpass ≈ 3,7 × f0 (≈ 380 Hz)   ← "nichts zwischen Grundton und F1"
   ├─ + Aspirationsrauschen (ebenfalls hochpassgefiltert)
   ├─ + reiner Ton bei f0 (h1), oberhalb ≈ 2,8 × f0 steil abfallend
   ▼
Kaskade pro Steuer-Frame (1,5 ms):  Spektralkippung → Kerbe 241 Hz → F1 → F2 → F3 → F4 → F5 → Nasal-Kerbe
   ▲                                         + paralleler Nasaltrakt (nur für m/n)
   └─ Frikationsrauschen (Bandpass) für s/sch/f/ch und Plosiv-Bursts
   + Rauschboden (hochpassgefiltert, gesteuert durch Sprechaktivität)   → Entfernen von DC → Sättigung → Fades
```

* **`synth.py`** – Quelle-Filter-Kern, Koeffizienten werden pro Frame aus den Steuerkurven berechnet.
* **`tracks.py`** – Steuerkurven (Pitch, Stimme, Hauch, Frikation, Formanten, Nasalität, Growl, …) auf einem 1,5-ms-Raster;
  Gesten „malen" lineare Rampen hinein, danach wird geglättet.
* **`gestures.py`** – eine Silbe = Onset · Kern · Coda. Der Kern behält zu 20 % die Vokalfarbe des Buchstabens, zu 80 % geht er in den
  „Villager-Vokal" (`hum`); Konsonanten sind stark reduziert (`articulation`).
* **`prosody.py`** – Text → Silbenfolge mit Tonhöhen-Gleitern, Dauer, Lautstärke, Phrasenende (Aussage/Frage/Ausruf/…).
* **`phonology.py`** – Regel-G2P und Silbentrennung für Deutsch/Englisch.
* **`events.py`** – die Geräusche mit Konturen/Dauern aus den Messungen (Variante 0–2/3 je Typ).
* **`engine.py`** – Zusammenbau, Chunking langer Texte, Nachbearbeitung.

**Determinismus:** Alle „Zufallsentscheidungen" der Prosodie kommen aus einem Hash (FNV-1a + murmur3-Finalizer) von
Wort, Position und Seed – gleicher Text → gleicher Plan, auf jedem Rechner und in jeder Sprache (die Browser-Version
nutzt dieselbe Funktion). Nur das Rauschen kommt aus `numpy.random` (ebenfalls per Seed reproduzierbar).

### Die Satzmelodie

Die Messung zeigt, dass der Villager nicht „bumpy" moduliert, sondern **jeden Laut mit einem fallenden Gleiter** spricht.
Darum ist der Akzent einer Silbe die *Höhe ihres Gleiter-Starts* (betont ≈ +9 Halbtöne über Ruheton, unbetont ≈ +2,6),
nicht ein Plateau. Phrasenenden:

| Satzzeichen | Verlauf der letzten Silbe |
|---|---|
| `.` | Start ≈ +9 st, fällt unter den Ruheton (−2,6 st), Knarzen (Creak) |
| `?` | steigt von ≈ +1 st auf ≈ +8 st (wie `haggle1`/`haggle2`) |
| `!` | Start ≈ +11 st, lauter, rau (Growl) |
| `,` `;` `:` | bleibt oben (+2,5 st) – „geht weiter" |
| `…` | langsamer, +7 → −4 st, Creak, leiser |

## 3. Kalibrierung

`villagertts/calibrate.py` (benutzt von `tools/fit_voice.py`):

1. **Zielprofil:** Langzeitspektrum in 1/3-Oktav-Bändern (70 Hz–9 kHz, nur laute Frames: ≤ 25 dB unter dem lautesten),
   Mittel über alle Referenzdateien, normiert auf den Mittelwert von 0,5–2 kHz; dazu der Ruheton (25. Perzentil der
   Tonhöhe).
2. **Testsignal:** zwei „uh"-Silben mit fallendem Gleiter (+11 → 0 st), erzeugt mit der echten Engine.
3. **Optimierung** (Nelder-Mead, mehrere Runden) über 20 Parameter: F1–F4, Bandbreiten, Open-Quotient, Hauch, Rauschboden,
   Spektralkippung, f0-Ton (`h1`, `h1_cut`), Quellen-Hochpass, 241-Hz-Kerbe, …
4. Ergebnis: **1,8 dB RMS** Restfehler des Testsignals (Villager), **1,0 dB** (Zombie).

Anschließend wurden Rauigkeit (Hauch-Pegel → HNR 4,5 dB wie im Original) und die Dauer/Tonhöhenverläufe der
Geräusche (`events.py`) nachgezogen. Zuletzt hat `tools/fit_events.py` jedes Geräusch einzeln feinjustiert: Dauer, Pausen,
Onset-Länge, Tonhöhen-Offset und Gleitergröße, Energie, Stimmanteil, Hauch, Growl, Creak und Rauschboden werden
(begrenzt und mit leichtem Zug zum handgebauten Startpunkt) so optimiert, dass das *onset-ausgerichtete Log-Mel-Spektrogramm*
(`villagertts/melmetric.py`: 64 Mel-Bänder, 10 ms, mittlere dB-Abweichung) dem Original möglichst gleicht. Das Ergebnis
liegt als `villagertts/event_fit.json` im Paket und wird von `events.py` über die Handformen gelegt. Der Rundreise-Test in `tests/test_calibrate.py` prüft, dass bekannte Stimmen
wiedergefunden werden.

### Bekannte Abweichungen

* **Tiefenbereich 75–350 Hz:** Die Kerbe bei ≈ 230 Hz ist im Original tiefer (−31 dB) als in der Synthese (≈ −13 dB).
  Das Spektrum oberhalb 350 Hz passt auf ≈ 2,7 dB (oberhalb 500 Hz auf ≈ 1,4 dB).
* **Ein Formantsatz** (siehe oben); die Vokalvariation des Originals ist größer.
* **Rauigkeit je Geräusch** streut (HNR einzelner Sounds 1,3–8,9 dB im Original).
* **Zombie** ist nur mit 6 Dateien kalibriert (hauptsächlich Rauschen); die Silbenstruktur ist geraten.
* **Kein Hörtest:** alle Aussagen oben sind Messwerte – wie die Stimme *wirkt*, muss ein Mensch beurteilen.

## 4. Eigene Stimmen

Siehe [README](../README.md#eigene-referenz-sounds-verwenden). Jedes `Voice`-Feld ist in
[`villagertts/voice.py`](../villagertts/voice.py) kommentiert; `Voice.save()/load()` speichert JSON.
