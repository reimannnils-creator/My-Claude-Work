# STATUS · Open Suite und OpenHarness

Wird nach jeder geprüften Etappe aktualisiert. Für alle Angaben gilt: geprüft heißt, in dieser Sitzung mit dem genannten Test tatsächlich ausgeführt.

Letzte Aktualisierung: 20.12.2026, Etappen 3–6

## Etappe 1 · Recherche (abgeschlossen)

**Agenten und Umfang**
- Zwei Sonnet-Agenten (A, B), dazu drei Rückfragerunden an dieselben Agenten. Weitere Subagenten gab es nicht.
- Ergebnisse: `docs/RECHERCHE-MATRIX.md` mit Abschnitten 1–6, `docs/recherche/*.md` mit rund 80.000 Wörtern.

**Selbst gegengeprüft**
- Apple-HIG-Dimmschicht 35 % in den JSON-Daten der HIG.
- Modellkatalog: 50 von 50 Einträgen gegen die Hugging-Face-API (`tools/verify-catalog.mjs` → `harness/catalog/models.json`).
- Laufzeit-Bezugswege: `docs/recherche/laufzeiten.md`.

**Offen geblieben**
- Absolute Apple-Maße (Radien, Control-Höhen) veröffentlicht Apple nicht. Die Tokens in `shared/core.css` sind begründete eigene Festlegungen.

## Etappe 2 · Zwölf Suite-Web-Apps (geprüft)

Die Apps liegen unter `apps/<id>/` und laufen ohne Build. Sie teilen sich `shared/core.js`, `core.css`, `md.js` und `pdf.js`.

Gemeinsam sind:
- Glas-Layout mit schwebenden Inseln
- lokales Speichern in IndexedDB mit Wiederöffnen
- Rückgängig/Wiederholen bis 200 Schritte (einstellbar 20–1000) mit Verlaufsliste
- Darstellung hell, dunkel oder automatisch, Glasstufen und Tastenkürzel-Übersicht (Strg+/)

**Test:** `node tests/suite-exports.cjs` öffnet jedes Beispiel, speichert, lädt neu und löst jeden Export aus. Ergebnis vom 19.12.2026 in Chromium 1243 (headless):

| App | Beispiel geöffnet | Wiedergeöffnet | Exporte erfolgreich | Gegenprobe |
|---|---|---|---|---|
| OpenPics | ja | ja | 4/4 (PNG, JPEG, WebP, Projekt) | – |
| OpenVids | ja | ja | 2/2 und Video separat | Echtzeit-Export MP4/WebM: siehe unten |
| OpenSounds | ja | ja | 3/3 (WAV-Mixdown, Spuren-ZIP, Projekt) | – |
| OpenIcons | ja | ja | 4/4 (SVG mit Optionen, PNG, PNG-Satz, Projekt) | – |
| OpenDocs | ja | ja | 6/6 (DOCX, PDF, ODT, MD, HTML, TXT) | DOCX und ODT in LibreOffice 24.2 geöffnet, Text vollständig |
| OpenSheets | ja | ja | 3/3 (XLSX, CSV, JSON) | XLSX in LibreOffice geöffnet, Werte korrekt. FILTER und XVERWEIS zeigen dort #NAME?, weil LibreOffice 24.2 diese Funktionen nicht kennt |
| OpenSlides | ja | ja | 4/4 (PPTX, PDF, PNG, JSON) | PPTX in LibreOffice geöffnet, 4 Folien, Text vollständig |
| OpenForms | ja | ja | 4/4 (CSV, XLSX, HTML-Formular, JSON) | XLSX in LibreOffice geöffnet |
| OpenSites | ja | ja | 3/3 (ZIP, HTML, JSON) | – |
| OpenBoards | ja | ja | 3/3 (SVG, PNG, JSON) | – |
| OpenNotes | ja | ja | 5/5 | – |
| OpenGraphs | ja | ja | 5/5 (SVG, PNG, PDF, CSV, JSON) | – |

**Zusätzliche Funktionstests**
- `opensheets`: 7 Formeltests: SEQUENZ, LET, SVERWEIS, WENNFEHLER, TEXTVERKETTEN, ZÄHLENWENN, RMZ. Ergebnisse korrekt.
- `opendocs`: Änderungsverfolgung zeichnet Eingabe und Löschung auf, „Alle annehmen“ wirkt.
- `openslides`: Präsentation mit Übergängen und Animationen, Referentenansicht mit Notizen und Zeitmesser.
- `openforms`: zweiseitiges Ausfüllen mit Rangfolge und Likert-Skala, Antwort gespeichert, Auswertung aktualisiert.

**Bekannte Grenzen**
- **Dateinamen mit Umlauten:** Headless Chromium meldet bei Blob-Downloads mit Umlauten im Namen „download“ als Dateinamen. Der Inhalt ist korrekt. Im Desktop-Build wird das noch geprüft.
- **XLSX:** Dynamische Arrays werden ohne Excel-Array-Metadaten geschrieben, die Anzeige in Excel 365 ist daher noch nicht geprüft. LibreOffice 24.2 unterstützt XVERWEIS und FILTER nicht.
- **OpenVids:** Der Export läuft in Echtzeit über MediaRecorder. MP4 entsteht nur, wenn der Browser es aufnehmen kann, sonst WebM. ProRes gibt es nicht.
- **OpenSounds:** Export nur als WAV, MP3 nicht. Aufnahme braucht Mikrofonfreigabe, im Artefakt-Viewer ist sie gesperrt.
- **OpenIcons:** Pfad-Boolesche Operationen sind als zusammengesetzter Pfad mit Evenodd umgesetzt, Vereinen und Schnittmenge noch nicht.

