// DemoMode.swift – Vorführ-/Screenshot-Modus (Startargument „-LotseDemo <ansicht>“).
// Füllt die App mit Beispieldaten, ohne echte Daten zu verändern. Wird für automatische
// Oberflächen-Screenshots im Simulator genutzt.

import Foundation
import SwiftUI
#if canImport(UIKit)
import UIKit
#endif

enum DemoMode {
    static var screen: String? {
        let a = ProcessInfo.processInfo.arguments
        guard let i = a.firstIndex(of: "-LotseDemo"), i + 1 < a.count else { return nil }
        return a[i + 1]
    }
    static var isActive: Bool { screen != nil }

    @MainActor
    static func populate(_ store: AppStore) {
        var s = AppSettings()
        s.onboardingDone = !(screen?.hasPrefix("onboarding") ?? false)
        s.userName = "Nils"
        s.aboutMe = "Entwickler, baut Apps und Spiele."
        s.showTokenStats = true
        store.settings = s
        store.skills = BuiltIns.mergeSkills(stored: nil)
        store.chains = BuiltIns.chains

        var openai = ProviderConfig(kind: .openai, name: "OpenAI", baseURL: ProviderKind.openai.defaultBaseURL)
        openai.id = "demo-openai"
        openai.models = ["gpt-5.6-sol", "gpt-5.6-terra", "gpt-5.6-luna", "gpt-5.4-mini", "gpt-5.4-nano", "gpt-image-2"]
        openai.favoriteModels = ["gpt-5.6-sol", "gpt-5.6-luna"]
        var anthropic = ProviderConfig(kind: .anthropic, name: "Anthropic", baseURL: ProviderKind.anthropic.defaultBaseURL)
        anthropic.id = "demo-anthropic"
        anthropic.models = ["claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5"]
        anthropic.favoriteModels = ["claude-sonnet-5-5", "claude-haiku-5-5"]
        store.providers = [anthropic, openai]
        // Platzhalter-Schlüssel nur für Vorführ-Screenshots (Simulator), damit die Anbieter „verbunden“ wirken.
        Keychain.set("demo", for: anthropic.keychainAccount)
        Keychain.set("demo", for: openai.keychainAccount)

        var local = LocalModelEntry(displayName: "Qwen3 1.7B", filename: "Qwen3-1.7B-Q4_K_M.gguf", sizeBytes: 1_107_409_472)
        local.id = "demo-local"
        local.architecture = "qwen3"
        local.quantization = "Q4_K"
        local.family = "ChatML"
        local.contextTrain = 40960
        local.supportsTools = true
        local.supportsThinking = true
        store.localModels = [local]

        store.memories = [
            MemoryItem(text: "Heißt Nils und wohnt in Hamburg", source: .user),
            MemoryItem(text: "Entwickelt Apps mit SwiftUI auf dem iPad", source: .assistant),
            MemoryItem(text: "Mag kurze, direkte Antworten", source: .automatic)
        ]

        let model = ModelRef(providerID: "demo-anthropic", modelID: "claude-sonnet-5-5")
        store.settings.defaultModel = model
        var c = Conversation(title: "Leuchtturm-Poster gestalten", model: model)
        c.id = "demo-chat"
        c.titleGenerated = true
        c.messages.append(Message(role: .user, text: "Ich brauche ein Poster für ein Hafenfest in Hamburg. Mach mir ein Bild und einen kurzen Plan für die Gestaltung."))
        var a = Message(role: .assistant, text: demoAnswer, modelLabel: "Claude Sonnet 5.5", modelRef: model)
        a.reasoning = "Der Nutzer möchte ein Poster. Erst ein Motiv erzeugen, dann Gestaltungsregeln: Hierarchie, Farben, Schrift."
        a.thoughtSeconds = 7
        a.toolCalls = [ToolCallRecord(name: "generate_image", arguments: "{\"prompt\":\"harbor festival poster, lighthouse, evening\"}", result: "Bild erzeugt", status: .done)]
        if let img = demoImage(store) { a.imageIDs = [img.id] }
        a.stats = MessageStats(inputTokens: 1840, outputTokens: 412, tokensPerSecond: 86, seconds: 4.8)
        c.messages.append(a)
        c.messages.append(Message(role: .user, text: "Super. Wie viel kostet der Druck von 200 Stück in A2?"))
        c.messages.append(Message(role: .assistant, text: "Grob **180–320 €** für 200 Plakate in A2 (4/0-farbig, 135 g/m² Bilderdruck) bei Online-Druckereien – inklusive Versand. Mit 170 g/m² wirken sie wertiger, kosten aber etwa 15 % mehr.", modelLabel: "Claude Sonnet 5.5", modelRef: model))
        store.conversations = [c]
        var c2 = Conversation(title: "Latein Lektion 12 üben", model: model)
        c2.messages = [Message(role: .user, text: "Frag mich die Vokabeln ab")]
        c2.updatedAt = Date().addingTimeInterval(-86_400)
        var c3 = Conversation(title: "SwiftUI Liquid Glass Fragen", model: model)
        c3.messages = [Message(role: .user, text: "Wie nutze ich glassEffect?")]
        c3.updatedAt = Date().addingTimeInterval(-3 * 86_400)
        c3.pinned = true
        store.conversations += [c3, c2]
    }

