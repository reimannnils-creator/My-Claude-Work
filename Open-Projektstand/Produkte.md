# Die zwölf Apps

Die mittlere Spalte benennt den Zweck. Rechts stehen mögliche Extras für OpenPro. Die genaue Grenze zwischen kostenlos und bezahlt bleibt offen.

| App | Aufgabe | Bisherige Pro-Ideen |
|---|---|---|
| OpenPics | Fotos und Bilder bearbeiten | Retusche, Filter, Presets |
| OpenVids | Videos schneiden und animieren | Effekte und Übergangspakete |
| OpenSounds | Audio bearbeiten und mischen | Soundpacks und Effekte |
| OpenIcons | Icons und SVGs gestalten | Iconpacks und Animationsvorlagen |
| OpenDocs | Texte verfassen und formatieren | Dokumentvorlagen, Erweiterungen |
| OpenSheets | Tabellen und Formeln bearbeiten | Finanzvorlagen, Analysen |
| OpenSlides | Präsentationen gestalten | Designs und Übergänge |
| OpenForms | Formulare erstellen | Vorlagen und erweiterte Logik |
| OpenSites | Websites gestalten | Layouts und Komponenten |
| OpenBoards | Auf Whiteboards arbeiten | Board-Vorlagen |
| OpenNotes | Notizen sammeln und organisieren | Themes und Organisationsvorlagen |
| OpenGraphs | Daten visualisieren | Spezielle Diagrammtypen |

## Animationen

Keine eigene OpenAnims-Kachel. Für OpenPics sind GIFs und animierte Ebenen angedacht, für OpenVids Keyframes und Bewegungsgrafiken, für OpenIcons animierte SVGs und eventuell Lottie. In OpenSlides bieten sich Objektanimationen und Folienübergänge an.

## OpenView

Eigenständig aufrufbar und innerhalb jeder Suite-App mit gleichem Layout. Kernwünsche sind Dateivorschau und PDF-Unterschriften. Klären, ob eine sichtbare handschriftliche Unterschrift ausreicht oder auch zertifikatsbasierte digitale Signaturen nötig sind.

Weitere Ideen sind Vorschauen für Bilder, Video, Audio, SVG und Text, Markierungen, Kommentare, Drucken, Export und „Öffnen mit …“. Gemeinsame Komponente prüfen. Für PDFs kamen PDF.js und pdf-lib ins Gespräch. Signaturfunktionen separat bewerten. Stapelverarbeitung könnte ein Pro-Extra sein.

## OpenSkills

OpenSkills ist eine große Bibliothek wiederverwendbarer KI-Skills. Ein Skill bündelt Anweisungen, Beispiele, Vorlagen und bei Bedarf eigene Werkzeuge für eine bestimmte Aufgabe, etwa PDFs aufbereiten, Projekte dokumentieren oder Layouts prüfen. Das Format `SKILL.md` ist ein Ausgangspunkt. [Skills-Referenz](https://developers.openai.com/codex/skills)

Vorgesehen sind Suche und Filter nach App, Aufgabe und benötigten Werkzeugen, eine Vorschau auf Quelle, Version und Lizenz sowie Import in OpenHarness. Eigene Skills sollen sich lokal anlegen und exportieren lassen. Ein öffentlicher Katalog für Einreichungen ist eine Ausbaustufe. Vor der Aktivierung sollen benötigte Datei-, Tool- und Netzwerkzugriffe sichtbar sein.

## Dive (früher OpenDive)

Seit dem 27.12.2026 ist OpenDive in der Mac-App Dive aufgegangen (`open-suite/dive`). Auf dem Mac ist sie Teil von OpenHarness, Aussehen und Verhalten kommen von Dive. Der folgende Text ist die ursprüngliche Planung.

OpenDive ist ein interaktiver Computerassistent mit eigenem Layout. Nutzer geben per Sprache oder Text eine Aufgabe. OpenDive sieht den freigegebenen Bildschirm, kann Hinweise markieren und in einer sichtbaren Sitzung klicken, tippen und scrollen. Der Nutzer kann die Aufgabe live ändern, pausieren oder Maus und Tastatur übernehmen. Die funktionale Referenz ist ChatGPT Skydive. [Skydive-Funktionsübersicht](https://developers.openai.com/codex/features/skydive)

Als Einstieg sind ein kleines Bedienfeld mit Mikrofon, Bildschirmfreigabe, Status und Stopp sowie eine Anbindung an OpenHarness vorgesehen. Windows, Linux und macOS sind die ersten Zielplattformen für systemweite Bedienung. Web und iOS/iPadOS werden für eingeschränkte oder gekoppelte Nutzung geprüft.

## Später diskutierte Alternativen

Weitere Produktideen wie OpenFiles, OpenTasks, OpenDesigns und OpenModels bleiben außerhalb des Rasters. OpenCloud könnte Dateisynchronisation übernehmen. Für OpenForms ist zwischen lokalem Entwurf und dem Empfang öffentlicher Antworten zu unterscheiden, für OpenSites zwischen lokalem Export und Hosting.
