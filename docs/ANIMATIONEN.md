# Animationen – Ablauf je Animation (v7)

Grundsatz: Jede Animation folgt dem, was das Ding in echt tun würde, oder dem Rhythmus, den Duolingo für diesen Moment nutzt
(kurzer Aufbau, ein klarer Höhepunkt mit Ton/Haptik, ruhiges Nachschwingen). Nichts blendet einfach ein, nichts fällt einfach herunter.
Alle Abläufe laufen auf einer Uhr (`TimelineView` + `Motion.spring/window/noise`), damit Teile mit Versatz zusammenspielen.
Die gleichen Formeln stehen in `tools/preview/anim_curves.py`; daraus entstehen die bewegten Vorschauen der Übersichts-SVG.
Reduce Motion: jeweils sofort Endzustand, nur Farbwechsel.

## Serie

**Serie entzündet (StreakIgnitionView)** – wie ein Feuer, das man anzündet.
1. 0,00–0,45 s: graue, kalte Flamme steht still; alte Zahl grau.
2. 0,45–0,80 s: ein Funke fliegt in einem Bogen von oben rechts zum Fuß der Flamme (wie ein Streichholz).
3. 0,80 s Zündung: Farbe frisst sich von unten nach oben durch die Flamme; die Grenze ist wellig, nicht gerade.
   Gleichzeitig holt die Flamme aus (staucht sich 0,08 s) und schießt dann hoch: gestreckt, überschwingt, federt aus.
   Die Innenflamme folgt 0,06 s später, der weiße Kern blüht 0,14 s später auf. Hinter der Flamme breitet sich ein
   warmer Hitzering aus und verblasst. Funken stieben nach oben. Ton + Haptik genau beim Hochschießen.
4. Zahl wie ein Zählwerk: Jede Ziffer, die sich ändert, rollt nach oben weg, die neue rollt von unten nach und federt ein;
   gleiche Ziffern bleiben stehen. Die Farbe kommt mit der neuen Ziffer.
5. Wochenkarte gleitet 14 pt hoch; der heutige Punkt füllt sich von der Mitte (Feder), dann zeichnet sich der Haken als Strich,
   dann hüpft der Punkt einmal.

**Flackernde Flamme (FlameView)** – echtes Feuer flackert unregelmäßig.
- Kein Schleifen-Sinus mehr, sondern Rauschen aus drei Frequenzen; die Spitzen bewegen sich stärker als der Fuß (Neigung um den Fuß).
- Schale, Innenflamme und Kern haben je eigenes Rauschen; der Kern pulsiert in der Helligkeit.
- Etwa alle 4–6 s ein kurzes Auflodern (0,3 s größer, dann zurück).
- Funken lösen sich zufällig an den Spitzen, steigen mit Wind-Drift, werden kleiner und verlöschen.

**Wochenpunkte** – siehe Schritt 5 oben.

**Eis-Rettung (RescueSheet / Comeback)** – Eis friert von außen nach innen.
- Eis-Flamme baut sich aus der Mitte auf: zuerst die Zapfen unten (wachsen nach unten wie Eiszapfen), dann der Körper,
  dann die Glanzrauten blitzen kurz auf. Danach ruht sie, alle 3 s ein Glanzlicht.

## Belohnungen

**Truhe öffnen (ChestOpenView)** – wie eine echte, schwere Kiste.
1. Antippen: Truhe ruckelt dreimal, jedes Mal stärker (Rattern, Schloss klappert).
2. Sie hüpft (Ausholen nach unten, Absprung gestreckt); in der Luft springt der Deckel auf (dreht um das Scharnier,
   überschwingt nach hinten, federt zurück auf ~ –100°).
3. Landung mit Stauchen; im selben Moment Lichtstrahlen aus dem Inneren (wachsen von unten), Ton.
4. Belohnungen werden aus der Truhe geworfen (Wurfbahn), landen auf ihren Plätzen und federn.

**Truhe wartet** – macht neugierig, aber nicht hektisch.
- Steht 2,5 s still, dann kurzer Doppel-Wackler (wie etwas, das von innen klopft), ab und zu ein Glanzlicht über den Deckel.

**XP fliegen (FlyingItems / AcornPile)** – Münzen werden eingesammelt.
- Münzen werden nacheinander (0,07 s Versatz) aus der Mitte geschleudert, fliegen auf einem gebogenen Weg zum Ziel,
  drehen sich dabei (Münz-Kippen) und werden kleiner. Bei jeder Ankunft macht das Ziel einen kleinen Hüpfer.

**Zahl zählt hoch (CountUpText)** – Zählwerk: schnell starten, am Ende langsam einrasten; zum Schluss ein kleiner Hüpfer.

**Konfetti (ConfettiView)** – echte Papierschnipsel.
- Schuss aus einem Punkt (nach oben/seitlich), dann Schwerkraft und Luftwiderstand; jedes Stück flattert
  (dreht sich um die eigene Achse = Breite schwankt) und pendelt beim Sinken. Am Ende verblassen.

**Funkeln (TwinkleView / RisingSparkles)** – Sterne glitzern: aufblitzen (0,15 s), langsam verglühen (0,5 s), dabei 45° drehen.
Zufällige Abstände.

**Lichtstrahl aktiv (BoostCelebrationView)** – wie ein Zaubertrank.
- Gefäß wird hochgeworfen und gefangen (Wurf, Landung mit Stauchen), Flüssigkeit schwappt nach (Neigen, nachschwingend),
  Blasen steigen auf, der goldene Zeitring zeichnet sich im Uhrzeigersinn, dann stempelt „× 1,5“ auf.

**Booster-Leiste (BoostStrip)** – Uhr läuft echt rückwärts, Füllung nimmt pro Sekunde ab; alle 5 s ein Glanzlicht.
Beim Erscheinen fährt sie unter der Kopfleiste heraus und das Gefäß schwappt einmal.

