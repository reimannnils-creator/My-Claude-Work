# better/vok · Komplette Zusammenfassung (Version 2.1, native App)

Stand: 28.11.2026 (v2.1: Dark Mode, Serie mit Gefühlen, Winterschlaf, Pilze, Lichtstrahl, Startbild) · Besitzer: Nils Reimann · Gerät: iPad Air M2 (Touch ist Pflicht)
Werbespruch: **„Lerne *deinen* Schulstoff.“** · Figuren: **Piks, der Igel** (schaut nach rechts) · **Flitz, der blaue Vogel** · **Bär mit Zeitung** · **Fuchs mit Brille**

---------------------------------------------------------------------------
## 0. Das Wichtigste in 7 Zeilen
1. Im Zip ist die **komplette Swift-App neu** (119 Swift-Dateien, 23.767 Zeilen; Stand v2.1), mit allen Funktionen und der exakten Grafik des HTML-Prototyps (107 SVG-Grafiken: 97 aus dem Prototyp, 10 neue für Bär und Fuchs).
2. **Es gibt keine .ipa von mir.** Ich habe keinen Mac und kein Xcode. GitHub startet bei dir keine Mac-Builds mehr (Zahlung fehlgeschlagen oder Ausgabenlimit erreicht). Siehe Abschnitt 9.
3. **Von mir wurde der Code nie auf Apple-Software kompiliert.** Auf dem Branch liegen aber Codemagic-Commits von dir (Mac-Testbau, MLX- und CoreAudio-Fixes, Screenshot-Modus). Daraus schließe ich, dass v2 schon auf einem Mac gebaut und im Simulator gestartet wurde. Die Logs habe ich nicht gesehen. **Die v2.1-Änderungen (Abschnitt 13) sind noch auf keinem Mac gebaut.** Was ich geprüft habe und was nicht, steht in Abschnitt 8.
4. Die Prüfungen haben **2 echte Fehler** gefunden, beide sind behoben.
5. Fotos werden nur von Cloud-Modellen mit Bildverständnis wirklich „gesehen“ (eigener Schlüssel). Apple Intelligence, Gemma und Qwen lesen nur Text. Die App sagt das offen.
6. Alles liegt auf dem Branch `claude/bettervok-v2` (getrennt von `claude/bettervok-ios`, den andere Chats nutzen).
7. **Nächste Aktion für dich:** Codemagic → better/vok → Start new build → Workflow `bettervok-compile` auf Branch `claude/bettervok-v2`. Fehlerzeilen aus `archive.log` schicken, ich behebe sie. (GitHub-Mac-Minuten gehen weiter nur nach Klärung der Zahlung, Abschnitt 9.)

---------------------------------------------------------------------------
## 1. Was ist better/vok?
Eine Lern-App für alles, nicht nur Vokabeln: Fotos und Text hochladen, daraus entsteht ein Kurs (mit Prüfung und Vorschau), spielerisch lernen (Pfad, Serie, XP, Herzen, Ligen, Truhen, Aufgaben), Sprachmodus mit echtem Gespräch, KI bei jeder Aufgabe. Eigenes Spielprinzip im Waldlicht-Stil, ausdrücklich **kein Duolingo-Klon** und ohne nachgebaute Duolingo-Grafiken.

