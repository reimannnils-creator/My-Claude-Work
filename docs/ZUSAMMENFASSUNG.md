# better/vok · Komplette Zusammenfassung (Version 6, native App)

Stand: 29.11.2026 abends (v6: alles im Duolingo-App-Stil nach den 54 Screenshots, Figuren aus 4 Agenten-Versionen gewählt) · Besitzer: Nils Reimann · Gerät: iPad Air M2 (Touch ist Pflicht)
Werbespruch: **„Lerne *deinen* Schulstoff.“** · Figuren: **Piks, der Igel** (schaut nach rechts) · **Flitz, der blaue Vogel** · **Bär mit Zeitung** · **Fuchs mit Brille**

---------------------------------------------------------------------------
## 0. Das Wichtigste in 7 Zeilen
1. Im Zip ist die **komplette Swift-App neu** (138 Swift-Dateien, 30.381 Zeilen; Stand v6), mit allen Funktionen und der exakten Grafik des HTML-Prototyps (107 SVG-Grafiken: 97 aus dem Prototyp, 10 neue für Bär und Fuchs).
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

---------------------------------------------------------------------------
## 14. Version 3 (28.11.2026 abends): „viel besser, premium, nicht nach KI“
**Mobbin:** Der Mobbin-Zugang ist in deinem Konto verbunden, antwortet aber „Mobbin MCP requires a paid plan“. Ich habe ohne Mobbin gearbeitet, nach den Mustern guter Lern-Apps und deinen Screenshots. Mit Abo kann ich Vorlagen nachziehen.

**Aussehen**
1. **Schrift:** Nunito (Text, Knöpfe, Vokabeln; kann Latein mit ā ē ī ō ū) und Fredoka (Überschriften, Zahlen), beide SIL Open Font License, eingebettet in `Resources/Fonts` (+ Lizenztexte). `bvFont`/`bvDisplay` nutzen sie, sonst SF Rounded.
2. **Figuren neu:** Piks, Flitz, Bär, Fuchs rund, ohne Umriss, mit Verläufen, je 8 Stimmungen (idle, happy, cheer, sad, think, sleep, zap, blink), alle 240×240 mit gleichen Ebenen. Erzeugt von `tools/art/characters_v3.py`.
3. **Animation:** Atmen, Blinzeln (unregelmäßig, manchmal doppelt), Umherschauen, Ohrenzucken, Schwanzwedeln, Winken, Flügelschlag, Stacheln sträuben, Zeitung senken (Bär hört zu), Brille hochschieben (Fuchs), Mund im Silbentakt, Kopfneigen beim Zuhören, „Plopp“ beim Stimmungswechsel. Drehpunkte: `Art/MascotRig.swift` (erzeugt).
4. **Flamme:** roter Rand, warme Innenflamme, glühender runder Kern, Glanz, rosa Schatten wie auf deinem Bild. Die Umrissform ist bewusst die eigene runde Form aus der HTML-Version (dein Bild sieht nach dem Serien-Symbol von Duolingo aus, das kopiere ich nicht).
5. **Blitz aus der HTML-Version:** echter Einschlag von ganz oben bis ganz unten mit Ästen und fünffachem Flackern, Blitzkranz um den Stempel, Lichtblitz und Donner; bei jeder 10er-Kombo der große Moment mit Piks im Blitzkranz (`Art/LightningView.swift`).
6. **Icons:** 28 runde Spielstein-Icons mit Unterkante und Glanz (`tools/art/icons_v3.py`), neu u. a. Mikrofon, Masken, Controller, Tabelle, Funkeln, Scan, Zielscheibe.
7. **Lernwelt im Vollbild:** durchgehender Weg zum Scrollen, Einheiten-Banner bleibt oben, Knoten pendeln, weicher Weg mit Mittellinie (Geschafftes eingefärbt), Fortschrittsring und hüpfende „Start“-Blase, Wald am Rand, Flitz/Bär/Fuchs am Weg mit Tipps, Knopf „zurück zum aktuellen Schritt“, schwebende Kopfzeile.
8. **Feiern:** Abschluss-Kacheln nacheinander, eigener Lichtstrahl-Bildschirm (×1,5) nach Truhen.

