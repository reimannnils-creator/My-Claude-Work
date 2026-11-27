# Agent A: Bericht (Logik, KI, Dienste)

Stand: 40 Swift-Dateien, 9644 Zeilen in `Sources/AI`, `Sources/Domain`, `Sources/Services`. Dazu 13 Dateien (Prüfskripte, Spiegel, Referenz) in `tools/agent_a_tests/`.

## Prüfungen (ehrlich)
- Es gab keinen Compiler und kein Gerät. Nichts wurde gebaut, nichts lief auf einem iPhone oder iPad.
- `python3 -I tools/swiftcheck.py BetterVok/Sources`: 0 Fehler (nur Syntax per tree-sitter).
- Domain gegen den HTML-Prototyp: Node-Referenz (`js_reference.js`) und Python-Spiegel der Swift-Logik (`swift_mirror.py`): Hash (FNV-1a), Zufall (mulberry32, UInt32-Umlauf), Liga, Urteil (`judge`), Lektionsbau, Wortpaar-Parser: `compare_domain.py` meldet 0 Abweichungen. Nur die Sortierung bei Gleichstand (ICU-Vergleich) ist angenähert.
- Weitere Python-Prüfungen der reinen Logik (gegen Spiegel oder gegen Node): JSON-Reparatur (15), Layout-Analyse von Texterkennung (22), Kurs-Qualitätsprüfung (17), Einheiten-Bildung (9), erzeugte Töne (Spitze, Ende bei 0), Sprachmodus-Muster aus `VoiceRules.swift` gegen die Original-Regexe aus `hub.js` (598 Vergleiche, 0 Abweichungen), die 7 Englisch-Fehlermuster (`EN_FIX`) gegen `data.js`. Die Spiegel sind von Hand geschrieben: sie prüfen die Regeln, nicht den Swift-Compiler.
- `check_protocols.py`: Jedes Mitglied der 10 Protokolle (AppStoring, LessonRunning, ExerciseAIProviding, CourseBuilding, SpeechSynthesizing, Dictating, VoiceChatting, Feedbacking, Notifying, EngineProviding) kommt in der umsetzenden Klasse vor (Namensabgleich, kein Typtest).
- Doppelte Typnamen auf oberster Ebene über alle Quellen (auch B): keine.

## Dateien
| Datei | Zeilen | Inhalt |
|---|---:|---|
| `AI/EngineStore.swift` | 356 | Engine-Auswahl, 14 BYOK-Anbieter, Schlüssel, Download-Status |
| `AI/ByokEngine.swift` | 729 | Anthropic, Gemini, OpenAI-kompatibel; SSE-Streaming, Bilder, Fehlertexte, `ThinkTagFilter` |
| `AI/ByokDefaults.swift` | 167 | URLs, Standardmodelle, Vorschläge, Schlüssel-Hinweise, Bild-Annahme |
| `AI/PhotoPrep.swift` | 50 | Foto aufrecht, verkleinert, JPEG (ImageIO) |
| `AI/AppleEngine.swift` | 108 | Apple Intelligence (FoundationModels) |
| `AI/MLXEngine.swift` | 282 | Gemma 3 1B, Qwen3 0.6B lokal |
| `AI/KeychainStore.swift` | 49 | Schlüssel in der Keychain |
| `Domain/AppStore.swift` | 994 | App-Zustand, XP, Serie, Herzen, Quests, Liga, Abzeichen, Spiele, Kurse, Speichern |
| `Domain/AppState.swift` | 212 | Gespeicherter Zustand (tolerantes Codable) |
| `Domain/ContentStore.swift` | 277 | Feste Inhalte aus `content.json`, Beispielkurse |
| `Domain/LessonBuilder.swift` | 268 | Aufgaben bauen (`buildLesson`, `mcOpts`, Lücken, Satzbau) |
| `Domain/LessonSession.swift` | 430 | Lektionsablauf, Herzen, Combo, Abschluss |
| `Domain/AnswerJudge.swift` | 137 | `norm`, `judge`, Tippfehler, gesprochene Antworten |
| `Domain/LeagueEngine.swift` | 188 | Liga mit simulierten Mitspielern |
| `Domain/Quests.swift` | 139 | Tages-, Wochen-, Monatsaufgaben |
| `Domain/Calendar+Keys.swift` | 124 | Tages-/Wochenschlüssel |
| `Domain/NextStep.swift` | 57 | „Nächster Schritt“ |
| `Domain/Chests.swift` | 43 | Truhen-Seltenheit |
| `Domain/SRS.swift` | 36 | Leitner-Boxen |
| `Domain/Badges.swift` | 31 | Abzeichen |
| `Services/VoiceChatService.swift` | 1135 | Sprachmodus: Mikro, KI, Vorlesen, Aufgaben-Karten |
| `Services/VoiceRules.swift` | 171 | Regeln und Muster des Sprachmodus (ohne Zustand) |
| `Services/CourseBuilder.swift` | 513 | Foto/Text zu Kurs-Entwurf, Prüfung, Fallbacks |
| `Services/ExerciseAI.swift` | 488 | Hinweise, Warum, Bewertung, Beispielsätze, Fragen, Foto, Lesetext, Fehlermuster |
| `Services/OCRLayout.swift` | 393 | Layout aus Wortkästen: Spalten, Zeilen, Kopfzeile, Überschriften |
| `Services/CourseJSON.swift` | 370 | Robuster JSON-Parser für Modell-Antworten |
| `Services/DictationService.swift` | 270 | Spracherkennung (SFSpeechRecognizer + AVAudioEngine) |
| `Services/CourseAssembler.swift` | 230 | Entwurf zusammensetzen, Farbe, Sprache |
| `Services/CourseReview.swift` | 200 | Qualitätsprüfung der Karten |
| `Services/RuleCourse.swift` | 167 | Einheiten ohne KI |
| `Services/Feedback.swift` | 154 | Haptik und Töne |
| `Services/SpeechService.swift` | 171 | Vorlesen (AVSpeechSynthesizer) |
| `Services/NotificationService.swift` | 130 | Tägliche Erinnerung, „Serie in Gefahr“ |
| `Services/OCRReader.swift` | 121 | Vision-Texterkennung mit Wortkästen |
| `Services/CoursePrompts.swift` | 120 | Prompts für Struktur, Wiederholung, Ergänzung, Übersetzung |
| `Services/ToneSynth.swift` | 92 | Erzeugte Töne (PCM) |
| `Services/AppServices.swift` | 88 | Alle Dienste und ihre Verdrahtung |
| `Services/PairParser.swift` | 71 | Wortpaare aus Text (`parsePairs`) |
| `Services/AudioSessionCoordinator.swift` | 65 | Audio-Sitzung für Wiedergabe und Aufnahme |
| `Services/AITimeout.swift` | 18 | Zeitlimit für KI-Aufrufe |
| `AI/AI_NOTES.md` | | Notizen zur KI-Schicht |

