# KI-Schicht (Sources/AI)

Nichts hiervon wurde compiliert (kein Swift-Compiler in der Entwicklungsumgebung). Alle Paket-APIs sind aus dem Gedächtnis geschrieben.

## Dateien
- `EngineStore.swift`: `EngineStore: EngineProviding`. Auswahl, BYOK-Anbieter (UserDefaults), Schlüssel-Status (Keychain), Download-Status. Zusatz: `refreshAvailability()`.
- `AppleEngine.swift`: `AppleEngine` (FoundationModels, iOS 26+, hinter `#if canImport` und `@available`) und der versionsfreie Zugang `AppleIntelligence.isAvailable` / `.makeEngine()`. `maxTokens` wird für Apple nicht ausgewertet.
- `MLXEngine.swift`: `MLXEngine` (LLMEngine), `MLXModelHub` (Cache, Laden, Löschen), `MLXBridge` (einziger Kontaktpunkt zum Paket mlx-swift-examples).
- `ByokEngine.swift`: Anthropic / OpenAI / Gemini per URLSession. Modellnamen in `ByokModels`. `stream()` ist vereinfacht (ganze Antwort, dann wortweise ausgeben).
- `KeychainStore.swift`: Service `com.nilsreimann.bettervok.byok`, Account = `BYOKProvider.rawValue`.
- `LessonAI.swift`: `makeVocab`, `explain`, `parseVocab` (erst Regeln, KI nur bei weniger als 3 Paaren).

## Pakete und APIs
- Pakete: `MLXLLM`, `MLXLMCommon` (mlx-swift-examples ab 2.29.1). Systemframeworks: `FoundationModels` (optional), `Security`, `Combine`.
- Nur in `MLXBridge` benutzt: `ModelConfiguration(id:)`, `LLMModelFactory.shared.loadContainer(configuration:progressHandler:)`, `ModelContainer.perform`, `UserInput(messages:)`, `context.processor.prepare(input:)`, `GenerateParameters(temperature:)`, `MLXLMCommon.generate(input:parameters:context:didGenerate:)`, `context.tokenizer.decode(tokens:)`.

## Verhalten
- Gemma/Qwen: ein Modell gleichzeitig im Speicher. Status "bereit" kommt aus einem UserDefaults-Flag, das nach erfolgreichem Laden gesetzt wird (Schlüssel `bettervok.model.ready.<kind>`).
- Qwen3: "/no_think" wird an die letzte Nutzernachricht gehängt, `<think>…</think>` wird aus der Ausgabe entfernt.
- Modell löschen: entfernt `huggingface/models/<id>` unter Documents, Caches und Application Support. Wenn die Paketversion woanders speichert, bleiben Dateien liegen, Flag und Status werden trotzdem zurückgesetzt.
- Token-Limit im lokalen Modell: Abbruch im Callback, sobald `tokens.count >= maxTokens`.

## Ungetestet / Risiken
- Exakte Signaturen von `MLXLMCommon.generate` (Callback-Rückgabe `GenerateDisposition`, kumulative Token-Liste), `UserInput(messages:)` und `perform`.
- Speicherort des Modell-Caches (siehe oben); iOS kann Caches/ leeren, das Flag bleibt dann gesetzt und das Modell wird beim ersten Chat neu geladen.
- FoundationModels: `streamResponse(to:)` mit `snapshot.content` (kumulativer Text).
- Nicht getestet: reale API-Antworten der Anbieter, Download auf Gerät, Speicherverbrauch.
