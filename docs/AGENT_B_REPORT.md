# Agent B: Bericht (Grafik und Oberfläche)

Stand: 69 Swift-Dateien, 12535 Zeilen in `Sources/Art`, `Sources/UI`, `Sources/Features`. Keine Datei über 600 Zeilen (größte: `SVGParser.swift`, 514).

## Prüfungen (ehrlich)
- Es gab keinen Compiler und kein Gerät. Nichts wurde gebaut, nichts lief auf einem iPhone oder iPad.
- `python3 -I tools/swiftcheck.py BetterVok/Sources`: 0 Fehler (nur Syntax, Klammern, grobe Muster).
- Pfad-Parser als Python-Port gegen alle 107 SVGs geprüft: 841 Pfade, 0 Fehler (Rechenprüfung, nicht gerendert).
- Skript: alle `ArtIcon`/`SVGView`-Namen existieren in `Resources/Art`.
- Skript: alle benutzten `store.*`-Mitglieder stehen in `Core/AppStoreAPI.swift` oder `Domain/AppStore.swift`; nur `gamePool` und `focusCards` gibt es nur auf der konkreten Klasse. `services.*.*`, `engines.*`, `session.*` ebenfalls gegen die Quellen abgeglichen (Argumentnamen der Store-Funktionen stichprobenartig).
- Doppelte Typnamen: keine auf oberster Ebene (Treffer nur bei verschachtelten Namen wie `Phase`, `Mode`).
- Alle `struct ... : View` sind `@MainActor` (124 Stück per Skript), weil Hilfsmethoden `@MainActor`-Store und -Dienste aufrufen.

## Fehlt noch außerhalb meiner Ordner
> Stand-Hinweis des Koordinators (27.11.2026): Beide Punkte sind inzwischen erledigt. `AppServices` und `VoiceChatService` gibt es, `VoiceChatting` hat `lastError`.

- `AppServices` existiert noch nicht in den Quellen (Agent A, siehe `docs/CONTRACT_V2.md`). Ohne sie baut `BetterVokApp.swift` nicht. Details und weitere Wünsche: `docs/CONTRACT_CHANGES.md`.
- `VoiceChatService` fehlt noch (nur das Protokoll `VoiceChatting` liegt vor).

