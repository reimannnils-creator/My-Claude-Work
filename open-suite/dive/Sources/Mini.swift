import AppKit
import os

/// Das kleine Modell auf deinem Mac (EmbeddingGemma 2, etwa 310 MB). Es versteht in rund
/// 15 Millisekunden, worum es in einem Satz geht, ohne Internet. Einfaches macht Dive
/// damit sofort selbst, alles andere bekommt Claude.
/// Läuft nur, solange der Kreis offen ist. Fehlt es, geht eben alles an Claude.
final class Mini: @unchecked Sendable {
    static let folder = URL.applicationSupportDirectory.appending(path: "Wirbel")
    private struct Label: Decodable { let id: String; let key: String?; let done: String? }
    private struct About: Decodable { let model, prefix: String; let dim: Int; let labels: [Label] }

    /// Heißt etwas auf dem Bildschirm genau so? (Knopf oder Menüpunkt der vorderen App)
    var onScreen: (String) -> Quick? = { _ in nil }

    private let apps: AppIndex
    private let about: About
    /// Eine Entscheidungsschicht: eine für den Mac und eine für Minecraft.
    private struct Head { let name: String; let labels: [Label]; let weights: [[Float]]; let mean: [Float] }
    private let mac: Head, game: Head?
    /// Läuft Minecraft vorne? Dann heißt „geh zurück“ etwas anderes.
    var inGame: () -> Bool = { Game.minecraft }
    private let server: URL
    private let model: URL
    private let port = Int.random(in: 49_200...64_000)
    private let password = UUID().uuidString
    private struct State { var process: Process?; var ready = false; var wanted = false; var watch: Task<Void, Never>?; var known: [String: (String, Double)] = [:] }
    private let state = OSAllocatedUnfairLock(uncheckedState: State())
    var isReady: Bool { state.withLock { $0.ready } }
    var pid: pid_t? { state.withLock { $0.process?.processIdentifier } }

    private let session: URLSession = {
        let c = URLSessionConfiguration.ephemeral
        c.timeoutIntervalForRequest = 1.5
        c.connectionProxyDictionary = [:] // bleibt immer auf diesem Mac
        return URLSession(configuration: c)
    }()

    init?(apps: AppIndex, resources: URL? = Bundle.main.resourceURL) {
        guard let resources, let json = try? Data(contentsOf: resources.appending(path: "klein.json")),
              let about = try? JSONDecoder().decode(About.self, from: json),
              let raw = try? Data(contentsOf: resources.appending(path: "klein.bin")),
              raw.count == (about.labels.count * (about.dim + 1) + about.dim) * 4 else { return nil }
        self.apps = apps
        self.about = about
        server = Self.folder.appending(path: "llama/b13710/llama-server")
        model = Self.folder.appending(path: "modelle/\(about.model)")
        mac = Self.head("mac", about, raw)
        if let j = try? Data(contentsOf: resources.appending(path: "spiel.json")), let a = try? JSONDecoder().decode(About.self, from: j), a.dim == about.dim, a.prefix == about.prefix,
           let r = try? Data(contentsOf: resources.appending(path: "spiel.bin")), r.count == (a.labels.count * (a.dim + 1) + a.dim) * 4 { game = Self.head("spiel", a, r) } else { game = nil }
        guard FileManager.default.isExecutableFile(atPath: server.path), FileManager.default.fileExists(atPath: model.path) else { return nil }
    }

    private static func head(_ name: String, _ about: About, _ raw: Data) -> Head {
        let all = raw.withUnsafeBytes { Array($0.bindMemory(to: Float.self)) }, row = about.dim + 1
        return Head(name: name, labels: about.labels, weights: about.labels.indices.map { Array(all[$0 * row..<($0 + 1) * row]) }, mean: Array(all.suffix(about.dim)))
    }

    /// Startet das Modell und passt danach auf: Beendet macOS es bei vollem Speicher, ist es gleich
    /// wieder da. Der kleine Gruß alle paar Sekunden hält es außerdem wach, damit der nächste Satz schnell geht.
    func start() async {
        await launch()
        state.withLock { s in
            s.wanted = true
            guard s.watch == nil else { return }
            s.watch = Task.detached(priority: .utility) { [weak self] in
                var misses = 0
                while !Task.isCancelled {
                    try? await Task.sleep(for: .seconds(4))
                    guard let self, !Task.isCancelled, self.state.withLock({ $0.wanted }) else { return }
                    if self.state.withLock({ $0.process == nil }) { await self.launch(); misses = 0; continue }
                    if await self.embed("bereit") != nil { misses = 0 } else { misses += 1 }
                    if misses >= 3 { self.state.withLock { $0.process }?.terminate(); misses = 0 }
                }
            }
        }
    }

