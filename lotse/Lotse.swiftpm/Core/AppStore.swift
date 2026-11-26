// AppStore.swift – zentraler App-Zustand (Chats, Erinnerung, Skills, Ketten, Anbieter, Modelle).

import Foundation
import Observation
import SwiftUI

@MainActor
@Observable
final class AppStore {
    var conversations: [Conversation] = []
    var memories: [MemoryItem] = []
    var skills: [Skill] = []
    var chains: [Chain] = []
    var providers: [ProviderConfig] = []
    var localModels: [LocalModelEntry] = []
    var images: [GeneratedImage] = []
    var files: [GeneratedFile] = []
    var scripts: [SavedScript] = []
    var settings = AppSettings() { didSet { if settings != oldValue { saveSettings() } } }

    /// Aktuell geöffneter Chat (nil = neuer, noch leerer Chat).
    var selectedID: String?
    var toast: Toast?

    struct Toast: Equatable, Identifiable {
        var id = UUID()
        var text: String
        var symbol: String = "checkmark.circle.fill"
        var isError = false
    }

    /// Vorführmodus: nichts wird gespeichert.
    @ObservationIgnored private(set) var demo = false

    init() {
        if DemoMode.isActive {
            demo = true
            DemoMode.populate(self)
        } else {
            load()
        }
    }

    // MARK: Laden & Speichern

    private func load() {
        settings = JSONStore.loadLenient(AppSettings.self, from: AppPaths.state.appendingPathComponent("settings.json"), defaults: AppSettings())
        memories = JSONStore.load([MemoryItem].self, from: AppPaths.state.appendingPathComponent("memory.json")) ?? []
        providers = JSONStore.load([ProviderConfig].self, from: AppPaths.state.appendingPathComponent("providers.json")) ?? []
        localModels = JSONStore.load([LocalModelEntry].self, from: AppPaths.state.appendingPathComponent("localmodels.json")) ?? []
        images = JSONStore.load([GeneratedImage].self, from: AppPaths.state.appendingPathComponent("images.json")) ?? []
        files = (JSONStore.load([GeneratedFile].self, from: AppPaths.state.appendingPathComponent("files.json")) ?? [])
            .filter { FileManager.default.fileExists(atPath: AppPaths.files.appendingPathComponent($0.storedName).path) }
        scripts = JSONStore.load([SavedScript].self, from: AppPaths.state.appendingPathComponent("scripts.json")) ?? BuiltIns.starterScripts
        let storedSkills = JSONStore.load([Skill].self, from: AppPaths.state.appendingPathComponent("skills.json"))
        skills = BuiltIns.mergeSkills(stored: storedSkills)
        let storedChains = JSONStore.load([Chain].self, from: AppPaths.state.appendingPathComponent("chains.json"))
        chains = BuiltIns.mergeChains(stored: storedChains)

        var convs: [Conversation] = []
        let fm = FileManager.default
        if let files = try? fm.contentsOfDirectory(at: AppPaths.conversations, includingPropertiesForKeys: nil) {
            for f in files where f.pathExtension == "json" {
                if let c = JSONStore.load(Conversation.self, from: f) { convs.append(c) }
            }
        }
        conversations = convs.sorted { $0.updatedAt > $1.updatedAt }
        // Modelldateien prüfen, die außerhalb der App gelöscht wurden
        localModels.removeAll { !fm.fileExists(atPath: AppPaths.models.appendingPathComponent($0.filename).path) }
    }

    func saveSettings() { if demo { return }; JSONStore.save(settings, to: AppPaths.state.appendingPathComponent("settings.json")) }
    func saveMemories() { if demo { return }; JSONStore.save(memories, to: AppPaths.state.appendingPathComponent("memory.json")) }
    func saveSkills() { if demo { return }; JSONStore.save(skills, to: AppPaths.state.appendingPathComponent("skills.json")) }
    func saveChains() { if demo { return }; JSONStore.save(chains, to: AppPaths.state.appendingPathComponent("chains.json")) }
    func saveProviders() { if demo { return }; JSONStore.save(providers, to: AppPaths.state.appendingPathComponent("providers.json")) }
    func saveLocalModels() { if demo { return }; JSONStore.save(localModels, to: AppPaths.state.appendingPathComponent("localmodels.json")) }
    func saveImages() { if demo { return }; JSONStore.save(images, to: AppPaths.state.appendingPathComponent("images.json")) }
    func saveScripts() { if demo { return }; JSONStore.save(scripts, to: AppPaths.state.appendingPathComponent("scripts.json")) }