## Etappe 3 · OpenHarness Web und Desktop (geprüft)

Code: `harness/` (Start- und Build-Befehle in `harness/README.md`).

**Automatische Tests:** `npm test`, 14/14 bestanden.
- Systemprompt v1.0.0: versioniert; alle Platzhalter werden ersetzt; Werkzeuge mit Freigabestufe, Projektgrenzen und AGENTS.md sind enthalten.
- Platzierung des Systemprompts je Adapter, geprüft mit einem nachgebildeten Netz:
  - Anthropic über das offizielle SDK 1.23 als `system`-Parameter, mit adaptivem Denken, `fallbacks: "default"` samt Beta-Header und `eager_input_streaming`. Denkblöcke gehen unverändert zurück.
  - OpenAI, Scaleway und lokal als erste `system`-Nachricht.
  - Gemini als `systemInstruction`, inklusive Denk-Signaturen.
  - Außerdem geprüft: Bilder, Werkzeugaufrufe und -ergebnisse, Ablehnung (`refusal`) und die Herkunftsregel in Modelllisten.
- Agentenschleife gegen einen skriptgesteuerten Endpunkt:
  - Lesen ohne Rückfrage; Ändern erst nach Freigabe, mit Diff. Ablehnen ändert nichts.
  - Prüfpunkt und Zurücksetzen stellen die Datei wieder her.
  - Shell läuft „für diesen Chat“ ohne Schlüssel in der Umgebung.
  - „Nur planen“ sperrt Änderungen.
  - Stopp beendet Stream und Lauf. Die Sitzung bleibt fortsetzbar, Wiederholen funktioniert, Pfade außerhalb des Projekts werden abgewiesen.

**BYOK echt gegen die Anbieter (19.12.2026):** Jede Anfrage mit ungültigem Schlüssel kommt mit der echten Ablehnung des Anbieters zurück. Gültige Schlüssel lagen nicht vor, ein erfolgreicher Modellaufruf je Anbieter ist daher noch offen.

| Anbieter | Antwort auf ungültigen Schlüssel |
|---|---|
| OpenAI | HTTP 401 |
| Anthropic | 401 |
| Google | 400 „API key not valid“ |
| Scaleway | 403 |
| ElevenLabs | 401 |

- Desktop: `safeStorage`. `keys.json` enthält den Schlüssel nicht im Klartext, die Oberfläche zeigt nur „…1234“. Unter Linux ohne Schlüsselbund steht „verschleiert“ ausdrücklich dabei.
- Web-Server: Schlüssel nur im Arbeitsspeicher, an ein HttpOnly-Cookie gebunden.

**Oberflächentest in Chromium (Web-Server) und Electron unter Xvfb**
- Leerer Chat: Begrüßung, quadratische Eingabeleiste mittig über `shared/brand/openharness-background.svg`.
- Nach dem Senden gleitet dieselbe Leiste nach unten; Fokus, Entwurf und Anhang bleiben erhalten.
- Antworten streamen, Stopp per Esc oder Knopf, Wiederholen.
- Markdown mit Tabellen, Listen und Zitaten. Codeblöcke erscheinen als Kopierbox mit Sprachlabel, highlight.js-Hervorhebung und Kopierknopf; die Zwischenablage wurde geprüft. Nachrichten sind kopierbar.
- Die Schriftwahl bleibt nach dem Neuladen erhalten. Verlauf öffnet sich wieder.
- Werkzeugkarten mit Diff; Freigabekarte mit Vorschau.
- Unten rechts „OpenCredits kommt bald“.

**Echter Agentenlauf mit lokalem Modell:** Ministral 3 3B über llama-server mit Werkzeugaufrufen.
- `read_file` lief, dann `edit_file` mit Freigabe und Diff. Die Datei war danach geändert.
- Ein Lauf war falsch: Das kleine Modell behauptete einmal, die Datei fehle.

## Etappe 4 · Lokale Modelle (geprüft)

Katalog `harness/catalog/models.json`: 50 Modelle, alle Quellen am 19.12.2026 gegen Hugging Face geprüft.

**Laufzeiten mit festgehaltener SHA-256:**
- llama.cpp b13525 für Linux x64 (CPU und Vulkan), Windows x64 (CPU und Vulkan) und macOS arm64.
- whisper.cpp über `@kutalia/whisper-node-addon` 1.1.0.
- Piper über `sherpa-onnx-node` 1.13.8. Version 2.x hat die espeak-Ausgabe entfernt.

**Echte Downloads und Inferenz.** Jeder Download wurde per SHA-256 geprüft.