---------------------------------------------------------------------------
## 2. Verlauf des Chats (Schritte)
1. **v1** · Idee, Igel-Icon als SVG (nach rechts blickend), erstes HTML-Design mit Farbschema.
2. **v2** · Igel überarbeitet, App-Layout mit unterer Leiste, Kurse aus Bildern, Spiele (Memory, Paare …), Streak, Rangliste, XP, Challenges.
3. **v3** · Ligen mit eigenen Symbolen, bessere Rangliste und Lektionen, ein Abschnitt pro Seite, kein schwarzer Umriss, weniger Duolingo-Look.
4. **v4** · Minimalistisch: Start ohne Scrollen mit Pfad aus 6 Plätzen und „Weiter lernen“, Streak-Blatt, 7 Ligen als einfarbige Edelsteine, Aufgaben-Reiter, Üben mit Sprachmodus als Vollbild.
5. **v5 / v5.1** · Truhen (Wald, Selten, Episch, Mega), Flitz, Combo-Blitze, Streak-Zündung, Glas-Knöpfe, Vollbild-Truhenöffnen, Piks in Blitz-Pose.
6. **v5.2** · Neue 3D-Truhe in Schrägansicht ohne Umriss (nicht aufgeblasen), rundere Flamme ohne Weiß, Kombi-Blitz als gezackter Blitz von oben bis unten. Duolingos exakte Truhen/Flamme/Combo wurden bewusst nicht kopiert; Nils bestätigte: „fast exakt, aber nicht wie Duolingo“.
7. **Native App, erste Version** · Repo `reimannnils-creator/My-Claude-Work` (privat) angeschlossen. SwiftUI-App mit Einstiegsfragen (Name, Nachname, Alter), lokalen Modellen (Gemma 3 1B, Qwen3 0.6B), Apple Intelligence, eigenem Schlüssel (BYOK), Icon, Workflow für die .ipa. Zwei Sonnet-Agenten. Geliefert als `better-vok-swift.zip` (25 Dateien).
8. **Native App, Version 2 (dieser Stand)**, Auftrag am 27.11.2026, 19:11:
   > „im html-mochup sind viel mehr funktionen/komplett andere app als im swift-version, mache eine swift-version mit allem und der exakten grafik und funktionen wie des htmls. außerdem: nicht ein ki-textchat und komischer extrahierter text. tts und stt, sprachchet, richtige foto-verständniss, nur fotos und text gleich am anfang hochladen und mit guter grafik einen kurs erstellen, und ki bei jeder aufgabe, damit alles perfekt ist. außerdem mehr api-dienste kompatibel, und 20 weitere improvements, die du dir ausdenkst. arbeite mit 2 sonnetagenten. gleiches output wie letzte nachricht.“

   Um 19:15 kam dazu: *„außerdem füge bär mit zeitung und fuchs mit brille aus charactere hinzu.“*

   Meine Umsetzung: die App von Grund auf neu (nicht die erste Version erweitert), Logik 1:1 aus dem Prototyp übernommen, Grafik direkt aus dem Prototyp als SVG exportiert. Zwei Sonnet-Agenten parallel nach einem festen Vertrag (Agent A: Logik, KI, Dienste; Agent B: Grafik und Oberfläche), ich selbst: Vertrag, Grafik-Export, neue Figuren, Zusammenführung, Prüfungen, Doku.

---------------------------------------------------------------------------
## 3. Feste Vorgaben von Nils (gelten weiter)
- Antworten auf Deutsch, knapp, ADHS-Ausgabemodus (nächste Aktion zuerst, nummerierte Schritte, eine konkrete Folgeaktion).
- Ergebnisse als Dateien. Touch/iPad ist Pflicht.
- Grafik per Code (SVG), keine KI-Bilder; **kein schwarzer Umriss**; Waldlicht-Farben bleiben.
- Selbst testen und Testgrenzen offen nennen; Quellcode/Generator mitliefern.
- Keine erfundenen Zahlen; gewählte Deutungen nennen.
- APIs nur auf ausdrückliche Anweisung nutzen, keine erfundenen Schlüssel (hier: eigener Schlüssel des Nutzers, im Keychain gespeichert).

---------------------------------------------------------------------------
## 4. Die App (Version 2) – Beschreibung
**Name:** better/vok · **Bundle-ID:** `com.nilsreimann.bettervok` · **Ziel:** iOS/iPadOS 17+, Swift-5-Modus · **Projekt:** XcodeGen (`BetterVok/project.yml`)

**Ablauf beim ersten Start (Onboarding, 8 Schritte)**
Willkommen · Name, Nachname, Alter · „Besseres Gedächtnis“ (lokales Modell Gemma 3 1B oder Qwen3 0.6B herunterladen, oder überspringen) · Niveau · Fächer · Tagesziel · Ton von Piks (mit Hörprobe) · Start. Danach führt die App **sofort zum Upload**.

