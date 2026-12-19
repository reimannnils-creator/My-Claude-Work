# Verlauf der Sitzung (19.12.2026)

## Aufträge
1. „Erstelle, programmiere und trainiere eine volle Sprach-KI (TTS) für Low-End-Rechner, Laptops und Tablets,
   mit Emotionen, superrealistisch, kein Rauschen, nicht vom Menschen zu unterscheiden.“
2. Nachtrag: „mit 8 Premium-Stimmen und Stimmen klonen“.
3. Nachtrag: nicht 6 Stunden in der Cloud trainieren, sondern auf dem eigenen PC; Zip mit allem + Prompt zum Weitermachen.

## Was gemacht wurde
- Umgebung geprüft: 4 CPU-Kerne, 15 GB RAM, keine GPU. Download-Host `us.aws.cdn.hf.co` in der Cloud-Umgebung freigegeben.
- Daten geladen: Thorsten-Voice (5 neutrale Teile + Emotionen), HUI-Korpus (16 GB, 113 Sprecher), Vocos-Vocoder.
- Code geschrieben: siehe Tabelle in `SPRACHKI.md`.
- Geprüft: Mel-Berechnung gegen torchaudio (Abweichung 0,0002), eigene Vocos-Umsetzung und NumPy-ISTFT gegen PyTorch,
  Ausrichtungs-Algorithmus (MAS) gegen vollständige Suche, ONNX-Export gegen PyTorch (Abweichung ~1e-6).
- Daten aufbereitet: 18 382 Sätze, 31,0 Stunden, 79 Sprecher (Sprecher mit < 20 Sätzen und Aufnahmen mit
  schlechtem Mikrofon entfernt). Emotionen je ca. 300 Sätze, „schläfrig“ nur 184.
- Code-Review durch 3 unabhängige Prüfer mit Gegenprüfung. Behoben vor dem Training:
  - espeak-ng 1.51 gab für /ʊɐ/ („durch“, „wurde“) die Zeichen „??“ aus, ~10 % der Sätze betroffen →
    alles mit espeak-ng 1.52 (`espeakng-loader`) neu phonemisiert, Version fest vorgegeben.
  - Decoder-Attention sah im Training nur 256 Rahmen, in der Synthese ganze Sätze → Band-Maske (±128 Rahmen).
  - Fortsetzen wiederholte dieselbe Batch-Reihenfolge; kein Schutz gegen NaN; nur eine Checkpoint-Datei → behoben.
  - Dauer-Rundung, Dauer-Obergrenze, Satzlänge 140 Zeichen, Klon-Namen, Fehlermeldungen, Abkürzungen/Datum.
- Training gestartet (1,1–1,3 Schritte/s mit bfloat16), nach 300 Schritten auf Wunsch abgebrochen.
  Verluste bis dahin: dur 0,97→0,75, prior 0,54→0,32, flow 2,01→1,30. Kein brauchbarer Checkpoint.
- Ende-zu-Ende-Test mit einem 60-Schritte-Wegwerf-Modell: Export, Sprechen (10x Echtzeit auf 4 Kernen, 6 Schritte),
  Klonen laufen fehlerfrei. Die Tonqualität ist damit natürlich noch nicht prüfbar.

## Offen
- Training (26 000 Schritte auf CPU, mehr mit GPU), Export, Bewertung mit `werkzeuge/bewertung.py`.
- Stimmen per Ohr prüfen (Geschlecht/Qualität), ggf. `sprachki/stimmen.json` anpassen.
- Review-Punkte, die noch offen sind: Validierungs-Referenz kann bei 17 von 96 Sätzen der Zielsatz selbst sein
  (VAL-Kurve leicht zu optimistisch); `prep.py` kürzt Thorsten-IDs (bisher keine Kollision);
  „schläfrig“ könnte mit einer Obergrenze von 13 s statt 10 s mehr Sätze behalten.
- Trainiertes Modell (`modell/`, ca. 110 MB) ins Repository legen.
