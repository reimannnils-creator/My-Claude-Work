# KI-Schicht (Sources/AI)

Nichts hiervon wurde compiliert (kein Swift-Compiler in der Entwicklungsumgebung). Alle Paket- und Framework-APIs sind aus dem Gedächtnis geschrieben.

## Dateien
- `EngineStore.swift`: `EngineStore: EngineProviding`. Auswahl, BYOK-Anbieter, Schlüssel-Status (Keychain), Download-Status. Je Anbieter überschreibt der Nutzer URL, Modell und Bild-Schalter (UserDefaults `bettervok.byok.<anbieter>.url|.model|.vision`). Zusätze: `hasUsableEngine`, `hasVision`, `activeEngineName`, `refreshAvailability()`.
- `ByokEngine.swift`: `ByokEngine: LLMEngine` für alle 14 Anbieter. Anthropic (`/v1/messages`, `x-api-key`, `anthropic-version: 2023-06-01`), Gemini (`generateContent` und `streamGenerateContent?alt=sse`, Schlüssel im Header `x-goog-api-key`), alle anderen OpenAI-kompatibel (`/chat/completions`). Echtes Streaming per `URLSession.bytes` und `bytes.lines` (nur `data:`-Zeilen). Bilder als Base64 (Anthropic/Gemini) oder `image_url` mit Data-URL. `ThinkTagFilter` entfernt `<think>…</think>` auch über Stückgrenzen. Deutsche Fehlertexte nach HTTP-Status und `URLError`; ein Wiederholungsversuch bei 429/503/529. Zusätze: `ping()`, `setupProblem()`, `listModels()`.
- `ByokDefaults.swift`: Standard-URL, Standardmodell, Modellvorschläge, Schlüssel-Hinweis, `guessVision(provider:model:)`, `normalizedBaseURL`. Lokale Anbieter (Ollama, LM Studio, eigener Server) brauchen eine URL; `isLocalNetwork` sagt, ob sie im Heimnetz liegt.
- `PhotoPrep.swift`: Foto aufrecht drehen, verkleinern, als JPEG kodieren (ImageIO). Gebraucht für Cloud-Bilder und die Texterkennung.
- `AppleEngine.swift`: `AppleEngine` (FoundationModels, iOS 26+, hinter `#if canImport` und `@available`) und der versionsfreie Zugang `AppleIntelligence.isAvailable` / `.makeEngine()`. `maxTokens` wird für Apple nicht ausgewertet. `supportsVision` = false.
- `MLXEngine.swift`: `MLXEngine` (LLMEngine), `MLXModelHub` (Cache, Laden, Löschen), `MLXBridge` (einziger Kontaktpunkt zum Paket mlx-swift-examples). `supportsVision` = false.
- `KeychainStore.swift`: Service `com.nilsreimann.bettervok.byok`, Account = `BYOKProvider.rawValue`.

`LessonAI.swift` ist weg. Seine Aufgaben stecken jetzt in `Services/` (`ExerciseAI`, `CourseBuilder`, `PairParser`).

## Regel für Bilder
`EngineStore.visionEngine()` liefert nur dann eine Engine, wenn bewusst „Eigener Schlüssel“ gewählt ist, der Anbieter eingerichtet ist und sein Bild-Schalter an ist. Fotos verlassen das Gerät also nie, ohne dass der Nutzer die Cloud gewählt hat. Apple und die lokalen Modelle verstehen keine Bilder: dort gibt es nur Texterkennung (Vision-Framework) plus Text-KI. Der Kurs-Entwurf sagt das ehrlich in `CourseDraft.notes`.

## Pakete und APIs
- Pakete: `MLXLLM`, `MLXLMCommon` (mlx-swift-examples ab 2.29.1). Systemframeworks: `FoundationModels` (optional), `Security`, `Combine`, `ImageIO`, `Vision`, `NaturalLanguage`.
- Nur in `MLXBridge` benutzt: `ModelConfiguration(id:)`, `LLMModelFactory.shared.loadContainer(configuration:progressHandler:)`, `ModelContainer.perform`, `UserInput(messages:)`, `context.processor.prepare(input:)`, `GenerateParameters(temperature:)`, `MLXLMCommon.generate(input:parameters:context:didGenerate:)`, `context.tokenizer.decode(tokens:)`.

## Info.plist (Koordinator)
Für Ollama und LM Studio über `http://` im Heimnetz: `NSAppTransportSecurity` mit `NSAllowsLocalNetworking = true` und `NSLocalNetworkUsageDescription` (Text auf Deutsch). Cloud-Anbieter laufen über https und brauchen nichts.

## Verhalten
- Gemma/Qwen: ein Modell gleichzeitig im Speicher. Status „bereit“ kommt aus einem UserDefaults-Flag, das nach erfolgreichem Laden gesetzt wird (Schlüssel `bettervok.model.ready.<kind>`).
- Qwen3: „/no_think“ wird an die letzte Nutzernachricht gehängt, `<think>…</think>` wird aus der Ausgabe entfernt.
- Modell löschen: entfernt `huggingface/models/<id>` unter Documents, Caches und Application Support. Wenn die Paketversion woanders speichert, bleiben Dateien liegen, Flag und Status werden trotzdem zurückgesetzt.
- Token-Limit im lokalen Modell: Abbruch im Callback, sobald `tokens.count >= maxTokens`.
- Zeitlimits der Dienste (`AITimeout`): lokale Modelle 90 s, Apple 45 s, Cloud 40 s. Danach greift der Offline-Fallback.

## Ungetestet / Risiken
- Exakte Signaturen von `MLXLMCommon.generate` (Callback-Rückgabe `GenerateDisposition`, kumulative Token-Liste), `UserInput(messages:)` und `perform`.
- Speicherort des Modell-Caches (siehe oben); iOS kann Caches leeren, das Flag bleibt dann gesetzt und das Modell wird beim ersten Chat neu geladen.
- FoundationModels: `streamResponse(to:)` mit `snapshot.content` (kumulativer Text).
- Reale API-Antworten der Anbieter (vor allem Gemini-SSE, OpenRouter, Perplexity, Fireworks), Download auf dem Gerät, Speicherverbrauch.
- `URLSession.bytes(for:)` und `AsyncBytes.lines` (iOS 15+): Zeilen kommen ohne Pufferverzögerung nur, wenn der Server `text/event-stream` liefert.