    @MainActor
    static func route(store: AppStore, sessions: SessionManager, router: AppRouter) {
        guard let screen else { return }
        switch screen {
        case "empty": sessions.newChat()
        case let x where x.hasPrefix("onboarding"): sessions.newChat()
        case "art": router.sheet = .art
        case "chat", "streaming":
            sessions.open("demo-chat")
            if screen == "streaming" {
                let s = sessions.current
                let m = Message(role: .assistant, text: "", modelLabel: "Claude Sonnet 5.5", modelRef: s.model)
                s.conversation.messages.append(m)
                let st = StreamState(messageID: m.id)
                st.text = "Gute Idee! Für ein Hafenfest-Poster würde ich so vorgehen:\n\n1. **Motiv**: Leuchtturm bei Abendlicht"
                st.status = "Erzeugt Bild"
                st.toolCalls = [ToolCallRecord(name: "generate_image", arguments: "{}", status: .running)]
                s.streaming = st
            }
        case "thinking", "waiting":
            sessions.newChat()
            let s = sessions.current
            s.conversation.messages.append(Message(role: .user, text: "Erklär mir kurz, wie Ebbe und Flut entstehen."))
            let m = Message(role: .assistant, text: "", modelLabel: "Claude Sonnet 5.5", modelRef: s.model)
            s.conversation.messages.append(m)
            let st = StreamState(messageID: m.id)
            st.startedAt = Date().addingTimeInterval(-6)
            if screen == "thinking" { st.reasoning = "Mond und Sonne ziehen am Wasser …" }
            s.streaming = st
        case "mascot":
            router.sheet = .mascot
        case "sidebar":
            sessions.open("demo-chat")
            router.showSidebar = true
        case "models": router.sheet = .models
        case "settings": router.sheet = .settings
        case "picker": sessions.open("demo-chat"); router.sheet = .modelPicker
        case "skills", "knowledge": router.mode = .knowledge
        case "chains": router.sheet = .chains
        case "memory": router.sheet = .memory
        case "images": router.mode = .images
        case "files": router.mode = .files
        case "scripts": router.mode = .scripts
        case "agent": router.mode = .agent
        case "studio": router.sheet = .imageStudio("Ein Leuchtturm im Abendlicht")
        case "providers": router.sheet = .providers
        case "selftest":
            Task { await SelfTest.run(store: store, sessions: sessions) }
        default: break
        }
    }

