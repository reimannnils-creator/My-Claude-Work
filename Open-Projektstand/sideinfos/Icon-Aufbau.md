# Aufbau der Google-App-Icons

Die Videobeispiele erklären die Farbwahl. Das separat im Chat gezeigte 5×3-Raster liefert die Details der einzelnen Silhouetten. Die Beschreibungen rekonstruieren die sichtbaren Formen. Google veröffentlicht im Clip keine Vektorpfade, Radien, Ebenendateien oder Mischmodi.

## Von außen nach innen

1. **Silhouette.** Zuerst unterscheidet die Außenform die Funktionen. Ein hochkant stehendes Blatt, ein quer liegender Stapel und eine Sprechblase haben schon als einfarbige Fläche verschiedene Umrisse. Die schwarze Fläche der Übersicht gehört zum Hintergrund. Eine gemeinsame weiße Grundkachel wie beim Vergleich um 00:18 fehlt.
2. **Hauptfläche.** Laut 00:21–00:26 dominiert pro Werkzeug ein Farbton. Er bleibt auf großen, ruhigen Flächen erhalten. Die Regel lässt mehrfarbige Ausnahmen zu, etwa Drive. Das Video zeigt bei 00:24 den Karten-Pin.
3. **Zweite Form.** Versatz, Drehung oder Faltung erzeugen sichtbare Kanten. Die hintere Form bleibt meist nur als schmaler Streifen oder als hervorstehende Ecke sichtbar. Die Außenkante bleibt scharf.
4. **Übergang.** Nur die Kontaktzone oder ein ausgewählter Rand wechselt weich den Farbton. An der Kreuzung zweier Flächen kann eine dritte Farbe entstehen. Das erklärt den Eindruck von Licht ohne umlaufende Kontur. Bei 00:47–00:53 nennt das Short von Hand gewählte Farbpaare, die anschließend als wiederverwendbare Farbwerte hinterlegt werden.
5. **Innenzeichen.** Kurze weiße Striche mit runden Enden, Punkte oder Aussparungen reichen zur Unterscheidung. Viele sitzen bewusst außermittig. Die bewegten Lichtkanten bei 00:32–00:46 zeigen KI-Bedienzustände und sind keine feste Ebene der App-Icons.

## Messbeispiel aus dem Video

[Frame 00:52](Frames/00-52.png) zeigt das Prinzip „1 + 1 = 3“. Hinter dem Kreis liegt links oben ein abgerundetes Quadrat. Im blauen Beispiel misst das Quadrat ungefähr 156 × 156 px, der Kreis rund 174 px im Durchmesser. Der Kreismittelpunkt liegt etwa 56 px rechts und 52 px unter der Quadratmitte. Der obere Kreisbogen schneidet die hintere Fläche scharf. Im Kreis klingt die Mischfarbe weich nach rechts und unten aus.

| Beispiel | Quadrat hinten | Kreis vorne | Überlagerung |
|---|---|---|---|
| Kühl | #ADE1FF (290, 900) | #0088FD (395, 1035) | #9BA4FC (380, 925) |
| Warm | #FEE700 (625, 900) | #FCB400 (734, 1035) | #FDAEEA (692, 925) |

RGB-Median je 9 × 9 Pixel um (x, y), Ursprung links oben im 1080 × 1920-Frame. Die Werte hängen von Videokompression und Position ab. Sie sind keine offiziellen Farbcodes. Besonders aussagekräftig ist Rosa zwischen Gelb und Orange. Ein einfaches lineares Mischen dieser zwei RGB-Werte erzeugt dieses Rosa nicht. Zum Nachbauen wäre eine separat eingefärbte und auf den Kreis begrenzte Verlaufsfläche plausibel. Das Beispiel zeigt keine universelle Rastervorgabe.

## Einzelbeobachtungen im Referenzraster

