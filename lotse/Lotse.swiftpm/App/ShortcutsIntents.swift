// ShortcutsIntents.swift – Bausteine für die Kurzbefehle-App (neu in 1.4.1):
//   „Modell fragen“  – Frage an ein Offline-Modell, das Systemmodell oder ein API-Modell, Antwort als Text.
//   ACHTUNG (Fehler 90626 beim Hochladen): In statischen App-Intent-Texten (Titel, Beschreibung, Parameter) darf das Wort „Apple“ nicht vorkommen.
//   „Bild erzeugen“  – Bild mit Image Playground, einem lokalen Bildmodell oder einem Bild-Anbieter (API), Ergebnis als Datei.
// Beide Bausteine erscheinen in der Kurzbefehle-App unter „Lotse“. Das Modell wird im Baustein ausgewählt.
// Offline-Modelle brauchen die Grafikeinheit; dafür holt der Baustein Lotse kurz in den Vordergrund.

import AppIntents
import Foundation
import UIKit
import UniformTypeIdentifiers

// MARK: - Auswahl: Text-Modelle

struct LotseModelEntity: AppEntity {
    static let typeDisplayRepresentation = TypeDisplayRepresentation(name: "Modell")
    static let defaultQuery = LotseModelQuery()

    /// "apple" | "local:<id>" | "api:<anbieter-id>|<modell>"
    var id: String
    var name: String
    var detail: String

    var displayRepresentation: DisplayRepresentation {
        DisplayRepresentation(title: "\(name)", subtitle: "\(detail)")
    }
}

struct LotseModelQuery: EntityStringQuery {
    func entities(for identifiers: [String]) async throws -> [LotseModelEntity] {
        let all = await LotseIntentSupport.textModels()
        return all.filter { identifiers.contains($0.id) }
    }

    func suggestedEntities() async throws -> [LotseModelEntity] {
        await LotseIntentSupport.textModels()
    }

    func entities(matching string: String) async throws -> [LotseModelEntity] {
        let all = await LotseIntentSupport.textModels()
        let q = string.trimmingCharacters(in: .whitespaces)
        if q.isEmpty { return all }
        return all.filter { $0.name.localizedCaseInsensitiveContains(q) || $0.detail.localizedCaseInsensitiveContains(q) }
    }
}

// MARK: - Auswahl: Bild-Modelle

struct LotseImageModelEntity: AppEntity {
    static let typeDisplayRepresentation = TypeDisplayRepresentation(name: "Bildmodell")
    static let defaultQuery = LotseImageModelQuery()

    /// "apple" | "local:<modell-id>" | "openai" | "gemini" | "xai" | "openrouter"
    var id: String
    var name: String
    var detail: String

    var displayRepresentation: DisplayRepresentation {
        DisplayRepresentation(title: "\(name)", subtitle: "\(detail)")
    }
}

struct LotseImageModelQuery: EntityStringQuery {
    func entities(for identifiers: [String]) async throws -> [LotseImageModelEntity] {
        let all = await LotseIntentSupport.imageModels()
        return all.filter { identifiers.contains($0.id) }
    }

    func suggestedEntities() async throws -> [LotseImageModelEntity] {
        await LotseIntentSupport.imageModels()
    }

    func entities(matching string: String) async throws -> [LotseImageModelEntity] {
        let all = await LotseIntentSupport.imageModels()
        let q = string.trimmingCharacters(in: .whitespaces)
        if q.isEmpty { return all }
        return all.filter { $0.name.localizedCaseInsensitiveContains(q) || $0.detail.localizedCaseInsensitiveContains(q) }
    }
}

enum LotseAspectOption: String, AppEnum {
    case square, portrait, landscape

    static let typeDisplayRepresentation = TypeDisplayRepresentation(name: "Bildformat")
    static let caseDisplayRepresentations: [LotseAspectOption: DisplayRepresentation] = [
        .square: "Quadrat",
        .portrait: "Hochformat",
        .landscape: "Querformat"
    ]

    var aspect: ImageAspect {
        switch self {
        case .square: return .square
        case .portrait: return .portrait
        case .landscape: return .landscape
        }
    }
}

// MARK: - Hilfsfunktionen (lesen die gespeicherten Einstellungen von Lotse)

@MainActor
enum LotseIntentSupport {
    /// Eigene Instanz der gespeicherten Daten; schreibt nichts zurück, außer erzeugte Bilder (Galerie).
    static func makeStore() -> AppStore { AppStore() }