| Klasse | Modell | Ergebnis |
|---|---|---|
| Kompakt | Falcon-H1 0.5B | Antwort „Frankfurt“ (falsch, Qualitätsgrenze des Modells), 61 Token/s |
| Kompakt | Llama 3.2 1B | „Paris.“, 33 Token/s |
| Text und Bild | Ministral 3 3B | Bildtest „Rot“ (richtig), 9 Token/s |
| Coding | StarCoder2 15B | korrekte `is_prime`-Funktion, 2,7 Token/s |
| Bild-Eingabe | SmolVLM 256M | erkennt die rote Fläche |
| Audio · Sprachausgabe | Piper Thorsten (de) | 3,4 s Sprache in 1,3 s |
| Audio · Spracherkennung | Whisper base | Piper-Satz erkannt; „OpenHarness“ wurde zu „oben Hannes“ |

- **Fortsetzen:** Download nach 2,5 s angehalten. Der Teilstand blieb erhalten, der Rest wurde nachgeladen, die Prüfsumme stimmte.
- **Speicherprüfung:** Ein Download startet nur, wenn genug Platz frei ist (mit 5 % Puffer).
- **Nicht getestet:**
  - Bildgenerierung: Für stable-diffusion.cpp gibt es keine fertigen Pakete, und der Quellbau wurde hier vom Auto-Modus blockiert.
  - Server-Klasse (über 19 GB): mehr Arbeitsspeicher nötig, als diese Testmaschine hat (15 GB).
  - Parakeet, Canary und MusicGen sind im Katalog als „nicht integriert“ markiert.

## Etappe 5 · OpenDive und Browserwerkzeuge (geprüft)

**Praxistest 1:** Electron, Seite `tests/pages/shop.html`, Modellschritte skriptgesteuert.
- `browser_open` lieferte den Barrierefreiheitsbaum mit Referenzen.
- Der Knopf trägt nur ein Emoji, gefunden wurde er über `aria-label` „Preisliste anzeigen“ (e4).
- `browser_click` führte zu `preise.html`.
- `browser_script` wurde vor der Ausführung mit Code und Zweck angezeigt, freigegeben und isoliert ausgeführt, ohne Cookies.
- `browser_export` schrieb `preise.csv` mit korrekt maskierten Werten (Komma, Anführungszeichen) sowie Quelle und Zeitpunkt.
- Es entstand kein Bildschirmfoto. Alle vier Schritte erschienen als Werkzeugkarten mit Freigabe.

**Praxistest 2:** Seite `tests/pages/farben.html`. Grün, Blau und Rot erscheinen nacheinander an Positionen, die die Reihenfolge nicht verraten.
- Spracherkennung (whisper.cpp lokal): Die deutsche Frage „Welche Farbe ist als zweites erschienen?“ wurde wörtlich erkannt.
- Änderungserkennung: grün bei t = 4,0 s, blau bei 7,0 s, rot bei 10,0 s, dazu 4 Schlüsselbilder.
- Antwort von Ministral 3 3B lokal: „Blau“ (richtig).
- Unterbrechung: Die Piper-Sprachausgabe brach 35 ms nach eingesprochenem „Stopp, das reicht. Danke.“ ab, der Satz wurde transkribiert.
- Stopp: 0 laufende Spuren, Bildfolge gelöscht, Leiste ausgeblendet.
- Die Systemton-Freigabe kommt als eigener Dialog. Unter Linux zeigt sie ehrlich „Systemton nicht verfügbar“.

**Grenzen dieses Tests**
- Xvfb hat kein Audiogerät. Die gesprochene Frage wurde deshalb als Sprachaufnahme in denselben Erkennungsweg wie das Mikrofon eingespeist.
- Ohne Fenstermanager listet X11 keine Einzelfenster. Geteilt wurde der Bildschirm mit dem Browserfenster im Vordergrund.
- Die Antwort brauchte auf 4 CPU-Kernen 302 s. Mit GPU oder einem Cloud-Modell geht es deutlich schneller.
- Das kleine Modell hielt sich nicht an die Vorgabe, ohne Markdown zu antworten.

## Etappe 6 · Lieferung

**Artefakte:** zwölf Apps und OpenHarness Web, jeweils mit eigener URL und Direkteinstieg. Sie sind privat für die Eigentümerin oder den Eigentümer, Freigabe über claude.ai.

| App | URL |
|---|---|
| OpenPics | https://claude.ai/artifact/TWypjDShacZt8aMnTmqWh7 |
| OpenVids | https://claude.ai/artifact/99sD2RcZH3uZUNXdtXkp8d |
| OpenSounds | https://claude.ai/artifact/HkvAFbnQboByLnR76KFMoc |
| OpenIcons | https://claude.ai/artifact/JhBGQG8mzDBYTWuSXcGsmi |
| OpenDocs | https://claude.ai/artifact/3HJXMNQzDBqsXLub8uPB6D |
| OpenSheets | https://claude.ai/artifact/Tosv8CaMHTftZ8o7mh5rW4 |
| OpenSlides | https://claude.ai/artifact/9dEiRGZN3gka3xZ9vfnJJR |
| OpenForms | https://claude.ai/artifact/7gL772ZcQDyd3zzgundGPS |
| OpenSites | https://claude.ai/artifact/94DrQ553v4867kuCJC9Nfq |
| OpenBoards | https://claude.ai/artifact/DSYmhdS5KxmkoK9KkvYxRo |
| OpenNotes | https://claude.ai/artifact/5CstWbEMU2VSyRnTZeEKTS |
| OpenGraphs | https://claude.ai/artifact/Y1x1MdLhKut5UEMMx1J35X |
| OpenHarness Web | https://claude.ai/artifact/QQ6gbHzgVnHvRckxHWPDDr |

