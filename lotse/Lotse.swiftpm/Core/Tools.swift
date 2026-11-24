// Tools.swift – Werkzeuge, die die KI aufrufen kann (Bild, Gedächtnis, Skills, Ketten, Rechner …).

import Foundation

struct ToolContext {
    var conversationID: String
    var currentModel: ModelRef?
    var attachments: [Attachment]
    var depth: Int = 0
    var incognito: Bool = false
}

struct ToolResult: Sendable {
    var text: String
    var imageIDs: [String] = []
    var fileIDs: [String] = []
    var isError = false
}

@MainActor
final class ToolBox {
    let store: AppStore
    init(store: AppStore) { self.store = store }

    static let names = ["generate_image", "create_file", "create_svg", "run_code", "set_reminder", "run_agent", "remember", "forget", "search_memory", "use_skill", "ask_model", "run_chain", "read_attachment", "calculate", "current_datetime", "fetch_url"]

    /// Werkzeugliste passend zu Modell und Einstellungen.
    func specs(for model: ModelRef?, context: ToolContext, compact: Bool) -> [ToolSpec] {
        let s = store.settings
        guard s.toolsEnabled else { return [] }
        var out: [ToolSpec] = []
        let imageStyles: JSONValue = s.imageEngine == .apple
            ? ["type": "string", "enum": ["illustration", "animation", "sketch"], "description": "Bildstil"]
            : ["type": "string", "description": "Optionaler Stil, z. B. Foto, Aquarell, 3D-Render, Pixel-Art"]
        out.append(ToolSpec(name: "generate_image",
            description: "Erzeugt ein Bild und zeigt es dem Nutzer direkt im Chat. Nutze es, wenn der Nutzer ein Bild, Logo, Motiv oder eine Illustration möchte. Schreibe einen ausführlichen, bildhaften Prompt (Motiv, Komposition, Stil, Licht, Farben).",
            parameters: ["type": "object",
                         "properties": ["prompt": ["type": "string", "description": "Detaillierte Bildbeschreibung (am besten auf Englisch)"],
                                        "style": imageStyles,
                                        "aspect": ["type": "string", "enum": ["square", "portrait", "landscape"], "description": "Seitenverhältnis"]],
                         "required": ["prompt"]]))
        out.append(ToolSpec(name: "create_file",
            description: "Erstellt eine Datei (txt, md, csv, json, html, svg oder pdf) mit dem vollständigen Inhalt. Sie erscheint im Chat zum Öffnen und Teilen. Bei pdf wird der Text (Markdown-Überschriften und Listen werden gesetzt) in ein mehrseitiges PDF umgewandelt.",
            parameters: ["type": "object",
                         "properties": ["name": ["type": "string", "description": "Dateiname, z. B. Einkaufsliste.csv"],
                                        "content": ["type": "string", "description": "Kompletter Inhalt der Datei"],
                                        "format": ["type": "string", "enum": ["txt", "md", "csv", "json", "html", "svg", "pdf"], "description": "Dateiformat (sonst aus der Endung des Namens)"]],
                         "required": ["name", "content"]]))
        out.append(ToolSpec(name: "create_svg",
            description: "Erzeugt eine Vektorgrafik (SVG) und zeigt sie im Chat mit Vorschau und Export. Schreibe vollständigen SVG-Code mit viewBox, ohne Skripte und ohne externe Verweise.",
            parameters: ["type": "object",
                         "properties": ["svg": ["type": "string", "description": "Vollständiger SVG-Code, beginnend mit <svg und endend mit </svg>"],
                                        "title": ["type": "string", "description": "Kurzer Titel der Grafik"]],
                         "required": ["svg"]]))
        if s.codeRunEnabled {
            out.append(ToolSpec(name: "run_code",
                description: "Führt JavaScript auf dem Gerät aus (ohne Netzwerk, ohne Dateizugriff, höchstens 8 Sekunden) und liefert die Ausgabe. Nutze console.log für Ausgaben. Gut zum Rechnen, Umformen von Daten, Testen von Algorithmen.",
                parameters: ["type": "object",
                             "properties": ["code": ["type": "string", "description": "JavaScript-Code (ES2020), Ausgaben mit console.log"]],
                             "required": ["code"]]))
        }
        if !compact {
            out.append(ToolSpec(name: "set_reminder",
                description: "Plant eine lokale Mitteilung (Erinnerung) auf diesem Gerät. Entweder in 'minutes' Minuten oder zu einem Zeitpunkt 'at' (ISO 8601, z. B. 2026-12-24T18:00).",
                parameters: ["type": "object",
                             "properties": ["title": ["type": "string", "description": "Kurzer Titel der Erinnerung"],
                                            "message": ["type": "string", "description": "Optionaler Text"],
                                            "minutes": ["type": "integer", "description": "Minuten ab jetzt"],
                                            "at": ["type": "string", "description": "Zeitpunkt in ISO 8601, lokale Zeit"]],
                             "required": ["title"]]))
        }
        if context.depth == 0 && !compact {
            out.append(ToolSpec(name: "run_agent",
                description: "Startet einen Agenten, der ein mehrschrittiges Ziel selbstständig mit Werkzeugen (Rechnen, Code, Dateien, SVG, Webseiten, Anhänge) bearbeitet und das Ergebnis samt erzeugter Dateien liefert. Für größere Aufgaben, die mehrere Werkzeuge nacheinander brauchen.",
                parameters: ["type": "object",
                             "properties": ["goal": ["type": "string", "description": "Vollständiges Ziel mit allem nötigen Kontext"]],
                             "required": ["goal"]]))
        }
        if s.memoryEnabled && !context.incognito {
            out.append(ToolSpec(name: "remember",
                description: "Speichert eine dauerhafte Information über den Nutzer (Vorlieben, Projekte, Personen, Ziele), wenn er darum bittet oder sie für künftige Gespräche klar nützlich ist. Keine sensiblen Daten wie Passwörter oder Kontonummern.",
                parameters: ["type": "object", "properties": ["fact": ["type": "string", "description": "Kurzer, eigenständiger Satz in der dritten Person, z. B. 'Arbeitet als Lehrerin in Kiel'"]], "required": ["fact"]]))
            out.append(ToolSpec(name: "forget",
                description: "Löscht eine gespeicherte Erinnerung, wenn der Nutzer das möchte oder sie nicht mehr stimmt.",
                parameters: ["type": "object", "properties": ["fact": ["type": "string", "description": "Wortlaut oder Stichwort der zu löschenden Erinnerung"]], "required": ["fact"]]))
            if !compact {
                out.append(ToolSpec(name: "search_memory",
                    description: "Durchsucht das Gedächtnis nach früher gespeicherten Informationen über den Nutzer.",
                    parameters: ["type": "object", "properties": ["query": ["type": "string", "description": "Stichworte"]], "required": ["query"]]))
            }
        }
        if store.skills.contains(where: \.enabled) {
            out.append(ToolSpec(name: "use_skill",
                description: "Lädt die vollständige Anleitung eines Skills aus der Skill-Liste. Rufe es auf, bevor du eine Aufgabe erledigst, zu der ein Skill passt.",
                parameters: ["type": "object", "properties": ["name": ["type": "string", "description": "Name des Skills wie in der Liste"]], "required": ["name"]]))
        }
        if context.depth == 0 {
            out.append(ToolSpec(name: "ask_model",
                description: "Gibt eine Teilaufgabe an ein anderes KI-Modell (Kette/Sub-Agent) und liefert dessen Ergebnis zurück. 'smart' = stärkstes Modell, 'fast' = schnelles Modell, 'local' = lokales Modell auf dem Gerät, 'apple' = Apple-Modell.",
                parameters: ["type": "object",
                             "properties": ["task": ["type": "string", "description": "Vollständige, eigenständige Aufgabenbeschreibung inkl. Kontext"],
                                            "model": ["type": "string", "enum": ["smart", "fast", "local", "apple"], "description": "Welches Modell"]],
                             "required": ["task"]]))
            if !store.chains.isEmpty && !compact {
                let names = store.chains.map(\.name).joined(separator: ", ")
                out.append(ToolSpec(name: "run_chain",
                    description: "Startet eine gespeicherte KI-Kette (mehrere Schritte mit verschiedenen Modellen). Verfügbar: \(names).",
                    parameters: ["type": "object",
                                 "properties": ["chain": ["type": "string", "description": "Name der Kette"], "input": ["type": "string", "description": "Eingabe für den ersten Schritt"]],
                                 "required": ["chain", "input"]]))
            }
        }
        if !context.attachments.isEmpty {
            out.append(ToolSpec(name: "read_attachment",
                description: "Liest den Text eines hochgeladenen Anhangs (auch Teile, die nicht im Chat stehen). Mit 'query' sucht es Stellen im Anhang und liefert die Treffer samt Umgebung – ideal für lange Dokumente.",
                parameters: ["type": "object",
                             "properties": ["name": ["type": "string", "description": "Dateiname"],
                                            "query": ["type": "string", "description": "Optional: Suchbegriff, liefert nur die Fundstellen"],
                                            "start": ["type": "integer", "description": "Startzeichen (Standard 0)"],
                                            "length": ["type": "integer", "description": "Anzahl Zeichen (Standard 12000)"]],
                             "required": ["name"]]))
        }
        out.append(ToolSpec(name: "calculate",
            description: "Rechnet einen mathematischen Ausdruck exakt aus (Grundrechenarten, ^, Wurzel, sin, log, Fakultät …). Nutze es für jede nicht triviale Rechnung.",
            parameters: ["type": "object", "properties": ["expression": ["type": "string", "description": "z. B. (12.5*3)^2/7"]], "required": ["expression"]]))
        if !compact {
            out.append(ToolSpec(name: "current_datetime",
                description: "Liefert aktuelles Datum, Uhrzeit und Zeitzone.",
                parameters: ["type": "object", "properties": ["format": ["type": "string", "description": "optional: 'kurz' oder 'lang'"]]]))
        }
        if s.webFetchEnabled {
            out.append(ToolSpec(name: "fetch_url",
                description: "Lädt eine Webseite und liefert ihren Text, wenn der Nutzer eine Adresse nennt oder Inhalte einer Seite braucht.",
                parameters: ["type": "object", "properties": ["url": ["type": "string", "description": "Vollständige https-Adresse"]], "required": ["url"]]))
        }
        return out
    }