**Klang und Stimme**
1. **21 neue Klänge** (richtig, falsch, Combo, Blitz, Truhe, Level, Flamme, Lichtstrahl, Pilz, Freischalten, Übergang, Mikrofon an/aus …), synthetisch erzeugt (`tools/sound/make_sounds.py`), auf Ziel-Lautheit gebracht (−24 bis −13 LUFS, Spitze ≤ −1 dBFS), Spektrogramme ohne Knackser geprüft (`tools/sound/messwerte.json`). Vier Spieler, damit sich Klänge nicht abschneiden.
2. **Natürlichere Stimme:** Gerätestimme Premium vor Erweitert vor Standard, nie Eloquence- oder Spaßstimmen; Sätze mit kurzen Pausen, Vokabeln etwas langsamer. **Cloud-Stimmen** mit eigenem Schlüssel: OpenAI (gpt-4o-mini-tts), Google Gemini TTS, ElevenLabs; jeder Satz wird gespeichert (Cache), bei Fehlern springt die Gerätestimme ein. Einstellungen → Stimme.

**Fotos → Info-Tabelle**
1. Jedes Foto wird **zweimal gelesen** (Original mit Sprachkorrektur, aufbereitetes Bild in Graustufen/Kontrast/geschärft ohne Korrektur) und zeilenweise abgeglichen (`OCRConsensus`): sicherere Lesung gewinnt, Abweichungen werden markiert, fehlende Zeilen eingefügt.
2. **Vier Analysen** je Foto (`PageAnalysis`): Aufbau (Tabelle/Liste/Text), Sprachen je Spalte (Latein per eigener Regel), Inhalt (Vokabelliste, Grammatik, Fließtext, Mathe, Merkzettel), KI-Blick (Cloud-Modell sieht das Foto, sonst prüft die KI die Lesung).
3. Die KI baut eine **sortierte Info-Tabelle** (Reihenfolge wie im Buch, Einheiten, Wortart, Formen, Genus, Stammformen, Hinweis, Merksätze) und darf Lesefehler verbessern, aber keine anderen Wörter einsetzen. Ohne KI erkennen Regeln schon „amicus, -i m.“, „bonus, a, um“, „amare, amo, amavi, amatum“, „go – went – gone“, „der/die/das“, „le/la“. Ansicht: sortierbar (wie im Buch, A–Z, Wortart), mit Suche und Lese-Protokoll.

**Lernen**
1. **20 Aufgabenarten** (`TaskCatalog`): Einführung, Übersetzung wählen, rückwärts wählen, schreiben, Satz bauen, Paare, Nachsprechen, Diktat, Lückentext, Hören, Stimmt das?, Buchstaben legen, Form bestimmen, Stammformen, Genus/Artikel, Reihenfolge, Rechnen, Sortieren, Erklären, Was passt nicht? Je Fach passend (Latein ohne Hören, Mathe mit Rechnen, Deutsch mit Artikeln …).
2. **Lektionen mit 8 bis 20 Aufgaben** (`LessonPlanner`), Erkennen vorn, Bilden hinten; die KI schreibt zusätzlich Aufgaben (geprüft, Kaputtes fliegt raus) und fügt sie nach dem Start ein.
3. **Lernwünsche** („mehr Verben“, „kein Hören“, „leichter“) ändern Auswahl und Länge.

**Sprachmodus**
1. **Freihändig:** Mikrofon bleibt im Gespräch an, nach jeder Antwort hört Piks wieder zu, nach Stille pausiert er.
2. **Dazwischenreden:** spricht der Schüler, während Piks redet, hört Piks auf (Echo-Unterdrückung an; eigene Wörter von Piks zählen nicht).
3. **KI versteht alles in normaler Sprache** und handelt: abfragen, Lernwunsch speichern/löschen, sich etwas merken, Lektion/Spiel/Rollenspiel starten, Englisch plaudern, Tagesplan.

**Spiele und Rollenspiele**
- Neu: **Wortregen**, **Buchstabenraten**, **Wisch-Quiz** (jetzt 7 Spiele).
- **8 Rollenspiele** (Café in London, Flughafen, neue Mitschülerin, Forum Romanum, Boulangerie, Mercado, Interview mit einer Römerin, Erklär es dem Bären): Figur spielt die Rolle, Ziele werden abgehakt, Tipps zu Fehlern, am Ende Sterne und Feedback.

**Geprüft (Linux):** Syntax aller 134 Dateien 0 Fehler; Typprüfung Core/Domain/AI/Services 0 Fehler; `run_logic.sh` 106 Einzelprüfungen grün (neu: zwei Lesungen, vier Analysen, Info-Tabelle, 20 Arten, Länge 8–20, Lernwünsche, KI-Aufgaben-Prüfung, Zahlen- und Erklärungsbewertung); SVG-Test 119 von 120 Grafiken pixelgleich mit dem App-Parser (ic-info wie bisher 4 Pixel); Klänge gemessen.
**Nicht geprüft:** alle SwiftUI-Bildschirme (Lernwelt, Aufgaben-Ansichten, Spiele, Rollenspiele, Sprachmodus-Oberfläche) nie kompiliert; Animationen, Klänge und Stimmen nie auf dem iPad gesehen/gehört; Dazwischenreden (gleichzeitig Wiedergabe und Aufnahme) ist das größte Risiko, im Sprachmodus abschaltbar; Cloud-Stimmen und KI-Prompts nie gegen echte Dienste getestet; Texterkennung nie mit echten Heftfotos.

