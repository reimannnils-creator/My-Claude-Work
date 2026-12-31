# Bildwerk, Vorschau 8

Eigene Bild-KI in einer HTML-Datei. Läuft offline über WebGL 2, ohne fremde Laufzeit.

## Die vier Modelle
| Modell | Für | So malt es |
|---|---|---|
| Evara | alles | wählt aus rund 10.300 beschriebenen Bildern die am besten passende Farbflächen-Vorlage, färbt das Motiv bei Bedarf um, ändert Tageszeit und Wetter, legt passende Texturen als Hilfe auf; das Licht-Netz macht daraus ein Foto |
| Evara Fuchs | genau ein Fuchs | dasselbe mit 214 Fuchsbildern: Ausschnitt, Blickwinkel, Fell, Landschaft, Wetter wählbar |
| Diffusion | alles | ganzes Bild direkt aus Rauschen, danach Licht-Netz |
| Diffusion Fuchs | genau ein Fuchs | wie Diffusion, mit denselben Fuchs-Merkmalen |

Jede Vorlage ist ein ganzes Bild. Es wird nichts ausgeschnitten und eingesetzt. Innerhalb der Rechenzeit (voreingestellt 90 s) malt jedes Modell so viele Versuche wie möglich, der eigene Prüfer behält den besten.

## Netze (alle selbst gebaut und trainiert)
| Netz | Aufgabe | Größe |
|---|---|---|
| haupt | alle Motive, 425 Wörter | 21,9 Mio. Werte |
| fuchs | genau ein Fuchs | 21,9 Mio. |
| licht | macht aus Farbflächen oder gemalten Bildern ein Foto mit 256 Punkten | 17,3 Mio. |
| scharf, rs7 | Decoder und Schärfung auf 512 und 1024 (128 Kanäle, 10 Blöcke); die App mischt die Hälfte davon mit dem vergrößerten Licht-Bild, damit Linien gerade bleiben | 3,3 Mio. |
| frei | Hintergrund entfernen, Motiv zum Umfärben finden | 9,8 Mio. |
| zuord4, zuord4f | wählen die Textur je Fläche (27 Oberflächenarten) | klein |
| urteil | Prüfer: liest die inneren Merkmale des Malnetzes und bewertet jeden Versuch | klein |

## Neu in Vorschau 7 und 8
- Licht-Netz mit Texturen weitertrainiert: `texpaare.py` lässt die App selbst Texturen auf 4.001 Vorlagen legen, `licht_tex.py` (CPU) und `gpu/licht_gpu.py` (Colab T4) lernen daraus das echte Foto
- Größere Schärfung `rs7` (`gpu/rs_gpu.py`), Mischung in `doppelt()` in `app/app.js`
- Feinere Farbflächen (Schwelle 32 statt 62), unscharfe Vorlagen entfernt (`vorl7.py`), scharfe Landschaften (`land_wahl.py`, `land_wahl2.py`)
- 1.096 neue Vorlagen für Motive, die bisher keine hatten (Traktor, Straßenbahn, Roboter, Bausteine, Schach, Drohne, Straße durch Wüste und Berge und andere): `luecke/` (Klassen heraussuchen, Fotos ohne Menschen wählen, von Hand sichten, einbauen), schwarz-weiße Vorlagen entfernt
- 112 Motive mit Zusatzwörtern nur für Evara (Rose, Schneemann, Bagger, Segelboot, Dackel, Windmühle, Feuerwerk und andere): `luecke/zusatz.py` (Wortliste), `luecke/wahl3.py`, `luecke/nimm3.py`, in der App `ZUS`, `zusatz()` und `extra` in `app/app.js`. Die Netze kennen weiter 425 Wörter, Diffusion nimmt das Grundwort
- Licht-Netz auf einer Colab-T4 mit 10.871 weiteren Fotos trainiert (`luecke/packen.py`, jetzt 19.853 Schritte, Abstand zum echten Foto an 160 Fotos 0,161 statt 0,165)
- Fehlt ein gewünschter Ort in der Vorlage, steht das in der Fertig-Zeile
- Diffusion (alles): auf 68.824 klar erkennbaren Motivfotos weitertrainiert (`klar_wahl.py`, `klar_wahl2.py`, `klar_satz.py`, `gpu/schnell.py` für schnelles CPU-Training)
- Prüfer neu: lernt von DINO (nur im Training), welcher von mehreren Versuchen einem echten Foto am nächsten kommt (`urteil_lehrer.py`)
- Führung beim Malen nach Messung eingestellt (`messen.py`, `messen_f.py`)
- `t_reihe.py`, `blatt9.py`: schneller Reihentest und Probenblätter

## Neu in Vorschau 6
- Texturen wieder als Hilfe in Evara und Evara Fuchs (`texturHilfe` in `app/app.js`): Farbflächen werden zu Texturflächen zusammengefasst, je Fläche wählt `zuord4` Oberfläche und Kachel, nur die feine Struktur liegt auf, danach malt das Licht-Netz. Fell nur bei Tieren, Essen nur bei Essen und so weiter
- Anzeige „Flächen und Texturen genau“ unter jedem Bild: Karte, Kachel, Anteil, Größe, Stärke
- Diffusion Fuchs auf 2.207 ganzen, echten Fuchsfotos weitertrainiert (`fuchs_neu1.py`, `fuchs_neu2.py`, `fuchs_neu3.py`, `gpu/fuchs_kod.py`, `gpu/diff_gpu.py`), nichts mehr eingesetzt
- `t_schritte.py`, `t_schritte2.py`, `schritte_html.py`: genaues Protokoll je Bild

