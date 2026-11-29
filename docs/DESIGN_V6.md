# Design-System v6 (aus den 54 Screenshots gemessen, sRGB)

Gilt für SwiftUI (`Theme.swift`) und den HTML-Bauplan (`tools/proto/`). Alle Maße in pt (iPad-Screenshots ÷ 2).

## Schrift
| Rolle | Schrift | Größe | Gewicht | Sonstiges |
|---|---|---|---|---|
| Aufgabentitel („Sprich … nach“) | M PLUS Rounded 1c | 21 | Bold 700 | #4B4B4B |
| Feier-Überschrift | M PLUS Rounded 1c | 37 | ExtraBold 800 | Laufweite −0,025 em, Farbe je Anlass |
| Unterzeile | M PLUS Rounded 1c | 24 | Medium 500 | #777777, Zeilenhöhe 40 |
| Fließtext, Sprechblase, Wortkachel | M PLUS Rounded 1c | 19 | Medium 500 (Kachel) / Regular 400 | #4B4B4B |
| Listen-Titel, Name | M PLUS Rounded 1c | 19 | Bold 700 | |
| Knopf | M PLUS Rounded 1c | 15 | ExtraBold 800 | GROSSBUCHSTABEN, Sperrung 0,8 pt |
| Abschnitts-Etikett | M PLUS Rounded 1c | 15 | ExtraBold 800 | GROSS, Sperrung 0,8 pt, #9D9D9D |
| Kleines Etikett (Karten-Kopf, COMBO x27) | M PLUS Rounded 1c | 11–13 | ExtraBold 800 | GROSS |
| Sticker-Schrift (COMBO x25, +4 PILZE, Banner) | Fredoka | 40–70 | Bold | kursiv (Neigung −10°), weiß, Umriss 10–14 pt, Extrusion 6–8 pt |
| Große Serienzahl | M PLUS Rounded 1c | 160 (Ziffernhöhe 120) | Black 900 | Verlauf oben→unten |

## Farben hell / dunkel
| Token | Hell | Dunkel | Verwendung |
|---|---|---|---|
| paper | #FFFFFF | #131F24 | Grund |
| snow | #FFFFFF | #131F24 | Karten, Sheets (dunkel: nur Rand) |
| polar | #F7F7F7 | #202F36 | zweite Fläche, Szenen-Karte |
| swan | #E5E5E5 | #37464F | Rand, Linie, Spur, Lippe weißer Knöpfe, gesperrt |
| hare | #AFAFAF | #52656D | inaktiv, Schloss, Knopftext sekundär |
| label | #9D9D9D | #52656D | Abschnitts-Etiketten, Zähler |
| wolf | #777777 | #DCE6EC | Unterzeilen |
| eel | #4B4B4B | #F1F7FB | Haupttext |
| green / lip / light / border / ink | #58CC02 / #58A700 / #D7FFB8 / #A5ED6E / #58A700 | gleich / gleich / #202F36 / #37464F / #93D333 | richtig, Weiter |
| greenNode lip | #46A302 | | Knoten-Lippe |
| mask | #89E219 | | Licht-Grün (Figuren) |
| blue / lip / light / jay | #1CB0F6 / #1899D6 / #DDF4FF / #84D8FF | #49C0F8 / #1899D6 / #202F36 / #3F85A7 | Auswahl, Sprechen |
| red / lip / light | #FF4B4B / #EA2B2B / #FFDFE0 | gleich / gleich / #202F36 | falsch |
| gold / lip / light / star | #FFC800 / #E7A601 / #FFF0BE / #CD7900 | | Legendär, XP-Karte |
| orange / lip | #FF9600 / #E08300 | | Serie, Freunde |
| purple / lip / light / beetle | #9069CD / #6F4EA1 / #F5E4FF / #CE82FF | | Boost, Neues Konzept |
| pink / light / dark / card | #D84F9E / #DF72B2 / #980E5E / #F6D3E6 | | Missionen |
| mint / lip | #00CD9C / #00A37D | | Einheitsfarbe |
| combo: bg / border / btn / lip / ink / bolt / boltEdge | #A7FFFE / #00E7FF / #02B3FC / #009BDC / #1899D6 / #A2FFFE / #FCE56D | | Combo-Moment |
| streak: shell / core / numTop / numBottom / shadow | #F21A30 / #FF8D3C / #FF3A4F / #FF0A10 / #FFC7CF | shadow #60313C | Flamme rot (≥ 100 Tage) |
| streak orange: shell / core | #FF9600 / #FFC800 | | Flamme 1–99 Tage |
| frost | #1CAEF4 / #70D0FD / #A2E0FD | | geschützter Tag |

## Maße
- Rand **2**, Linien **2**, Radius Knopf **14**, Kachel **12**, Karte **16**, Banner **14**, Popover **16**, Sheet oben **20**.
- Lippen: Knopf **4**, Kachel **5**, großer Knopf/Popover-Knopf **7**, Knoten **7,5**, Sprech-Knopf **6,5**.
- Knopf 48 hoch (inkl. Lippe), Fußleisten-Knöpfe 343 breit; breiter Knopf = Spaltenbreite.
- Fortschrittsleiste **17 hoch**, Lichtstreifen 3 hoch im oberen Drittel, 7 eingerückt; Missions-Leiste 24; Score-Leiste 12.
- Kopfleiste Lernweg: Avatar 52, Werte 15 fett; Banner 75 (inkl. Lippe 4), Leitfaden-Feld 54 breit, Trennlinie 2.
- Knoten: Ellipse **70 × 57 + Lippe 7,5**, aktueller Knoten mit Ring (Spalt 6, Ring 7), Popover 563 × 165 (Pfeil 14).
- Tab-Leiste: Linie 2 oben, Auswahl-Quadrat 48 (Fläche #DDF4FF, Rand 1,5 #84D8FF, Radius 12), Icons 34.
- Rückmeldeleiste: Höhe ≈ 130 + Sicherheitsbereich, Häkchen-Kreis 60, Titel 24 fett.
- Wortkachel 44 hoch (inkl. Lippe 5), Innenabstand 12, Abstand 6; Antwortzeilen alle 54, Linie 2.
- Statistik-Karte 102 × 86, Abstand 10, Kopfband 22, Lichthof 7.

## Bewegung (Federn)
- Drücken: Lippe → 0, Fläche 4 pt nach unten, 80 ms.
- Popover: Feder 0,35 s / Dämpfung 0,7 aus der Pfeilspitze, Inhalt +80 ms.
- Karten am Ende: Skalierung 1,15 → 1,0 Feder 0,45 / 0,6, nacheinander 0,35 s; Knopf blendet nach der letzten Karte ein.
- Kachel-Welle: je Kachel +60 ms, Sprung 14 pt, Feder 0,3 / 0,5.
- Serie: Quetschen 0,25 s → Farbe 0,2 s → Strecken mit Überschwingen 0,5 s → Zahl rollt 0,6 s.