    // MARK: Skripte

    /// Legt ein Skript an oder aktualisiert eines mit gleichem Namen.
    @discardableResult
    func upsertScript(name: String, language: SavedScript.Language, code: String, summary: String) -> SavedScript {
        if let i = scripts.firstIndex(where: { $0.name.caseInsensitiveCompare(name) == .orderedSame }) {
            scripts[i].language = language
            scripts[i].code = code
            if !summary.isEmpty { scripts[i].summary = summary }
            scripts[i].updatedAt = Date()
            saveScripts()
            return scripts[i]
        }
        let s = SavedScript(name: name, language: language, code: code, summary: summary)
        scripts.insert(s, at: 0)
        saveScripts()
        return s
    }

    func updateScript(_ s: SavedScript) {
        guard let i = scripts.firstIndex(where: { $0.id == s.id }) else { scripts.insert(s, at: 0); saveScripts(); return }
        var n = s
        n.updatedAt = Date()
        scripts[i] = n
        saveScripts()
    }

    func deleteScript(_ id: String) {
        scripts.removeAll { $0.id == id }
        saveScripts()
    }

    func recordScriptOutput(_ id: String, _ text: String) {
        guard let i = scripts.firstIndex(where: { $0.id == id }) else { return }
        scripts[i].lastOutput = String(text.prefix(4_000))
        saveScripts()
    }

    // MARK: Chat verzweigen

    /// Neuer Chat mit dem Verlauf bis einschließlich der Nachricht `messageID`.
    func branch(_ conversationID: String, upTo messageID: String) -> String? {
        guard let c = conversation(conversationID), let idx = c.messages.firstIndex(where: { $0.id == messageID }) else { return nil }
        var n = c
        n.id = UUID().uuidString
        n.messages = Array(c.messages[...idx])
        n.title = c.title + " (Zweig)"
        n.createdAt = Date()
        n.updatedAt = Date()
        n.pinned = false
        n.contextSummary = nil
        n.contextSummaryCount = nil
        save(n)
        return n.id
    }

    func save(_ c: Conversation) {
        if c.isIncognito { return }
        if let i = conversations.firstIndex(where: { $0.id == c.id }) {
            conversations[i] = c
        } else {
            conversations.insert(c, at: 0)
        }
        conversations.sort { ($0.pinned ? 1 : 0, $0.updatedAt) > ($1.pinned ? 1 : 0, $1.updatedAt) }
        if demo { return }
        JSONStore.save(c, to: AppPaths.conversations.appendingPathComponent("\(c.id).json"))
    }

    func conversation(_ id: String?) -> Conversation? {
        guard let id else { return nil }
        return conversations.first { $0.id == id }
    }

    // MARK: Chats

    func deleteConversation(_ id: String) {
        if let c = conversation(id) {
            for m in c.messages {
                for a in m.attachments { try? FileManager.default.removeItem(at: AppPaths.attachments.appendingPathComponent(a.storedName)) }
            }
        }
        // Bugfix: erzeugte Dateien des Chats blieben unsichtbar im Speicher liegen
        let orphaned = files.filter { $0.conversationID == id }.map(\.id)
        for f in orphaned { deleteFile(f) }
        conversations.removeAll { $0.id == id }
        try? FileManager.default.removeItem(at: AppPaths.conversations.appendingPathComponent("\(id).json"))
        if selectedID == id { selectedID = nil }
    }

    func deleteAllConversations() {
        for c in conversations { deleteConversation(c.id) }
    }

    func togglePin(_ id: String) {
        guard var c = conversation(id) else { return }
        c.pinned.toggle()
        save(c)
    }

    func rename(_ id: String, to title: String) {
        guard var c = conversation(id) else { return }
        let t = title.trimmingCharacters(in: .whitespacesAndNewlines)
        c.title = t.isEmpty ? c.title : t
        c.titleGenerated = true
        save(c)
    }

