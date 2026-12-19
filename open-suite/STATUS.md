# STATUS · Open Suite und OpenHarness

Wird nach jeder geprüften Etappe aktualisiert. Für alle Angaben gilt: geprüft heißt, in dieser Sitzung mit dem genannten Test tatsächlich ausgeführt.

Letzte Aktualisierung: 19.12.2026, Etappe 2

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

## Etappe 3 · OpenHarness Web und Desktop
In Arbeit.

## Etappe 4 · Lokale Modelle
Katalog geprüft (50/50). Downloads und Inferenz: in Arbeit.

## Etappe 5 · OpenDive und Browserwerkzeuge
Offen.

## Etappe 6 · Lieferung
Offen.
