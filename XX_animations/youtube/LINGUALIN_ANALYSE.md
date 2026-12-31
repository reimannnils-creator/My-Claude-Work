# Analyse des Kanals @lingualin (Stand Do 03.12.2026)

Auftrag des Inhabers: den Kanal gründlich ansehen, Screenshots machen, Skripte analysieren, das Konzept für unseren Kanal nutzen.
Alle Zahlen sind öffentliche Angaben der Kanalseite. Eigene Dateien: `youtube/lingualin/` (Screenshots, `alle_videos.csv` mit allen 284 Videos).

## 0. Was ich konnte und was nicht (ehrlich)
* **Nicht möglich:** die Videos wirklich abspielen oder herunterladen. Die Video-Server von YouTube (`googlevideo.com`) sind in dieser Umgebung per Netzwerkregel gesperrt (Browser: `ERR_TUNNEL_CONNECTION_FAILED`). Einen Umweg (Download-Hilfsprogramme mit Entschlüsselung, Transkript-Auslesen per Browser-Automatisierung) hat die Umgebung abgelehnt; ich habe ihn **nicht** umgangen.
* **Gemacht:** alle 9 langen Videos und alle 275 Shorts aufgelistet (Titel, Aufrufe), Detaildaten (Likes, Kommentare, Datum, Beschreibung) für 21 Videos, **Vorschaubild jedes Shorts (1080x1920) und jedes Langvideos**, dazu die Vorschau-Raster von YouTube (ca. 1 Bild pro Sekunde, winzig) von 19 Videos, damit ich Tempo und Aufbau sehe.
* **Skripte:** nur indirekt. Die Untertitel sind im Bild eingebrannt (Wort für Wort unten), im Raster teilweise lesbar. Eine Wort-für-Wort-Abschrift habe ich nicht. Wenn du willst, dass ich es genauer mache, musst du mir die Videos als Dateien geben oder die Netzwerkregel für `googlevideo.com` freischalten (Entscheidung bei dir).

## 1. Der Kanal in Zahlen
* ca. **296.000 Abonnenten**, **275 Shorts mit zusammen 438 Mio. Aufrufen** (Median **518.000** pro Short, 95 Shorts über 1 Mio., der beste 22 Mio.), nur **9 lange Videos** mit zusammen 1,5 Mio. (Median 44.000).
* Bester Short-Bereich: ≈ 30–50 s. Seit Mitte Oktober 2026 fast täglich neue Shorts (letzte vom 01.–03.12.), Langvideos nur gelegentlich.
* Gleiche Lage wie bei uns: **Langvideos tragen nicht, Shorts tragen.** Aber bei ihnen ist selbst der Median-Short 500-mal so stark wie unser Median (≈ 1.000).
* Top: „What π really means?“ 22 Mio., „What 3.14 really means?“ 22 Mio., „How Does The Infinite Chocolate Trick Work?“ 20 Mio., „What is the TRUE Midpoint of Life?“ 17 Mio., „If Math Functions had a Sound“ 12 Mio., „What the Golden Spiral Actually Means“ 10 Mio., „You Might Not Have Learned This Function, But You've Probably Lived It“ 10 Mio., „Proof that consistency ALWAYS wins“ 9,1 Mio., „This Triangle Adds Up to 270°“ 8,8 Mio.
* Neue Shorts (Nov/Dez): „2 = 4?“ 440k, „Where Did 98 Go?“ 488k, „Light Knew the Way“ 580k, „Is It Easy to Cut a Pizza into Equal Slices?“ 152k, „The 37% Rule …“ 97k, „What Would You Do If You Were Pirate E?“ 22k (schwächster).