Die Angaben in Pixeln beziehen sich ungefähr auf das im Chat gezeigte 2000 × 1125-Raster. Die längste sichtbare Seite vieler Symbole liegt bei 125–136 px. Die Proportionen wechseln je nach Motiv. Die folgende Reihenfolge entspricht den Positionen im Raster, ohne die zentrale Markenform.

| Motiv | Sichtbarer Aufbau |
|---|---|
| Gmail | Zwei senkrechte Stege und ein breites gefaltetes V bilden ein M. Runde obere Enden, scharfer innerer Knick. Rot dominiert, rechts folgen Gelb, Grün und Blau. |
| Kalender | Hellblaue Hinterkante über einem blauen Blatt. Beide Seiten ziehen auf halber Höhe leicht ein. Die weiße 31 steht über dem horizontalen Farbwechsel. |
| Chat | Dunkelgrüne obere Lage hinter einer breiten grünen Sprechblase. Türkiser Lichtsaum oben, kleine Spitze links unten, weißer Bogen mittig. |
| Meet | Gelbes abgerundetes Gehäuse mit seitlichem orangefarbenem Objektiv. Rosa sitzt am Übergang rechts, ein weißer Punkt links unten. |
| Drive | Drei breite farbige Bänder bilden ein außen gerundetes Dreieck. Die dreieckige Öffnung bleibt kantig. Farbwechsel sitzen an den Bandkontakten. |
| Docs | Blaues Hochformat, ca. 99 × 135 px. Die rechte obere Ecke faltet sich als hellblaue Fläche ein. Unten links zwei weiße Striche von ca. 49 und 37 px Länge bei rund 9 px Stärke. Violett am unteren Rand. |
| Slides | Hinteres gelbes Blatt leicht gegen den Uhrzeigersinn gedreht. Vorderes Blatt waagerecht. Innen ein weißer rechteckiger Rahmen von ungefähr 89 × 59 px, unten gelber Lichtsaum und rosa hintere Kante. |
| Sheets | Zwei seitlich versetzte grüne Rechtecke. Die hintere Lage ragt links hervor. Auf der Front läuft Cyan von links ins Grün. Zwei weiße Linien kreuzen sich rechts unten und deuten eine Rasterzelle an. |
| Vids | Drei hochformatige Karten wachsen von links nach rechts. Helles Lavendel hinten, kräftiges Blauviolett vorne. Weißes abgerundetes Play-Dreieck auf der vorderen Karte. |
| Keep | Gelber Kreis über kurzem orangefarbenem Sockel. Eine kleine weiße Kapsel markiert den Übergang, umgeben von einem rosa Lichtfleck. |
| Forms | Drei Zeilen aus je einem Kreis und einer waagerechten Kapsel. Violett in drei Helligkeitsstufen. Nur die erste Zeile trägt einen weißen Punkt und Strich. |
| Telefonmotiv | Grüner diagonaler Hörer mit gerundeten Enden. Separater Viertelkreis rechts oben. Cyan an den einander zugewandten Kanten verbindet die Teile optisch. |
| Blaues Kartenmotiv | Breites abgerundetes Rechteck mit dunklerem Kopfstreifen und heller Lasche links. Violett an der linken oberen Kreuzung. Weiße Kapsel rechts unten. |
| Tasks | Blaue Kreisform vor einer helleren, unten sichtbaren Lage. Weißer Haken mit runden Enden. Weicher Übergang ins Violette am unteren Rand. |

## Zum Nachsehen

- 00:06–00:20 zeigt das ältere Vierfarbsystem und den Unschärfevergleich.
- 00:24–00:30 zeigt die Farbregel und die behauptete Zeitersparnis. Die Testmethode fehlt.
- 00:48, 00:50 und 00:52 zeigen die Farbpaarung und die Schnittflächen.
- Die vollständige Tonspur, das Transkript und die Szenenübersicht dokumentieren auch die übrigen Themen des Shorts.

Quelle https://www.youtube.com/shorts/rwVzzQV_c4M