---------------------------------------------------------------------------
## 15. Version 4 (28.11.2026 spätabends): „Igel wie vorher, alles mehr wie Duolingo“
**Referenzen:** Mobbin braucht weiter ein Abo; kein anderer Screenshot-Dienst ist als Connector verfügbar. Genutzt: 207 beschriebene Duolingo-Screens (ScreensDesign), 74 (aidesigner.ai), 70 (Revyl Atlas), öffentliche Design-Token und Illustrations-Regeln. Details und Grenzen: `docs/REFERENZ_DUOLINGO.md`.

**Figuren**
1. **Piks** ist wieder die Original-Zeichnung aus der HTML-Version (alle 8 Stimmungen), mit der alten Bewegung plus unregelmäßigem Blinzeln, Sprechen im Silbentakt, atmenden Stacheln, Trippeln.
2. **9 Tiere neu im flachen Stil** (runde Grundformen, flache Farben, ein Schattenton, Glanzfleck, keine Umrisse, große Augen), je 8 Stimmungen: Flitz (Blaumeise), Bär Waldpost (Mütze, Zeitung), Prof. Fuchs (Brille, Fliege), **neu:** Nuss (Eichhörnchen, Mathe), Bruno Biber (Helm, Lupe, Wissen), Otti Otter (Teetasse, Englisch), Rocco (Waschbär, Würfel, Spiele/Rollenspiele), Tilda (Schildkröte, Wiederholen), Hoppel (Hase mit Kopfhörern, Hören/Aussprache, Französisch/Spanisch/Italienisch). Generator `tools/art/characters_v4.py`, Drehpunkte `make_rig_swift.py` → `Art/MascotRig.swift`.
3. **Fach-Figur:** Kurs-Fach wählt die Figur (`CharacterKind.forSubject`): sie „sagt“ die Aufgabe in einer Sprechblase, feiert am Lektionsende mit Piks, sitzt zuerst am Weg der Lernwelt; Rollenspiele haben passende Tiere. Alle Tiere als Lernbegleiter wählbar (Profil „Die Tiere im Wald“, Einstellungen).

**Flamme und Icons:** eigene Flamme in der flachen Formsprache (`tools/art/flame_v4.py`); 28 Icons flach mit Kante und Glanzfleck (`icons_v4.py`). Eine exakte Kopie der Duolingo-Flamme baue ich nicht.

**Aussehen (wirkt in der ganzen App)**
1. **Helle, satte Farben auf Weiß** (Grün, Blau, Rot, Orange, Gold, Lila). Knopf-Farben mit weißer fetter Schrift ≥ 3:1, Text-Töne ≥ 4,5:1 (gemessen).
2. **Knöpfe:** runde Rechtecke, flach, 4 pt Kante, Großbuchstaben; beim Drücken sinken sie ein.
3. **Karten und Kacheln:** 2 pt Rand + 4 pt Kante statt weicher Schatten (18 Stellen umgestellt, `bvCard`, `bvTile`, `TileButtonStyle`).
4. Fortschrittsbalken 16 pt mit Glanzstreifen, Sprechblasen mit Rand, flache Tab-Leiste mit blauem Rahmen, Weg-Knoten und Einheiten-Banner flach.

**Lektion:** große Aufgabenzeile, Figur mit Sprechblase (tippen = vorlesen, Mund bewegt sich), nummerierte Antwortkacheln, Wortbank auf Heftlinien, „Tippen und sprechen“-Kachel, „Weiß nicht“ als Knopf, neue Rückmeldeleiste (Lob wechselt), Abbrechen-Blatt mit traurigem Piks und Prozent-Angabe, Combo-Anzeige „5 richtig in Folge“.

**Neu: Pilz-Laden** (Kopfleiste Pilze, Aufgaben, Profil): Winterschlaf 30 Pilze, Lichtstrahl 15 Min. ×1,5 XP für 20 Pilze (höchstens 30 Min. im Voraus).
**Weitere:** Aufgaben-Balken mit „3 / 5“, Profil mit 6 Kacheln und allen Tieren, Begrüßung mit hüpfender Tier-Reihe.

