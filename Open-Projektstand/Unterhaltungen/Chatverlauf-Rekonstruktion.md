# Open Suite und OpenHarness – Projektgespräch

Chronologische Rekonstruktion aus dem verfügbaren Gespräch. Wörtliche Nachrichten stehen als Zitate. Die übrigen Passagen fassen Anfragen, Antworten und Entscheidungen zusammen. Ein vollständiger Originalexport dieses Chats und weitere Chatverläufe waren hier nicht verfügbar.

## 1. Namen und Umfang

Zu Beginn ging es kurz um Video und Audio Understanding. Danach wurde die Namensfindung für die App Suite im Rahmen von REA (Reverse Engineer Anything) fortgesetzt. Gewünscht waren Namen, die so kurz und vertraut klingen wie Google Docs oder Google Pics, mit „Open“ für offen und frei.

> perfekt, **Everything you know. Finally open.** ist gut. ABER: nach open so wenig buchstaben wie möglich, z.b. openpics anstatt openpictures, und opendocs astatt opendocments

Für Sheets, Slides, Forms und Sounds wurden unter anderem OpenGrid, OpenPres, OpenDeck, OpenForm und OpenMix besprochen. Gewählt wurden Sheets, Slides, Forms und Sounds. Dazu kamen Sites, Boards, Notes und OpenGraphs. Das Raster sollte genau zwölf Plätze haben. OpenIcons kam als zwölftes Produkt hinzu.

> wir könnten 12 machen, und icons hinzufügem, und animationen quasi in vids und icons und pics integrieren. view könnten wir dann in jede app, aber mit auch eigener anwendung, pdf-signierung und gleichem layout überall einbinden.

Die Suite besteht aus OpenPics, OpenVids, OpenSounds, OpenIcons, OpenDocs, OpenSheets, OpenSlides, OpenForms, OpenSites, OpenBoards, OpenNotes und OpenGraphs. OpenView ist zusätzlich als eigenständige App und gemeinsame Ansicht vorgesehen.

> und als größtes openharness, eher einzeln, aber "vom gleichem entwickler", ein harness für byok und local ai mit allen funktionalitäten von codex und claude zusammen, aber lokal

## 2. Finanzierung und Planung

Besprochen wurde ein Modell ohne Werbung. Ein optionaler Cloud Dienst könnte Speicher anbieten. API Nutzung könnte in OpenHarness als Guthaben angeboten werden. OpenPro könnte einmalig gekauft werden und Vorlagen, Erweiterungen und MCP enthalten. Die bezahlten Angebote sollen dezent in der Suite sichtbar und optional sein.

**Everything you know. Finally open.**

*Free by default. Local by design. Cloud by choice.*

| Produkt | Bezahlmodell |
| --- | --- |
| Open Suite | Kostenlos |
| OpenView | Kostenlos |
| OpenHarness | Kostenlos |
| OpenPro | Einmalkauf |
| OpenCloud | Optionales Abonnement |
| OpenCredits | Verbrauchsabhängig |

> ist sehr, seehr gut. ich möchte nur die token-kosten abdecken und vieleicht 5€ im monAT DAzuverdienen.

Als nächste Themen wurden ein Cloud Backend ohne eigene Serververwaltung sowie genaue Funktionen, Layouts und Plattformoptionen für Windows, iOS, iPadOS, macOS und Web genannt. Logos und Icons sollten zuerst besprochen werden. Die Planung und Aufgabenliste sollten in ein gemeinsames ZIP.

## 3. Video und Google Referenzen

Als Quelle diente der YouTube Short `rwVzzQV_c4M` über die Google App Icons. Der Nutzer stellte die MP4 zur Verfügung und bat um vollständige visuelle und akustische Analyse, Transkript und Framebilder. Der Ordner `sideinfos` enthält die Datei, extrahierte Bilder, englisches Transkript und deutsche Analyse. Der Fokus lag auf der Konstruktion der App Icons. Das Google G gehörte nicht zur gewünschten Analyse.