    private func launch() async {
        guard state.withLock({ $0.process == nil }) else { return }
        let testing = CommandLine.arguments.contains("--selftest")
        if !testing { Self.stopLeftover(server) }
        let p = Process()
        p.executableURL = server
        p.arguments = ["-m", model.path, "--embedding", "--host", "127.0.0.1", "--port", "\(port)", "-ngl", "99", "-c", "512", "-b", "512", "-ub", "512", "-np", "1", "--no-webui"]
        p.environment = ["LLAMA_API_KEY": password, "HOME": NSHomeDirectory(), "TMPDIR": NSTemporaryDirectory()]
        p.standardOutput = FileHandle.nullDevice
        p.standardError = FileHandle.nullDevice
        p.terminationHandler = { [state] dead in state.withLock { if $0.process === dead { $0.process = nil; $0.ready = false } } }
        do { try p.run() } catch { log("Kleines Modell startet nicht: \(error.localizedDescription)"); return }
        state.withLock { $0.process = p }
        if !testing { UserDefaults.standard.set(Int(p.processIdentifier), forKey: "miniPID") }
        for _ in 0..<200 where p.isRunning {
            if await embed("bereit") != nil { state.withLock { $0.ready = true }; return }
            try? await Task.sleep(for: .milliseconds(50))
        }
        log("Kleines Modell antwortet nicht")
    }

    func stop() {
        let p = state.withLock { s in
            s.watch?.cancel(); s.watch = nil; s.wanted = false
            defer { s.process = nil; s.ready = false; s.known = [:] }
            return s.process
        }
        p?.terminate()
        UserDefaults.standard.removeObject(forKey: "miniPID")
    }

    /// Falls Dive einmal abgestürzt ist: das übrig gebliebene Modell beenden, aber nur ein verwaistes.
    /// Gehört es noch zu einem laufenden Dive, bleibt es an.
    private static func stopLeftover(_ server: URL) {
        let pid = pid_t(UserDefaults.standard.integer(forKey: "miniPID"))
        guard pid > 1 else { return }
        var path = [CChar](repeating: 0, count: 4096)
        guard proc_pidpath(pid, &path, UInt32(path.count)) > 0, String(cString: path) == server.path else { return }
        var info = proc_bsdinfo()
        guard proc_pidinfo(pid, PROC_PIDTBSDINFO, 0, &info, Int32(MemoryLayout<proc_bsdinfo>.size)) > 0, info.pbi_ppid == 1 else { return }
        kill(pid, SIGTERM)
    }

    /// Kennt Dive für diesen Satz schon einen Klickweg? Dazu die App, falls der Satz sie gerade erst geöffnet hat.
    var learned: (String, String?) -> Quick? = { _, _ in nil }

    /// Zerlegt den Satz in Schritte, die ohne Internet gehen. nil heißt: Modell ist nicht bereit.
    func decide(_ sentence: String) async -> Plan? {
        guard isReady, !Segmenter.plain(sentence).isEmpty else { return nil }
        if let game, inGame(), let plan = await moves(sentence, game) { return plan }
        // „Drück und halte die Leertaste“ ist ein Befehl und nicht zwei.
        let sentence = sentence.replacing(/\b[Dd]rück(e)? und (halt(e)?)\b/, with: "halte")
        let parts = await split(Slots.clauses(sentence))
        var plan = Plan()
        var opened: String? // die App, in der es ab hier weitergeht
        for (i, part) in parts.enumerated() {
            // Hat dieser Satz hier schon einmal geklappt, geht es denselben Weg, ohne zu fragen.
            if let way = learned(part, opened) {
                plan.steps.append(way)
                if i == parts.count - 1 { plan.hold = 0.2 }
                continue
            }
            // Scrollen und Zoomen mit Richtung und Menge ist eindeutig, da muss das Modell nicht raten.
            if let g = Slots.glide(part) {
                plan.steps.append(.glide(g))
                if i == parts.count - 1 { plan.hold = 0.24 } // „… ein bisschen“, „… auf das Gesicht“
                continue
            }
            guard let (id, sure) = await meaning(part) else { return nil }
            // „Kursiv“, „Neues Dokument“: Steht genau das im Menü oder auf einem Knopf, ist die Sache klar.
            if parts.count == 1, ["ask", "ignore"].contains(id), let q = named(part) { return Plan(steps: [q], hold: 0.24) }
            if id == "ignore", parts.count == 1, sure > 0.93 { return .ignore }
            // „Geh auf YouTube und such nach Katzen“: dort suchen, nicht bei Google.
            var place: String?
            if case .site(let u, _)? = plan.steps.last { place = Slots.engine(for: u) } else if plan.steps.isEmpty {
                let last = Slots.recent.withLock { $0 }
                if Date().timeIntervalSince(last.1) < 90 { place = Slots.engine(for: last.0) }
            }
            guard let step = step(part, id, sure, place) else { plan.rest = true; break }
            plan.steps.append(step)
            if case .open(let name, _) = step { opened = name }
            if i == parts.count - 1 {
                switch step {
                case .open: plan.early = sure > 0.8
                case .press(let key, _): plan.early = sure > 0.85 && Self.gentle.contains(key)
                case .site, .write, .click, .mark, .note: plan.hold = 0.28 // hier kommt gern noch ein Wort
                case .hold: plan.hold = 0.3 // „… drei Sekunden lang“
                case .glide: plan.hold = 0.24
                case .quit, .quitMine, .wipe, .draw, .menu, .release, .move, .way: break
                }
            }
        }
        return plan
    }