**Geprüft (Linux):** Syntax 136 Dateien 0 Fehler; Typprüfung Core/Domain/AI/Services 0 Fehler; `run_logic.sh` 118 Prüfungen grün (neu: Laden, Figuren je Fach); SVG-Test 168 Grafiken, 167 pixelgleich mit Chromium (ic-info 4 Pixel wie bisher).
**Nicht geprüft:** alle SwiftUI-Änderungen nie kompiliert und nie auf dem Gerät gesehen (Farben, Knöpfe, Kacheln, Figur-Sprechblase, Laden, Abbrechen-Blatt, Animation der neuen Tiere). Die Duolingo-Screenshots selbst habe ich ohne Browser nicht gesehen, nur Beschreibungen und Messwerte.

---------------------------------------------------------------------------
## 16. Version 5 (29.11.2026): nach deinen 54 Duolingo-Screenshots
Jedes Bild angesehen; Auswertung Bild für Bild in `docs/REFERENZ_DUOLINGO.md` (Tabelle am Ende). Übernommen sind Bewegungs- und Aufbau-Prinzipien, keine Figuren, Logos oder Grafiken.

**Figuren (plastisch statt flach)**
1. Neuer Zeichenstil (`tools/art/vol.py`): jede Form dreistufig (Schatten-Sichel, Grund, Lichtfleck), Konturlinie in einer dunkleren Stufe derselben Farbe, konische Arme mit Pfoten, große Augen mit Stern-Glanz.
2. **Piks neu, von der Seite** wie das Original: runde Stachel-Masse mit nach hinten gekämmten Spitzen, spitze Schnauze mit Kugelnase, großes Auge, Ohr, Arme, Füße; erhobener Arm kommt hinter dem Kopf hervor. Gleiche Ebenen wie die anderen Tiere, dadurch volle Animation (Stacheln atmen/sträuben sich, Ohr zuckt, Kopf nickt, Mund spricht, Blinzeln).
3. Flitz, Bär, Fuchs und die 6 anderen im selben plastischen Stil (`characters_v5.py`, nutzt Aufbau und Posen aus v4).

**3D-Truhen** (`chest_v5.py`): eigene Truhe in 3/4-Ansicht mit gewölbtem Deckel, Metallbändern mit Nieten, rundem Schloss (episch/mega mit Edelstein). **Öffnen:** Truhe duckt sich, zittert stärker, Naht blitzt, Deckel fliegt hoch, dreht sich und federt zurück, Truhe streckt sich, Funken steigen auf, Eicheln fliegen in Bögen zum Zähler, der bei jeder Ankunft hüpft.

**Runde Flamme** (`flame_v5.py`, aus: `flame-off.svg`): dicker runder Bauch, drei runde Zungen, Verlauf, heller Kern. **Serie:** Tage poppen nacheinander, graue Flamme duckt sich, zündet mit Strecken und halber Drehung, wippt nach, Funken steigen, die Zahl rollt Ziffer für Ziffer hoch und hüpft, heute bekommt den Haken. Eine exakte Kopie der Duolingo-Flamme baue ich weiterhin nicht.

**Animationen**
1. Lektion: Combo-Etikett reitet auf der Balkenspitze, Balken ab 5 in Folge türkis-blau, Funkenkranz an der Spitze bei jedem Fortschritt; Wortbank behält Lücken, Wörter fliegen zwischen Bank und Linie; Rückmeldeleiste: Symbol dreht sich ein, Überschrift springt, Glanzstreifen, ab 5 in Folge eigener Combo-Stil; Zwischenruf („Unglaublich!“) nach 3 richtigen in Folge mit zuckenden Blitzen; Piks schaut vor der Fehler-Wiederholung schräg vom Rand herein.
2. Abschluss: fehlerfrei → türkises Band schießt durchs Bild, Piks fliegt als Sticker darauf; Ergebnis-Karten fallen nacheinander ein, kippen und wippen nach.
3. Weg: Popover in Einheitsfarbe (Lichtstrahl: lila) springt aus dem Knoten, Start-Knopf mit wanderndem Glanz. Aufgaben: geschaffte Zeilen golden mit Glanz. Lichtstrahl-Feier lila.

**Geprüft (Linux):** Syntax 137 Dateien 0 Fehler; Typprüfung Core/Domain/AI/Services 0 Fehler; `run_logic.sh` 118 grün; SVG-Test 169 Grafiken, 167 pixelgleich (ic-info 4 Pixel, flitz-think 2 Pixel).
**Nicht geprüft:** SwiftUI nie kompiliert, keine Animation je auf dem iPad gesehen (Zeiten und Federwerte sind gesetzt, nicht am Gerät abgestimmt).