## Vollständig (nach bestem Wissen, ungebaut)
- Alle Prototyp-Zahlen und -Regeln der Logik: XP, Serie, Herzen (10 min), Quests, Liga, Abzeichen, Truhen, Spiele-Pools, Lektionsbau, Urteil.
- Neu: Leitner-Wiederholung (fällige Karten), Fokus-Sprint, Mini-Lektion aus Schwächen, Sprech- und Diktat-Aufgaben, Fehlermuster-Analyse.
- Kurs aus Fotos und Text: Texterkennung mit Layout, KI-Struktur (Cloud mit Bildverständnis, sonst Text-KI), Regel-Fallback, Qualitätsprüfung. Roher OCR-Text wird nie angezeigt. `CourseDraft.notes` sagt ehrlich, wenn nur Texterkennung lief.
- 14 KI-Anbieter, Streaming, Bilder, deutsche Fehlertexte. Eine Engine fällt nie still aus: ohne KI greifen Regel-Antworten, die Oberfläche sieht das über `ai.isAIAvailable`.
- Sprachmodus mit echter KI im freien Gespräch; Aufgaben immer aus den Karten (geprüfte Lösungen).

## Abweichungen vom Prototyp (bewusst)
- Sprachmodus: Piks stellt gleich die erste Aufgabe und danach nach jeder Antwort die nächste (die Oberfläche hat keine Chips). Aufgabenarten: Entweder-oder, Auswahl aus vier, Eingabe, neu: Paare zuordnen. Dieselbe Karte kommt nicht zweimal hintereinander.
- Ein längerer Satz bei offener Aufgabe beendet die Aufgabe und wird als Frage beantwortet. Im Prototyp wurde er als falsche Antwort gewertet (vermutlich ein Fehler).
- Texte ohne „Demo“: Wo der Prototyp „Demo-KI“ sagt, steht „ohne KI-Modell“. „heißt :“ (Leerzeichen vor dem Doppelpunkt, nur bei Fach-Karten) ist korrigiert.
- Sprachmodus zählt auch Wiederholungs-Boxen (Leitner) und Fehlerliste wie eine Lektion.

