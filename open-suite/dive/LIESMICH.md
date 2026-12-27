# Dive

Sprachsteuerung für den Mac, ein Teil von OpenHarness: ein Ring um den Mauszeiger, der zuhört und den Mac bedient.

Dive hieß bis Version 4.1 „Wirbel“. Alle Freigaben, der Schlüssel und die Einstellungen gelten weiter.

- **3× Esc**: öffnen und schließen
- **Touchpad berühren**, während er arbeitet: hält sofort an
- **Klick auf den Kreis**: macht weiter (oder „beliebiger Klick“, siehe Einstellungen)
- **„Stopp“** sagen geht auch und wirkt schon beim ersten Wort
- **Löschen-Taste (⌫)**, solange etwas auf den Bildschirm gemalt ist: wischt alles auf einmal weg. In der App darunter wird dabei nichts gelöscht. Danach ist die Taste wieder ganz normal
- Kreis ziehen: verschieben
- Einstellungen und heutige Claude-Kosten: Symbol in der Menüleiste

## Ring und Zeiger

- Dreht sich ruhig, wenn er zuhört, und schneller, wenn er arbeitet. Je lauter du sprichst, desto weiter wird er.
- Bei jedem Klick läuft ein weißes Licht durch alle vier Arme (0,52 s).
- Führt Dive die Maus, siehst du statt des normalen Zeigers den weißen aus dem Ring. Berührst du das Touchpad, ist deiner sofort wieder da.
- Angehalten ist der Ring grau.
- Hinter dem Zeiger liegt ein weicher weißer Schein.
- Der Zeiger gleitet immer sichtbar zum Ziel, je nach Weg in 0,1 bis 0,3 Sekunden, und danach ruhig an seinen Platz zurück. Er springt nie (seit 5.3). Nur in Spielen gelten eigene, direkte Bewegungen.
- Unter dem Zeiger steht nichts mehr (seit 5.3). Nur Antworten, Rückfragen und Störungen erscheinen kurz als kleine Karte oben rechts und verschwinden von selbst. Was Dive verstanden und getan hat, steht unter „Letzte Befehle“ im Menüleisten-Symbol.

## Teil von OpenHarness (seit 6.0)

- OpenDive ist in Dive aufgegangen. In OpenHarness öffnet und schließt der Knopf „Dive“ den Ring und zeigt, ob Dive zuhört, denkt oder arbeitet. Dive läuft auch ohne OpenHarness.
- Braucht eine Aufgabe den Browser von OpenHarness, den Projektordner oder einen Befehl, gibt Dive sie dorthin ab. Sie läuft als Chat mit deinem Modell und deinen Freigaben. Freigaben gibst nur du: Dive klickt dort nie auf „Erlauben“.
- Beide reden über eine Leitung auf dem Mac miteinander (`~/Library/Application Support/OpenHarness/dive.sock`, nur für deinen Benutzer lesbar). Der API-Schlüssel geht nie darüber.

## Mitverfolgen (seit 6.0)

- „Verfolge das Fenster“, später „Was war vor zwei Minuten zu sehen?“. Auf Wunsch hört Dive auch den Ton der App mit. Beides geht auch über das Menüleisten-Symbol.
- Bilder und Mitschrift der letzten fünf Minuten liegen nur im Arbeitsspeicher und sind weg, sobald der Ring zugeht. An Claude geht davon nur, was eine Frage braucht.
- „Antworten vorlesen“ in den Einstellungen: Dive spricht Antworten mit einer Stimme von macOS. Reinreden unterbricht sofort.

## Open Suite (seit 6.0)

Dive kennt in allen zwölf Apps von Anfang an, unter welchem Reiter die eindeutigen Knöpfe stecken, und klickt sie ohne Internet. Die Liste entsteht aus den Apps selbst: `node Training/reiter.cjs`, dann `python3 Training/wege.py`.

## Wer macht was

1. **Zwei Ohren** (beide auf dem Mac): Apples Diktat schreibt mit, während du sprichst. Parakeet Ultra (600 MB, läuft auf dem Neural Engine) hört laufend mit, etwa zehnmal in der Sekunde, und in jeder Sprechpause den ganzen Satz noch einmal. Namen wie Minecraft oder Blockbench kommen von dem Ohr, das sie erkannt hat. Bei 36 schweren Testsätzen sind so 30 Wort für Wort richtig, mit dem Diktat allein waren es 11. Summen und Lüfter bleiben draußen.
2. **Kleines Modell** (EmbeddingGemma 2, auf dem Mac, 310 MB): versteht in etwa 15 ms, was gemeint ist, und macht es ohne Claude: Apps öffnen und beenden, Webseiten, Suchen, „klick auf Weiter“, „schreib hallo“, Tasten, Lautstärke, einfache Bilder. Sagst du genau den Namen eines Menüpunkts oder Knopfs („kursiv“), drückt er ihn sofort.
3. **Claude** (Internet, dein API-Schlüssel): alles andere. Haiku 5.5 macht das Einfache, Sonnet 5.6 auf Stufe „low“ das Schwere (siehe unten). Fängt schon mitten im Satz an zu denken, plant mehrere Schritte auf einmal, tippt und malt, während er noch schreibt. Bildschirmfotos und der erkannte Text gehen dabei an die Claude-API.

