# Funktionsstand · Stand 20.12.2026

Die Recherche-Dateien in `docs/recherche/` führen für jede App P1-Funktionen auf. Diese Seite fasst je App zusammen, was gebaut ist und was fehlt. Sie ist eine Zusammenfassung, kein zeilenweiser Abgleich mit jeder P1-Tabelle. Geprüft heißt: durch `tests/suite-exports.cjs` oder einen eigenen Test, der in `STATUS.md` festgehalten ist.

**Für alle Apps gemeinsam**
- Glas-Layout mit schwebenden Inseln.
- Lokales Speichern in IndexedDB.
- Rückgängig und Wiederholen mit Verlaufsliste.
- Darstellungseinstellungen und Tastenkürzel-Übersicht.
- Beispielprojekt, Import und Export.

| App | Gebaut | Fehlt oder eingeschränkt |
|---|---|---|
| OpenDocs | Formatvorlagen, Inhaltsverzeichnis, Fußnoten, Seitenumbrüche, Kopf- und Fußzeile, Kommentare mit Antworten, Änderungsverfolgung (annehmen/ablehnen), Seite einrichten, Zoom, Lese- und Fokusmodus, Wortzählung, Barrierefreiheitsprüfung. Export DOCX/ODT/PDF/MD/HTML/TXT, Import DOCX | Gemeinsames Bearbeiten in Echtzeit; Word-Feldfunktionen |
| OpenSheets | Über 70 Funktionen (deutsch und englisch), darunter XVERWEIS, FILTER, SORTIEREN, EINDEUTIG, LET, dynamische Arrays mit Überlauf. Bedingte Formatierung, Datenüberprüfung, fixierte Bereiche, Ausfüllkästchen mit Reihen, Suchen und Ersetzen. XLSX/CSV/JSON | Pivot-Tabellen; Diagramme in der Mappe; Excel-Array-Metadaten im XLSX |
| OpenSlides | Layouts, Text, Formen, Bilder mit Zuschnitt, Tabellen, Gruppieren, Ausrichten, Auswahlbereich, Übergänge (auch Morph-ähnlich), Animationen, Referentenansicht. PPTX/PDF/PNG | Video in Folien; gemeinsames Bearbeiten |
| OpenForms | 15 Fragetypen, Verzweigung, Quiz mit Punkten, Seiten mit Fortschritt, Auswertung mit Diagrammen. CSV/XLSX/HTML-Formular | Versand an andere braucht einen Server (stattdessen Export als eigenständiges HTML) |
| OpenSites | Seiten, Abschnitte, 15 Webparts, Vorlagen, Designs, Gerätevorschau, Veröffentlichen als ZIP | Hosting |
| OpenBoards | Unendliche Fläche, alle üblichen Werkzeuge, Verbinder, Abstimmungen, Vorlagen, Einrasten. SVG/PNG/JSON | Live-Zusammenarbeit |
| OpenNotes | Abschnitte und Seiten, Markdown, Wiki-Links mit Rückverweisen, Vorlagen, Versionen, Bilder einfügen. MD/PDF/HTML/ZIP | Abgleich zwischen Geräten |
| OpenGraphs | 13 Diagrammtypen, darunter Kombi, Wasserfall, Histogramm, Tacho; Trendlinien mit R²; Empfehlungen; Sparklines. SVG/PNG/PDF | – |
| OpenIcons | Zeichenstift mit Bézierkurven, Direktauswahl, Buntstift, Formen, Text, Ebenen, Inspektor, Ausrichten, zusammengesetzte Pfade. SVG/PNG/PNG-Satz | Boolesches Vereinen und Schnittmenge |
| OpenPics | Ebenen, Auswahlen, Frei transformieren, Korrekturen mit Vorschau, Freistellen, Photoshop-Tastenkürzel. PNG/JPEG/WebP | RAW; inhaltsbasierte Werkzeuge |
| OpenSounds | Mehrspur, Clips mit Trimmen, Blende und Pegel, Marker, Löschen mit Lückenschluss, Mischpult, Aufnahme, Mixdown in 16, 24 oder 32 Bit. WAV/Einzelspuren | MP3; Effekt-Plug-ins |
| OpenVids | Magnetische Zeitleiste, Titel, Übergänge, Ken-Burns-Effekt, Inspektor. Echtzeit-Export über MediaRecorder | Bildgenauer Offline-Export (siehe `STATUS.md`); ProRes |
