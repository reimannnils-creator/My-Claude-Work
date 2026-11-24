// AutoChain.swift – dauerhafte Modellkette: Stufe 1 (Planer) erstellt aus Nachricht und Anhängen eine
// Arbeitsanweisung und Material-Dateien, Stufe 2 (Antwortmodell) antwortet damit. Dazu: welches Modell real nachdenken kann.

import Foundation

/// Ergebnis von Stufe 1.
struct AutoChainPlan {
    struct File {
        var name: String
        var content: String
    }
    var prompt: String
    var files: [File]
    var notes: String

    /// Liest das JSON des Planers; fällt auf den reinen Text zurück, wenn kein gültiges JSON kam.
    static func parse(_ raw: String, fallback: String) -> AutoChainPlan {
        var text = raw
        if let r = text.range(of: "</think>") { text = String(text[r.upperBound...]) }
        if let s = text.firstIndex(of: "{"), let e = text.lastIndex(of: "}"), s < e,
           let j = JSONValue.parse(String(text[s...e])) {
            let p = (j["prompt"]?.string ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            var files: [File] = []
            for f in j["files"]?.array ?? [] {
                guard let n = f["name"]?.string?.trimmingCharacters(in: .whitespacesAndNewlines), !n.isEmpty,
                      let c = f["content"]?.string, !c.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { continue }
                files.append(File(name: n, content: c))
            }
            if !p.isEmpty { return AutoChainPlan(prompt: p, files: files, notes: j["notes"]?.string ?? "") }
        }
        let t = text.trimmingCharacters(in: .whitespacesAndNewlines)
        return AutoChainPlan(prompt: t.isEmpty ? fallback : t, files: [], notes: "")
    }
}

/// Ob ein Modell einen echten Denkmodus hat, den Lotse einschalten kann.
@MainActor
enum ThinkingSupport {
    static func status(_ ref: ModelRef?, store: AppStore) -> (available: Bool, note: String) {
        guard let ref else { return (false, "Kein Modell gewählt.") }
        if ref.isApple { return (false, "Das Apple-Modell hat keinen Denkmodus.") }
        if ref.isLocal {
            let ok = store.localModels.first { $0.id == ref.modelID }?.supportsThinking ?? false
            return ok
                ? (true, "Das lokale Modell denkt vor der Antwort in einem eigenen Abschnitt nach.")
                : (false, "Dieses lokale Modell hat keinen Denkmodus. Qwen3- und SmolLM3-Modelle können nachdenken.")
        }
        switch store.provider(ref.providerID)?.kind {
        case .anthropic?, .gemini?, .openrouter?:
            return (true, "Nutzt den Denkmodus des Anbieters (kostet mehr Token).")
        case .openai?:
            return OpenAIBackend.isReasoningModel(ref.modelID)
                ? (true, "Nutzt den Denkaufwand des OpenAI-Modells (kostet mehr Token).")
                : (false, "Dieses OpenAI-Modell hat keinen Denkmodus.")
        default:
            return (false, "Dieser Anbieter hat keinen Denk-Schalter. Reine Denkmodelle denken von selbst.")
        }
    }
}

extension ChatSession {
    static let autoChainID = "auto-chain"
}