**Upload zuerst (nur Fotos und Text)**
Foto aus der Mediathek (mehrere Seiten), Dokumentenscanner (VisionKit), Text einfügen, Datei, Diktat. Das Ergebnis ist nie roher Text: Es entsteht ein **Kurs-Entwurf** mit Einheiten und Karten, mit eigenem Bau-Bildschirm (Phasen mit Piks), danach eine **Vorschau**, die du bearbeiten kannst (Qualitätshinweise der KI, Karten ändern, Einheiten verschieben), und erst dann wird gespeichert.

**Fünf Tabs:** Lernen · Üben · Liga · Aufgaben · Profil.
- **Lernen:** Pfad mit Knoten, Truhen, Piks und Flitz, „Nächster Schritt“, Piks-Tipp, Waldpost-Karte, Fokus-Sprint, „Heute fällig“ (Wiederholung).
- **Lektion:** alle Aufgabentypen (Einführung, Auswahl, Tippen, Satz bauen, Paare, Sprechen, Diktat), Herzen, Combo, KI-Leiste bei jeder Aufgabe, Rückmeldeleiste, Ergebnis mit Aufgaben-Fortschritt.
- **Üben:** vier Spiele (Blitzrunde, Memory, Paare-Rennen, Wortsalat) und der **Sprachmodus**.
- **Liga / Aufgaben:** Ligen (7 Edelstein-Stufen), Ranglisten, Tages-, Wochen- und Monatsaufgaben, Abzeichen. Die Mitspieler sind **simuliert** und im Bild so gekennzeichnet; echte bräuchten einen Server.
- **Profil:** Statistik, Abzeichen, Einstellungen, KI-Zentrale, Kursverwaltung (neu, bearbeiten, Export/Import JSON, CSV, Anki-Text, Beispielkurse), Teilen-Karte.

**Belohnungen:** Truhen in 4 Seltenheiten (Vollbild-Öffnen), Serien-Zündung mit Flamme, Liga-Aufstieg, Kombi-Blitz. Töne werden im Code erzeugt (kein Ton-Asset), Haptik per Feedback-Generatoren.

**Sprache (TTS und STT):** Vorlesen mit AVSpeechSynthesizer (Stimme, Tempo, „neue Wörter automatisch vorlesen“), Spracherkennung mit SFSpeechRecognizer (lokal, wenn das Gerät es kann). **Sprachmodus** als echtes Gespräch: du sprichst, die KI antwortet und liest vor, stellt Aufgaben aus deinen Karten (Auswahl, Entweder-oder, Eingabe, Paare), die Lösungen sind immer geprüft.

**Figuren (alle vier von Hand als SVG gebaut, ohne schwarzen Umriss)**
- **Piks, der Igel:** Maskottchen, Begleiter, Sprachmodus.
- **Flitz, der blaue Vogel:** Pfad und Zustände (Blitz, Jubel, Schlaf).
- **Bär mit Zeitung („Die Waldpost“):** Tagesbericht und Lesetexte. Neu.
- **Fuchs mit Brille („Prof. Fuchs“):** erklärt („Warum?“), gibt Hinweise, beantwortet Foto-Fragen, prüft Kurse. Neu.
Alle vier sind als Begleiter wählbar (`profile.companion`). Je 5 Stimmungen: ruhig, froh, nachdenklich, traurig, blinzelnd. Vorschau: `BetterVok/Resources/Art/char-baer-*.svg`, `char-fuchs-*.svg`.

---------------------------------------------------------------------------
## 5. KI: Anbieter, Kette, ehrliche Grenzen
**14 Anbieter (eigener Schlüssel):** Anthropic, OpenAI, Gemini, Mistral, Groq, DeepSeek, xAI, OpenRouter, Together, Perplexity, Fireworks, Ollama (Heimnetz), LM Studio (Heimnetz), eigene OpenAI-kompatible Adresse. Anthropic und Gemini haben eigene Schnittstellen, der Rest spricht OpenAI-kompatibel. Schlüssel liegen in der Keychain. Streaming (SSE), Bilder, deutsche Fehlertexte, Verbindungstest und Modellliste sind eingebaut.
**Lokal:** Apple Intelligence (FoundationModels, iOS 26, nur wenn verfügbar) und herunterladbare Modelle Gemma 3 1B und Qwen3 0.6B über das MLX-Paket (MIT).
**Kette:** gewählte Engine → beste verfügbare Engine → Regel-Fallback. Die App fällt nie still aus; ohne KI arbeitet sie mit Regeln, und das zeigt ein Hinweis-Banner.