## Echtzeit (seit 5.1)

- **Beim ersten Laut** sieht Dive auf den Bildschirm, noch bevor das erste Wort erkannt ist.
- **Beim Sprechen**: „Spiel das Video und mach es groß“ – sobald „und mach“ kommt, läuft der erste Teil los. Seit 5.3 gilt das für ganze Listen („erstelle …, leg …, mach …“): Jeder Punkt läuft los, sobald der nächste beginnt. Nur diktierter Text, Nachrichten, Sätze mit „wenn“ oder „nicht“ und alles, was sich nicht zurücknehmen lässt, warten auf den ganzen Satz.
- **Auch ein einzelner Auftrag** beginnt seit 5.4 mitten im Satz: „Erstelle in Blockbench …“ öffnet Blockbench sofort, und sobald klar ist, was du willst, geht es los. Der Rest des Satzes kommt dann dazu. Geklickt wird erst, wenn du kurz innehältst. Tippen, Tasten, Löschen, Senden, Kaufen und Bestätigen warten immer auf den ganzen Satz.
- **Beim Arbeiten** hört er weiter zu. „Lauter“ geht nebenher. Ein weiterer Auftrag stellt sich hinten an, „nein, …“ oder „lieber …“ ersetzt den laufenden sofort. Eine Frage beantwortet er und arbeitet weiter. Gerede überhört er.
- Mehrere Anfragen an Claude laufen gleichzeitig, bis zu drei für denselben Satz. Wer zuerst etwas Passendes hat, macht weiter, die anderen hören auf. Verworfene zählen bei den heutigen Kosten mit, meistens sind es zwei bis fünf Anfragen pro Satz.

## Schweres und Nachprüfen (seit 5.4)

- **Sonnet 5.6** übernimmt bei 3D-Figuren in Blockbench, Programmieren, Recherche, sehr langen Aufträgen, und wenn etwas zweimal nicht geklappt hat. Haiku darf eine Aufgabe auch selbst abgeben. Unter „Letzte Befehle“ steht dann „Schwere Aufgabe: Sonnet 5.6 übernimmt“. Hast du in den Einstellungen ein anderes Modell ausgesucht, bleibt es dabei.
- **Nachprüfen**: Nach Aufgaben mit mehreren Schritten sieht sich Sonnet nebenher das Ergebnis auf einem Bildschirmfoto an (etwa ein halber Cent). Fehlt etwas, macht Dive es von selbst fertig, höchstens zweimal. Sagst du schon das Nächste oder fasst den Mac an, lässt es das bleiben.

## Gedächtnis (seit 5.2)

- Dive merkt sich für jede App, wo das Fenster und die Knöpfe sind und welche Klicks für welchen Satz richtig waren. Beim nächsten Mal bewegt es den Zeiger sofort dorthin, ohne Bildschirmfoto und ohne Claude. Für dich sieht es gleich aus: echter Zeiger, echte Klicks.
- **Andere Fenstergrößen** (seit 5.4): Dive merkt sich, an welchem Rand ein Knopf klebt, und rechnet die Stelle um. Vor dem Klick sieht es nach, ob er wirklich dort ist.
- **Bildschirmfoto als Ersatz** (seit 5.4): Verrät eine App ihre Knöpfe nicht oder noch nicht, liest Dive die Beschriftung vom Bild ab und klickt dort.
- Verhörte Sätze merkt sich Dive nicht mehr.
- Steht ein Knopf nicht mehr dort, sucht Dive ihn neu. Geht ein gemerkter Weg zweimal schief, vergisst es ihn. „Nein, falsch“ direkt danach zählt auch.
- **Von Anfang an dabei**: Pages (Tabelle, Gedicht, Schrift, Formen, Farben), Pixelmator Pro (Formen, Farben, Textfeld) und Blockbench (neues Modell, Würfel). Alles andere lernt Dive beim ersten Mal, dann mit Claude.
- „Öffne Pages“ legt gleich ein leeres Dokument an, ebenso bei Numbers, Keynote und Pixelmator Pro. „Wechsle zu Pages“ holt nur das offene nach vorn.
- Während sich der Zeiger noch bewegt, bereitet Dive den nächsten Schritt schon vor.
- Blockbench-Modelle entstehen Würfel für Würfel in der Oberfläche, jeder sobald Claude ihn geschrieben hat. Seit 5.4 zählt Dive nach jedem Würfel nach, ob er wirklich im Modell steht, und kennt die Maße einer Minecraft-Figur. Ein leeres offenes Modell wird benutzt, sonst gibt es einen neuen Reiter. Dive schreibt keine fertigen Modelldateien.
- Gespeichert werden nur Knopfnamen, Stellen und Klickfolgen, nie dein Text, unter `~/Library/Application Support/Wirbel/gedaechtnis`. In Browsern, Claude, Passwörter und App Store merkt sich Dive nichts.

## Wenn etwas nicht klappt (seit 5.3)