    static func textModels() -> [LotseModelEntity] {
        let s = makeStore()
        var out: [LotseModelEntity] = []
        if AppleIntelligence.isAvailable {
            out.append(LotseModelEntity(id: "apple", name: "Apple Intelligence", detail: "Auf dem Gerät, offline"))
        }
        for e in s.localModels {
            out.append(LotseModelEntity(id: "local:" + e.id, name: e.displayName, detail: "Offline-Modell (\(e.engineLabel))"))
        }
        for p in s.providers where p.enabled && (!p.kind.needsKey || s.apiKey(for: p)?.isEmpty == false) {
            var ids = p.favoriteModels
            for m in p.models where !ids.contains(m) { ids.append(m) }
            for m in ids.prefix(60) {
                out.append(LotseModelEntity(id: "api:\(p.id)|\(m)", name: ModelCatalog.prettyName(m), detail: "API · \(p.name)"))
            }
        }
        return out
    }

    static func modelRef(_ id: String) -> ModelRef? {
        if id == "apple" { return .apple }
        if id.hasPrefix("local:") { return ModelRef(providerID: ModelRef.localProvider, modelID: String(id.dropFirst(6))) }
        if id.hasPrefix("api:") {
            let rest = String(id.dropFirst(4))
            guard let bar = rest.firstIndex(of: "|") else { return nil }
            return ModelRef(providerID: String(rest[..<bar]), modelID: String(rest[rest.index(after: bar)...]))
        }
        return nil
    }

    static func imageModels() -> [LotseImageModelEntity] {
        let s = makeStore()
        var out: [LotseImageModelEntity] = []
        if ImageGenerator.appleAvailable {
            out.append(LotseImageModelEntity(id: "apple", name: "Image Playground", detail: "Auf dem Gerät, offline"))
        }
        for m in LocalImageCatalog.installed() {
            out.append(LotseImageModelEntity(id: "local:" + m.id, name: m.name, detail: "Lokales Bildmodell, offline"))
        }
        let apis: [(ImageEngine, ProviderKind, String, String)] = [
            (.openai, .openai, "OpenAI", s.settings.imageModelOpenAI),
            (.gemini, .gemini, "Google Gemini", s.settings.imageModelGemini),
            (.xai, .xai, "xAI Grok", s.settings.imageModelXAI),
            (.openrouter, .openrouter, "OpenRouter", s.settings.imageModelOpenRouter)
        ]
        for (engine, kind, title, model) in apis where s.firstProvider(of: kind) != nil {
            out.append(LotseImageModelEntity(id: engine.rawValue, name: title, detail: "API · \(ModelCatalog.prettyName(model))"))
        }
        return out
    }

    static func needsForeground(textModel ref: ModelRef) -> Bool { ref.isLocal }
}

enum LotseIntentError: Error, CustomLocalizedStringResourceConvertible {
    case message(String)

    var localizedStringResource: LocalizedStringResource {
        switch self {
        case .message(let m): return "\(m)"
        }
    }
}

// MARK: - Baustein „Modell fragen“

struct AskLotseModelIntent: AppIntent {
    static let title: LocalizedStringResource = "Modell fragen"
    static let description = IntentDescription(
        "Schickt eine Frage an ein Offline-Modell, das Systemmodell des Geräts oder ein API-Modell in Lotse und gibt die Antwort als Text zurück.",
        categoryName: "Lotse"
    )
    /// Offline-Modelle brauchen die Grafikeinheit: dann holt der Baustein Lotse kurz in den Vordergrund.
    static var supportedModes: IntentModes { [.background, .foreground(.dynamic)] }

    @Parameter(title: "Modell", description: "Offline-Modell oder API-Modell. Leer = das Standardmodell von Lotse.")
    var model: LotseModelEntity?

    @Parameter(title: "Frage", inputOptions: String.IntentInputOptions(multiline: true))
    var prompt: String

    @Parameter(title: "Anweisung", description: "Optional: wie das Modell antworten soll (z. B. „Antworte kurz auf Deutsch“).", default: "")
    var instruction: String

    static var parameterSummary: some ParameterSummary {
        Summary("\(\.$prompt) an \(\.$model) fragen") {
            \.$instruction
        }
    }

    @MainActor
    func perform() async throws -> some IntentResult & ReturnsValue<String> {
        let store = LotseIntentSupport.makeStore()
        let wanted: ModelRef? = model.flatMap { LotseIntentSupport.modelRef($0.id) } ?? store.effectiveDefaultModel
        guard let ref = wanted else {
            throw LotseIntentError.message("In Lotse ist noch kein Modell eingerichtet. Öffne Lotse und wähle unter Einstellungen ein Modell.")
        }
        guard store.isUsable(ref) else {
            throw LotseIntentError.message("Das Modell „\(store.displayName(ref))“ ist nicht verfügbar (Schlüssel, Download oder Apple Intelligence prüfen).")
        }
        if LotseIntentSupport.needsForeground(textModel: ref), systemContext.currentMode.canContinueInForeground {
            try await continueInForeground(alwaysConfirm: false)
        }
        let text = prompt.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !text.isEmpty else { throw LotseIntentError.message("Die Frage ist leer.") }
        let system = instruction.trimmingCharacters(in: .whitespacesAndNewlines)
        do {
            let answer = try await Backends.complete(model: ref,
                                                     system: system.isEmpty ? Prompts.subAgent : system,
                                                     user: text, store: store, maxTokens: 2048)
            return .result(value: answer)
        } catch {
            throw LotseIntentError.message(error.localizedDescription)
        }
    }
}