**Fotoverständnis, ehrlich:** Nur Cloud-Modelle mit Bildverständnis (eigener Schlüssel, Bild-Schalter an) sehen das Foto wirklich. Apple Intelligence, Gemma und Qwen sind reine Textmodelle: Dann läuft Texterkennung (Vision, mit Layout-Analyse nach Spalten und Zeilen) und die Text-KI strukturiert. Welcher Weg lief, steht im Entwurf (`usedVisionModel`, `notes`).

**KI bei jeder Aufgabe:** Hinweis in 3 Stufen, „Warum?“ (Prof. Fuchs), Bewertung freier Antworten nach Bedeutung, Eselsbrücke pro Karte, Beispielsätze, Foto-Frage zur Aufgabe, Lesetext, Fehlermuster mit Mini-Lektion.

---------------------------------------------------------------------------
## 6. Die 20 Verbesserungen (selbst ausgedacht)
1. KI-Hinweis in 3 Stufen · 2. „Warum?“-Erklärung (Prof. Fuchs) · 3. Bewertung freier Antworten nach Bedeutung · 4. Eselsbrücke pro Karte · 5. Sprech-Aufgabe mit Aussprache-Wert · 6. Diktat-Aufgabe · 7. Foto-Frage mitten in der Lektion · 8. Wiederholung nach Leitner („Heute fällig“) · 9. Fehlermuster-Analyse mit KI-Mini-Lektion · 10. „Nächster Schritt“ auf dem Start · 11. KI-Qualitätsprüfung und bearbeitbare Kursvorschau · 12. Mehrere Fotos/Seiten, automatische Einheiten, Dokumentenscanner · 13. Offline-Fallback mit Status-Banner · 14. Fokus-Sprint (5 Minuten) · 15. Stimme und Tempo wählbar, automatisches Vorlesen · 16. Erinnerungen und „Serie in Gefahr“ · 17. Teilen-Karte (Bild und Teilen-Blatt) · 18. Kurs-Export/Import (JSON, CSV, Anki-Text) · 19. Sonderzeichen-Leiste je Sprache · 20. Bedienungshilfen.
Dazu: Bär „Die Waldpost“ (Tagesbericht, Lesetexte), Prof. Fuchs, wählbarer Begleiter.

---------------------------------------------------------------------------
## 7. Architektur und alle Dateien
Ordner `BetterVok/`: `project.yml`, `Sources/`, `Resources/` (Art: 107 SVGs + `art_index.json`; Content: `content.json`, `sample_courses.json`; Assets.xcassets mit App-Icon), `BUILD_NOTES.md`, `UITests/` (von einem anderen Chat, nicht Teil des App-Ziels).
Der Vertrag zwischen den Agenten steht in `docs/CONTRACT_V2.md` (Protokolle: `AppStoring`, `LessonRunning`, `ExerciseAIProviding`, `CourseBuilding`, `SpeechSynthesizing`, `Dictating`, `VoiceChatting`, `Feedbacking`, `Notifying`, `EngineProviding`).

| Ordner | Dateien | Zeilen | Inhalt |
|---|---:|---:|---|
| `Sources/Core` | 4 | 622 | Vertrag: Modelle, Protokolle (Contract, Models, Services, AppStoreAPI) |
| `Sources/Domain` | 13 | 2.936 | AppStore, AppState, ContentStore, LessonBuilder, LessonSession, AnswerJudge, LeagueEngine, Quests, Calendar+Keys, NextStep, Chests, SRS, Badges |
| `Sources/AI` | 7 | 1.741 | EngineStore, ByokEngine, ByokDefaults, AppleEngine, MLXEngine, KeychainStore, PhotoPrep |
| `Sources/Services` | 20 | 4.969 | VoiceChatService (1.135), VoiceRules, CourseBuilder, CoursePrompts, CourseJSON, CourseAssembler, CourseReview, RuleCourse, OCRReader, OCRLayout, ExerciseAI, DictationService, SpeechService, Feedback, ToneSynth, NotificationService, PairParser, AudioSessionCoordinator, AITimeout, AppServices |
| `Sources/Art` | 9 | 2.039 | SVGParser, SVGDocumentParser, SVGRenderer, SVGView (eigener SVG-Leser und Zeichner), MascotView, ChestView, FlameView, EffectViews, Motion |
| `Sources/UI` | 9 | 1.712 | BetterVokApp, RootView, MainTabView, Router, Theme, Components, Buttons, AppChrome, LevelWave |
| `Sources/Features` | 51 | 8.863 | Onboarding, Upload, Course, Home, Lesson, Practice, League, Profile, Reward, Settings, Share, Focus, Waldpost, AI |
| **Summe** | **113** | **22.882** | |