---------------------------------------------------------------------------
## 17. Version 6 (29.11.2026 abends): „alles exakt im Duolingo-Stil, mit meinen Funktionen und Wald-Stil“
Grundlage: alle 54 Screenshots einzeln vermessen (`docs/REFERENZ_V6.md`, Farben nach Umrechnung Display P3 → sRGB),
Design-Werte in `docs/DESIGN_V6.md`, Plan und Stand in `docs/V6_PLAN.md`. Keine Duolingo-Figuren, -Logos, -Flamme oder -Truhen kopiert.

**Figuren: 4 Agenten, 4 Versionen, beste gewählt**
1. Runde 1 (A1–A4) verworfen. Runde 2 nach deinem Wunsch „Igel von der Seite, mehr im Stil des Duolingo-Vogels“:
   2 Sonnet- und 2 Haiku-Agenten zeichneten je alle 10 Tiere. Gewählt: **B2** (Sonnet, „mit Haltung“) – Vergleichsbild `VERGLEICH_runde2.png`.
2. B2 bekam danach: Blaumeise eindeutiger (weiße Wangen, Augenstreif, Kragen), Piks' Vorderpfote, **8 Stimmungen** je Tier
   (idle, blink, happy, cheer, sad, think, sleep, zap) im Teile-Vertrag der App (Kopf, Augen, Pupillen, Mund, Arme, Ohren, Schwanz, Effekte).
3. Daraus erzeugt: Sticker (heller Rand, für „Perfekte Lektion“), Statuen (gesperrte Figuren am Weg), 11 Avatare, Drehpunkte
   (`tools/art/chars_b2/`, `tools/art/integrate_chars_v6.py`). Pupillen verschwinden jetzt beim Blinzeln mit.

**Bildschirme (alle nach Referenz-Maßen)**
1. Schrift M PLUS Rounded 1c (OFL) + Fredoka (Sticker-Schrift); Farben und Maße 1:1 gemessen.
2. Lernweg: Münz-Knoten 70 × 57 + Lippe 7,5, Ring, START-Blase, Popover, Banner 75 pt, Figuren auf Scheiben, Statuen;
   erledigter Knoten springt nach der Lektion hoch und glänzt, dann rollt der Weg zum nächsten.
3. Kopf- und Tab-Leiste, Rückmeldeleiste (grün/rot/Combo-Cyan), Lektionskopf (Balken 17 pt, „COMBO x27“), Wortbank (Kacheln 19 pt, Lippe 5),
   großer Sprech-Knopf 187 × 87 mit Wellenform, Piks schaut vom Rand herein.
4. Abschluss: Überschrift 37 pt, Karten 102 × 86 (XP, Genauigkeit, Zeit), „Teilen“ + „XP abholen“, Aufgaben als pinke Missions-Leisten mit Truhe
   und gelber Glanzkarte.
5. Serie: graue Flamme liegt gestaucht, Farbe fließt von unten ein, streckt sich, Zahl rollt; Wochenkarte; nächste Serien-Truhe.
6. Truhe: Vollbild in Seltenheitsfarbe, „Zum Öffnen antippen!“, Truhe springt, Licht von oben, Lichtkegel, „+10 XP“ als Sticker-Schrift.
7. Lichtstrahl-Boost lila mit Blasen und eigenem Lichtglas; „Perfekte Lektion!“ mit Band und Piks-Sticker; Combo-Blitz;
   Zwischenbild „Unglaublich!“; Liga-Tabelle mit Medaillen und Aufstiegszone; Profil; Kurs-Umschalter mit Fach-Kacheln; grünes Startbild.
8. App-Symbol neu: Piks-Gesicht von vorn auf Grün (flach, wie das Startbild).

**Vorschau ohne Xcode:** `v6_vorschau.png` und `v6_vorschau_2.png` (HTML-Nachbau mit denselben Grafiken und Werten,
`tools/preview/v6_preview.py`). Das ist nicht die App selbst.

**Geprüft (Linux):** Syntax 138 Dateien 0 Fehler; Typprüfung Core/Domain/AI/Services 0 Fehler; `run_logic.sh` 118 grün;
SVG-Test 216 Grafiken, 210 pixelgleich, 6 mit 1–4 Pixeln Abweichung; alle Grafik-Namen im Code existieren; alle Aufrufe eigener Views
haben gültige Parameter (eigenes Prüfskript).
**Nicht geprüft:** SwiftUI nie kompiliert (kein Mac), keine Animation auf dem iPad gesehen, Figuren-Stimmungen nur als Bilder geprüft.