## 4. OpenHarness Logo und Eule

Erste Ideen wurden als zwei 2×2 Raster besprochen. Die Form sollte simpel bleiben, ohne sternförmiges AI Symbol. Der Nutzer lieferte eine schwarze Silhouette mit einer V-förmigen Aussparung und einem kleinen separaten Dreieck als Vorlage.

> nicht 3 farben, sondern schwarze basis mit minibisschen heller als quasi angeleuchtet, aber quasi nicht sichtbr, und dann quasi minimini ganz viele silbertöne als punkte/pixels, quasi als spray, und das gleiche ein bisschen mit limette.

Das Logo bekam eine schwarze Basis und Partikel. Silber verteilt sich von oben links und bleibt am Rand kräftig. Das hellere Limettengrün verteilt sich von unten rechts. Silber dominiert. Aus derselben Grundform entstand das Eulenmaskottchen mit zwei abgerundeten quadratischen Augen und kleineren schwarzen quadratischen Pupillen, ebenfalls mit dezenten Silberpixeln.

> sehr, sehr gut. nun eine animation vo logo zum maskottchen, und dann wird das maskottchen noch etwas höher. smoove.

> nicht größer, sondern nur höher (ind er mitte erweitert)

Die Eule wächst nur in der schwarzen Mitte und erreicht ungefähr Höhe zu Breite 5:3. Gewünscht waren ein zügiger Übergang mit Beschleunigung und Abbremsen, offene Augen am Ende und ein Dreieck, das während der Animation kleiner wird.

> nun das dreieck unten liener werden und so verschwinden, nicht verblassen

Die Annäherung wurde in Variante 11 umgesetzt und anschließend angenommen. Die Animation, Standbilder und der Quellcode liegen in `Marke`.

## 5. Suite Icons

Die ersten Raster aus dem Bildgenerator sollten auf Weiß stehen und die Google App Icons als visuelle Referenz nutzen. Liquid Glass wurde anfangs erwogen. Anschließend wurden der Gummi Eindruck und letztlich die Bildgenerator Ergebnisse abgelehnt. Selbst einzeln erzeugte Entwürfe wichen bei Ebenen, Details und Proportionen deutlich ab.

> alles superschlimm. dann machen wir es ohen bildgenerator, sondern mit svg code.

Die sieben SVGs für Google Sites, Slides, Sheets, Docs, Meet, Drive und Vids wurden von den angegebenen gstatic-Adressen heruntergeladen. Die Quellen stehen in `Icons/Google-Referenzen/README.md`. In der ersten SVG Fassung wurden die fünf passenden Vorlagen für Docs, Sheets, Slides, Sites und Vids direkt verwendet. Meet und Drive dienten als Referenz für Formen und Verläufe. Die übrigen Motive wurden als einzelne SVGs gezeichnet.

> buards eher wie whiteboards, notes schöner, slides orange, überall die ecken ein bisschen schärfer/weniger abgerundet

Der nächste Entwurf reduzierte die Rundungen und zeigte Boards als Whiteboard und Notes als Notizblock. Auf Wunsch entstanden danach fünf komplette SVG Sets mit je zwölf Icons. Boards kehrte zu drei Spalten zurück. Slides bekam links einen Rahmen über rund 70 Prozent des inneren Layouts, rechts Kreis und Linien. Für Sounds entstanden verschiedene Audiomotive.

> farbverlauf. gut. nue: boards, sounds, slides (bei slides pass 1+1=3 nicht), nutes sehen nciht passend aus, mache notes wieder notitzzetten/heftnotitz und nciht notitzblock, und graphs ist noch nicht ganz passend. und icons könnte etwas besser/anders als nur 4 formen.

Die Farbverlauf Reihe wurde zur Basis. Boards wurde zu drei freien Spalten mit Haftkarten, Sounds zum Audioclip mit Wellenform, Notes zu Haftzetteln und Graphs zum Liniendiagramm mit Achsen und Messpunkten. Bei Slides wurde eine Fassung mit sichtbarer dritter Farbe in der Überlappung erstellt.