**XP-Münze einsetzen (CoinPicker)** – Münze wird geworfen: dreht sich um die senkrechte Achse (Kippen), steigt, fällt,
landet mit Stauchen. Abwählen: kippt zurück und sinkt.

**Gold-Schimmer (GoldShimmerCard)** – erledigte Aufgabe: Karte wird kurz angehoben, Gold füllt von links, dann alle 3,5 s
ein schräges Glanzlicht.

## Lektion

**Combo-Blitz (ComboStrikeOverlay)** – wie echter Blitz.
1. Leitblitz (0,00–0,22 s): dünn und halb durchsichtig, wächst in Stufen ruckartig nach unten Richtung Balken, verzweigt sich.
2. Einschlag (0,22 s): voller heller Hauptblitz, ganzer Bildschirm blitzt 0,06 s weiß, kleiner Ruck; Funken spritzen am Balken.
3. Nachflackern: zweimal aus und an (leicht anderer Weg), dann verglüht der Blitz von oben nach unten, Zweige zuerst.
4. „COMBO ×N“ springt aus dem Einschlag hoch (gestreckt), kippt leicht, landet und federt.

**Perfekte Lektion (PerfectSwooshView)** – Band wird abgerollt.
1. Das schräge Band rollt sich von links nach rechts ab (wächst aus der linken Kante, leicht überschwingend).
2. Text stempelt Zeile für Zeile auf (groß → normal, mit kleinem Aufprall).
3. Piks-Sticker wird draufgeklatscht: kommt groß und gedreht, landet mit Stauchen und Nachwackeln.
4. Konfetti schießt aus dem Aufprallpunkt.
5. Am Ende rollt sich das Band nach rechts wieder ein.

**Anfeuern (CheerWordOverlay)** – Piks springt vom unteren Rand herein (Wurfbahn), landet mit Stauchen;
im Moment der Landung zucken die blauen Blitze; das Wort springt hinterher und federt.

**Reinschauen (PeekInView)** – Figur lugt vom Rand: erst der Kopf, kurzes Zögern, dann ganz rein; nickt;
die Sprechblase wächst aus dem Mund heraus. Zum Gehen holt sie kurz aus und huscht raus.

**Fortschritt (BVProgressBar / MissionBar)** – Füllung schießt nach vorn, überschwingt minimal, das Ende staucht
sich kurz; der Glanzstreifen läuft mit. Combo: Balken glüht einmal auf.

**Sprechen (SpeakButton)** – Balken folgen der Stimme: schneller Anstieg, langsames Abklingen; mittlere Balken höher
(Hüllkurve), jeder Balken mit leicht eigener Verzögerung.

**Antwort-Leiste (FeedbackBar)** – fährt schnell mit Feder hoch; das Symbol springt 0,08 s später in den Kreis,
falsch: kurzes Kopfschütteln (seitliches Zittern) des Symbols.

## Figuren

**Blinzeln (MascotView)** – echtes Blinzeln: zu in 0,07 s, 0,04 s geschlossen, auf in 0,12 s;
Abstand zufällig 2–6 s, manchmal doppelt.

**Stimmungen** – beim Wechsel holt die Figur kurz aus (staucht), springt minimal und landet in der neuen Stimmung.

**Atmen** – Einatmen 1,6 s (streckt sich leicht), Ausatmen 2,2 s; der Kopf folgt mit 0,15 s Verzögerung.

**Startbild (SplashView)** – Piks' Gesicht kommt von unten, holt aus, springt hoch, landet, blinzelt einmal;
dann wächst die Wortmarke Buchstabe für Buchstabe.

**Neue Stimmungen (v9)** – Stolz: Brust schwillt in 0,5 s an (Feder), Arme in die Hüfte, Sterne pulsieren. Verliebt: wiegt sich,
Herzen steigen 1,8 s lang auf und verblassen. Lachen: Körper schüttelt im 0,34-s-Takt, Arme wippen gegengleich. Staunen: ein Hüpfer,
Pupillen klein, Mund rund. Sauer: zittert, stampft alle 1,2 s. Zwinkern: ein kleiner Hüpfer, ein Arm tippt. Verlegen: wiegt langsam,
Blick zur Seite. Winken: rechter Arm schwingt im 0,46-s-Takt, Körper geht leicht mit.

**Drehteller (MascotTurntable)** – der Finger dreht die Figur 1:1 (0,8° je Punkt); nach dem Loslassen läuft sie mit der Wurf-
Geschwindigkeit aus (0,7 s, bremst weich) und rastet auf 15° ein. Bei Figurenwechsel eine ganze Drehung in 1,3 s. Schaut sie wieder
nach vorn, lebt sie weiter (atmen, blinzeln). Die 24 Ansichten stammen aus dem 3D-Modell, darum bleiben Form und Licht stimmig.

## Liga und Pfad

**Aufstieg (LeaguePromotionView)** – Abzeichen dreht sich wie eine Medaille (Kippen um die senkrechte Achse) mehrmals,
wird dabei langsamer, landet vorne, ein Glanz streicht drüber, der Funkelring dehnt sich aus und verglimmt.

**Aktuelle Liga** – schwebt: auf und ab mit Schatten, der beim Hochgehen kleiner wird.

**Knoten gefeiert (WorldPathView)** – Knoten wird gedrückt (sinkt auf seine Lippe), springt zurück, Farbe füllt sich,
ein Ring breitet sich aus, Sterne stieben; die Figur hüpft zum nächsten Knoten (Wurfbahn).

**Knöpfe (ChunkyButton)** – drückt sich in 0,06 s auf die Lippe, beim Loslassen federt er hoch.