## Bekannte Lücken
1. Nichts gebaut oder gelaufen. Die Texterkennung ist nur an erfundenen Wortkästen geprüft (Spalten-Schwellen 1,3 × Wortgröße, Zeilen 0,55 × Höhe sind geschätzt). Echte Heft- und Handschrift-Fotos fehlen.
2. Prompts für Kurs-Struktur sind nicht gegen echte Modelle getestet. Kleine lokale Modelle bekommen kürzere Stücke (25 Zeilen) und fallen schnell auf Regeln zurück.
3. Bildverständnis nur mit „Eigener Schlüssel“ und gesetztem Bild-Schalter. Apple Intelligence und Gemma/Qwen lesen nur Text.
4. Sprachmodus: Antworten kommen komplett statt gestreamt, kein automatisches Wieder-Zuhören nach der Frage, kein Halten-zum-Sprechen in der aktuellen Oberfläche (`releaseMic()` ist vorbereitet).
5. Erinnerungen: höchstens 7 Tage im Voraus. Sie werden bei jedem Aufruf von `schedule` neu geplant (B ruft das in `MainTabView`), nicht im Hintergrund.
6. Liga-Gleichstand: ICU-Sortierung nur angenähert.
7. Austausch von Kursen (JSON, CSV, Anki) liegt bei B in `Features/Course/CourseTransfer.swift`; ich habe nichts Doppeltes gebaut.
8. Töne sind erzeugt, nie gehört. Lautstärke und Klang sind ungeprüft.

## Riskante APIs (zuerst prüfen, wenn der Build rot ist)
1. Spracherkennung: `AVAudioApplication.requestRecordPermission()` und `.shared.recordPermission` (iOS 17), `SFSpeechRecognizer`, `requiresOnDeviceRecognition`, `SFSpeechAudioBufferRecognitionRequest`; der Tap-Block entsteht in einer `nonisolated static`-Fabrik, damit er nicht am MainActor hängt.
2. Texterkennung: `VNRecognizeTextRequest` (`supportedRecognitionLanguages()`, `automaticallyDetectsLanguage`, `candidate.boundingBox(for:)`), `NLLanguageRecognizer.languageConstraints`.
3. `URLSession.bytes(for:)` mit `.lines` für SSE; Gemini-Header `x-goog-api-key`; Anthropic-Bild-Block.
4. `AVAudioEngine` + `AVAudioPlayerNode` mit selbst gebauten `AVAudioPCMBuffer` (Töne), Neustart bei `AVAudioEngineConfigurationChange`.
5. `UNCalendarNotificationTrigger` und `UNUserNotificationCenter.add` (async).
6. Isolation: Closures, die ein MainActor-Objekt in nicht isolierte Eigenschaften legt (`dictation.onFinished`, `store.ttsAvailable`, `store.sessionHook`, `voice.semanticGrader`). In Swift 5 meist nur Warnungen.
7. Tasks erfassen keine lokalen `var`s (an zwei Stellen als `let` kopiert). Wenn Xcode „captured var in concurrently-executing code“ meldet, dort nachsehen.
8. FoundationModels und MLX-Bridge (siehe `AI/AI_NOTES.md`).

## Zusätze, die B kennen sollte (nicht im Vertrag)
- `AppStore`: `sessionHook`, `awardChatXp()`, `lastXpExtendedStreak`, `contentStore`, `gamePool(_:preferShort:)`, `focusCards()`, `trainingCards()`, `refillCards(base:)`, `miniCards()`, `weekDots()`, `exportAllData()`, `importAllData(_:)`, `resetProgress(unitID:)`.
- `EngineStore`: `hasUsableEngine`, `hasVision`, `activeEngineName`, `refreshAvailability()`. `ByokDefaults`: `defaultModel`, `suggestedModels`, `keyHint`, `baseURLExample`, `requiresBaseURL`, `normalizedBaseURL`. `ByokEngine`: `ping()`, `setupProblem()`, `listModels()`.
- `DictationService`: `start(localeID:hints:)`, `onFinished`, `autoStopSilence`, `maxDuration`, `lastError`. `SpeechService`: `speakAndWait(_:lang:)`. `NotificationService`: `isAuthorized()`, `cancelAll()`.
- `VoiceChatService`: `mode`, `suggestions`, `results`, `openTurnID`, `notice`, `lastError`, `celebrations`, `lastVerdict`, `speaksAnswers` / `setSpeaksAnswers(_:)`, `canSpeak`, `autoContinue`, `inputPlaceholder`, `isOpen(turnID:)`, `isDone(turnID:)`. Details und Wünsche an den Koordinator: `docs/CONTRACT_CHANGES.md`.
- `AppServices` verdrahtet `store.ttsAvailable`, `store.micAvailable`, die KI-Bewertung in Lektionen und im Sprachmodus, `speech.rate` aus `profile.speechRate`. `engines` und `speech` melden Änderungen an `services` weiter; `dictation` und `voice` bewusst nicht (Pegel 20-mal pro Sekunde): diese beiden direkt beobachten.