    /// Minecraft: Bewegungen gehen sofort. nil heißt: Das meint den Mac und nicht das Spiel.
    private func moves(_ sentence: String, _ head: Head) async -> Plan? {
        var plan = Plan()
        for part in Slots.clauses(sentence) {
            guard let (id, sure) = await meaning(part, head) else { return nil }
            if id == "system" { return plan.steps.isEmpty ? nil : Plan(steps: plan.steps, rest: true) }
            if id == "ignore", plan.steps.isEmpty { return sure > 0.9 ? .ignore : .ask }
            let words = Segmenter.plain(part).split(separator: " ")
            guard sure > 0.55, words.count <= 10, id == "halt" || !words.contains(where: ["nicht", "wenn", "sobald", "bis", "kein", "zum", "zur"].contains), let q = Slots.move(id, part) else { plan.rest = true; return plan }
            plan.steps.append(q)
        }
        plan.hold = 0.16
        return plan
    }

    private func named(_ part: String) -> Quick? {
        let w = Self.core(part).split(separator: " ").map(String.init).filter { !["mach", "mache", "das", "den", "die", "mal", "bitte"].contains($0) }
        guard (1...4).contains(w.count), !w.contains(where: ["nicht", "kein", "keine"].contains) else { return nil }
        let name = w.joined(separator: " ")
        return Hands.squash(name).count > 3 && !Slots.delicate.contains(where: name.contains) ? onScreen(name) : nil
    }

    /// „Tab zu und dann lauter“: Auch ohne Verb im zweiten Teil sind das zwei Befehle.
    /// Nur trennen, wenn das Modell in beiden Hälften einen Befehl erkennt, sonst bleibt der Satz ganz.
    private func split(_ clauses: [String]) async -> [String] {
        var out: [String] = []
        for c in clauses {
            guard let (a, b) = Slots.halves(c), let x = await meaning(a), let y = await meaning(b),
                  ![x.0, y.0].contains(where: ["ask", "ignore", "search", "write", "draw", "mark", "hold"].contains), min(x.1, y.1) > 0.6 else { out.append(c); continue }
            out += [a, b]
        }
        return out
    }

    /// Diese Tasten dürfen schon mitten im Satz wirken.
    private static let gentle: Set<String> = ["volume_up", "volume_down", "brightness_up", "brightness_down", "page_down", "page_up"]

    /// Worum geht es, und wie sicher ist das?
    private func meaning(_ part: String, _ other: Head? = nil) async -> (String, Double)? {
        let words = Self.core(part), head = other ?? mac, key = head.name + ":" + words
        guard !words.isEmpty else { return ("ask", 1) }
        if let q = state.withLock({ $0.known[key] }) { return q }
        guard let v = await embed(words) else { return nil }
        var z = head.weights.map { w in zip(w, zip(v, head.mean)).reduce(w[about.dim]) { $0 + $1.0 * ($1.1.0 - $1.1.1) * 10 } }
        let top = z.max() ?? 0
        z = z.map { exp($0 - top) }
        let sum = z.reduce(0, +), best = z.indices.max { z[$0] < z[$1] }!
        let q = (head.labels[best].id, Double(z[best] / sum))
        state.withLock { if $0.known.count > 600 { $0.known = [:] }; $0.known[key] = q }
        return q
    }

    /// „Und jetzt bitte lauter“ → „lauter“
    private static func core(_ sentence: String) -> String {
        var w = Segmenter.plain(sentence).split(separator: " ")
        while w.count > 1, let f = w.first, ["und", "jetzt", "dann", "so", "ok", "okay", "also", "bitte"].contains(f) { w.removeFirst() }
        return w.joined(separator: " ")
    }