- OpenHarness als Artefakt nutzt das eingebaute Claude (`sample`, mit Bildern) ohne Werkzeuge.
- Volles BYOK, Werkzeuge und lokale Modelle gibt es im Desktop und mit `npm run web`.
- Downloads laufen in den Artefakten über die Funktion `downloads`.

**Desktop-Builds vom 20.12.2026** (electron-builder 26, Electron 45, nicht signiert):

| Datei | Größe | SHA-256 |
|---|---|---|
| OpenHarness-1.0.0-linux-x86_64.AppImage | 176 MB | aefbc160…a08be8 |
| OpenHarness-1.0.0-linux-x64.tar.gz | 169 MB | 6f37dd1b…7a6545 |
| OpenHarness-1.0.0-windows-x64.zip | 231 MB | 10c3697c…a9cdfa |
| OpenHarness-1.0.0-macos-arm64.zip | 166 MB | 2d755f44…9a1e34 |
| OpenHarness-1.0.0-macos-x64.zip | 171 MB | 98900541…3834e3 |

- **Linux-Paket echt getestet:** gestartet, dann Piper-Sprachausgabe, Whisper-Erkennung und Llama 3.2 1B über llama.cpp aus dem fertigen Paket.
- **Windows und macOS:** auf Linux gebaut. Geprüft ist nur, dass die nativen Teile (whisper.cpp, sherpa-onnx) für win32-x64 und darwin-arm64/x64 im Paket liegen. Ein Start auf diesen Systemen steht aus.
- **macOS Intel:** Für x64 bietet llama.cpp b13525 kein fertiges Paket. Lokale Textmodelle gehen dort nicht; BYOK, Whisper und Piper schon.

**Projektstand:** Die SVG-Grafiken liegen jetzt in `Open-Projektstand/Marke/`:
- `OpenHarness-Hintergrund.svg`
- `OpenHarness-Logo.svg`
- `OpenHarness-Logo-klein.svg`
- `OpenHarness-App-Icon.png`

Das ZIP wird daraus neu gepackt.

**Offen:**
- OpenVids-Echtzeitexport: Im Test unter Volllast entstand ein MP4 (VP9, 1920×1080), aber mit nur 65 Bildern für 2,8 s statt der Projektlänge. Der Export hängt an der Bildrate des Browsers. Ein bildgenauer Offline-Export über WebCodecs ist der nächste Schritt.
- Bildgenerierung lokal: Für den Quellbau von stable-diffusion.cpp fehlt die Freigabe.

## Runde 3 · Überarbeitung nach Rückmeldung (20.12.2026)