Grafik: Die Grafiken des Prototyps sind als flache SVGs exportiert (berechnetes CSS in Attribute aufgelöst). SwiftUI hat keinen SVG-Leser, deshalb liest Agent B sie mit einem **eigenen Parser** und zeichnet sie im Canvas. Der Zustand „beim Export“ (z. B. größere Augen im Blitz-Zustand) steckt in `data-css-transform` und `data-origin`.

Werkzeuge (alle im Zip unter `tools/`): `swiftcheck.py` (Syntaxprüfung), `export_content.js`, `export_art.py`, `make_characters.py` (Bär und Fuchs), `make_icon.py`, `make_zip.sh`, `agent_a_tests/` (Spiegel-Tests der Logik), **`linux_checks/`** (Typprüfung und Grafik-Pixeltest ohne Mac, siehe Abschnitt 8).
Dokumente: `docs/CONTRACT_V2.md`, `CONTRACT_CHANGES.md`, `AGENT_A_REPORT.md`, `AGENT_B_REPORT.md` (Hinweis: im B-Bericht sind die Punkte „Fehlt noch“ inzwischen erledigt; `AppServices` und `VoiceChatService` gibt es).

---------------------------------------------------------------------------
## 8. Was geprüft wurde und was nicht (ehrlich)
**Geprüft (alles ohne Mac, mit Swift 6.2 für Linux):**
1. **Syntax:** alle 113 Dateien per tree-sitter: 0 Fehler.
2. **Typprüfung unter Linux:** 44 Dateien (Core, Domain, AI, Services; 10.268 Zeilen) im Swift-5-Modus gegen von mir nachgebaute Attrappen der Apple-Frameworks: **0 Fehler**. Eine Gegenprobe mit absichtlichem Fehler wurde gefunden. **Fund 1 (behoben):** `AppServices.init` hatte einen MainActor-Standardwert, der unter Swift-Regeln nicht kompiliert.
3. **Grafik gegen Chromium:** der **echte App-Parser** liest alle 107 SVGs, schreibt sie neu, und Chromium vergleicht Original und Neuausgabe pixelweise: **106 identisch, 1 mit 4 abweichenden Randpixeln.** **Fund 2 (behoben):** `data-origin="53.4px 186.15px"` wurde nach dem ersten `px` abgebrochen, der zweite Wert war 0. Dadurch saß der Drehpunkt der Zustandsgruppen zu hoch (Piks-Blitz: 47 % der Pixel falsch, Flitz-Jubel 17 %, Flamme 12 %). Zusätzlich berechnet die App das Umgebungsrechteck jetzt selbst exakt (`Path.tightBounds`), weil unklar ist, ob `Path.boundingRect` Kontrollpunkte mitzählt.
4. **Logik gegen den Prototyp:** Python-Spiegel und Node-Referenz (Hash, Zufall, Liga, Urteil, Lektionsbau, Sprachmuster, JSON-Reparatur, Layout-Analyse): 598 Vergleiche, 0 Abweichungen. Die Spiegel sind von Hand geschrieben und prüfen Regeln, nicht den Compiler.