- Jeder Fehler steht unter „Letzte Befehle“ („Ging nicht: …“).
- Scheitert dasselbe zweimal, sucht Dive einen anderen Weg. Beim vierten Mal hört es auf und sagt, woran es liegt, statt endlos weiterzuprobieren.

## Drücken und halten

- „Halte W gedrückt“, „halte die Leertaste drei Sekunden gedrückt“, „halte die rechte Maustaste gedrückt“, „halte den Knopf Aufnahme gedrückt“
- Ohne Zeitangabe bleibt die Taste unten, bis du „lass los“ oder „stopp“ sagst, höchstens zehn Minuten. Touchpad berühren oder die App wechseln lässt auch los.

## Apps schließen

- „Schließ alle Apps, die du geöffnet hast“: schließt nur, was Dive selbst gestartet hat. Deine eigenen Apps bleiben offen.
- „Beende Pages“ geht auch einzeln. Fragt die App nach dem Sichern, bleibt sie offen und Dive sagt es.
- Browser, Claude und der Finder werden nie geschlossen.

## Minecraft

Ist das Spiel vorne, gelten eigene Befehle, sofort und ohne Internet:

- „Lauf los“, „renn“, „geh fünf Blöcke zurück“, „spring dreimal“, „schleich“, „bleib stehen“
- „Dreh dich nach links“, „dreh dich um“, „schau nach unten“, „dreh dich 45 Grad nach rechts“
- „Bau das ab“, „setz den Block“, „schlag zu“, „iss was“, „Inventar“, „Slot drei“
- Größeres wie „fäll den Baum“ oder „bau eine Brücke“ macht Claude mit Hinsehen.

3× Esc öffnet in Minecraft auch das Pausenmenü. Sag dann „zurück ins Spiel“. Die Drehungen passen zur normalen Mausempfindlichkeit (100 %).

## Auf den Bildschirm malen

- Sofort und ohne Internet: „mal ein großes rotes Herz“, „mal drei Sterne“, Haus, Baum, Tannenbaum, Schneemann, Geschenk, Sonne, Mond, Wolke, Blitz, Blume, Smiley, Regenbogen, Pfeil, Kreis, Quadrat, Dreieck …
- „Schreib Hallo Oma auf den Bildschirm“, „umkreise den Knopf Teilen“, „wisch das weg“
- Alles andere („mal einen Drachen“) zeichnet Claude Strich für Strich.

## Warten

Dive wartet nicht mehr auf „fertig geladen“, sondern macht weiter, sobald etwas Brauchbares zu sehen ist. Hat ein Klick nichts bewirkt, merkt er das nach etwa 0,3 s und nimmt einen anderen Weg. Lange wartet er nur, wenn du es sagst („warte, bis …“).

„Neu in …“-Fenster klickt er selbst weg. Er fragt nur noch beim Kaufen, beim endgültigen Löschen und bei Sicherheitseinstellungen. Passwörter, Verträge und macOS-Freigaben bleiben bei dir.

Was er gehört und getan hat, steht in der Menüleiste unter **Letzte Befehle** (nur im Arbeitsspeicher, weg nach dem Beenden).

Dateien, die Dive anlegt (Texte, Webseiten, 3D-Modelle), liegen im Ordner „Dive“ in deinem Benutzerordner. Vorhandenes wird nie überschrieben. Was noch „Wirbel“ angelegt hat, liegt weiter im Ordner „Wirbel“.

## Selbst ändern

- Neue einfache Befehle: Beispielsätze in `Training/beispiele.js` ergänzen, dann `node Training/trainieren.js --schreiben`. Für Minecraft: `Training/spiel.js` und `node Training/trainieren.js --spiel --schreiben`
- `./build.sh` baut `build/Dive.app`, danach nach „Programme“ kopieren. Unterschrieben wird mit einem eigenen Zertifikat (nur auf diesem Mac), darum gelten die Freigaben nach einem Neubau weiter.
- `./build.sh pruefen` baut eine Fassung zum Messen: `--play "Satz eins|Satz zwei"` führt Sätze aus und schreibt jede Zeit mit. Startet nur, wenn eine Minute niemand am Mac war, und bricht bei der ersten Berührung ab.
- Tests: `build/Dive.app/Contents/MacOS/Dive --selftest logic` (oder `hearing`, `mini`, `files ordner`, `whole aufnahme.aiff`)
- Klickwege, die von Anfang an dabei sind: `Training/wege.py` ändern, ausführen, neu bauen
- Tempo messen: `node Training/echtzeit.js`, dann `--selftest echtzeit aufnahme.aiff` (oder `dazwischen`: Dive arbeitet gerade)
- Aussehen: Ring und Zeiger in `Sources/Swirl.swift`, das App-Icon ist `Symbol.png`. Neues Icon: `AppIcon.icns` löschen und neu bauen
- Modelle und Laufzeit liegen in `~/Library/Application Support/Wirbel`. Dieser Ordner und die interne Kennung `com.nilsreimann.wirbel` behalten den alten Namen, sonst müsstest du alles neu freigeben