> mache das alte von slides, sonst sehr gut.

OpenSlides wurde auf die frühere orange Fassung mit Rahmen, Kreis und Linien zurückgesetzt. OpenIcons wurde weiter bearbeitet. Es gab drei Auswahlmotive mit überlappenden Formen, einer Symbolsammlung und einer Vektorkurve. Im Raster war zunächst die Variante mit blauem Quadrat, rosa Kreis und violetter Überlappung.

> Mache statt Farbmischung bei icons das rote im Vordergrund, aber dieses glow dann. Gebe mir dann auch das komplette (chatverlauf, Unterhaltungen, harness-logo, und neue icons und co) als zip. Schnell.

Der Icon Stand nach dieser Nachricht ist `Icons/SVG-Farbverlauf-05`. OpenIcons zeigt das blaue Quadrat und davor einen roten Kreis mit einem weichen rosa Lichtverlauf.

> Ne. Stärkere, positionierter glow. Und verbessere Sites?icon.

Die SVG Fassung nach dieser Nachricht liegt in `Icons/SVG-Farbverlauf-06`. Bei OpenIcons sitzt der hellere Glow oben links auf dem roten Kreis. OpenSites zeigt ein Browserfenster mit Adressleiste, Navigation und einer Seitenvorschau.

> ne. nicht 3d-kugel-glow, immer novh ein kreis, aber das 1+1=3 anwenden. außerdem ist sites zu voll, und bei icons muss ein A auf der kugel sein, und das viereck quasi ausgewählt, also mit den punkten/pfaden.und gebe mir 10 versionen von jeweils pics, vids, sheets, docs, mit nich anderen farben, aber ein bisschen anders, dass es weniger exakt wie google ist.

Farbverlauf 07 zeigt OpenIcons mit flachen Formen, einem weißen A und einem Auswahlpfad am Quadrat. Die violette Fläche liegt in der Überlappung von Blau und Rot. OpenSites wurde reduziert. Die 40 Varianten für Pics, Vids, Sheets und Docs haben eigene nummerierte Vergleichsraster.

> pics 09, sheets 09 mit dem alten hinterem layer, docs 04, vids alt.

Diese Auswahl bildet Farbverlauf 08. Pics zeigt die Bergsilhouette, Sheets das kompakte Kreuz vor der früheren dunkelgrünen Rücklage, Docs zwei Blätter und Vids die bisherige Fassung.

> Bei icons nicht dierekt überlappe; vollständig mischen, sondern dort positionierter, geformter glow

In Farbverlauf 09 folgt der violette Glow der abgerundeten Kante des Quadrats und läuft weich auf dem roten Kreis aus.

> Ne, nciht nur die Linie, im kompletten Bereich de rüberschnittstelle.

In Farbverlauf 10 liegt der Glow in der gesamten gemeinsamen Fläche von Quadrat und Kreis. Der Rand geht weich ins Rot über.

> Weicher auslaufend (doppelt so weich)

In Farbverlauf 11 ist die Weichzeichnung des OpenIcons Glow verdoppelt. Der Verlauf geht am Rand der Schnittfläche sanft in das Rot über.

> Dann noch 10x so weich…

In Farbverlauf 12 ist die Weichzeichnung verzehnfacht. Der Glow zieht sich als breiterer Übergang über die Schnittfläche.

## Cloud und KI-APIs

Cloudflare R2 in der EU ist als Dateispeicher gewählt. Besprochen und angenommen wurden die OpenCloud-Pakete von 1 GB bis 500 GB aus `Finanzierung.md` sowie der Kurs von 1 € für 10 OpenCredits.

Zu den direkten KI-APIs von OpenAI, Anthropic, Google und Scaleway kam auf Wunsch ElevenLabs für OpenSounds und OpenHarness hinzu.

> gut. merke dir das (trage das in das zip ein)

Die fünf Anbieter sind in `Harness.md` dokumentiert.