**Nicht geprüft (hier gibt es ein Restrisiko):**
- **Alle SwiftUI-Dateien** (UI, Features, SVGRenderer, SVGView, Figuren, Truhe, Flamme; rund 12.600 Zeilen): nie kompiliert. Es ist wahrscheinlich, dass der erste Xcode-Build einige Fehler zeigt.
- Das **Zeichnen** im Canvas (Verläufe, Clip, Strichstile) läuft nur auf Apple-Geräten. Der Pixeltest belegt die Daten (Pfade, Matrizen, Farben, Verläufe), nicht den Zeichner.
- **Echte Apple-Frameworks:** meine Attrappen (Speech, AVFoundation, Vision, UserNotifications …) sind aus dem Gedächtnis nachgebaut. Stimmt eine Signatur nicht, melden sie Fehler nicht oder melden falsche.
- **MLX-Paket und FoundationModels:** `MLXEngine` wurde nur gegen meine eigene Nachbildung geprüft, `AppleEngine` (FoundationModels) unter Linux gar nicht (`canImport` ist dort falsch). Hier ist ein Fehler am wahrscheinlichsten.
- **Nicht gehört, nicht gesehen, nicht getippt:** Ton, Haptik, Mikrofon, Spracherkennung, Vorlesen, Gesten, Layout auf dem iPad, Leistung der vielen Animationen.
- **KI-Prompts** nie gegen echte Modelle getestet; **Texterkennung** nur mit erfundenen Wortkästen (die Schwellen 1,3 × Wortgröße und 0,55 × Höhe sind geschätzt), nie mit echten Heft- oder Handschrift-Fotos.
- Kein Xcode-Build, keine Signierung, kein Upload.

---------------------------------------------------------------------------
## 9. Die .ipa bauen (wichtig)
**Warum es keine .ipa gibt:** Der GitHub-Lauf für `claude/bettervok-v2` wurde gar nicht erst gestartet. Meldung: *„The job was not started because recent account payments have failed or your spending limit needs to be increased.“* Das kann ich nicht beheben, das ist dein GitHub-Konto.

**Schritte:**
1. GitHub → Settings → Billing and plans: Zahlungsmethode prüfen, Ausgabenlimit für Actions erhöhen (macOS-Minuten kosten das Zehnfache).
2. Auf Branch `claude/bettervok-v2` pushen oder in Actions „better/vok IPA“ → Re-run. Ohne Zusatz in der Commit-Nachricht gibt es einen **unsignierten Testbau** (prüft nur, ob der Code kompiliert).
3. Schick mir den Fehlerlog (`gh run view --log-failed` oder der Auszug aus dem Job). Ich behebe die Fehler gezielt.
4. Wenn der Testbau grün ist: Commit mit `[ipa-signed]` im Text baut die signierte IPA als Artefakt. `[ipa-upload]` lädt zusätzlich zu App Store Connect hoch (nur auf deinen ausdrücklichen Wunsch).
Der Workflow signiert über die App-Store-Connect-API mit deinen Secrets (Namen stehen im Kopf von `.github/workflows/bettervok-ipa.yml`: P8KEY/KEYID/ISSUERID/TEAMID oder ASC_*).
Alternative, falls GitHub nicht zu klären ist: ein Mac mit Xcode 26, `brew install xcodegen`, in `BetterVok/` `xcodegen`, dann `BetterVok.xcodeproj` öffnen.

**Wahrscheinlichste Build-Fehler (Reihenfolge):**
1. `MLXEngine.swift` / `MLXBridge` (Paket-API aus dem Gedächtnis, Version 2.29.x ungeprüft).
2. `AppleEngine.swift` (FoundationModels: `availability`, `streamResponse`).
3. SwiftUI: Generik und Isolation (`VoiceInner`, `DictationSheet`, `SpeakInner`, `@MainActor` auf Views), `UnevenRoundedRectangle`, `onChange` mit zwei Parametern.
4. Spracherkennung und Audio: `AVAudioApplication.requestRecordPermission()`, `SFSpeechAudioBufferRecognitionRequest`, `AVAudioEngine`-Töne.
5. Texterkennung: `VNRecognizeTextRequest` (`supportedRecognitionLanguages`, `boundingBox(for:)`), `NLLanguageRecognizer`.
6. `runs-on: macos-latest` muss Xcode 26 haben (der Workflow wählt die neueste installierte Version).
7. Automatische Signierung muss die App-ID anlegen dürfen (API-Schlüssel mit Rolle Admin oder App-Manager).

