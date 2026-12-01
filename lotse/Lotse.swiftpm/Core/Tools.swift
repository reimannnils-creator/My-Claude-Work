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

    static let names = ["generate_image", "create_file", "create_svg", "create_chart", "use_toolkit", "run_code", "run_python", "run_script", "save_script", "set_reminder", "run_agent", "run_subagents", "remember", "forget", "search_memory", "use_skill", "ask_model", "run_chain", "read_attachment", "calculate", "current_datetime", "web_search", "fetch_url"]

    /// Werkzeugliste passend zu Modell und Einstellungen.
    func specs(for model: ModelRef?, context: ToolContext, compact: Bool) -> [ToolSpec] {
        let s = store.settings
        guard s.toolsEnabled else { return [] }
        var out: [ToolSpec] = []
        let imageStyles: JSONValue = s.imageEngine == .apple
            ? ["type": "string", "enum": ["illustration", "animation", "sketch"], "description": "Bildstil: illustration = farbige Illustration (Standard), animation = farbiger 3D-Animationslook, sketch = schwarz-weiße Bleistiftskizze (nur wenn ausdrücklich eine Skizze gewünscht ist)"]
            : ["type": "string", "description": "Optionaler Stil, z. B. Foto, Aquarell, 3D-Render, Pixel-Art"]
        // nur anbieten, wenn ein Bildmodell wirklich bereit ist – sonst verspricht die KI Bilder, die nicht kommen
        if store.imageEngineReady(s.imageEngine) {
        out.append(ToolSpec(name: "generate_image",
            description: "Erzeugt ein Bild und zeigt es dem Nutzer direkt im Chat. Nutze es, wenn der Nutzer ein Bild, Logo, Motiv oder eine Illustration möchte. Schreibe einen ausführlichen, bildhaften Prompt (Motiv, Komposition, Stil, Licht, Farben).",
            parameters: ["type": "object",
                         "properties": ["prompt": ["type": "string", "description": "Detaillierte Bildbeschreibung (am besten auf Englisch)"],
                                        "style": imageStyles,
                                        "aspect": ["type": "string", "enum": ["square", "portrait", "landscape"], "description": "Seitenverhältnis"]],
                         "required": ["prompt"]]))
        }
        out.append(ToolSpec(name: "create_file",
            description: "Erstellt eine Datei mit dem vollständigen Inhalt: txt, md, csv, json, html (Web-Seite oder kleine App – lässt sich in Lotse live ausprobieren), svg, pdf oder Code (py, js, swift, css …). Sie erscheint im Chat zum Öffnen und Teilen. Bei pdf wird der Text (Markdown-Überschriften und Listen werden gesetzt) in ein mehrseitiges PDF umgewandelt.",
            parameters: ["type": "object",
                         "properties": ["name": ["type": "string", "description": "Dateiname mit Endung, z. B. Einkaufsliste.csv oder spiel.html"],
                                        "content": ["type": "string", "description": "Kompletter Inhalt der Datei"],
                                        "format": ["type": "string", "description": "Optional: Dateiformat (sonst aus der Endung des Namens)"]],
                         "required": ["name", "content"]]))
        if !compact {
            out.append(ToolSpec(name: "use_toolkit",
                description: "Führt ein exaktes Offline-Werkzeug aus (Text umformen, Zahlen/Statistik, Umrechnungen, Datum, Zufall, JSON/Base64/Hash). Nutze es statt zu schätzen. Werkzeuge (id): " + Toolkit.all.map(\.id).joined(separator: ", "),
                parameters: Schema.object(["tool": Schema.string("id des Werkzeugs"),
                                           "input": Schema.string("Eingabetext"),
                                           "param": Schema.string("Optionaler zweiter Wert, z. B. Prozent oder Trennzeichen")],
                                          required: ["tool", "input"])))
        }
        out.append(ToolSpec(name: "create_chart",
            description: "Zeichnet ein Diagramm (Balken, Linie, Fläche, Kreis, Ring, Punkte) aus Zahlen und zeigt es im Chat als Grafik. Nutze es, wenn Zahlen anschaulich werden sollen.",
            parameters: Schema.object(["type": Schema.string("bar, line, area, pie, donut oder scatter"),
                                       "title": Schema.string("Überschrift"),
                                       "labels": Schema.array(Schema.string("Beschriftung"), "Beschriftungen der X-Achse bzw. der Kreisstücke"),
                                       "series": Schema.array(Schema.object(["name": Schema.string("Name der Reihe"),
                                                                             "values": Schema.array(Schema.number("Wert"), "Zahlenwerte")], required: ["values"]),
                                                              "Datenreihen (bei Kreis nur die erste)"),
                                       "x_label": Schema.string("Optional: Achsentitel X"),
                                       "y_label": Schema.string("Optional: Achsentitel Y")],
                                      required: ["type", "series"])))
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
        if s.pythonEnabled && PythonRunner.isAvailable {
            out.append(ToolSpec(name: "run_python",
                description: "Führt Python 3 (Standardbibliothek: math, statistics, csv, json, re, datetime, random, itertools …; ohne Internet, ohne Zusatzpakete) auf dem Gerät aus. Angehängte Textdateien (z. B. CSV) liegen im aktuellen Verzeichnis; neu geschriebene Dateien erscheinen im Chat. Ausgaben mit print(). Variablen bleiben zwischen Aufrufen erhalten.",
                parameters: Schema.object(["code": Schema.string("Python-Code")], required: ["code"])))
        }
        if !store.scripts.isEmpty {
            let names = store.scripts.prefix(30).map { "\($0.name) (\($0.language.label))" }.joined(separator: ", ")
            out.append(ToolSpec(name: "run_script",
                description: "Führt ein gespeichertes Skript des Nutzers aus. Verfügbar: \(names). 'input' steht im Skript als Variable INPUT bereit.",
                parameters: Schema.object(["name": Schema.string("Name des Skripts"), "input": Schema.string("Optionale Eingabe")], required: ["name"])))
        }
        if !compact {
            out.append(ToolSpec(name: "save_script",
                description: "Speichert ein wiederverwendbares Skript (JavaScript oder Python) in der Skript-Bibliothek des Nutzers, wenn er das möchte. Es lässt sich später per Knopfdruck oder mit run_script ausführen.",
                parameters: Schema.object(["name": Schema.string("Kurzer Name"), "language": Schema.string("javascript oder python"),
                                           "code": Schema.string("Vollständiger Code"), "summary": Schema.string("Was das Skript tut, ein Satz")],
                                          required: ["name", "language", "code"])))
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
            let task = Schema.object(["title": Schema.string("Kurzer Titel"), "task": Schema.string("Vollständige, eigenständige Aufgabe mit allem Kontext")], required: ["task"])
            out.append(ToolSpec(name: "run_subagents",
                description: "Verteilt bis zu fünf unabhängige Teilaufgaben an Hilfs-Agenten (jeder mit Werkzeugen) und liefert alle Ergebnisse gesammelt zurück – z. B. mehrere Themen recherchieren, Varianten entwerfen, Teile eines Dokuments schreiben.",
                parameters: Schema.object(["tasks": Schema.array(task, "Teilaufgaben"),
                                           "model": Schema.string("Optional: current, fast, smart oder local")], required: ["tasks"])))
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
                description: "Gibt eine Teilaufgabe an ein anderes KI-Modell (Sub-Agent) und liefert dessen Ergebnis zurück. 'smart' = stärkstes Modell, 'fast' = schnelles Modell, 'local' = lokales Modell auf dem Gerät, 'apple' = Apple-Modell.",
                parameters: ["type": "object",
                             "properties": ["task": ["type": "string", "description": "Vollständige, eigenständige Aufgabenbeschreibung inkl. Kontext"],
                                            "model": ["type": "string", "enum": ["smart", "fast", "local", "apple"], "description": "Welches Modell"]],
                             "required": ["task"]]))
            // nur selbst angelegte Abläufe anbieten – die mitgelieferten Beispiele sollen die KI nicht ablenken
            let ownChains = store.chains.filter { !$0.builtIn }
            if !ownChains.isEmpty && !compact {
                let names = ownChains.map(\.name).joined(separator: ", ")
                out.append(ToolSpec(name: "run_chain",
                    description: "Startet einen vom Nutzer gespeicherten Ablauf (mehrere Schritte mit verschiedenen Modellen). Verfügbar: \(names).",
                    parameters: ["type": "object",
                                 "properties": ["chain": ["type": "string", "description": "Name des Ablaufs"], "input": ["type": "string", "description": "Eingabe für den ersten Schritt"]],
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
            out.append(ToolSpec(name: "web_search",
                description: "Sucht im Internet (Wikipedia und DuckDuckGo-Kurzantworten) und liefert Treffer mit Adressen. Für Fakten, Begriffe, Personen, Orte und aktuelle Themen; danach bei Bedarf fetch_url für den ganzen Text.",
                parameters: Schema.object(["query": Schema.string("Suchbegriffe"), "language": Schema.string("Optional: Sprachkürzel, z. B. de oder en")], required: ["query"])))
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
        case "run_python":
            return await runPython(args, context: context)
        case "create_chart":
            return createChart(args, context: context)
        case "use_toolkit":
            // 1.4: die 120 Offline-Werkzeuge des Werkzeugkastens
            let id = args["tool"]?.string ?? ""
            guard let tool = Toolkit.tool(id) else {
                return ToolResult(text: "Unbekanntes Werkzeug „\(id)“. Verfügbar: " + Toolkit.all.map(\.id).joined(separator: ", "), isError: true)
            }
            let result = tool.run(args["input"]?.string ?? "", args["param"]?.string ?? tool.paramDefault)
            return ToolResult(text: "\(tool.name):\n\(result)")
        case "web_search":
            guard store.settings.webFetchEnabled else { return ToolResult(text: "Webzugriff ist ausgeschaltet (Einstellungen → Werkzeuge).", isError: true) }
            let text = await WebSearch.search(args["query"]?.string ?? "", language: args["language"]?.string ?? "de")
            return ToolResult(text: text)
        case "run_script":
            return await runScript(args, context: context)
        case "save_script":
            return saveScript(args)
        case "set_reminder":
            return await setReminder(args)
        case "run_agent":
            return await runAgent(args, context: context)
        case "run_subagents":
            return await runSubagents(args, context: context)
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
                return ToolResult(text: "Ablauf nicht gefunden.", isError: true)
            }
            let runner = ChainRunner(store: store)
            let result = await runner.run(chain, input: args["input"]?.string ?? "", conversationID: context.conversationID, currentModel: context.currentModel) { _ in }
            return ToolResult(text: result.finalText.isEmpty ? "Der Ablauf hat kein Textergebnis geliefert." : result.finalText, imageIDs: result.imageIDs, fileIDs: result.fileIDs)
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
        var style = args["style"]?.string ?? (s.imageEngine == .apple ? s.appleImageStyle : nil)
        // Modelle wählen bei „Zeichne …“ gern „sketch“ – das ergibt farblose Bleistiftbilder. Nur bei ausdrücklichem Wunsch.
        if style == "sketch", !ImagePrompting.wantsMonochrome(prompt) {
            style = s.appleImageStyle == "sketch" ? "illustration" : s.appleImageStyle
        }
        // Stable Diffusion und Image Playground verstehen Deutsch schlecht → vorher übersetzen
        prompt = await ImagePrompting.prepare(prompt, engine: s.imageEngine, current: context.currentModel, store: store)
        if let st = style, s.imageEngine != .apple, s.imageEngine != .local, !st.isEmpty, !prompt.lowercased().contains(st.lowercased()) {
            prompt += ", style: \(st)"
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

    // MARK: Neu in 1.3: Python, Diagramme, Skripte, Hilfs-Agenten

    /// Textdateien aus den Anhängen des Chats (für Python).
    private func attachmentFiles(_ context: ToolContext) -> [String: String] {
        var files: [String: String] = [:]
        for a in context.attachments where a.kind != .image {
            if let t = a.extractedText, !t.isEmpty { files[PythonRunner.cleanName(a.filename)] = t }
        }
        return files
    }

    private func runPython(_ args: JSONValue, context: ToolContext) async -> ToolResult {
        guard store.settings.pythonEnabled else { return ToolResult(text: "Python ist in den Einstellungen ausgeschaltet.", isError: true) }
        let code = args["code"]?.string ?? ""
        guard !code.isEmpty else { return ToolResult(text: "Fehler: 'code' fehlt.", isError: true) }
        let input = attachmentFiles(context)
        let o = await PythonRunner.shared.run(code, files: input, timeout: 90)
        var ids: [String] = []
        var names: [String] = []
        for (name, content) in o.files.sorted(by: { $0.key < $1.key }) where input[name] != content && !content.isEmpty {
            let format = FileFormat.normalize(nil, name: name)
            if let f = try? store.saveFile(name: (name as NSString).lastPathComponent, format: format, content: content, conversationID: context.conversationID) {
                ids.append(f.id)
                names.append(f.name)
            }
            if ids.count >= 6 { break }
        }
        var text = "Ausgabe (Python, auf dem Gerät ausgeführt, \(String(format: "%.1f", o.seconds)) s):\n" + o.report
        if !names.isEmpty { text += "\nErzeugte Dateien (werden im Chat angezeigt): " + names.joined(separator: ", ") }
        return ToolResult(text: text, fileIDs: ids, isError: o.isError)
    }

    private func createChart(_ args: JSONValue, context: ToolContext) -> ToolResult {
        var series: [ChartMaker.Series] = []
        for s in args["series"]?.array ?? [] {
            if let vals = s["values"]?.array {
                series.append(ChartMaker.Series(name: s["name"]?.string ?? "", values: vals.compactMap(\.double)))
            } else if let vals = s.array {
                series.append(ChartMaker.Series(name: "", values: vals.compactMap(\.double)))
            }
        }
        if series.isEmpty, let vals = args["values"]?.array {
            series = [ChartMaker.Series(name: "", values: vals.compactMap(\.double))]
        }
        guard !series.isEmpty, !series[0].values.isEmpty else { return ToolResult(text: "Fehler: 'series' mit Zahlen fehlt.", isError: true) }
        let labels: [String] = (args["labels"]?.array ?? []).map { v in
            if let s = v.string { return s }
            if let d = v.double { return ChartMaker.num(d) }
            return ""
        }
        let title = args["title"]?.string ?? "Diagramm"
        let svg = ChartMaker.svg(type: args["type"]?.string ?? "bar", title: title, labels: labels, series: series,
                                 xLabel: args["x_label"]?.string ?? "", yLabel: args["y_label"]?.string ?? "")
        do {
            let f = try store.saveFile(name: title, format: "svg", content: svg, conversationID: context.conversationID)
            return ToolResult(text: "Das Diagramm „\(f.name)“ wird dem Nutzer bereits angezeigt (als Bild teilbar). Fasse die wichtigste Erkenntnis in einem Satz zusammen.", fileIDs: [f.id])
        } catch {
            return ToolResult(text: "Diagramm konnte nicht gespeichert werden: \(error.localizedDescription)", isError: true)
        }
    }

    private func runScript(_ args: JSONValue, context: ToolContext) async -> ToolResult {
        let n = (args["name"]?.string ?? "").lowercased()
        guard let s = store.scripts.first(where: { $0.name.lowercased() == n }) ?? store.scripts.first(where: { !n.isEmpty && $0.name.lowercased().contains(n) }) else {
            return ToolResult(text: "Skript nicht gefunden. Verfügbar: " + store.scripts.map(\.name).joined(separator: ", "), isError: true)
        }
        let r = await ScriptRunner.run(s, input: args["input"]?.string ?? "", files: attachmentFiles(context))
        store.recordScriptOutput(s.id, r.text)
        return ToolResult(text: "Ausgabe von „\(s.name)“ (\(s.language.label)):\n" + r.text, isError: r.isError)
    }

    private func saveScript(_ args: JSONValue) -> ToolResult {
        let name = (args["name"]?.string ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let code = args["code"]?.string ?? ""
        guard !name.isEmpty, !code.isEmpty else { return ToolResult(text: "Fehler: 'name' und 'code' werden gebraucht.", isError: true) }
        let lang: SavedScript.Language = (args["language"]?.string ?? "").lowercased().hasPrefix("py") ? .python : .javascript
        let s = store.upsertScript(name: name, language: lang, code: code, summary: args["summary"]?.string ?? "")
        store.show("Skript gespeichert", symbol: "curlybraces")
        return ToolResult(text: "Skript „\(s.name)“ (\(s.language.label)) ist in der Skript-Bibliothek gespeichert.")
    }

    private func runSubagents(_ args: JSONValue, context: ToolContext) async -> ToolResult {
        let items = (args["tasks"]?.array ?? []).prefix(5)
        guard !items.isEmpty else { return ToolResult(text: "Fehler: 'tasks' fehlt.", isError: true) }
        guard let current = context.currentModel ?? store.effectiveDefaultModel else { return ToolResult(text: "Kein Modell eingerichtet.", isError: true) }
        let hint = ChainStep.ModelHint(rawValue: args["model"]?.string ?? "current") ?? .current
        let model = Backends.resolve(hint: hint, current: current, store: store) ?? current
        let runner = AgentRunner(store: store)
        var parts: [String] = []
        var images: [String] = []
        var files: [String] = []
        for (i, item) in items.enumerated() {
            if Task.isCancelled { break }
            let title = item["title"]?.string ?? "Teilaufgabe \(i + 1)"
            let task = item["task"]?.string ?? item.string ?? ""
            guard !task.isEmpty else { continue }
            let o = await runner.run(goal: task, model: model, conversationID: context.conversationID, attachments: context.attachments,
                                     maxRounds: store.settings.agentMaxSteps)
            images += o.imageIDs
            files += o.fileIDs
            parts.append("## \(title)\n" + (o.text.isEmpty ? "(kein Ergebnis)" : o.text) + (o.error.map { "\n(Hinweis: \($0))" } ?? ""))
        }
        return ToolResult(text: "Ergebnisse der Hilfs-Agenten (\(store.displayName(model))):\n\n" + parts.joined(separator: "\n\n"), imageIDs: images, fileIDs: files)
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

    func imageBackend(for engine: ImageEngine? = nil) -> (ProviderConfig?, String?, String) {
        let s = store.settings
        switch engine ?? s.imageEngine {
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