## Dateien
| Datei | Zeilen | Inhalt |
|---|---:|---|
| `Art/ChestView.swift` | 158 | Truhe (4 Seltenheiten), Deckel, Glühen, Funkeln, Wackeln |
| `Art/EffectViews.swift` | 216 | Eichel, Funkeln, Blitz, Konfetti, Burst, Zählanimation |
| `Art/FlameView.swift` | 96 | Flamme (3 Schichten, Funken) |
| `Art/MascotView.swift` | 282 | Piks, Flitz, Bär, Fuchs: Stimmungen, Blinzeln, Sprechen |
| `Art/Motion.swift` | 70 | Kurven, Keyframes, Zufall mit Startwert |
| `Art/SVGDocumentParser.swift` | 263 | XML einlesen, Dokument bauen, Bibliothek mit Cache |
| `Art/SVGParser.swift` | 514 | SVG-Modell, Zahlen, Farben, Transform, Pfade (inkl. Bögen) |
| `Art/SVGRenderer.swift` | 256 | Canvas-Renderer: Verläufe, Clip, Teile-Animation |
| `Art/SVGView.swift` | 105 | SVGView, ArtIcon (il/ic/tier/avatar) |
| `UI/AppChrome.swift` | 340 | Kopfleiste, Tab-Leiste, Offline-Banner, Kurswahl, Stat-Sheet |
| `UI/BetterVokApp.swift` | 19 | @main, AppServices, Umgebungsobjekte |
| `UI/Buttons.swift` | 282 | Chunky-Buttons, Chips, Segment, Schalter |
| `UI/Components.swift` | 350 | Fließ-Layout, Balken, Sprechblase, Felder, Sheet-Kopf, Hinweise |
| `UI/LevelWave.swift` | 33 | Pegelwelle |
| `UI/MainTabView.swift` | 113 | NavigationStack, Tabs, Routen, Sheets, Vollbilder |
| `UI/RootView.swift` | 24 | Onboarding oder Haupt-Tabs, helles Farbschema |
| `UI/Router.swift` | 223 | Routen, Vollbilder, Toast, Netzstatus |
| `UI/Theme.swift` | 328 | Palette, Schrift, Schatten, Kursfarben, Welten, Formatierung |
| `Features/AI/AIControls.swift` | 265 | Engine-Download, BYOK-Editor (14 Anbieter) |
| `Features/Course/BuildingView.swift` | 148 | Bau-Bildschirm mit Phasen |
| `Features/Course/BulkPasteView.swift` | 113 | Mehrere Wörter einfügen (PairParser) |
| `Features/Course/CardEditors.swift` | 164 | Karten- und Einheiten-Editor |
| `Features/Course/CourseEditorView.swift` | 163 | Kurs bearbeiten (Name, Farbe, Einheiten) |
| `Features/Course/CourseListView.swift` | 158 | Kurse verwalten, Neuer Kurs, Farbwahl |
| `Features/Course/CourseRowLabel.swift` | 26 | Kurszeile |
| `Features/Course/CourseTransfer.swift` | 319 | Export/Import JSON, CSV, Anki-Text (reine Funktionen) |
| `Features/Course/DataToolsView.swift` | 212 | Austausch-Bildschirm, Teilen-Blatt, Dateiimport |
| `Features/Course/DraftPreviewView.swift` | 270 | Kursvorschau: bearbeiten, Hinweise, speichern |
| `Features/Course/UnitEditorView.swift` | 105 | Einheit bearbeiten |
| `Features/Focus/FocusSprintView.swift` | 86 | Fokus-Sprint, Restzeit-Pille |
| `Features/Home/HomeCards.swift` | 151 | Nächster Schritt, Piks-Tipp, Waldpost-Karte, Beispielkurse |
| `Features/Home/HomeView.swift` | 209 | Home: Pfad-Seiten, Karten, Aktionen |
| `Features/Home/PathModel.swift` | 53 | Pfad-Schritte und Koordinaten |
| `Features/Home/PathScene.swift` | 435 | Pfad-Seite mit Knoten, Truhen, Piks, Flitz |
| `Features/Home/PathShapes.swift` | 77 | Hügel, Pfad, Baum |
| `Features/League/LeagueView.swift` | 206 | Liga, Ranglisten, Podium, Leiter (simuliert) |
| `Features/League/QuestsView.swift` | 194 | Tagesziel-Ring, Aufgaben, Monats-Challenge |
| `Features/Lesson/AnswerDraft.swift` | 57 | Antwort-Entwurf |
| `Features/Lesson/FeedbackBar.swift` | 89 | Rückmeldeleiste |
| `Features/Lesson/LessonAIBar.swift` | 249 | KI-Leiste, Prof. Fuchs (Sheet, Streaming, Foto) |
| `Features/Lesson/LessonChoiceViews.swift` | 340 | Intro, Auswahl, Paare |
| `Features/Lesson/LessonFinishView.swift` | 207 | Ergebnis, Aufgaben-Fortschritt, Keine Herzen |
| `Features/Lesson/LessonInputViews.swift` | 278 | Tippen, Satz bauen, Sprechen |
| `Features/Lesson/LessonView.swift` | 272 | Lektion: Kopf, Aufgaben, untere Leiste |
| `Features/Onboarding/MemoryImportStep.swift` | 90 | Gedächtnis-Import-Schritt |
| `Features/Onboarding/OnboardingFlow.swift` | 282 | Onboarding, 8 Schritte |
| `Features/Practice/BlitzGame.swift` | 148 | Blitzrunde |
| `Features/Practice/GameHostView.swift` | 298 | Spiel-Vollbild, Ergebnis, Regeln |
| `Features/Practice/GameSupport.swift` | 72 | Spiel-Bausteine (Kacheln, Zeitleiste, Ergebnisdaten) |
| `Features/Practice/MemoryGame.swift` | 119 | Memory |
| `Features/Practice/PracticeView.swift` | 152 | Tab Üben |
| `Features/Practice/RaceGame.swift` | 135 | Paare-Rennen |
| `Features/Practice/SaladGame.swift` | 221 | Wortsalat |
| `Features/Practice/VoiceModeView.swift` | 270 | Sprachmodus |
| `Features/Practice/VoiceTaskCard.swift` | 146 | Aufgaben-Karten im Sprachmodus |
| `Features/Profile/BadgesView.swift` | 48 | Abzeichen |
| `Features/Profile/ProfileView.swift` | 136 | Tab Profil |
| `Features/Profile/StatisticsView.swift` | 120 | Statistik, Wochen-Balken |
| `Features/Reward/ChestOpenView.swift` | 259 | Truhe öffnen (Vollbild) |
| `Features/Reward/LeaguePromotionView.swift` | 58 | Liga-Ergebnis |
| `Features/Reward/StreakIgnitionView.swift` | 109 | Serie zündet |
| `Features/Settings/AICenterView.swift` | 110 | KI-Zentrale |
| `Features/Settings/SettingsParts.swift` | 93 | Seitengerüst, Gruppen, Zeilen |
| `Features/Settings/SettingsView.swift` | 242 | Einstellungen |
| `Features/Share/ShareCard.swift` | 106 | Teilen-Karte (ImageRenderer, ShareLink) |
| `Features/Upload/DictationSheet.swift` | 87 | Diktat-Sheet |
| `Features/Upload/ImageTools.swift` | 83 | Bild-Aufbereitung, Dokumentenscanner |
| `Features/Upload/UploadView.swift` | 364 | Upload-first: Foto, Scan, Text, Datei, Diktat |
| `Features/Waldpost/WaldpostView.swift` | 269 | Waldpost: Tagesbericht, Fehlermuster, Lesetext |