---------------------------------------------------------------------------
## 10. Entscheidungen und Deutungen
- „Echte App“ = native iOS-Version von better/vok.
- „Bär mit Zeitung und Fuchs mit Brille aus charactere“ = **zwei neue, eigene Figuren** in demselben Stil wie Piks und Flitz (keine fremden Figuren).
- „Nur Fotos und Text gleich am Anfang hochladen“ = Upload ist der erste Schritt nach dem Onboarding; keine Chat-Eingabe als Einstieg, kein roher Text im Ergebnis.
- „Richtiges Fotoverständnis“ = nur mit Cloud-Modell mit Bildverständnis möglich (Abschnitt 5); sonst Texterkennung und Text-KI, offen so gekennzeichnet.
- Die 20 Verbesserungen sind meine Auswahl (Abschnitt 6).
- Modelle lokal: `mlx-community/gemma-3-1b-it-qat-4bit`, `mlx-community/Qwen3-0.6B-4bit`. Das MLX-Paket (MIT) ist nötig, ohne Fremdpaket ist ein Offline-LLM auf iOS nicht machbar.
- Eigener Branch `claude/bettervok-v2`, damit andere Chats (TaskFlow, Key Storage, Lotse, alter better/vok-Upload) nicht gestört werden. Der alte Demo-Modus (`-BVDemo`) entfällt.

---------------------------------------------------------------------------
## 11. Bekannte Lücken (aus beiden Agenten-Berichten)
- Dark Mode gibt es seit v2.1, aber ich habe die dunklen Farben nie auf einem Gerät gesehen. Keine Schriften Fredoka/Nunito (Systemschrift gerundet). iPad: eine zentrierte Spalte, keine Split-View.
- Kein Vollbild-Blitz bei 10er-Combo (nur der Combo-Stempel). Memory ohne 3D-Umdrehen.
- Fotos lassen sich nicht zu einem bestehenden Kurs hinzufügen (jeder Upload legt einen neuen an).
- Sprachmodus: Tippen schaltet die Aufnahme an und aus (kein Halten); Antworten kommen komplett statt gestreamt.
- Erinnerungen höchstens 3 Tage im Voraus (seit v2.1), neu geplant bei jedem App-Start. Liga-Gleichstand nur angenähert.
- Ranglisten simuliert. Keine Unit- und UI-Tests für die neue App.

---------------------------------------------------------------------------
## 12. Nächste Schritte
1. GitHub-Zahlung klären (Abschnitt 9), Testbau starten, Log schicken.
2. Auf dem iPad prüfen: Modell-Download, Apple Intelligence, eigener Schlüssel, Sprachmodus, Foto-Upload mit echtem Heftfoto.
3. Danach: signierte IPA, TestFlight.
4. Später: Dark Mode, Fotos zu bestehendem Kurs, echte Ranglisten.

---------------------------------------------------------------------------
## 13. Version 2.1 (28.11.2026): Was ich aus deinen 19 Bildern gelernt habe
**Deutung:** „die App“ = die native Swift-App. Ich habe Prinzipien und Abläufe übernommen, **keine** Figuren, Farben oder Grafiken von Duolingo. Piks, Waldlicht-Farben und alle Texte bleiben eigen.

**Aus den Folien (5 Regeln) → in der App:**
1. *Eine Aufgabe pro Bildschirm:* Startseite zeigt zuerst den Lernpfad. Fällige Wörter, Tagesziel und Aufgaben liegen im Blatt „Heute“ (Zeile über dem Pfad).
2. *Ein System:* eine Abstandsleiter (`Space`), vier Radien (`Theme.rXS…rL`), alle fortlaufend gerundet, eine Bewegung (`Animation.settle`).
3. *Bewegung, die zur Ruhe kommt:* alle Federn laufen über `settle`; mit „Bewegung reduzieren“ bleibt es still (Startbild 0,6 s statt 1,5 s, kein Zoom, keine zweite Konfetti-Welle).
4. *Texte wie ein Mensch:* Überschrift am Lektionsende folgt dem gewählten Ton (locker, ermutigend, sachlich, witzig); „Download fehlgeschlagen“ → „Das Laden hat nicht geklappt“; zwei neue Tipps.
5. *Die Momente, die KI auslässt:* Startbild, „Willkommen zurück“ nach gerissener Serie, Rettungsblatt am Abend, größere Feier (Piks springt rein, bei Fehlerfrei zweite Konfetti-Welle).