    @MainActor
    private static func demoImage(_ store: AppStore) -> GeneratedImage? {
        #if canImport(UIKit)
        let size = CGSize(width: 768, height: 768)
        let img = UIGraphicsImageRenderer(size: size).image { ctx in
            let cg = ctx.cgContext
            let colors = [UIColor(red: 0.07, green: 0.14, blue: 0.32, alpha: 1).cgColor, UIColor(red: 0.95, green: 0.55, blue: 0.35, alpha: 1).cgColor]
            if let grad = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(), colors: colors as CFArray, locations: [0, 1]) {
                cg.drawLinearGradient(grad, start: .zero, end: CGPoint(x: 0, y: size.height), options: [])
            }
            UIColor(white: 0.97, alpha: 1).setFill()
            cg.fill(CGRect(x: 350, y: 300, width: 68, height: 330))
            UIColor(red: 0.75, green: 0.15, blue: 0.15, alpha: 1).setFill()
            cg.fill(CGRect(x: 350, y: 380, width: 68, height: 40))
            cg.fill(CGRect(x: 350, y: 480, width: 68, height: 40))
            UIColor(red: 1, green: 0.92, blue: 0.6, alpha: 1).setFill()
            cg.fillEllipse(in: CGRect(x: 359, y: 255, width: 50, height: 50))
            UIColor(red: 0.05, green: 0.1, blue: 0.2, alpha: 1).setFill()
            cg.fill(CGRect(x: 0, y: 620, width: size.width, height: 148))
        }
        guard let d = img.pngData() else { return nil }
        return store.saveImage(ImageResult(data: d, mime: "image/png"), prompt: "Hafenfest-Poster mit Leuchtturm im Abendlicht", provider: "Demo", style: "illustration", conversationID: "demo-chat")
        #else
        return nil
        #endif
    }

    private static let demoAnswer = """
    Hier ist ein erstes Motiv – darunter der Plan für das Poster.

    ## Gestaltung

    1. **Motiv groß** – der Leuchtturm füllt das obere Drittel, Blick von unten.
    2. **Titel** in kräftiger Grotesk, z. B. *HAFENFEST 2026*, darunter Datum und Ort.
    3. **Farben**: Nachtblau, warmes Orange, Weiß für Text.

    | Element | Größe (A2) | Schrift |
    |:--|--:|:--|
    | Titel | 120 pt | Fett |
    | Datum & Ort | 48 pt | Halbfett |
    | Programm | 24 pt | Normal |

    > Tipp: Lass 10 % Rand rundum frei – dann wirkt es hochwertiger.

    ```swift
    Text("HAFENFEST")
        .font(.system(size: 120, weight: .black))
    ```
    """
}

// MARK: - Selbsttest (nur im Vorführmodus „selftest“)

/// Simulierter Cloud-Anbieter: ruft ein Werkzeug auf und antwortet danach.
struct MockBackend: ChatBackend {
    func stream(_ r: ChatRequest) -> AsyncThrowingStream<StreamEvent, Error> {
        AsyncThrowingStream { c in
            Task {
                let lastIsTool = r.messages.last?.role == .tool
                try? await Task.sleep(nanoseconds: 200_000_000)
                if lastIsTool {
                    for w in "Das Ergebnis ist **42**. Werkzeug-Antwort: \(r.messages.last?.text ?? "")".split(separator: " ") {
                        c.yield(.text(String(w) + " "))
                        try? await Task.sleep(nanoseconds: 30_000_000)
                    }
                } else if r.system.contains("Pipeline") || r.system.contains("pipeline") {
                    c.yield(.text("Schritt erledigt: \(r.messages.last?.text.prefix(40) ?? "")"))
                } else {
                    c.yield(.reasoning("Ich sollte das exakt ausrechnen."))
                    c.yield(.text("Ich rechne kurz nach."))
                    c.yield(.toolCall(ProviderToolCall(id: "call_1", name: "calculate", arguments: "{\"expression\":\"6*7\"}")))
                }
                c.yield(.usage(input: 120, output: 30))
                c.yield(.finished(reason: "stop"))
                c.finish()
            }
        }
    }
}