    // MARK: Ausführung

    func execute(name: String, arguments: String, context: ToolContext, session: ChatSession?) async -> ToolResult {
        let args = JSONValue.parse(arguments) ?? [:]
        switch name {
        case "generate_image":
            return await generateImage(args, context: context)
        case "create_file":
            return createFile(args, context: context)
        case "create_svg":
            return createSVG(args, context: context)
        case "run_code":
            return await runCode(args)
        case "set_reminder":
            return await setReminder(args)
        case "run_agent":
            return await runAgent(args, context: context)
        case "remember":
            guard let fact = args["fact"]?.string, !fact.isEmpty else { return ToolResult(text: "Fehler: 'fact' fehlt.", isError: true) }
            guard store.settings.memoryEnabled else { return ToolResult(text: "Das Gedächtnis ist in den Einstellungen ausgeschaltet.", isError: true) }
            let m = store.addMemory(fact, source: .assistant)
            store.show("Gemerkt", symbol: "bookmark")
            return ToolResult(text: "Gespeichert: \(m?.text ?? fact)")
        case "forget":
            let q = args["fact"]?.string ?? ""
            let hits = store.searchMemories(q, limit: 3)
            if let exact = store.memories.first(where: { $0.text.localizedCaseInsensitiveContains(q) }) ?? hits.first {
                store.deleteMemory(exact.id)
                store.show("Aus dem Gedächtnis gelöscht", symbol: "trash")
                return ToolResult(text: "Gelöscht: \(exact.text)")
            }
            return ToolResult(text: "Keine passende Erinnerung gefunden.")
        case "search_memory":
            let hits = store.searchMemories(args["query"]?.string ?? "")
            return ToolResult(text: hits.isEmpty ? "Nichts gefunden." : hits.map { "- \($0.text)" }.joined(separator: "\n"))
        case "use_skill":
            let n = (args["name"]?.string ?? "").lowercased()
            if let sk = store.skills.first(where: { $0.enabled && ($0.name.lowercased() == n || $0.id == n) })
                ?? store.skills.first(where: { $0.enabled && $0.name.lowercased().contains(n) && !n.isEmpty }) {
                return ToolResult(text: "Skill „\(sk.name)“ geladen. Befolge diese Anleitung:\n\n\(sk.instructions)")
            }
            return ToolResult(text: "Skill nicht gefunden. Verfügbar: " + store.skills.filter(\.enabled).map(\.name).joined(separator: ", "), isError: true)
        case "ask_model":
            return await askModel(args, context: context)
        case "run_chain":
            let n = (args["chain"]?.string ?? "").lowercased()
            guard let chain = store.chains.first(where: { $0.name.lowercased() == n }) ?? store.chains.first(where: { $0.name.lowercased().contains(n) && !n.isEmpty }) else {
                return ToolResult(text: "Kette nicht gefunden.", isError: true)
            }
            let runner = ChainRunner(store: store)
            let result = await runner.run(chain, input: args["input"]?.string ?? "", conversationID: context.conversationID, currentModel: context.currentModel) { _ in }
            return ToolResult(text: result.finalText.isEmpty ? "Die Kette hat kein Textergebnis geliefert." : result.finalText, imageIDs: result.imageIDs, fileIDs: result.fileIDs)
        case "read_attachment":
            let n = (args["name"]?.string ?? "").lowercased()
            guard let a = context.attachments.first(where: { $0.filename.lowercased() == n }) ?? context.attachments.first(where: { $0.filename.lowercased().contains(n) }) ?? context.attachments.first else {
                return ToolResult(text: "Kein Anhang gefunden.", isError: true)
            }
            let text = a.extractedText ?? ""
            if let q = args["query"]?.string?.trimmingCharacters(in: .whitespacesAndNewlines), !q.isEmpty {
                var hits: [String] = []
                var searchRange = text.startIndex..<text.endIndex
                while hits.count < 6, let r = text.range(of: q, options: [.caseInsensitive, .diacriticInsensitive], range: searchRange) {
                    let lo = text.index(r.lowerBound, offsetBy: -300, limitedBy: text.startIndex) ?? text.startIndex
                    let hi = text.index(r.upperBound, offsetBy: 500, limitedBy: text.endIndex) ?? text.endIndex
                    hits.append("…" + String(text[lo..<hi]) + "…")
                    searchRange = hi..<text.endIndex
                }
                if hits.isEmpty { return ToolResult(text: "Keine Treffer für „\(q)“ in \(a.filename).") }
                return ToolResult(text: "\(hits.count) Treffer für „\(q)“ in \(a.filename):\n\n" + hits.joined(separator: "\n\n---\n\n"))
            }
            let start = max(0, args["start"]?.int ?? 0)
            let len = min(max(500, args["length"]?.int ?? 12000), 40000)
            guard start < text.count else { return ToolResult(text: "Ende des Anhangs erreicht (\(text.count) Zeichen).") }
            let s = text.index(text.startIndex, offsetBy: start)
            let e = text.index(s, offsetBy: min(len, text.distance(from: s, to: text.endIndex)))
            return ToolResult(text: "[\(a.filename), Zeichen \(start)–\(start + text.distance(from: s, to: e)) von \(text.count)]\n" + String(text[s..<e]))
        case "calculate":
            let expr = args["expression"]?.string ?? ""
            do {
                let v = try Calculator.evaluate(expr)
                return ToolResult(text: "\(expr) = \(Calculator.format(v))")
            } catch {
                return ToolResult(text: error.localizedDescription, isError: true)
            }
        case "current_datetime":
            let f = DateFormatter()
            f.locale = Locale(identifier: "de_DE")
            f.dateFormat = "EEEE, d. MMMM yyyy, HH:mm 'Uhr' (zzzz)"
            return ToolResult(text: f.string(from: Date()))
        case "fetch_url":
            return await fetchURL(args["url"]?.string ?? "")
        default:
            return ToolResult(text: "Unbekanntes Werkzeug \(name).", isError: true)
        }
    }