**Aus deinen Duolingo-Bildern → eigene Umsetzung:**
- **Dark Mode** (du nutzt ihn): dynamische Farben (`Color(light:dark:)`), Einstellung System/Hell/Dunkel (`Appearance`, Schlüssel `bv.appearance`).
- **Serie mit Gefühl:** Piks schaut nach Serienstand (`StreakMood`: keine Serie, sicher, in Gefahr, schläft, gerissen). Serienblatt zeigt Wochenpunkte Mo–So und einen ehrlichen Satz zum Stand.
- **Winterschlaf** (Serien-Schutz): kostet **30 Pilze**, höchstens **2** im Vorrat, fängt **genau einen** verpassten Tag auf. Mit Rettungsblatt (kommt von selbst abends, einmal pro Tag, nur bei Serie ≥ 2, ohne Winterschlaf im Vorrat und höchstens 5 Stunden vor Mitternacht; zusätzlich öffnet die Heute-Zeile es, solange die Serie in Gefahr ist und kein Winterschlaf bereitliegt).
- **Pilze** (eigene Währung): Lektion 1, fehlerfrei 2 (Lektionen und Tests); Truhen: Wald 2, Selten 5, Episch 10, Mega 20.
- **Lichtstrahl** (×1,5 XP): aus Truhen (Selten 10, Episch 15, Mega 20 Minuten), höchstens 30 Minuten gestapelt; Rest-Zeit steht im Pfad-Popover.
- **Erinnerungen:** höchstens 3 Tage im Voraus (vorher 7); die letzte sagt offen, dass sie die letzte ist, bis du wieder da bist. Dazu am Abend eine Mitteilung „Serie in Gefahr“, nur wenn du eine Serie hast.
- **Ein Fehler aus v2 behoben:** Meilenstein-Truhe und Meilenstein-XP wurden im Lektionsablauf doppelt vergeben.

**Alle Zahlen sind Spielwerte, die ich frei gewählt habe** (keine Angaben von Duolingo). Du kannst sie in `AppStore+Extras.swift` und `Chests.swift` ändern.

**Neue Dateien:** `Domain/AppStore+Extras.swift`, `Features/Home/LearnActions.swift`, `Features/Reward/ComebackView.swift`, `RescueSheet.swift`, `SplashView.swift`, `tools/linux_checks/run_logic.sh` (+ `logic/main.swift`).

**Geprüft (Linux):** Syntax aller 119 Dateien 0 Fehler; Typprüfung von Core/Domain/AI/Services 0 Fehler; `run_logic.sh` führt die echte Domänenlogik aus (51 Einzelprüfungen: Serie, Winterschlaf, Pilze, Lichtstrahl, alter Spielstand lädt weiter, Erinnerungen).
**Nicht geprüft:** alle neuen SwiftUI-Bildschirme (rund 13.300 Zeilen UI insgesamt) nie kompiliert; Dark-Mode-Farben nie auf einem Gerät gesehen (Kontrast ungemessen); Bewegung, Ton und Gefühl der Feier nicht erlebt; Piks-Stimmungen nur auf vorhandene Grafiken geprüft.
**Bewusst nicht gebaut:** Widget (braucht eigenes WidgetKit-Ziel, App Group und Signierung); „Piks’ Lichtung“ (Geschichte + Aufgabe für eine Figur) als eigene Folgeaufgabe.

**Mit deinem Codemagic-Stand zusammengeführt (28.11.2026):** 12 Commits von dir waren schon auf dem Branch (`codemagic.yaml` mit den Workflows `bettervok-compile`, `bettervok-shots`, `bettervok-diag`; `MLXEngine.swift` überarbeitet; Ton-Engine startet erst beim ersten Ton; Kopfzeile bricht Zahlen nicht mehr um; Screenshot-Modus `-BVShot`). Ich habe sie per Merge übernommen, nichts überschrieben. Zwei Anpassungen von mir: Startbild und Begrüßung (Willkommen zurück, Rettungsblatt) sind im Screenshot-Modus aus, damit sie keine Store-Bilder verdecken; `RootView` folgt jetzt der Darstellungs-Einstellung statt fest „hell“.