// MARK: - Baustein „Bild erzeugen“

struct GenerateLotseImageIntent: AppIntent {
    static let title: LocalizedStringResource = "Bild erzeugen"
    static let description = IntentDescription(
        "Erzeugt ein Bild mit dem Bildmodell des Geräts, einem lokalen Bildmodell oder einem Bild-Anbieter (API) und gibt es als Datei zurück. Das Bild landet auch in der Galerie von Lotse.",
        categoryName: "Lotse"
    )
    static var supportedModes: IntentModes { [.background, .foreground(.dynamic)] }

    @Parameter(title: "Bildmodell", description: "Offline- oder API-Bildmodell. Leer = die Einstellung aus Lotse.")
    var model: LotseImageModelEntity?

    @Parameter(title: "Beschreibung", inputOptions: String.IntentInputOptions(multiline: true))
    var prompt: String

    @Parameter(title: "Format", default: .square)
    var format: LotseAspectOption

    static var parameterSummary: some ParameterSummary {
        Summary("Bild „\(\.$prompt)“ mit \(\.$model) erzeugen") {
            \.$format
        }
    }

    @MainActor
    func perform() async throws -> some IntentResult & ReturnsValue<IntentFile> {
        let store = LotseIntentSupport.makeStore()
        let text = prompt.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !text.isEmpty else { throw LotseIntentError.message("Die Beschreibung ist leer.") }

        // Engine, Anbieter, Schlüssel und Modell bestimmen (wie das Bild-Studio in Lotse)
        var engine = store.settings.imageEngine
        var localID = store.settings.localImageModel
        if let m = model {
            if m.id == "apple" { engine = .apple }
            else if m.id.hasPrefix("local:") { engine = .local; localID = String(m.id.dropFirst(6)) }
            else if let e = ImageEngine(rawValue: m.id) { engine = e }
        }
        var provider: ProviderConfig? = nil
        var key: String? = nil
        var modelName = ""
        switch engine {
        case .apple: break
        case .local: modelName = localID
        case .openai: provider = store.firstProvider(of: .openai); modelName = store.settings.imageModelOpenAI
        case .gemini: provider = store.firstProvider(of: .gemini); modelName = store.settings.imageModelGemini
        case .xai: provider = store.firstProvider(of: .xai); modelName = store.settings.imageModelXAI
        case .openrouter: provider = store.firstProvider(of: .openrouter); modelName = store.settings.imageModelOpenRouter
        }
        if let p = provider { key = store.apiKey(for: p) }
        if engine != .apple, engine != .local, provider == nil {
            throw LotseIntentError.message("Für \(engine.displayName) ist in Lotse kein Anbieter mit Schlüssel eingerichtet (Einstellungen → Anbieter).")
        }
        // Image Playground und lokale Bildmodelle laufen auf der Grafik-/Neural-Engine: dafür in den Vordergrund
        if (engine == .apple || engine == .local), systemContext.currentMode.canContinueInForeground {
            try await continueInForeground(alwaysConfirm: false)
        }
        do {
            let prepared = await ImagePrompting.prepare(text, engine: engine, current: store.effectiveDefaultModel, store: store)
            let style: String? = engine == .apple ? store.settings.appleImageStyle : nil
            let result = try await ImageGenerator.generate(
                ImageRequest(prompt: prepared, style: style, aspect: engine == .local ? .square : format.aspect),
                engine: engine, provider: provider, apiKey: key, model: modelName)
            _ = store.saveImage(result, prompt: prepared, provider: engine.displayName, style: style, conversationID: nil)
            let ext = result.mime.contains("jpeg") || result.mime.contains("jpg") ? "jpg" : (result.mime.contains("webp") ? "webp" : "png")
            let type: UTType = ext == "jpg" ? .jpeg : (ext == "webp" ? .webP : .png)
            let file = IntentFile(data: result.data, filename: "Lotse-Bild.\(ext)", type: type)
            return .result(value: file)
        } catch {
            throw LotseIntentError.message(error.localizedDescription)
        }
    }
}