    private func generateImage(_ args: JSONValue, context: ToolContext) async -> ToolResult {
        let s = store.settings
        var prompt = args["prompt"]?.string ?? ""
        guard !prompt.isEmpty else { return ToolResult(text: "Fehler: 'prompt' fehlt.", isError: true) }
        let aspect = ImageAspect(rawValue: args["aspect"]?.string ?? "square") ?? .square
        let style = args["style"]?.string ?? (s.imageEngine == .apple ? s.appleImageStyle : nil)
        if let style, s.imageEngine != .apple, !style.isEmpty, !prompt.lowercased().contains(style.lowercased()) {
            prompt += ", style: \(style)"
        }
        let (provider, key, model) = imageBackend()
        do {
            let r = try await ImageGenerator.generate(ImageRequest(prompt: prompt, style: style, aspect: aspect),
                                                      engine: s.imageEngine, provider: provider, apiKey: key, model: model)
            let g = store.saveImage(r, prompt: prompt, provider: s.imageEngine.displayName, style: style, conversationID: context.conversationID)
            let hint = r.note.map { " Hinweis für den Nutzer: \($0)" } ?? ""
            return ToolResult(text: "Das Bild wurde erzeugt und wird dem Nutzer bereits angezeigt (Bild-ID \(g.id)). Beschreibe es nicht ausführlich nach, sondern antworte kurz.\(hint)", imageIDs: [g.id])
        } catch {
            return ToolResult(text: "Bild konnte nicht erzeugt werden: \(error.localizedDescription)", isError: true)
        }
    }