### 17.1 Nachbesserung (30.11.2026 morgens, nach deinem Feedback)
1. **Flamme** aus echten Bézier-Pfaden statt Kreis + Dreiecke, mit **2 Flammenenden** (auch das Flammen-Symbol).
2. **Truhen** an den Missions-Leisten stehen jetzt neben der Leiste, nicht mehr darauf.
3. **Startbild** weiß statt grün (Wortmarke grün).
4. **Combo-Blitz** dünn und verästelt: gezackter Hauptast (64 Stücke) plus 4 Nebenäste, gelber Saum, Cyan-Kern, weiße Mitte.
5. **Alle 10 Tiere neu** nach dem Skill „duolingo-character-style“, am Aufbau des Duolingo-Vogels orientiert (`tools/art/chars_v7.py`):
   runder Körper aus einem Stück, heller Bauch, große weiße Pillen-Augen mit Pupille oben, Gefühle nur über Lid- und Wangenschnitte,
   keine Augenbrauen, Arme als dicke Kapseln, Pillen-Füße, höchstens ein Zubehör, keine Umrisse, keine Kleinteile (keine Winkel-Linien
   auf dem Bauch, keine Pfoten-Zehen). Piks bleibt von der Seite. Übersicht: `docs/v6_bilder/tiere_v7_alle_stimmungen.png`.

### 17.2 Booster, Blitz, Liga (30.11.2026 abends)
1. **Lichtstrahl (XP-Booster):** lila Leiste unter der Kopfleiste mit Lichtglas, „×1,5 XP“ und sekundengenauer Restzeit (Balken schrumpft,
   Tippen öffnet den Laden); Lektionsbalken ist lila, solange er läuft; Feier-Bildschirm mit goldenem Zeit-Ring um das wackelnde Glas
   und „× 1,5“ als Sticker-Schrift.