@MainActor
enum SelfTest {
    static var report: [String: String] = [:]

    static func write() {
        let docs = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
        if let d = try? JSONSerialization.data(withJSONObject: report, options: [.prettyPrinted, .sortedKeys]) {
            try? d.write(to: docs.appendingPathComponent("selftest.json"))
        }
    }

    static func run(store: AppStore, sessions: SessionManager) async {
        report["start"] = Date().description
        // 1) Agent-Schleife mit Werkzeug (simulierter Anbieter)
        var mock = ProviderConfig(kind: .custom, name: "Mock", baseURL: "https://example.invalid")
        mock.id = "demo-mock"
        mock.models = ["mock-1"]
        store.providers.append(mock)
        Keychain.set("mock", for: mock.keychainAccount)
        sessions.newChat(model: ModelRef(providerID: "demo-mock", modelID: "mock-1"))
        let s = sessions.current
        s.send("Was ist 6*7?")
        for _ in 0..<100 where s.isGenerating { try? await Task.sleep(nanoseconds: 100_000_000) }
        let last = s.conversation.messages.last
        report["agent.messages"] = "\(s.conversation.messages.count)"
        report["agent.text"] = last?.text ?? ""
        report["agent.tools"] = last?.toolCalls.map { "\($0.name)=\($0.result)" }.joined(separator: ";") ?? ""
        report["agent.ok"] = (last?.text.contains("42") == true && last?.toolCalls.first?.result.contains("42") == true) ? "ja" : "nein"
        write()

        // 2) Kette mit simuliertem Modell
        if let chain = store.chains.first(where: { $0.id == "builtin.chain.text-cards" }) {
            store.settings.fastModel = ModelRef(providerID: "demo-mock", modelID: "mock-1")
            s.runChain(chain, input: "Photosynthese wandelt Licht in chemische Energie um.")
            for _ in 0..<100 where s.isGenerating { try? await Task.sleep(nanoseconds: 100_000_000) }
            let run = s.conversation.messages.last?.chainRun
            report["chain.steps"] = run?.steps.map { "\($0.title):\($0.status.rawValue)" }.joined(separator: ";") ?? "keine"
            report["chain.ok"] = run?.steps.allSatisfy { $0.status == .done } == true ? "ja" : "nein"
            write()
        }

        // 3) Lokales Modell (falls CI eine Datei in „Dokumente“ gelegt hat)
        let docs = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
        if let file = (try? FileManager.default.contentsOfDirectory(at: docs, includingPropertiesForKeys: nil))?.first(where: { $0.pathExtension == "gguf" }) {
            let dest = AppPaths.models.appendingPathComponent(file.lastPathComponent)
            try? FileManager.default.removeItem(at: dest)
            try? FileManager.default.copyItem(at: file, to: dest)
            switch await ModelDownloader.inspect(dest) {
            case .success(let e):
                store.localModels = [e]
                report["local.arch"] = "\(e.architecture) \(e.quantization) tools=\(e.supportsTools) think=\(e.supportsThinking)"
                sessions.newChat(model: ModelRef(providerID: ModelRef.localProvider, modelID: e.id))
                let ls = sessions.current
                store.settings.localTools = false
                ls.send("Nenne drei Farben. Antworte kurz.")
                for _ in 0..<1200 where ls.isGenerating { try? await Task.sleep(nanoseconds: 100_000_000) }
                let m = ls.conversation.messages.last
                report["local.text"] = m?.text ?? ""
                report["local.error"] = m?.error ?? ""
                report["local.tps"] = String(format: "%.1f", m?.stats?.tokensPerSecond ?? 0)
                report["local.backend"] = LocalLLM.shared.info?.backend ?? "?"
                report["local.gpuNote"] = LocalLLM.shared.info?.gpuNote ?? ""
            case .failure(let err):
                report["local.error"] = err.localizedDescription
            }
            write()
        }
        // 4) Apple Intelligence (falls verfügbar)
        report["apple.status"] = AppleIntelligence.statusText
        if AppleIntelligence.isAvailable {
            sessions.newChat(model: .apple)
            let a = sessions.current
            a.send("Sag in einem Satz Hallo.")
            for _ in 0..<300 where a.isGenerating { try? await Task.sleep(nanoseconds: 100_000_000) }
            report["apple.text"] = a.conversation.messages.last?.text ?? ""
            report["apple.error"] = a.conversation.messages.last?.error ?? ""
            write()
        }
        report["imageplayground.available"] = ImageGenerator.appleAvailable ? "ja" : "nein"
        if ImageGenerator.appleAvailable {
            do {
                let r = try await ImageGenerator.apple(ImageRequest(prompt: "a lighthouse at sunset", style: "illustration"))
                report["imageplayground.bytes"] = "\(r.data.count)"
            } catch {
                report["imageplayground.error"] = error.localizedDescription
            }
            write()
        }

        // 5) Anhänge: PDF-Text und Texterkennung
        #if canImport(UIKit)
        let tmp = FileManager.default.temporaryDirectory
        let pdfURL = tmp.appendingPathComponent("Test.pdf")
        let pdf = UIGraphicsPDFRenderer(bounds: CGRect(x: 0, y: 0, width: 595, height: 842)).pdfData { ctx in
            ctx.beginPage()
            ("Lotse PDF Test Seite eins" as NSString).draw(at: CGPoint(x: 60, y: 80), withAttributes: [.font: UIFont.systemFont(ofSize: 24)])
            ctx.beginPage()
            ("Zweite Seite mit Zahl 4711" as NSString).draw(at: CGPoint(x: 60, y: 80), withAttributes: [.font: UIFont.systemFont(ofSize: 24)])
        }
        try? pdf.write(to: pdfURL)
        if let att = await AttachmentProcessor.file(pdfURL) {
            report["pdf.pages"] = "\(att.pageCount ?? 0)"
            report["pdf.ok"] = (att.extractedText ?? "").contains("4711") ? "ja" : "nein"
        } else {
            report["pdf.ok"] = "nein (nicht gelesen)"
        }
        let img = UIGraphicsImageRenderer(size: CGSize(width: 900, height: 300)).image { _ in
            UIColor.white.setFill()
            UIRectFill(CGRect(x: 0, y: 0, width: 900, height: 300))
            ("Hafenfest Hamburg 2026" as NSString).draw(at: CGPoint(x: 40, y: 110), withAttributes: [.font: UIFont.boldSystemFont(ofSize: 56), .foregroundColor: UIColor.black])
        }
        if let d = img.pngData(), let att = await AttachmentProcessor.image(d, filename: "ocr.png") {
            report["ocr.text"] = att.extractedText ?? ""
            report["ocr.ok"] = (att.extractedText ?? "").contains("Hamburg") ? "ja" : "nein"
        }
        write()
        #endif

        // 6) Download-Manager mit kleinem Modell
        let dl = ModelDownloader()
        dl.store = store
        if let url = URL(string: "https://huggingface.co/bartowski/SmolLM2-360M-Instruct-GGUF/resolve/main/SmolLM2-360M-Instruct-Q4_K_M.gguf") {
            dl.start(id: "test-smollm2", name: "SmolLM2 360M", url: url, filename: "SmolLM2-360M-Instruct-Q4_K_M.gguf")
            for _ in 0..<900 {
                if let j = dl.job("test-smollm2"), j.state == .done { break }
                if let j = dl.job("test-smollm2"), case .failed = j.state { break }
                try? await Task.sleep(nanoseconds: 200_000_000)
            }
            if let j = dl.job("test-smollm2") {
                report["download.state"] = "\(j.state)"
                report["download.bytes"] = "\(j.received)/\(j.total)"
            }
            report["download.registered"] = store.localModels.contains { $0.catalogID == "test-smollm2" } ? "ja" : "nein"
            write()
        }

        report["done"] = "ja"
        write()
    }
}
