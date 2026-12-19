# Prompt für Claude Desktop (im entpackten Ordner starten)

```
Du arbeitest im Ordner dieses Projekts (SprachKI, deutsche TTS mit Emotionen, 8 Stimmen und Stimm-Klonen).
Lies zuerst SPRACHKI.md und VERLAUF.md vollständig. Der Code ist fertig und getestet, das Modell ist noch nicht trainiert.
Antworte auf Deutsch.

Mach auf diesem PC weiter:
1. Prüfe Python (3.10+), freien Speicherplatz (mind. 40 GB) und ob eine NVIDIA-Grafikkarte da ist (nvidia-smi).
   Installiere die Pakete aus SPRACHKI.md; mit Grafikkarte das passende CUDA-PyTorch.
2. Lade die Daten: python werkzeuge/daten_laden.py --ziel arbeit
3. Bereite sie auf: python -m sprachki.prep --raw arbeit/raw --hui arbeit/hui/others_Clean.zip --out arbeit/data
   Erwartet: ca. 18 400 Sätze, 31 Stunden, 79 Sprecher.
4. Starte das Training im Hintergrund und schreibe die Ausgabe in arbeit/train.log:
   python -m sprachki.train --data arbeit/data --out arbeit/ckpt --steps 26000 --hours 24
   (mit Grafikkarte --steps 100000). Melde mir Geschwindigkeit und geschätzte Dauer. Der Befehl setzt nach Abbruch fort.
5. Exportiere bei Schritt 5000 ein Zwischenmodell, erzeuge Hörproben für alle 8 Stimmen und alle 8 Emotionen
   und miss mit werkzeuge/bewertung.py die Wortfehlerrate. Sag mir ehrlich, wie es klingt bzw. was die Zahlen zeigen.
6. Nach Trainingsende: endgültig exportieren nach modell/, bewerten, Hörproben in proben/ ablegen,
   die Geschlechts-Zuordnung der Stimmen in sprachki/stimmen.json prüfen und SPRACHKI.md mit den echten Messwerten aktualisieren.
7. Arbeite danach die offenen Punkte aus VERLAUF.md ab.

Regeln: nichts beschönigen, Messwerte nennen. Wenn etwas fehlschlägt, zeig mir die Fehlermeldung und behebe die Ursache.
```