2. **Combo-Blitz komplett blau** (Saum #1899D6, Kern #1CB0F6, Mitte #84D8FF), auch Kringel, Funkeln und die Blitze im Zwischenbild.
3. **Liga:** 7 eigene Abzeichen-Formen (Medaille, Schild, Flügel-Schild, Sechseck-Kristall, Tropfen-Juwel, Kronen-Kristall, Diamant mit
   Blättern); Kopf mit Abzeichen-Reihe (eigene groß und wippend, kommende grau mit Schloss); Abstandskarte aus echten Tabellenwerten
   („Noch 25 XP bis Platz 1“); Aufstieg mit Sticker-Schrift und Funkel-Ring.

### 17.3 XP-Münzen und Lichtstrahl-Gefäße (30.11.2026 abends)
1. **XP-Münze** (`xp.svg`, `il-xp.svg`): goldene Münze wie das Booster-Abzeichen gebaut (Rand, Innenkreis, weißer Blitz). Ersetzt die
   Eichel überall, wo XP angezeigt werden (Zähler, Abschluss-Karte, Truhen-Häufchen, Profil, XP-Aufgaben, Abzeichen „Hundert“).
2. **Gefäß je Dauer:** bis 10 Min. Reagenzglas (`il-flask-10`), bis 15 Min. Rundkolben (`il-flask-15`, Laden), länger das Lichtglas
   (`il-jar`). Gilt für Feier, Truhe, lila Leiste (nach Restzeit) und Banner am Weg.

### 17.4 XP-Münzen zum Einsetzen (30.11.2026 abends)
1. Münzen mit lila Rand, Münzkante und Blitz in der Mitte (ohne Sterne), Wert als Etikett unten: **×1,5 (oft, 60 %)**, **×2 (normal, 28 %)**, **×3 (selten, 10 %)**, **×5 (legendär, 2 %)**
   (`Domain/Coins.swift`, Bilder `il-coin-15/2/3/5.svg`, Übersicht `docs/v6_bilder/xp_muenzen.png`).
2. **Bekommen:** aus Truhen – Waldtruhe 25 %, selten 50 %, episch 80 %, Mega immer; der Wert wird nach den Gewichten gezogen.
   Die Truhe zeigt die gefundene Münze.
3. **Einsetzen:** im Start-Fenster eines Knotens am Lernweg auf die Münze tippen (nochmal tippen = zurück). Der Knopf zeigt die
   XP schon mit Münze. Die Münze gilt für genau die nächste Lektion und wird dabei verbraucht; mit Lichtstrahl multipliziert sich beides.
4. **Abschluss** zeigt „Münze ×2 eingesetzt“ und die Karte „XP mit Münze“. **Profil** zeigt den Vorrat.
5. Gespeichert in `state.json` (`ex.coins`, `ex.armedCoin`); ältere Spielstände laden weiter. 9 neue Logiktests (127 gesamt).

### 17.5 Figuren und Truhen nach Nils' Vorlagen (30.11.2026 abends)
1. Vorlagen (10 Figuren, 4 Truhen) liegen unverändert in `tools/art/vorlagen_nils/`. `tools/art/chars_v8.py` übernimmt jede Vorlage
   1:1 (alle Pfade und Farben, nur aufs 240er-Raster skaliert, Bodenschatten weg; `svgflat.py` rechnet Gruppen-Transformationen und
   Beschneidungen ein) und sortiert die Teile in den Teile-Vertrag (Kopf, Augen, Pupillen, Mund, Arme, Ohren, Schwanz, Füße).
2. 8 Stimmungen je Figur entstehen nur durch Augen (Lid-/Wangenschnitt, geschlossen, zugekniffen, kleine Pupillen), Mund,
   Armwinkel und Effekte; idle = Vorlage. Zähne (Nuss, Bruno, Hoppel) und Tildas Lider bleiben erhalten.
3. Truhen = Vorlagen (Wald, Selten, Episch, Mega) mit Deckel als eigenem Teil; Scharnier und Innenleben in `ChestView` angepasst.
4. Sticker, Statuen, Avatare und Drehpunkte neu erzeugt. Übersicht: `docs/v6_bilder/tiere_v8_alle_stimmungen.png`.

### 17.6 Serien-Flammen nach Nils' Vorlage (streak-v2-auswahl.svg)
- Vorlage liegt unverändert in `tools/art/vorlagen_nils/streak-v2-auswahl.svg`; `python3 -I tools/art/flame_v7.py VORLAGE OUTDIR` erzeugt daraus flame (orange-u1), flame-red (original-u2), flame-magic (magie-nacht), flame-frost (eis-flamme), flame-off (u2 in Grau) und il-flame / il-flame-red / il-flame-magic.
- Magie-Flamme an besonderen Serienzahlen: 5, 10, 25, 40, 50, 75, danach jede volle 50 (`Domain/StreakMagic.swift`, Logiktest 19). Rot, sobald 5 oder mehr Tage am Stück ohne Eis-Tag gelernt wurden (`AppStore.cleanRun`, `StreakFlame`); ein vom Winterschlaf geretteter Tag setzt die Zählung zurück. Magie geht vor Rot, sonst orange.
- Kopfleiste, Profil, Serien-Sheet und Serien-Bildschirm nehmen Symbol, Schriftfarbe und Zahl-Verlauf aus `FlameTone` (FlameView.swift).
- Einzige Abweichung von der Vorlage: der weiche Schein um den Kern (feGaussianBlur) ist durch zwei vergrößerte, halb durchsichtige Kopien ersetzt.

### 17.7 Animationen v7 (jede einzeln, docs/ANIMATIONEN.md)
- Jede Animation hat einen eigenen Ablauf nach echtem Vorbild bzw. Duolingo-Rhythmus; alles auf einer Uhr (`TimelineView` + `Motion.spring/window/noise/squash/arc`, neu in Motion.swift).
- Serie: `FlameIgnition` (Funke → welliges Feuer → Hochschießen → Kern → Glut), `RollingNumber` (Zählwerk), Wochenpunkt füllt/Haken/Hüpfer; `FlameView` flackert mit Rauschen und Auflodern; `FrostFlameIn` im Rettungsfenster.
- Lektion: Combo-Blitz (Leitblitz in Stufen, Einschlag, Nachflackern, COMBO fliegt aus dem Einschlag), Perfekt-Band (rollt ab, Sticker klatscht, Zeilen stempeln), Anfeuern (Sprung + Landung), Reinschauen (seitlich, Kopf zuerst), Fortschritt, Sprechen-Pegel, Antwort-Leiste mit Kopfschütteln.
- Belohnungen: Truhe (rütteln ×3, Sprung, Deckel am Scharnier, Landung, Licht), Münzhaufen geworfen, `StampIn`, Konfetti mit Luftwiderstand, Funkeln, Lichtstrahl (Wurf + Schwappen), Münze werfen, Gold-Glanz, Booster-Leiste gleichmäßig.
- Figuren: Atmen ungleichmäßig + Kopf verzögert, Blinzeln 2–6 s, Hüpfer beim Stimmungswechsel; Startbild, Liga-Aufstieg (Medaillen-Drehung), Liga-Schweben, Pfad-Knoten-Feier, Knopf federt.
- Vorschau: `tools/preview/anim_previews.py` (gleiche Formeln, `anim_curves.py`) → Abschnitt „Animationen“ der Übersichts-SVG; Prüfwerkzeug `tools/preview/anim_filmstrip.py` (Einzelbilder zu festen Zeiten).

### 17.8 Figuren v9: 3D-Modelle statt Einzelzeichnungen (07.12.2026)
Auftrag: Figuren so gebaut wie Duolingos Eule (viele übereinanderliegende, organische Vektorflächen, von vorn symmetrisch, von allen
Seiten zeigbar, viele Ausdrücke und Animationen), aber mit unseren 10 Tieren, ihren Farben und Merkmalen – keine Eule, keine Kopie.
1. **Ein 3D-Modell je Figur** (`tools/art/chars_v9.py`): Körper, Kopf, Ohren, Schnauze, Arme/Flügel, Füße, Schwanz, Stacheln, Panzer
   sind weiche Körper (Superellipsen-Querschnitte). Augen, Maske, Bauch, Streifen, Schattierung liegen als „Abziehbilder“ auf der
   Oberfläche. Farben stammen aus Nils' Vorlagen (`tools/art/vorlagen_nils/`).
2. **Eigener Zeichner** (`tools/art/puppet3d.py`, nur numpy + shapely + scipy): dreht das Modell, schneidet Verdecktes weg, vereinigt je
   Farbe zu einer Fläche und legt Bezier-Kurven durch den Umriss (Ecken bleiben Ecken). Ergebnis sind normale flache SVG-Ebenen in
   Maler-Reihenfolge – kein 3D zur Laufzeit. Das Gesicht dreht sich etwas langsamer als der Kopf, damit beide Augen länger sichtbar sind
   (Zeichentrick-Regel), Licht kommt immer von oben links (ein Schatten-Ton je Farbe).
3. **Ausgabe je Figur:** 16 Ausdrücke von vorn mit Teile-Vertrag (idle, blink, happy, cheer, sad, think, sleep, zap, **neu:** proud, love,
   laugh, wow, angry, wink, shy, wave) · 24 Rundum-Ansichten alle 15° (`-turn-00 … -23`, Feld 320×240) · 4 Posen aus anderen
   Blickwinkeln (`-pose-jump/fly/run/peek`) · Sticker, Statue, Avatar. `piks-face`/`il-piks`/`avatar-10` zeigen den neuen Piks-Kopf.
4. **App:** `MascotMood` hat 8 neue Stimmungen mit eigener Bewegung (Stolz: Brust schwillt; Verliebt: wiegen + Herzen steigen; Lachen:
   schütteln; Staunen: Hüpfer; Sauer: zittern + stampfen; Zwinkern, Verlegen, Winken). Neu: `MascotTurnView` (fester Winkel),
   `MascotTurntable` (mit dem Finger drehen, läuft aus, rastet auf 15° ein, dreht sich beim Figurenwechsel einmal), `MascotPoseView`.
   Im Profil steht die Begleit-Figur jetzt auf dem Drehteller. Drehpunkte: `tools/art/rig_v9.json` → `MascotRig.swift`.
5. **Neu erzeugen:** `python3 -I tools/art/chars_v9.py all OUT --pitch` (ca. 30 min auf 2 Kernen) →
   `python3 -I tools/art/integrate_chars_v9.py OUT BetterVok/Resources/Art tools/art/rig_v9.json` →
   `python3 -I tools/art/make_rig_swift.py BetterVok/Sources/Art/MascotRig.swift`.
   Betrachter zum Anfassen (eine Offline-HTML, alle Winkel inkl. von oben/unten, alle Ausdrücke animiert):
   `python3 -I tools/preview/figuren_viewer.py OUT figuren.html`. Übersichten: `docs/v6_bilder/figuren_v9_*.png`.
5b. **Einbau (08.12.):** `PiksQuerView` (Igel quer, zwei Schrittbilder + Wippen) läuft im „Willkommen zurück“-Bildschirm von links ins Bild,
   bremst ab und winkt (Stimmung `wave`). Perfekte Lektion: Piks zeigt jetzt `proud` statt `cheer`. `MascotPoseView` ist vorbereitet, noch nicht eingebaut.
6. **Grenzen:** Ansichten von oben/unten gibt es nur im Betrachter (nicht in der App, spart ca. 12 MB). Zwischen zwei Rundum-Bildern
   wird nicht überblendet (15°-Schritte). Die bewegten Ausdrücke gibt es nur von vorn; gedreht steht die Figur still.