## Bildschirme: vollständig
Onboarding (8 Schritte), Upload-first (Foto, Scanner, Text, Datei, Diktat), Bau-Bildschirm, Kursvorschau mit Hinweisen, Home/Pfad (Seiten, Knoten, Truhen, Piks, Flitz, Nächster Schritt, Tipp, Waldpost-Karte), Lektion (alle Aufgabentypen, KI-Leiste, Prof. Fuchs, Foto-Frage, Combo), Ergebnis (mit Aufgaben-Fortschritt und Serien-Truhe), Truhe/Serie/Liga-Ergebnis, Üben mit vier Spielen (Regeln, Rekorde, Ergebnis), Sprachmodus, Liga/Ranglisten (simuliert, gekennzeichnet), Aufgaben, Statistik, Profil, Abzeichen, Einstellungen mit KI-Zentrale (14 Anbieter), Kursverwaltung (Liste, Neu, Editor, Einheit, Wörter einfügen, Export/Import JSON, CSV, Anki-Text, Beispielkurse), Waldpost, Fokus-Sprint, Teilen-Karte, Offline-Banner.

## Bildschirme: vereinfacht
- Memory: Karten wechseln die Farbe, kein 3D-Umdrehen.
- Sprachmodus: Tippen schaltet Aufnahme an und aus (kein Halten). Fehlerfälle nur über feste Hilfetexte, weil `VoiceChatting` keinen Fehlerkanal hat (Wunsch in `CONTRACT_CHANGES.md`). Paar-Aufgaben: erst frei zuordnen, dann abschicken.
- Aufgaben-Fortschritt nach der Lektion: ein Block im Ergebnis, keine eigene animierte Stufe wie `qpRow` im Prototyp.
- Kurs-Editor: Einheiten lassen sich nur verschieben, wenn der Kurs keine Abschnitte hat.
- Waldpost: Lesetext-XP (2 je richtige Antwort) ist meine Spielregel, nicht aus dem Prototyp.

## Bekannte Lücken
1. Dark Mode wird nicht unterstützt (`.preferredColorScheme(.light)` in `RootView`). Alle Farben sind für hell gebaut.
2. Kein `zapScreen` (Vollbild-Blitz bei 10er-Combo), nur der Combo-Stempel.
3. Keine Fotos zu einem bestehenden Kurs hinzufügen (Upload legt immer einen neuen Kurs an).
4. Schriften: Systemschrift `.rounded` statt Fredoka/Nunito (steht im Code kommentiert).
5. iPad: eine zentrierte Spalte (max. 640 bis 680 Punkte), keine Split-View.
6. Keine Unit- oder UI-Tests.
7. Liga und Ranglisten sind simuliert und im Bild so gekennzeichnet. Echte brauchen einen Server.

## Riskante APIs (zuerst prüfen, wenn der Build rot ist)
1. Implizites Öffnen von Existentials: `VoiceInner(voice: services.voice)`, `DictationSheet<D>`, `SpeakInner<D>`. Geht, wenn `AppServices` konkrete Klassen oder `any`-Werte liefert; sonst die Hüllen anpassen.
2. `@MainActor` auf allen View-Structs: wenn Xcode meckert, dass etwas nicht isoliert ist, dort nachsehen.
3. Canvas + `TimelineView`: viele gleichzeitige Animationen auf dem Pfad (Leistung nicht gemessen).
4. `VNDocumentCameraViewController`, `PhotosPicker.loadTransferable(Data)`, `fileImporter` mit Security-Scope, `ImageRenderer` + `ShareLink`, `UIActivityViewController` (Datei teilen), `NWPathMonitor`.
5. `UnevenRoundedRectangle` (iOS 17), `onChange(of:)` mit zwei Parametern (iOS 17).
6. Zeitabläufe mit `Task.sleep` in den Spielen und in `AppRouter.present` (450 ms zwischen zwei Vollbildern).
7. `ForEach(array.indices)` auf Arrays, die sich während des Zeichnens ändern können (Editor-Listen): im Zweifel auf `Identifiable` umstellen.

## Dinge, die der Koordinator wissen sollte
- Fortschritt im Pfad speichert allein `LessonSession.finish()` (`completeNode`); meine eigene Speicherung wurde entfernt.
- Spiele benutzen `store.gamePool(_:)` (A); `store.recordGame` gibt nur Bool zurück, "Serie gewachsen" erkenne ich über `store.streak` vorher/nachher.
- Prototyp-Vorlagen für Liga, Aufgaben und Profil lagen in `/home/claude/bv/social.js`, für Spiele in `/home/claude/bv/hub.js`.