    /// Macht aus der Bedeutung einen Schritt. Im Zweifel nil, dann macht es Claude.
    private func step(_ part: String, _ id: String, _ sure: Double, _ place: String?) -> Quick? {
        let words = Self.core(part).split(separator: " ").map(String.init)
        if words.contains(where: ["nicht", "wenn", "sobald", "kein", "keine"].contains) { return nil }
        guard sure > 0.5 else { return nil }
        if ["hold", "click", "ask"].contains(id), let h = Slots.hold(part), id != "ask" || h.name == nil { return .hold(h) }
        switch id {
        case "app", "site":
            // „Öffne YouTube“: App, wenn es sie gibt, sonst die Webseite.
            let site = Slots.site(part)
            if id == "site", let site { return site }
            return apps.named(in: words).map { n in
                .open(n, new: Hands.makers.contains(apps.exact(n)?.bundleID ?? "") && !words.contains(where: ["wechsel", "wechsle", "zurück", "zeig", "zeige", "geh", "gehe", "hol", "wieder"].contains))
            } ?? site
        case "search": return Slots.search(part, on: place)
        case "click": return Slots.click(part)
        case "write": return Slots.note(part) ?? (Slots.onWall(part) ? nil : Slots.write(part))
        case "draw": return Slots.note(part) ?? Slots.draw(part)
        case "mark": return Slots.mark(part)
        case "wipe": return Slots.halves(part) == nil && sure > 0.7 ? .wipe : nil
        case "quit": return Slots.quit(part, apps)
        case "release": return .release
        case "ask", "ignore", "hold": return nil
        default: break
        }
        // Zwei Aufträge in einem Satz, aber nur einer erkannt: nichts verschlucken.
        guard Slots.halves(part) == nil else { return nil }
        guard sure > 0.6, words.count <= 9, let l = about.labels.first(where: { $0.id == id }) else { return nil }
        var key = l.key ?? ""
        if let way = ["zoom_in": Glide.Way.bigger, "zoom_out": .smaller][id] {
            // Mit Ziel („das Gesicht“) muss jemand hinsehen.
            guard sure > 0.75 || words.contains(where: { $0.contains("zoom") }), !words.contains(where: ["auf", "bis", "zu", "zum", "zur", "gesicht", "stelle", "ecke", "prozent", "schrift", "text", "fenster"].contains) else { return nil }
            let little = words.contains(where: ["bisschen", "etwas", "stück", "leicht"].contains), lots = words.contains(where: ["viel", "weit", "ganz", "stark"].contains)
            return .glide(Glide(way: way, much: little ? 1.25 : lots ? 2.8 : 1.6))
        }
        if words.contains("ganz"), let far = ["scroll_up": ("cmd+Up", "Ganz oben"), "scroll_down": ("cmd+Down", "Ganz unten")][id] { return .press(far.0, far.1) }
        if let way = ["scroll_up": Glide.Way.up, "scroll_down": .down][id] {
            guard !words.contains("bis") else { return nil } // „… bis zum Impressum“
            let little = words.contains(where: ["bisschen", "etwas", "stück", "stückchen"].contains), lots = words.contains(where: ["viel", "weit"].contains)
            return .glide(Glide(way: way, much: little ? 0.35 : lots ? 2.2 : 0.8))
        }
        if id == "close_window", !Self.browsers.contains(NSWorkspace.shared.frontmostApplication?.bundleIdentifier ?? "") { key = "cmd+w" }
        return key.isEmpty ? nil : .press(key, l.done ?? "Erledigt")
    }
    private static let browsers: Set<String> = ["com.apple.Safari", "net.imput.helium", "com.google.Chrome", "org.mozilla.firefox", "com.microsoft.edgemac"]

    private func embed(_ words: String) async -> [Float]? {
        var r = URLRequest(url: URL(string: "http://127.0.0.1:\(port)/v1/embeddings")!)
        r.httpMethod = "POST"
        r.setValue("application/json", forHTTPHeaderField: "content-type")
        r.setValue("Bearer \(password)", forHTTPHeaderField: "authorization")
        r.httpBody = try? JSONSerialization.data(withJSONObject: ["input": about.prefix + words])
        guard let (data, _) = try? await session.data(for: r),
              let list = (try? JSONSerialization.jsonObject(with: data) as? [String: Any])?["data"] as? [[String: Any]],
              let v = (list.first?["embedding"] as? [NSNumber])?.map(\.floatValue), v.count == about.dim else { return nil }
        let n = sqrt(v.reduce(0) { $0 + $1 * $1 })
        return n > 0 ? v.map { $0 / n } : nil
    }
}