## Neu in Vorschau 5
- `licht_net.py`, `licht_cpu.py`, `licht_krops.py`, `gpu/licht_gpu.py`: Licht-Netz und Training (Bildvergleich, Merkmalsvergleich, Gegenspieler-Netz)
- `malpaare.py`: Trainingspaare „von der eigenen Diffusion gemalt“ und echtes Foto
- `verlauf.py`: Farbflächen mit Verlauf
- `ganz1.py`, `ganz2.py`, `ganz_hol.py`, `ganz3.py`, `szenenwoerter.py`: Bibliothek ganzer Bilder auswählen, Schrift und Menschen aussortieren, Kennzeichen verwischen, Umgebungswörter nachtragen
- `masken_fuchs.py`, `masken3.py`, `fuchs_ganz.py`, `fuchs_ganz2.py`: Fuchsbilder
- `rs_neu.py`: Schärfung auf das Licht-Netz abstimmen

## Dateien
- `fetch2.py`, `oiwahl.py`, `oiholen.py`: Fotos sammeln und beschriften
- `daten4.py`, `merkmale.py`, `putzen.py`: Trainingspaket bauen, falsche Beschreibungen streichen
- `flach4.py`, `vorlagen.py`: Farbflächen und Flächen-Bibliothek
- `sieb.py`, `sieb_anw.py`, `sieb_szenen.py`, `sieb_plus.py`: jede Vorlage probemalen, ordnen, schwache streichen, Landschaften nachlegen
- `vorl_hoch.py`, `vorl_text.py`, `vorl256.py`: Vorlagen in 256 Punkten, ohne lesbare Schrift
- `fuchs_hoch.py` bis `fuchs_hoch5.py`, `fuchs_kleb.py`: Fuchs-Teile aus CC0-Fotos freistellen
- `urteil*.py`, `mess.py`: Prüfer lernen, Einstellungen messen
- `gpu/training4.py STUNDEN`: Training auf der GPU, alle Netze reihum; `cpu4.py`: Hauptnetz auf dem Prozessor
- `texprep3.py`, `texlib4.py`, `zuord4.py`: Texturen zuschneiden, einsortieren, Texturwahl lernen
- `collage.js`, `nn.js`, `app/`: Laufzeit und Oberfläche; `build_app.py` baut die HTML-Datei
- `t_rt2.py`, `t_merk.py`, `t_app.py`, `t_frei.py`, `t_kleb.py`: Prüfungen im Browser

Trainingsfotos liegen wegen der Größe nicht bei. Pfade in den Skripten zeigen auf `/home/claude/own`.

## Herkunft und Lizenzen (vor einer Veröffentlichung prüfen)
- Landschaften, Städte, Alltag: gemeinfreie Flickr-Fotos (megalith-10m)
- Gegenstände, Fahrzeuge, Tiere: Open Images V7, Fotos CC BY 2.0, Rahmen CC BY 4.0 (Google). Alle 171.303 Urheber stehen in `quellen/openimages_urheber.csv`
- Tierfotos: iNaturalist, nur CC0
- Fuchsfotos aus den hochgeladenen Archiven: gemischte Lizenzen (Commons, Pixabay, images.cv)
- Freisteller und Produktbilder: COCO 2017, nur Bilder mit CC BY, CC BY-SA, ohne bekannte Rechte oder US-Regierung; Oxford-IIIT Pet (CC BY-SA 4.0)
- Flächen-Bibliothek: 10.308 Vorlagen, davon 627 Landschaften aus gemeinfreien Fotos (Sammlung megalith-10m) und die übrigen aus denselben Fotos wie das Training. **Ein Evara-Bild ist eine neu gemalte Fassung genau eines echten Fotos und als dieses Foto wiederzuerkennen, es ist kein frei erfundenes Bild.** Bei CC BY 2.0 zeigt die App den Urheber an; er muss beim Veröffentlichen genannt werden, mit dem Hinweis, dass das Bild verändert wurde
- Lesbare Schrift, Logos und bekannte Figuren sind aus den Vorlagen aussortiert, soweit erkannt
- Fuchsbilder für Evara Fuchs: 214 Fotos aus Open Images, CC BY 2.0, Masken CC BY 4.0 (Google)
- Lehrer und Prüfer beim Training: DINOv2-S (Apache-2.0) und VGG16 (BSD). Sie stecken nicht in der App.
- Texturen: mit GPT Image 2.6 über Claude Hub erzeugt. Sie dienen nur als Textur, nicht als Trainingsbilder
- Schriften: SIL OFL 1.1 oder Apache 2.0, über Fontsource

## Vorschau 9 (31.12.2026)
- Evara und Evara Fuchs benutzen keine Fotovorlagen mehr. Evara: eigenes Flaechen-Netz (gpu/stand/flaechen.pt, trainiert auf Kaggle T4, 15.916 Schritte). Evara Fuchs: Ausgabe des Fuchs-Netzes, in Flaechen zerlegt.
- 112 neue Woerter: flnetz/worte_de.py.
- Grenzen: Tiere (z. B. Hund) schwach, Segelboot wurde im Test nicht gemalt. Nur in Headless-Chromium mit Software-Grafik getestet (ca. 3 min je 512er-Bild), nicht auf echtem Geraet.
- Server-API: api/ (PyTorch, CPU), ohne Textur-Hilfe.