**Was sich geändert hat**
- **Recherche (neu):** Echte Apple-Produktbilder (www.apple.com/creator-studio und App-Seiten) und das OpenCode-Video wurden geladen und angesehen, nicht nur beschrieben. Berichte: `docs/recherche/apple-creator-studio-runde3.md` (inkl. Abschnitt „B2 Visuelle Vermessung“), `agenten-runde3.md` (inkl. Abschnitt „F“), `umbauplan-runde3.md`.
- **Suite-Oberfläche „Open Studio“** (`shared/studio.css`, alle zwölf Apps): dunkel als Standard, Titelleiste durchsichtig mit zweizeiligem Titel, Gruppen als schwebende Glas-Kapseln, Werkzeugleiste als Kapsel, Seitenpaneele als Glas-Inseln mit Listenzeilen statt Knopfrastern, kompakte Steuerelemente (13/11 pt), Pop-ups im macOS-Stil. Alle 12 Export-Tests laufen weiter durch.
- **OpenHarness:**
  - Neuer Hintergrund (SVG neu gebaut nach der Beschreibung: neun parallele Bänder im gedrehten Rechteck, weiche Lichtbögen oben Mitte und unten, feine auslaufende Linien, Vignette).
  - Logo ohne Kontur.
  - Eingabe eckig mit Rahmen-Shader aus „Chat inbox 1“ (Silber, Limette nur als Schimmer), Glas-Senden-Knopf, Tipp-Platzhalter, Pixelstaub beim Löschen.
  - Startanimation (Partikel setzen das Logo zusammen), Dropdown-Leiste je Nachricht, Toast, Pixelkugel als Wartezustand, Statuszeile, Befehlspalette (Strg+P).
  - Diff-Farben aus dem OpenCode-Video gemessen (#1f2d36 / #36202a).

**Offen**
- **Hintergrundgrafik:** Das Original liegt weiterhin nicht vor, die SVG ist ein Nachbau nach Beschreibung und nicht exakt.
- **Apple-Maße:** Radien und Abstände sind aus verkleinerten Marketingbildern geschätzt (±30 % bei Radien), nicht am laufenden macOS gemessen.
- **Funktionen:** Pages, Numbers, Freeform, Compressor und MainStage konnten nicht vermessen werden (keine Produktbilder). Dort gilt die Keynote-Ordnung als Näherung.
- **Noch im alten Zustand:** Das Pixelraster-Ladeelement „Loading State 3“ ist bisher nur als Wartekugel im Chat umgesetzt, nicht in den Modell-Downloads. OpenDive und die Chat-Tests wurden mit dem neuen Aufbau nicht neu durchlaufen, nur das Linux-Paket wurde gestartet.

**Desktop-Builds (neu, 20.12.2026):**

| Datei | Größe | SHA-256 |
|---|---|---|
| OpenHarness-1.0.0-linux-x64.tar.gz | 169 MB | 0c90e696…d26c7f |
| OpenHarness-1.0.0-linux-x86_64.AppImage | 176 MB | 73e8e408…4d8d8f |
| OpenHarness-1.0.0-macos-arm64.zip | 166 MB | 83c7dd71…c4d241 |
| OpenHarness-1.0.0-macos-x64.zip | 171 MB | 35e87e20…c5934e |
| OpenHarness-1.0.0-windows-x64.zip | 231 MB | a8efffdb…9ff733 |

## Runde 3c · Eingabeleiste exakt nach Vorlage (20.12.2026)
- Die Eingabe in OpenHarness ist jetzt das mitgelieferte Element „Chat inbox 1“ mit unverändertem CSS und JS (`harness/web/acb.css`, `composer.js`). Geändert sind nur die Farben (Violett → Silber, Limette als Schimmer im Rahmen-Shader) und die deutschen Platzhalter. Bühne und Hintergrundbild des Elements wurden entfernt. Dateichips, Plus-Knopf, Glas-Senden-Knopf, Pixelstaub und Rahmen-Shader stammen 1:1 aus der Vorlage.
- Das Hintergrundbild aus dem Element (Glühen mit Punktraster, bereits SVG) liegt zusätzlich im Startzustand unter dem Chat.
- **Weiterhin offen:** Das Original-Hintergrundbild von OpenHarness (die diagonalen Bänder) ist nie als Datei oder Bild bei mir angekommen. Die SVG bleibt ein Nachbau nach Beschreibung.

Builds (20.12.2026, neu):

| Datei | Größe | SHA-256 |
|---|---|---|
| OpenHarness-1.0.0-linux-x64.tar.gz | 169 MB | ef87515d… |
| OpenHarness-1.0.0-linux-x86_64.AppImage | 176 MB | 46f0bc1f… |
| OpenHarness-1.0.0-macos-arm64.zip | 166 MB | 56abc34f… |
| OpenHarness-1.0.0-macos-x64.zip | 171 MB | db14668e… |
| OpenHarness-1.0.0-windows-x64.zip | 231 MB | 0b0deb91… |

## Runde 3d · Elemente in allen Apps, Hintergrund 1:1 (20.12.2026)
- **Hintergrund OpenHarness:** `shared/brand/openharness-background.svg` ist jetzt das Hintergrundbild aus dem Element „Chat inbox 1“, Byte für Byte aus der Datei entnommen (nur URL-Kodierung aufgelöst), mit Position und Größe wie im Element (`cover`, unten mittig). Der frühere Bänder-Entwurf liegt als `openharness-background-baender.svg` daneben.
- **Alle zwölf Apps** nutzen jetzt die mitgelieferten Elemente:
  - **Toast 1:** eckige Karte, Pixel-Haken, Pixelleiste, pausiert beim Darüberfahren.
  - **Loading State 3:** Pixelkugel mit Prozentanzeige beim Start. Beim Export erscheint sie nach dem Erstellen der Datei kurz mit dem Dateinamen.
  - **Dropdown Menu 3:** Datei, Importieren und Darstellung klappen als beschriftete Leiste auf.
  - **Startseite:** nutzt dasselbe Hintergrundbild.
- Alle Export-Tests laufen durch, bis auf den echten Videoexport in OpenVids, der im Test wie bisher ausgenommen ist.

## Runde 3e · Korrektur nach Rückmeldung (20.12.2026)
Auf Rückmeldung („ohne Ladeanimation oder unpassende Elemente, nicht so ein komischer Screen, nicht so KI-Look“) zurückgenommen:
- **Suite (alle zwölf Apps):** keine Ladeanimation mehr beim Start und beim Export, keine Dropdown-Leiste in der Kopfzeile (wieder einfache Symbolgruppe), Toast wieder schlicht, Startseite ohne Hintergrundbild. Die Oberfläche bleibt die dunkle „Open Studio“-Optik.
- **OpenHarness:** Wartezustand ist wieder eine Textzeile mit Blockcursor statt der Pixelkugel.
- Die Abschnitte „Runde 3d“ oben beschreiben damit nur noch den OpenHarness-Hintergrund und die Chat-Eingabe als gültig; Toast, Ladeanimation und Dropdown in der Suite gelten als zurückgenommen.

## Runde 4 · Menüband, Chat-/Code-Modus, Artefakte, Gedächtnis (20.12.2026)
**Suite (alle zwölf Apps):** Tab-Leiste mit abhängiger Leiste darunter (Menüband) wie bei Word, Excel und PowerPoint im Web. Gemeinsame Engine in `shared/core.js` (Gruppen, große Schaltflächen, Auswahlfelder, Menüs, Formelleiste als Zusatzleiste, Befehlssuche mit Alt+Q, Datei-Menü mit Untermenüs). Details: `docs/RIBBON.md`.
- Prüfung: jeder Befehl jeder App wird im Headless-Chromium angeklickt, Dialoge geschlossen, Fehler gezählt. Ergebnis: OpenDocs 132, OpenSheets 224, OpenNotes 82, OpenForms 81, OpenSites 78, OpenBoards 116, OpenSounds 101, OpenVids 81, OpenPics 102, OpenIcons 129, OpenGraphs 60 Befehle ohne Fehler; OpenSlides 149 Befehle, 8 Zeitüberschreitungen nur wegen der offenen Präsentationsansicht im Test. Das belegt „klickbar ohne Fehler“, nicht jede Wirkung.
- Wirkung geprüft bei OpenSounds (6 Effekte → 6 neue Klänge) und OpenIcons (Pathfinder Vereinen: 4 Objekte → 1 Pfad).

**OpenHarness – Arbeitsmodi (Systemprompt 1.2.0):**
- **Chat:** Text, Websuche (`web_search`, `web_fetch` mit Schutz vor Zugriffen auf lokale/private Adressen), Python in einer virtuellen Umgebung (höchstens 50 Zeilen à 100 Zeichen, 10 s, 768 MB, Dateizugriff nur im Arbeitsordner, kein Netz), Uploads und Bilder ansehen, Artefakte, Gedächtnis.
- **Code:** alles aus Chat plus Datei-, Git-, Shell-, Browser-, MCP- und Skill-Werkzeuge, dazu neu `todo_write` (Aufgabenliste mit Anzeige im Chat), `shell_start/shell_output/shell_stop` (Hintergrundprozesse, höchstens 4), eigene Befehlsvorlagen aus `.openharness/commands/*.md` (`$ARGUMENTS`), `/init` (AGENTS.md anlegen lassen) und `/compact` (Verlauf durch Zusammenfassung ersetzen). Umschalter Chat | Code in der Kopfzeile; der Modus gilt je Chat.
- **Artefakte:** 22 feste Typen mit streng geprüften Inhaltsschemata (html, svg, markdown, code, csv, json, text, flow, calendar, contact, doc, sheet, slides, form, site, board, note, graph, pic, vid, sound, icon). Fehlermeldungen gehen auf Deutsch ans Modell zurück. Seitenleiste mit Vorschau im abgeschotteten Rahmen (eigene CSP, kein Netz), Quelle, Fassungen und Export (docx, xlsx, pptx, wav, png, svg, ics, vcf, zip u. a., alles lokal im Browser geschrieben).
- **Gedächtnis:** Textnotizen auf dem Gerät, im Prompt als Index; Verwaltung in den Einstellungen (suchen, anlegen, bearbeiten, löschen, alles löschen, ein/aus); Zugangsdaten werden abgelehnt. Nach dem Speichern erscheint eine Karte mit „Rückgängig“.
- **Artefakt-Ansicht (claude.ai):** das eingebaute Modell hat keine Werkzeugaufrufe. Artefakte und Gedächtnis laufen dort über Textblöcke (` ```artifact `, ` ```memory `), die mit denselben Prüfungen ausgewertet werden. Kein Code-Modus, kein Python, keine Websuche.
- **Darstellung:** Seitenleiste eckig und fest, Logo mit Rauschen und Logo→Eule-Animation, Standardschrift JetBrains Mono (Junicode u. a. wählbar), zufällige Begrüßung, grüner Ring nur um die Eingabekarte.

**Tests (diese Runde):**
- `node --test tests/engine.test.mjs tests/adapters.test.mjs tests/chat.test.mjs`: 27 von 27 bestanden (u. a. Werkzeugsätze je Modus, alle 22 Typen gültig/ungültig, Python-Grenzen, Gedächtnis, Aufgabenliste, Hintergrundprozess, /compact, Befehlsvorlagen).
- `tests/ui/artifacts-all.cjs`: alle 22 Typen im Browser gerendert und exportiert, keine JS-Fehler im Vorschaurahmen.
- `tests/ui/chat-ui.cjs`: Karte, Seitenleiste, Export, Tabelle, Gedächtnis-Karte und -Verwaltung, Python, Moduswechsel (mit Testmodell).
- Die Exportdateien docx/xlsx/pptx/wav wurden mit python-docx, openpyxl, python-pptx und `wave` wieder eingelesen (Formeln, Formate, Bilder, Tabellen, Fixierung stimmen). In Word/Excel/PowerPoint selbst wurde nichts geöffnet.

**Offen / nicht belegt:** Websuche nur mit Testdaten geprüft (nicht live); Desktop-Pakete nach diesen Änderungen nicht neu gebaut, Windows/macOS nie gestartet; `tests/suite-exports.cjs` nicht neu gelaufen; Hooks, Unteragenten-Werkzeug (`task`) und Planmodus mit eigener Freigabe-Ansicht sind nicht gebaut (Planmodus = Freigabemodus „Nur planen“); Junicode ist die ältere TypoPRO-Fassung (neuere nicht herunterladbar).

## Runde 5 · Toast 1, Hell/Dunkel, Akzent, Größe, Suite-Logo (20.12.2026)
- **Toast 1** nach Vorlage in OpenHarness (`web/toast1.js`): Karte, Pixel-Haken, Meta-Zeile, Pixel-Fortschrittsleiste auf Canvas (Raster 250×12 aus der Vorlage), pausiert beim Darüberfahren und bei Fokus, Schließen-Taste, Ein-/Ausblend-Animation; hell und dunkel über Variablen. Die Suite nutzt weiter ihren schlichten Toast.
- **Einstellungen › Darstellung:** Erscheinungsbild (Dunkel/Hell/System), Akzentfarbe (9 Farben und freie Farbwahl; Standard Limette), Größe der Oberfläche von 50 % bis 250 % für Text und Steuerelemente zusammen (Regler, −/+, Voreinstellungen Winzig bis Riesig).
- **Größe technisch:** CSS-`zoom` auf der Wurzel; Einheiten `vw`/`vh` und die Schmal-Ansicht rechnen den Zoom mit (Klasse `narrow`). Bei sehr großen Werten wird die Oberfläche eng (bei 200 % passen nur ca. 680 CSS-Pixel Breite und 430 Höhe in das Fenster, die Startgrafik wird oben angeschnitten).
- **Heller Modus** komplett nachgezogen (Hintergrundgrafik invertiert, Eingabekarte, Karten, Codeblöcke, Diffs, Menüs, Seitenleiste, Artefakt-Panel). Geprüft per Screenshot im Chat, leer und in den Einstellungen; nicht jede Ansicht (z. B. Befehlspalette, OpenDive, Lokale Modelle) einzeln.
- **Suite:** Logo in der Kopfzeile von 24 auf 38 px, mehr Abstand zu Dateiname und Status (`shared/studio.css`).

## Runde 6 · Logos je Modus, Begrüßung, Windows-Installer (20.12.2026)
- Chat-Modus: Sechser-Logo (`openharness-logo-chat.png`, Weiß entfernt); Code-Modus: bisheriges Logo mit Eule-Animation. Begrüßungen je Modus ohne Namen („Was ist zu tun?“, „Lass uns loslegen.“ …).
- **Windows-Installer** `OpenHarness-Setup-1.0.0-x64.exe` (NSIS, deutsch, pro Benutzer nach `%LOCALAPPDATA%\Programs\OpenHarness`, Verknüpfungen, Deinstallation, Nutzerdaten bleiben). Quelle `harness/installer/setup.nsi`, gebaut mit `makensis` unter Linux (electron-builder braucht dort Wine). Nicht signiert, auf Windows nicht gestartet.

## Runde 7 · Alle Apps als Dateien, Version 1.1.0 (25.12.2026)
**Ausgaben**
| Ausgabe | Ort | Inhalt |
|---|---|---|
| index.html | `release/html/<App>/index.html` | 13 Apps, je eine Datei, ohne Server und ohne Internet (OpenHarness braucht Internet für das Modell) |
| Windows | `release/windows/OpenSuite-Setup-1.1.0.exe` | ein Installer für alle 12 Suite-Apps (Go + WebView2) |
| macOS | `release/macos/*.dmg` | 12 Suite-Apps, Apple Silicon und Intel (Swift + WKWebView), ab 14.5 |
| iPhone/iPad | `release/ios/*.ipa` | 13 Apps mit OpenHarness, ab iOS 17.5, unsigniert |
| OpenHarness Desktop | `harness/dist/` (nicht im Repo, zu groß) | Windows-Installer und Mac-App 1.1.0 |

Bauen: `node tools/build-html.mjs`, `node tools/build-windows.mjs --setup`, `native/apple/build-mac.sh`, `native/apple/build-ios.sh`; Downloadseite: `python3 tools/download-page.py`.

**Neu:** Bedienung auf dem Handy und mit Touch (Leisten, Zoomgesten), OpenHarness als eine Datei und als iOS-App (Schlüssel im Schlüsselbund), Teilaufträge und Projekt-Hooks im Code-Modus.

**In dieser Runde gefunden und behoben**
- OpenVids: Export ohne Tonspur ergab eine leere oder 0,2 s lange Datei; nach einem Export blieb der Ton in der App stumm.
- OpenBoards: Zeichenfläche lag rund 200 px zu tief, der obere Teil des Boards war abgeschnitten. Pfeilspitzen auf Apple-Geräten schwarz statt farbig.
- OpenSounds und OpenVids: Zeitleiste blieb nach dem Wechsel auf „Hell“ dunkel oder unlesbar.
- Menüband: lange Beschriftungen überlappten (alle Apps), jetzt mit Test abgesichert.
- Windows: Apps starteten mit leerer Seite (Fehler in go-webview2, umgangen).
- iPhone/Mac: Emoji statt Symbolen, Tastenhinweise mit Strg statt ⌘, verdeckte Begrüßung in OpenHarness, abgeschnittene Fragetitel in OpenForms, Bildfilter ohne WebKit-Unterstützung (eigene Umsetzung).
- OpenHarness: Verlauf lief bei größeren Textblöcken nicht mehr mit; Startlogo ragte in kleinen Fenstern in die Kopfleiste; Eingabe im Chat zu schmal; Antwortmenü stand mitten in der Zeile; Statuszeile kaum lesbar; Tastenhinweise auf dem Mac mit ⌘; Codefarben im hellen Modus.

**Geprüft auf echten Rechnern (GitHub Actions, Berichte und Bilder in `release/pruefung/`)**
- Suite: Installer unter Windows, DMG unter macOS, jeweils 12 von 12 Apps gestartet und bedient.
- OpenHarness Desktop: Installation, verschlüsselte Schlüssel (DPAPI, Schlüsselbund), Neustart, Streaming, Dateien schreiben und ändern, Befehle, Python, Artefakt, Gedächtnis, Websuche live, Verlauf, Schlüssel löschen, Deinstallation (Windows).
- iPhone und iPad: nur im Simulator.

**Geprüft im Browser:** Menüband-Befehle aller Apps (`tests/ribbon.cjs`), alle Exporte (`tests/suite-exports.cjs`), Echtzeit-Videoexport mit und ohne Ton (`tests/video-export.cjs`), Handyansicht (`tests/mobile.cjs`), Filter (`tests/filter.cjs`), Beschriftungen (`tests/overlap.cjs`), OpenHarness (`harness/tests/`).

**Grenzen**
- Nichts ist mit einem Entwicklerzertifikat signiert: Windows zeigt SmartScreen, macOS verlangt „Dennoch öffnen“, die IPAs müssen mit eigener Apple-ID signiert werden.
- OpenHarness als index.html und iOS-App: nur Chat-Modus, kein Python, keine lokalen Modelle, kein OpenDive. index.html ohne Websuche; Schlüssel bleiben dort nur bis zum Schließen des Tabs.
- Echte Modellanbieter wurden nie angesprochen, nur ein Testanbieter. Mikrofon und Videoexport in den Apple-Apps sind nicht geprüft.

## Runde 8 · Datensicherheit und Rückgängig (26.12.2026)
Auslöser war ein seltener Fehler auf dem Test-Mac beim Wiederöffnen eines Bildes. Dahinter lagen drei ältere Fehler im gemeinsamen Kern, die alle Apps betrafen:
- **Datenverlust beim Öffnen:** Wer speicherte oder exportierte, während ein Dokument noch lud, schrieb den Inhalt des vorigen Dokuments in das neue. Schnell gewechselte Dokumente verloren die letzten Änderungen. Jetzt laufen Öffnen, Speichern, Export und Rückgängig nacheinander; offene Änderungen werden vor dem Wechsel gesichert.
- **Beschädigte Dokumente** öffneten eine halbe App. Jetzt kommt eine Meldung, die gespeicherte Datei bleibt unverändert.
- **Rückgängig:** In elf von zwölf Apps blieb der erste Schritt wirkungslos und die erste Änderung war nicht zurückzunehmen; OpenSites stürzte dabei ab. Jetzt führt jeder Schritt exakt zurück und vor, ein Befehl ist genau ein Schritt.
- **Tastenkürzel** wirkten nach dem zweiten geöffneten Dokument doppelt, nach dem dritten dreifach (Notes, Slides).

Neue Tests: `tests/open-race.cjs`, `tests/undo.cjs`, `tests/typing.cjs`, `tests/double-keys.cjs` (jeweils alle betroffenen Apps).
- **OpenHarness auf iPhone und iPad** fror beim Start ein, wenn der Schlüsselbund langsam antwortete (Abfrage auf dem Hauptthread, viermal nacheinander). Jetzt läuft sie im Hintergrund, die Oberfläche steht sofort und zieht den Stand nach. Test: `harness/tests/ui/local-ui.cjs`.

**Endstand 1.1.0, geprüft am 26.12.2026 (GitHub Actions, Lauf 51876227062):** Windows 12 von 12, macOS 12 von 12 (je zwei Starts), iPhone 13 von 13 (je zwei Starts) und iPad 13 von 13 im Simulator, OpenHarness Desktop unter Windows und macOS. Pakete: `release/`, gemeinsame Downloadseite aus `tools/download-page.py`.

## Runde 9 · Dive und OpenDive sind eins (27.12.2026)
- **Ein Programm:** OpenDive heißt und benimmt sich jetzt wie Dive. Auf dem Mac startet und zeigt OpenHarness die native App (`open-suite/dive`, Swift, macOS 26). Unter Windows und Linux bleibt die bisherige Funktion (zusehen, zuhören, antworten) unter Dives Namen, dort bewegt Dive noch keine Maus.
- **Von OpenDive übernommen:** Fenster mitverfolgen und zurückblicken, Ton der App mithören, Antworten vorlesen.
- **Leitung:** Dive gibt Aufgaben an OpenHarness ab (Browser, Projektordner, Befehle). Freigaben gibt nur der Nutzer. Test: `harness/tests/dive-link.test.mjs`.
- **Suite:** Dive kennt die eindeutigen Knöpfe aller zwölf Apps (`dive/Training/reiter.cjs`, `wege.py`).
- **Bau und Selbsttests** auf einem Mac bei GitHub: `.github/workflows/dive.yml`.