    func duplicate(_ id: String) {
        guard var c = conversation(id) else { return }
        c.id = UUID().uuidString
        c.title += " (Kopie)"
        c.createdAt = Date()
        c.updatedAt = Date()
        c.pinned = false
        save(c)
    }

    // MARK: Erinnerung

    @discardableResult
    func addMemory(_ text: String, source: MemoryItem.Source) -> MemoryItem? {
        let t = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !t.isEmpty else { return nil }
        if let existing = memories.first(where: { $0.text.caseInsensitiveCompare(t) == .orderedSame }) { return existing }
        let m = MemoryItem(text: t, source: source)
        memories.insert(m, at: 0)
        saveMemories()
        return m
    }

    func updateMemory(_ m: MemoryItem) {
        guard let i = memories.firstIndex(where: { $0.id == m.id }) else { return }
        var n = m
        n.updatedAt = Date()
        memories[i] = n
        saveMemories()
    }

    func deleteMemory(_ id: String) {
        memories.removeAll { $0.id == id }
        saveMemories()
    }

    /// Einfache Relevanzsuche (Wortüberschneidung, unscharf).
    func searchMemories(_ query: String, limit: Int = 8) -> [MemoryItem] {
        let q = Set(query.lowercased().split { !$0.isLetter && !$0.isNumber }.map(String.init).filter { $0.count > 2 })
        if q.isEmpty { return Array(memories.filter(\.enabled).prefix(limit)) }
        let scored = memories.filter(\.enabled).map { m -> (MemoryItem, Int) in
            let words = Set(m.text.lowercased().split { !$0.isLetter && !$0.isNumber }.map(String.init))
            var score = 0
            for w in q {
                if words.contains(w) { score += 3 }
                else if words.contains(where: { $0.hasPrefix(String(w.prefix(4))) }) { score += 1 }
            }
            return (m, score)
        }
        return scored.filter { $0.1 > 0 }.sorted { $0.1 > $1.1 }.prefix(limit).map { $0.0 }
    }

    // MARK: Anbieter

    func apiKey(for p: ProviderConfig) -> String? {
        // Vorführ-Screenshots im Simulator: dort fehlt die Schlüsselbund-Berechtigung
        if DemoMode.isActive && p.id.hasPrefix("demo-") { return "demo" }
        return Keychain.get(p.keychainAccount)
    }

    func provider(_ id: String) -> ProviderConfig? { providers.first { $0.id == id } }

    /// Bildmodell hier wirklich nutzbar? (Apple: Image Playground vorhanden; Cloud: Anbieter mit Schlüssel)
    func imageEngineReady(_ e: ImageEngine) -> Bool {
        switch e {
        case .apple: return ImageGenerator.appleAvailable
        case .local: return !LocalImageCatalog.installed().isEmpty
        case .openai: return firstProvider(of: .openai) != nil
        case .gemini: return firstProvider(of: .gemini) != nil
        case .xai: return firstProvider(of: .xai) != nil
        case .openrouter: return firstProvider(of: .openrouter) != nil
        }
    }

    func firstProvider(of kind: ProviderKind) -> ProviderConfig? {
        providers.first { $0.kind == kind && $0.enabled && (!kind.needsKey || apiKey(for: $0)?.isEmpty == false) }
    }

    func upsertProvider(_ p: ProviderConfig) {
        if let i = providers.firstIndex(where: { $0.id == p.id }) { providers[i] = p } else { providers.append(p) }
        saveProviders()
    }

    func deleteProvider(_ id: String) {
        if let p = provider(id) { Keychain.delete(p.keychainAccount) }
        providers.removeAll { $0.id == id }
        saveProviders()
        if settings.defaultModel?.providerID == id { settings.defaultModel = nil }
    }

    // MARK: Modelle

    var hasAnyModel: Bool {
        AppleIntelligence.isAvailable || !localModels.isEmpty || providers.contains { p in p.enabled && (!p.kind.needsKey || apiKey(for: p) != nil) }
    }