    // MARK: Dateien, SVG, Code, Erinnerungen, Agent

    private func createFile(_ args: JSONValue, context: ToolContext) -> ToolResult {
        let name = (args["name"]?.string ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let content = args["content"]?.string ?? ""
        guard !name.isEmpty, !content.isEmpty else { return ToolResult(text: "Fehler: 'name' und 'content' werden gebraucht.", isError: true) }
        let format = FileFormat.normalize(args["format"]?.string, name: name)
        do {
            let f = try store.saveFile(name: name, format: format, content: content, conversationID: context.conversationID)
            store.show("Datei erstellt", symbol: "doc.badge.plus")
            return ToolResult(text: "Die Datei „\(f.name)“ (\(FileFormat.label(f.format)), \(Fmt.bytes(f.byteSize))) wurde erstellt und erscheint im Chat zum Öffnen und Teilen. Antworte kurz und gib den Inhalt nicht noch einmal aus.", fileIDs: [f.id])
        } catch {
            return ToolResult(text: error.localizedDescription, isError: true)
        }
    }

    private func createSVG(_ args: JSONValue, context: ToolContext) -> ToolResult {
        let svg = args["svg"]?.string ?? args["code"]?.string ?? ""
        guard !svg.isEmpty else { return ToolResult(text: "Fehler: 'svg' fehlt.", isError: true) }
        let title = (args["title"]?.string ?? "Grafik").trimmingCharacters(in: .whitespacesAndNewlines)
        do {
            let f = try store.saveFile(name: title.isEmpty ? "Grafik" : title, format: "svg", content: svg, conversationID: context.conversationID)
            return ToolResult(text: "Die SVG-Grafik „\(f.name)“ wurde erstellt und wird dem Nutzer bereits als Vorschau angezeigt (Export und Teilen sind möglich). Antworte kurz und biete eine konkrete Variation an.", fileIDs: [f.id])
        } catch {
            return ToolResult(text: error.localizedDescription + " Korrigiere den SVG-Code und rufe das Werkzeug erneut auf.", isError: true)
        }
    }

    private func runCode(_ args: JSONValue) async -> ToolResult {
        guard store.settings.codeRunEnabled else { return ToolResult(text: "Die Codeausführung ist in den Einstellungen ausgeschaltet.", isError: true) }
        let code = args["code"]?.string ?? ""
        guard !code.isEmpty else { return ToolResult(text: "Fehler: 'code' fehlt.", isError: true) }
        let o = await CodeRunner.runJavaScript(code)
        return ToolResult(text: "Ausgabe (JavaScript, auf dem Gerät ausgeführt):\n" + o.text, isError: o.isError)
    }

    private func setReminder(_ args: JSONValue) async -> ToolResult {
        let title = (args["title"]?.string ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        guard !title.isEmpty else { return ToolResult(text: "Fehler: 'title' fehlt.", isError: true) }
        var seconds: TimeInterval?
        if let m = args["minutes"]?.double, m > 0 { seconds = m * 60 }
        else if let at = args["at"]?.string, let d = Notifier.parseDate(at) { seconds = d.timeIntervalSinceNow }
        guard let secs = seconds, secs > 0 else { return ToolResult(text: "Fehler: Gib 'minutes' (Minuten ab jetzt) oder einen Zeitpunkt in der Zukunft in 'at' an (ISO 8601).", isError: true) }
        guard secs < 60 * 60 * 24 * 365 else { return ToolResult(text: "Fehler: Der Zeitpunkt liegt zu weit in der Zukunft.", isError: true) }
        let ok = await Notifier.schedule(title: title, body: args["message"]?.string ?? "", after: secs)
        guard ok else { return ToolResult(text: "Mitteilungen sind für Lotse nicht erlaubt. Der Nutzer kann sie unter Einstellungen → Mitteilungen aktivieren.", isError: true) }
        let f = DateFormatter()
        f.locale = Locale(identifier: "de_DE")
        f.dateFormat = "EEEE, d. MMMM, HH:mm 'Uhr'"
        store.show("Erinnerung geplant", symbol: "bell")
        return ToolResult(text: "Erinnerung „\(title)“ ist geplant für \(f.string(from: Date().addingTimeInterval(secs))).")
    }

    private func runAgent(_ args: JSONValue, context: ToolContext) async -> ToolResult {
        let goal = args["goal"]?.string ?? ""
        guard !goal.isEmpty else { return ToolResult(text: "Fehler: 'goal' fehlt.", isError: true) }
        guard let ref = context.currentModel ?? store.effectiveDefaultModel else { return ToolResult(text: "Kein Modell eingerichtet.", isError: true) }
        let runner = AgentRunner(store: store)
        let o = await runner.run(goal: goal, model: ref, conversationID: context.conversationID, attachments: context.attachments, maxRounds: store.settings.agentMaxSteps)
        var text = "Agent fertig (\(o.toolSteps) Werkzeugaufrufe)."
        if !o.fileIDs.isEmpty { text += " Erzeugte Dateien werden im Chat angezeigt." }
        text += "\n" + (o.text.isEmpty ? "(keine Textantwort)" : o.text)
        if let e = o.error { text += "\nHinweis: \(e)" }
        return ToolResult(text: text, imageIDs: o.imageIDs, fileIDs: o.fileIDs, isError: o.error != nil && o.text.isEmpty)
    }

    func imageBackend() -> (ProviderConfig?, String?, String) {
        let s = store.settings
        switch s.imageEngine {
        case .apple: return (nil, nil, "")
        case .local: return (nil, nil, s.localImageModel)
        case .openai:
            let p = store.firstProvider(of: .openai)
            return (p, p.flatMap { store.apiKey(for: $0) }, s.imageModelOpenAI)
        case .gemini:
            let p = store.firstProvider(of: .gemini)
            return (p, p.flatMap { store.apiKey(for: $0) }, s.imageModelGemini)
        case .xai:
            let p = store.firstProvider(of: .xai)
            return (p, p.flatMap { store.apiKey(for: $0) }, s.imageModelXAI)
        case .openrouter:
            let p = store.firstProvider(of: .openrouter)
            return (p, p.flatMap { store.apiKey(for: $0) }, s.imageModelOpenRouter)
        }
    }

    private func askModel(_ args: JSONValue, context: ToolContext) async -> ToolResult {
        let task = args["task"]?.string ?? ""
        guard !task.isEmpty else { return ToolResult(text: "Fehler: 'task' fehlt.", isError: true) }
        let hint = ChainStep.ModelHint(rawValue: args["model"]?.string ?? "smart") ?? .smart
        guard let ref = Backends.resolve(hint: hint, current: context.currentModel, store: store) else {
            return ToolResult(text: "Kein passendes Modell für '\(hint.rawValue)' eingerichtet.", isError: true)
        }
        do {
            let text = try await Backends.complete(model: ref, system: Prompts.subAgent, user: task, store: store)
            return ToolResult(text: "Antwort von \(store.displayName(ref)):\n\(text)")
        } catch {
            return ToolResult(text: "Das Modell \(store.displayName(ref)) konnte nicht antworten: \(error.localizedDescription)", isError: true)
        }
    }

    private func fetchURL(_ s: String) async -> ToolResult {
        guard store.settings.webFetchEnabled else { return ToolResult(text: "Webzugriff ist ausgeschaltet.", isError: true) }
        guard let url = URL(string: s), url.scheme == "https" || url.scheme == "http" else { return ToolResult(text: "Ungültige Adresse.", isError: true) }
        do {
            var req = URLRequest(url: url)
            req.setValue("Mozilla/5.0 (iPad; CPU OS 26_0 like Mac OS X) Lotse", forHTTPHeaderField: "User-Agent")
            req.timeoutInterval = 30
            let (data, resp) = try await HTTP.session.data(for: req)
            let code = (resp as? HTTPURLResponse)?.statusCode ?? 0
            guard (200..<400).contains(code) else { return ToolResult(text: "Seite antwortet mit Fehler \(code).", isError: true) }
            let html = String(decoding: data.prefix(2_000_000), as: UTF8.self)
            let text = HTMLText.extract(html)
            return ToolResult(text: "Inhalt von \(url.absoluteString):\n" + String(text.prefix(14000)))
        } catch {
            return ToolResult(text: "Seite konnte nicht geladen werden: \(error.localizedDescription)", isError: true)
        }
    }
}

enum HTMLText {
    /// Grobe, robuste HTML→Text-Umwandlung ohne WebKit.
    static func extract(_ html: String) -> String {
        var s = html
        for tag in ["script", "style", "noscript", "svg", "head", "nav", "footer"] {
            while let r = s.range(of: "<\(tag)", options: .caseInsensitive),
                  let e = s.range(of: "</\(tag)>", options: .caseInsensitive, range: r.upperBound..<s.endIndex) {
                s.removeSubrange(r.lowerBound..<e.upperBound)
            }
        }
        s = s.replacingOccurrences(of: "<br\\s*/?>|</p>|</div>|</li>|</h[1-6]>|</tr>", with: "\n", options: .regularExpression)
        s = s.replacingOccurrences(of: "<li[^>]*>", with: "• ", options: .regularExpression)
        s = s.replacingOccurrences(of: "<[^>]+>", with: "", options: .regularExpression)
        let entities = ["&nbsp;": " ", "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": "\"", "&#39;": "'", "&auml;": "ä", "&ouml;": "ö", "&uuml;": "ü", "&Auml;": "Ä", "&Ouml;": "Ö", "&Uuml;": "Ü", "&szlig;": "ß"]
        for (k, v) in entities { s = s.replacingOccurrences(of: k, with: v) }
        s = s.replacingOccurrences(of: "[ \\t]+", with: " ", options: .regularExpression)
        s = s.replacingOccurrences(of: "\\n\\s*\\n+", with: "\n\n", options: .regularExpression)
        return s.trimmingCharacters(in: .whitespacesAndNewlines)
    }
}
