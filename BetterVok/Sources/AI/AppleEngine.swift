import Foundation
#if canImport(FoundationModels)
import FoundationModels
#endif

// ============================================================================
// Apple Intelligence (FoundationModels, iOS 26+). Alles, was FoundationModels
// anfasst, steht hinter `#if canImport(FoundationModels)` und `@available(iOS 26.0, *)`.
// Von außen (EngineStore) wird nur `AppleIntelligence` benutzt; das ist auf jeder
// SDK-/OS-Version kompilierbar.
// ============================================================================

#if canImport(FoundationModels)

@available(iOS 26.0, *)
struct AppleEngine: LLMEngine {
    var kind: EngineKind { .apple }
    /// Apples System-Modell ist ein reines Text-Modell: kein Bildverständnis (Fotos liest die Texterkennung).
    var supportsVision: Bool { false }

    private static let defaultInstructions = "Du bist ein hilfreicher Lern-Assistent. Antworte knapp und auf Deutsch."

    /// System-Nachrichten werden zu `instructions`, der Rest zu einem zusammengesetzten Prompt.
    private static func compose(_ messages: [ChatMessage]) -> (instructions: String, prompt: String) {
        let systemParts = messages.filter { $0.role == .system }.map { $0.content }
        let instructions = systemParts.isEmpty ? defaultInstructions : systemParts.joined(separator: "\n\n")
        let rest = messages.filter { $0.role != .system }
        if rest.isEmpty { return (instructions, "Hallo") }
        if rest.count == 1 { return (instructions, rest[0].content) }
        var lines: [String] = []
        for message in rest {
            let speaker = message.role == .user ? "Nutzer" : "Assistent"
            lines.append("\(speaker): \(message.content)")
        }
        lines.append("Antworte als Assistent auf die letzte Nutzernachricht.")
        return (instructions, lines.joined(separator: "\n"))
    }

    /// Hinweis: `maxTokens` wird hier bewusst nicht an die API gereicht (einfachste sichere Form).
    func generate(_ messages: [ChatMessage], maxTokens: Int) async throws -> String {
        let parts = AppleEngine.compose(messages)
        do {
            let session = LanguageModelSession(instructions: parts.instructions)
            let response = try await session.respond(to: parts.prompt)
            return response.content
        } catch let error as CancellationError {
            throw error
        } catch {
            throw EngineError.badResponse(error.localizedDescription)
        }
    }

    func stream(_ messages: [ChatMessage], maxTokens: Int) -> AsyncThrowingStream<String, Error> {
        let parts = AppleEngine.compose(messages)
        return AsyncThrowingStream<String, Error> { continuation in
            let task = Task {
                do {
                    let session = LanguageModelSession(instructions: parts.instructions)
                    var emitted = ""
                    // Jedes Snapshot enthält den bisherigen Gesamttext; wir liefern nur das neue Stück.
                    for try await snapshot in session.streamResponse(to: parts.prompt) {
                        let full = snapshot.content
                        if full.hasPrefix(emitted) {
                            let delta = String(full.dropFirst(emitted.count))
                            if !delta.isEmpty { continuation.yield(delta) }
                        } else if !full.isEmpty {
                            continuation.yield(full)
                        }
                        emitted = full
                    }
                    continuation.finish()
                } catch is CancellationError {
                    continuation.finish()
                } catch {
                    continuation.finish(throwing: EngineError.badResponse(error.localizedDescription))
                }
            }
            continuation.onTermination = { _ in task.cancel() }
        }
    }
}

#endif

/// Versionsunabhängiger Zugang zu Apple Intelligence.
enum AppleIntelligence {
    /// true nur auf iOS 26+, mit FoundationModels-SDK und wenn das System-Modell bereit ist.
    static var isAvailable: Bool {
        #if canImport(FoundationModels)
        if #available(iOS 26.0, *) {
            if case .available = SystemLanguageModel.default.availability {
                return true
            }
        }
        #endif
        return false
    }

    /// Engine oder nil, wenn Apple Intelligence nicht verfügbar ist.
    static func makeEngine() -> LLMEngine? {
        #if canImport(FoundationModels)
        if #available(iOS 26.0, *) {
            if isAvailable { return AppleEngine() }
        }
        #endif
        return nil
    }
}