    /// Modell für neue Chats: Einstellung, sonst Apple, sonst erstes lokales, sonst erster Anbieter.
    var effectiveDefaultModel: ModelRef? {
        if let m = settings.defaultModel, isUsable(m) { return m }
        if AppleIntelligence.isAvailable { return .apple }
        if let l = localModels.first { return ModelRef(providerID: ModelRef.localProvider, modelID: l.id) }
        for p in providers where p.enabled {
            if let m = p.favoriteModels.first ?? p.models.first { return ModelRef(providerID: p.id, modelID: m) }
        }
        return nil
    }

    func isUsable(_ m: ModelRef) -> Bool {
        if m.isApple { return AppleIntelligence.isAvailable }
        if m.isLocal { return localModels.contains { $0.id == m.modelID } }
        guard let p = provider(m.providerID), p.enabled else { return false }
        return !p.kind.needsKey || apiKey(for: p) != nil
    }

    func displayName(_ m: ModelRef?) -> String {
        guard let m else { return "Kein Modell" }
        if m.isApple { return "Apple Intelligence" }
        if m.isLocal { return localModels.first { $0.id == m.modelID }?.displayName ?? "Lokales Modell" }
        return ModelCatalog.prettyName(m.modelID)
    }

    func providerName(_ m: ModelRef?) -> String {
        guard let m else { return "" }
        if m.isApple { return "Auf dem Gerät" }
        if m.isLocal { return "Lokal" }
        return provider(m.providerID)?.name ?? ""
    }

    func symbol(for m: ModelRef?) -> String {
        guard let m else { return "questionmark.circle" }
        if m.isApple { return "apple.intelligence" }
        if m.isLocal { return "cpu" }
        return provider(m.providerID)?.kind.symbol ?? "cloud"
    }

    // MARK: Bilder

    func saveImage(_ r: ImageResult, prompt: String, provider: String, style: String?, conversationID: String?) -> GeneratedImage {
        let ext = r.mime.contains("jpeg") || r.mime.contains("jpg") ? "jpg" : (r.mime.contains("webp") ? "webp" : "png")
        let name = "\(UUID().uuidString).\(ext)"
        try? r.data.write(to: AppPaths.images.appendingPathComponent(name), options: .atomic)
        var g = GeneratedImage(prompt: prompt, provider: provider, style: style, storedName: name, conversationID: conversationID)
        #if canImport(UIKit)
        if let ui = UIImage(data: r.data) {
            g.width = Int(ui.size.width * ui.scale)
            g.height = Int(ui.size.height * ui.scale)
        }
        #endif
        images.insert(g, at: 0)
        saveImages()
        return g
    }

    func image(_ id: String) -> GeneratedImage? { images.first { $0.id == id } }

    func deleteImage(_ id: String) {
        if let g = image(id) { try? FileManager.default.removeItem(at: AppPaths.images.appendingPathComponent(g.storedName)) }
        images.removeAll { $0.id == id }
        saveImages()
    }

    // MARK: Hinweise

    func show(_ text: String, symbol: String = "checkmark.circle.fill", error: Bool = false) {
        withAnimation(.snappy) { toast = Toast(text: text, symbol: symbol, isError: error) }
        let id = toast?.id
        Task { @MainActor in
            try? await Task.sleep(nanoseconds: 2_600_000_000)
            if toast?.id == id { withAnimation(.smooth) { toast = nil } }
        }
    }

    // MARK: Export

    func exportAll() -> URL? {
        struct Export: Codable {
            var exportedAt = Date()
            var conversations: [Conversation]
            var memories: [MemoryItem]
            var skills: [Skill]
            var chains: [Chain]
            var settings: AppSettings
        }
        let e = Export(conversations: conversations, memories: memories, skills: skills.filter { !$0.builtIn }, chains: chains.filter { !$0.builtIn }, settings: settings)
        let url = FileManager.default.temporaryDirectory.appendingPathComponent("Lotse-Export.json")
        let enc = JSONEncoder()
        enc.dateEncodingStrategy = .iso8601
        enc.outputFormatting = [.prettyPrinted, .sortedKeys]
        guard let d = try? enc.encode(e), (try? d.write(to: url)) != nil else { return nil }
        return url
    }
}