## 2. Was der Blick auf die Screenshots zeigt (`shorts_top24.jpg`, `shorts_25_48.jpg`, `storyboards4.jpg`)
**Look (fast alle Top-Shorts):** reines Schwarz, **ein einziges Motiv** (eine Kurve, ein Kreis, eine Gleichung, ein Stück Schokolade), Neonfarben mit Glanz (Türkis, Magenta, Gelb, Grün), **kaum Text**: oben eine kurze Frage als Haken (grün/türkis, klein, ab Bild 1), unten **eine Untertitelzeile Wort für Wort** (1–3 Wörter), unten mittig ein ganz kleines Kanal-Wasserzeichen. Keine Gesichter, keine Figuren, keine Intro-Karte.
**Tempo (Raster):** alle ca. 1 Sekunde passiert etwas Neues (Zahl wandelt sich, neue Zeile erscheint, Kamera/Fläche dreht), nie ein stehendes Bild; ein Gedanke pro Short, am Ende die Auflösung statt einer Bitte um Abo.
**Haken:** immer eine Frage oder eine große Behauptung („What π really means?“, „2 = 4?“, „Where Did 98 Go?“, „Can You Trust What You See?“, „A Polygon With 2 Sides?“), Titel kurz (Median 29 Zeichen bei den Top 50, 34 bei den schwächsten 50), meist **ohne** Hashtags im Titel (12 von den Top 100, 16 von den letzten 100; Hashtags stehen in der Beschreibung).
**Wiederkehrende Reihen (jede Reihe 20–60 Shorts, die Zahl in Klammern = grober Median der Aufrufe):**
1. **Funktionen mit Klang/Tanz** („If Math Functions had a Sound“, „Math Listening Test“, „What Math Dancing Looks Like“) – Kurve + passender Ton, sehr wiederholbar (≈ 800k).
2. **Mathe als Lebens-Metapher** („The Function of Us“, „The Father's Function“, „Your Crush“, „You can't fight fate“, „Never Underestimate Slow Progress“, „Age 18/19“) – Kurven, die für Beziehungen, Schicksal, Familie stehen; sehr emotional und teilbar (≈ 500k, mit Spitzen über 10 Mio.).
3. **π und Kreise** („What π really means“, Collisions = 313, Wheel) – Zahl + Animation (≈ 770k).
4. **Paradoxe/Tricks** (Infinite Chocolate, Aristoteles' Rad, Seil, Tangram) (≈ 650k).
5. **Pizza/Schnitt-Geometrie** (≈ 1,1 Mio. Median, kleine Gruppe).

**Was floppt (`shorts_bottom24.jpg`, 22k–150k):** Puzzles mit 3D-Figuren oder Pixelfiguren („Pirate E“ 22k, „Orange Problem“ 42k, „GTA 6 test“ 69k, 100 Metronome 71k, Gewichtheber 97k), 4er-Sammlungen („4 Infinite Chocolate Tricks“ 61k), reine Rechenaufgaben ohne Bild und lange Formel-Screens. Gemeinsamkeit: **viel zu lesen, kein sofort verständliches Bild, viele kleine Details** – bei Handygröße unlesbar. Die Fortsetzung („Infinite Chocolate“ Teil 2) läuft nur bei 1/5 des Originals.
**Langvideos (`long_thumbs.jpg`):** sehr gute Vorschaubilder (große echte Gegenstände, ein Satz, kräftige Farbe: Ziege/Türen „SWITCH?“, Papier „103 folds?“, Urinale „Why this one?“), trotzdem nur 3,6k–670k Aufrufe; der beste, „How Tall Would a Paper Be After 103 Folds?“, ist selbst nur eine zweiminütige Short-Verlängerung.

## 3. Was wir daraus machen (Annahmen, Vorschläge; nichts davon kopiert, nur Prinzipien)
1. **Haken ab Bild 1 + ein Motiv:** Frage oben (klein, farbig), darunter ein einziges großes Bild; unsere Math-Bites haben oft 3–5 Zeilen Text gleichzeitig → neue Shorts auf **eine Zeile pro Schritt** kürzen, nichts länger als 1 Gedanke.
2. **Untertitel Wort für Wort** (1–3 Wörter) testen statt ganzer Sätze (unser `drawCaptions` zeigt Sätze).
3. **Neues Format 1: „What X really means?“** mit Animation auf Schwarz, z. B. „What 0! = 1 really means“, „What 0.999… really means“, „What √2 really means“. Kurz, 25–35 s, keine Abo-Bitte im Video.
4. **Neues Format 2: „If Math Functions had a Sound“** (eigene Eigenbau-Version): Wellenform zeichnen + passenden Ton erzeugen. Das können wir komplett selbst (`audio_lib` synthetisiert Töne, Kurve wird im Canvas gezeichnet), ohne fremdes Material. Die Reihe ist bei ihnen die ergiebigste.
5. **Neues Format 3: Mathe-Metapher** („The Function of …“): Zwei Kurven, eine Aussage über Leben/Schule/Freundschaft; viel Teilbarkeit, wenig Aufwand.
6. **Titel kurz (≤ 30 Zeichen), meist ohne Hashtag im Titel**, Hashtags in die Beschreibung (unsere Sets bleiben).
7. **Nicht mehr:** Puzzles mit Figuren und viel Text in Mathe; Sammel-Shorts („4 Tricks“); Fortsetzungen nur, wenn Teil 1 ein Treffer war.
8. **Minecraft-Seite:** ihr Rezept gilt auch dort (ein Motiv, 1 Wechsel pro Sekunde, Haken in Bild 1): bei uns schon so (POV/Tier-Liste). Als Test eine Minecraft-Frage im Stil „What X really means?“ (z. B. „What a Fortune III really does“).
9. **Plan:** zusätzlich zu den 5 Shorts pro Tag in der nächsten Woche **1 Test pro Tag** aus 3.–5. (Mo „What 0! = 1 really means“, Di „Math sound“, Mi „Function of Us“). Auswertung am Sa 12.12. gegen unseren Median (≈ 1.000).

## 4. Was ich noch nicht weiß (Grenzen der Analyse)
* Stimme/Ton: unklar, ob Sprecher oder nur Musik/Ton; die Untertitel sprechen für gesprochenen Text (englisch, ruhig). Ich konnte nichts hören.
* Genaue Länge der einzelnen Einstellungen: nur aus dem Raster geschätzt.
* Warum einzelne Videos explodieren (Empfehlungsalgorithmus): nicht beobachtbar, nur die Muster oben.

## Umsetzung (Fr 04.12., Inhaber-Auftrag „Grafik mehr wie lingualin, qualitativ hochwertiger“)

Neues Grafik-Paket `pipeline/neonkit.js` (lädt nach `engine.js` + `mathkit.js`): schwarzer Grund mit leichtem Vignette-/Sternen-/Gitter-Hintergrund, Neon-Linien aus mehreren additiven Strichen (Röhren-Look), Bloom (weichgezeichnete Viertel-Kopie zurück addiert), Hook-Frage oben (bleibt das ganze Video), Wort-für-Wort-Untertitel in 1–3-Wort-Gruppen (gesprochenes Wort neon), kleines `@xx_animations`-Wasserzeichen, Kurven-/Achsen-/Orb-Helfer. Schrift: Inter / JetBrains Mono. Stimme unverändert `storm` (Lingualin spricht nicht; Wort-für-Wort-Untertitel + ruhige Kurven ersetzen das Tempo der Schnitte).

Sa 05.12. als Test (jeweils ein Motiv pro Video, Frage als Hook):
* `129_math_zero-factorial` – „What does 0! = 1 really mean?“ (Format „What X really means?“)
* `131_math_learning-curve` – „Why learning feels slower over time“ (Mathe als Metapher, y = ln(1 + x))
* `130_math_function-sounds` – „If Math Functions had a Sound“ (Format-Idee, komplett eigene Umsetzung: Ton = Höhe der Kurve, gemessene Tonhöhe stimmt mit der Formel überein)

Auswertung Sa 12.12.: Aufrufe/Likes nach 24 h und Abos pro Video gegen die alten Math-Shorts (122/123/127/128: 656–1.100 Aufrufe) und gegen die MC-Shorts des gleichen Tages (132/133) vergleichen. Wenn die Neon-Folgen im Median besser liegen, wird der Neon-Look für alle Math Bites übernommen (Titel dann ≤ 30 Zeichen testen).


## Korrektur Sa 05.12. (Inhaber: „Mache keine komischen Neon-Pink-Blau-Shorts, aber im Stil mit mehr Aufwand“)
Der Neon-Look (`neonkit.js`: Magenta/Türkis, Glühröhren, Bloom, violetter Hintergrund) gefällt nicht. Ersatz: `pipeline/cleankit.js` („Math Bites v2“): schwarz, weiß, Gold als einzige Akzentfarbe, Grün/Koralle nur für richtig/falsch; der Aufbau von lingualin (ein Motiv, Haken oben, Wort-für-Wort-Untertitel) bleibt, der Aufwand steckt in der Bewegung (Raster-Wellen, fliegende Punkte, Zähler, Ziffernströme, Balken, Funken, Kamera-Zoom). Neu gebaut im neuen Look: `136_math_birthday-paradox` und `137_math_zero-point-nine-repeating` (Sonntag 06.12.); 129–131 sind schon im Neon-Look veröffentlicht und bleiben so. Die Auswertung am Sa 12.12. vergleicht jetzt: Neon (129–131), alt (122/123/127/128) und neuer Look (136/137 + alles ab 07.12.).
