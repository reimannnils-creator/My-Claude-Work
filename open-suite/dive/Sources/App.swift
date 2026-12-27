import AppKit
import SwiftUI
import os

@MainActor
final class AppDelegate: NSObject, NSApplicationDelegate, NSMenuDelegate {
    private let halt = Halt()
    private let input = InputWatch()
    private let ears = Ears()
    private let ring = Ring()
    private let claude = Claude()
    private let access = Access()
    private lazy var hands = Hands(halt: halt)
    private let voice = Voice()
    private var form: SettingsForm?
    private lazy var brain = Brain(body: hands, claude: claude, halt: halt)
    private lazy var mini = Mini(apps: hands.apps)
    /// Sätze, bei denen das kleine Modell sicher ist. Da müssen die Ohren nicht warten.
    private let clear = OSAllocatedUnfairLock(initialState: ("", 0.0))
    private var trace: [String] = []
    private var miniOff: Task<Void, Never>?
    private var item: NSStatusItem?
    private var window: NSWindow?
    private var poll: Timer?
    private var earsJob: Task<Void, Never>?
    private var pausedAt = Date.distantPast

    func applicationDidFinishLaunching(_ note: Notification) {
        let status = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
        status.button?.image = Self.menuIcon()
        status.button?.toolTip = "Dive: 3× Esc"
        let menu = NSMenu()
        menu.delegate = self
        status.menu = menu
        item = status
        NSApp.mainMenu = Self.editMenu()
        wire()
        access.refresh()
        input.start()
        poll = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { [weak self] _ in
            MainActor.assumeIsolated {
                guard let self else { return }
                self.access.refresh()
                if self.access.control { self.input.start() }
            }
        }
        if !KeyStore.untouched {
            Task {
                let key = await KeyStore.first()
                if !access.ready || key == nil { showSettings() }
            }
        }
        SettingsForm.keepLogin()
        Eyes.warmReading()
        if CommandLine.arguments.contains("--check") { Task { await runCheck() } }
        #if PRUEFEN
        if let i = CommandLine.arguments.firstIndex(of: "--baum"), i + 1 < CommandLine.arguments.count {
            try? Lab.tree(CommandLine.arguments[i + 1]).joined(separator: "\n").write(to: URL(fileURLWithPath: NSTemporaryDirectory() + "wirbel-baum.txt"), atomically: true, encoding: .utf8)
            NSApp.terminate(nil); return
        }
        if let i = CommandLine.arguments.firstIndex(of: "--letzte"), i + 1 < CommandLine.arguments.count {
            try? Lab.lastCommands().joined(separator: "\n").write(toFile: CommandLine.arguments[i + 1], atomically: true, encoding: .utf8)
            NSApp.terminate(nil); return
        }
        if let i = CommandLine.arguments.firstIndex(of: "--wach"), i + 1 < CommandLine.arguments.count {
            Task {
                let lines = await Lab.wake("blockbench", early: true) + ["— ab jetzt mehrmals —"] + (await Lab.wake("blockbench", early: false))
                try? lines.joined(separator: "\n").write(toFile: CommandLine.arguments[i + 1], atomically: true, encoding: .utf8)
                NSApp.terminate(nil)
            }
            return
        }
        if let i = CommandLine.arguments.firstIndex(of: "--schritte"), i + 1 < CommandLine.arguments.count {
            Task { await runSteps(URL(fileURLWithPath: CommandLine.arguments[i + 1])) }
        }
        if let i = CommandLine.arguments.firstIndex(of: "--play"), i + 1 < CommandLine.arguments.count {
            let sentences = CommandLine.arguments[i + 1].split(separator: "|").map(String.init)
            Task { await runPlay(sentences) }
        }
        #endif
    }

    private func wire() {
        hands.onMove = { [ring] p in ring.move(p) }
        hands.onStart = { [ring] in ring.start() }
        hands.onPress = { [ring] in ring.flash() }
        input.takeDrawing = { [hands] in hands.takeDrawing() }
        input.onErase = { [weak self] in
            DispatchQueue.main.async {
                guard let self, self.hands.erase() else { return }
                self.brain.pause() // Mitten im Malen: anhalten, sonst käme der Rest gleich hinterher.
            }
        }
        input.onTripleEsc = { [weak self] in DispatchQueue.main.async { self?.toggle() } }
        input.onTouch = { [weak self, halt, hands] in
            halt.set() // sofort, noch bevor irgendetwas anderes läuft
            SystemPointer.show()
            hands.letGo(all: true)
            DispatchQueue.main.async { self?.brain.pause() }
        }
        input.onClick = { [weak self] _ in
            DispatchQueue.main.async {
                guard let self, Prefs.resumeBy == .anyClick, self.brain.phase == .paused,
                      Date().timeIntervalSince(self.pausedAt) > 0.6 else { return }
                self.brain.resume()
            }
        }
        ring.onClick = { [weak self] in self?.ring.flash(); self?.brain.resume() }

        var before: Phase = .closed
        brain.onPhase = { [weak self] p in
            guard let self else { return }
            let working = p == .thinking || p == .acting, was = before == .thinking || before == .acting
            if working, !was { input.arm(afterClick: before == .paused) }
            if p == .listening, hands.isHolding { input.arm(afterClick: false) } // hält noch etwas: Berühren lässt los
            else if !working { input.disarm(); hands.letGo(all: true) }
            if p == .paused { pausedAt = Date() }
            before = p
            ring.set(p)
            if p == .paused || p == .closed { voice.stop() }
            report()
        }
        brain.onTell = { [ring, voice] in ring.tell($0); voice.say($0) }
        brain.onProblem = { [weak self] e in
            self?.ring.tell(e.localizedDescription)
            if (e as? APIError)?.status == 401 { self?.showSettings() }
        }
        mini?.onScreen = { Outline.spoken($0) }
        remember()
        brain.decide = { [weak self] s in await self?.mini?.decide(s) }
        brain.onClear = { [clear] words, hold in clear.withLock { $0 = (words, hold) } }
        brain.onTrace = { [weak self] line in
            guard let self else { return }
            trace.append(Date().formatted(.dateTime.hour().minute().second()) + "  " + line)
            if trace.count > 40 { trace.removeFirst() }
        }
        ears.patience = { [clear] s in
            Reflex.isStop(s) ? 0.1 : clear.withLock { !$0.0.isEmpty && $0.0 == Segmenter.plain(s) ? $0.1 : nil }
        }
        ears.fine = FineEar()
        hands.recall.fine = ears.fine
        hands.recall.onEnd = { [weak self] name in DispatchQueue.main.async { self?.ring.tell("„\(name)“ ist zu, ich verfolge es nicht mehr"); self?.report() } }
        hands.harness.onOrder = { [weak self] what, on in DispatchQueue.main.async { self?.order(what, on) } }
        if !KeyStore.untouched { hands.harness.start() }
        brain.second = { [ears] in ears.second($0) }
        brain.appNames = { [hands] in hands.apps.names }
        ears.onGap = { [weak self] s in DispatchQueue.main.async { if let self, !self.voice.swallows(s) { self.brain.gap(s) } } }
        ears.onLull = { [weak self] s in DispatchQueue.main.async { if let self, !self.voice.swallows(s) { self.brain.lull(s) } } }
        ears.onDropped = { [weak self] in DispatchQueue.main.async { self?.brain.dropped() } }
        ears.onLevel = { [ring] in ring.level($0) }
        ears.onStatus = { [weak self] s in DispatchQueue.main.async { self?.ring.tell(s) } }
        ears.onPartial = { [weak self] s in
            DispatchQueue.main.async {
                guard let self, self.brain.phase != .closed, !self.voice.swallows(s) else { return }
                self.brain.partial(s)
                self.claude.wake()
                self.brain.anticipate()
            }
        }
        // Schon beim ersten Laut hinsehen und die Leitung wecken.
        ears.onVoice = { [weak self] in
            DispatchQueue.main.async {
                guard let self, self.brain.phase != .closed else { return }
                self.claude.wake()
                self.brain.anticipate()
            }
        }
        ears.onSentence = { [weak self] s in
            DispatchQueue.main.async {
                guard let self else { return }
                if self.voice.swallows(s) { self.brain.dropped() } else { self.brain.hear(s) }
            }
        }
    }

    private lazy var memory = Memory(folder: Mini.folder.appending(path: "gedaechtnis"), given: Bundle.main.url(forResource: "wege", withExtension: "json"))
    /// Hände, Kopf und kleines Modell benutzen dasselbe Gedächtnis.
    private func remember() {
        hands.memory = memory; brain.memory = memory
        mini?.learned = { [memory, hands] clause, app in
            let id = app.flatMap { hands.apps.exact($0)?.bundleID } ?? hands.front
            return memory.way(clause, in: id).map { .way(clause, $0.steps) }
        }
        // Kommt eine App nach vorne, sieht sich Dive nebenbei ihre Knöpfe an.
        NSWorkspace.shared.notificationCenter.addObserver(forName: NSWorkspace.didActivateApplicationNotification, object: nil, queue: .main) { [weak self] n in
            let pid = (n.userInfo?[NSWorkspace.applicationUserInfoKey] as? NSRunningApplication)?.processIdentifier ?? 0
            MainActor.assumeIsolated {
                guard let self, self.brain.phase != .closed else { return }
                Outline.rouse(pid)
                if self.brain.phase == .listening { self.hands.notice(delay: 0.8) }
            }
        }
        // Apps wie Blockbench brauchen nach dem Start gut zwei Sekunden, bis sie ihre Knöpfe verraten: gleich fragen.
        NSWorkspace.shared.notificationCenter.addObserver(forName: NSWorkspace.didLaunchApplicationNotification, object: nil, queue: .main) { [weak self] n in
            let pid = (n.userInfo?[NSWorkspace.applicationUserInfoKey] as? NSRunningApplication)?.processIdentifier ?? 0
            MainActor.assumeIsolated { if let self, self.brain.phase != .closed { Outline.rouse(pid) } }
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 5) { [memory] in MainActor.assumeIsolated { memory.tidy() } }
    }

    /// OpenHarness zeigt an, was Dive gerade macht.
    private func report() { hands.harness.tell(phase: brain.phase, watching: hands.recall.watching, speaks: Prefs.speaks, ready: access.ready && KeyStore.load() != nil) }
    private func order(_ what: String, _ on: Bool) {
        switch what {
        case "open": if brain.phase == .closed { open() }
        case "close": if brain.phase != .closed { close() }
        case "settings": showSettings()
        case "speaks": Prefs.speaks = on; form?.speaks = on; if !on { voice.stop() }
        default: break
        }
        report()
    }

    // MARK: Auf und zu

    func toggle() { brain.phase == .closed ? open() : close() }

    private func open() {
        guard !KeyStore.isAsking else { return } // die Frage von macOS steht noch offen
        access.refresh()
        guard access.ready, KeyStore.load() != nil else { showSettings(); return }
        Keys.loadLayout()
        hands.eyes.measure()
        ring.show()
        brain.open()
        Outline.rouse(NSWorkspace.shared.frontmostApplication?.processIdentifier ?? 0)
        input.watchTrackpad(true)
        let old = earsJob
        earsJob = Task { [weak self, hands, ears] in
            await old?.value
            await Task.detached { hands.apps.refresh() }.value
            ears.hints = hands.apps.names
            do {
                try await ears.start()
                guard let self, self.brain.phase != .closed else { await ears.stop(); return }
            } catch { self?.ring.tell(error.localizedDescription) }
        }
        miniOff?.cancel()
        Task { [mini] in await mini?.start() }
        ears.fine?.start()
        Task { [weak self, claude] in
            do { try await claude.warmUp(); await claude.preload() } catch { self?.brain.onProblem(error) }
        }
    }

    private func close() {
        brain.close()
        voice.stop()
        hands.recall.stop()
        report()
        input.watchTrackpad(false)
        ring.hide()
        let old = earsJob
        earsJob = Task { [ears] in await old?.value; await ears.stop() }
        // Das kleine Modell bleibt noch eine Minute wach, dann gibt es seinen Speicher frei.
        miniOff = Task { [mini, ears] in
            try? await Task.sleep(for: .seconds(60))
            if !Task.isCancelled { mini?.stop(); ears.fine?.stop() }
        }
    }

    func applicationWillTerminate(_ note: Notification) { SystemPointer.show(); hands.letGo(all: true); mini?.stop(); ears.fine?.stop(); memory.flush() }

    // MARK: Menüleiste und Einstellungen

    func menuNeedsUpdate(_ menu: NSMenu) {
        menu.removeAllItems()
        let open = menu.addItem(withTitle: brain.phase == .closed ? "Kreis öffnen (3× Esc)" : "Kreis schließen (3× Esc)", action: #selector(toggleFromMenu), keyEquivalent: "")
        open.target = self
        let settings = menu.addItem(withTitle: "Einstellungen …", action: #selector(showSettings), keyEquivalent: ",")
        settings.target = self
        if brain.phase != .closed {
            let watching = hands.recall.watching
            let w = menu.addItem(withTitle: watching.map { "Verfolgt „\($0.prefix(40))“" } ?? "Vorderes Fenster mitverfolgen", action: #selector(watchFromMenu(_:)), keyEquivalent: "")
            w.target = self; w.state = watching == nil ? .off : .on
            if watching == nil {
                let s = menu.addItem(withTitle: "Mitverfolgen und mithören", action: #selector(watchFromMenu(_:)), keyEquivalent: "")
                s.target = self; s.tag = 1
            }
        }
        menu.addItem(.separator())
        let cost = menu.addItem(withTitle: "Claude heute: etwa \(Prefs.centsToday.formatted(.number.precision(.fractionLength(1)).locale(Locale(identifier: "de_DE")))) Cent", action: nil, keyEquivalent: "")
        cost.isEnabled = false
        if !trace.isEmpty {
            let last = menu.addItem(withTitle: "Letzte Befehle", action: nil, keyEquivalent: ""), list = NSMenu()
            for line in trace.suffix(25).reversed() { list.addItem(withTitle: String(line.prefix(110)), action: nil, keyEquivalent: "") }
            last.submenu = list
        }
        menu.addItem(withTitle: "Dive beenden", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
    }
    @objc private func toggleFromMenu() { toggle() }
    @objc private func watchFromMenu(_ sender: NSMenuItem) {
        if hands.recall.watching != nil { hands.recall.stop(); report(); return }
        let sound = sender.tag == 1
        Task {
            do { ring.tell("Ich verfolge jetzt „\(try await hands.recall.start(sound: sound))“\(sound ? " und höre mit" : "")") } catch { ring.tell(error.localizedDescription) }
            report()
        }
    }

    @objc func showSettings() {
        guard !KeyStore.isAsking else { return }
        if window == nil {
            let form = SettingsForm()
            self.form = form
            let view = SettingsView(access: access, checkKey: { [claude] in
                do { try await claude.warmUp(); return nil } catch { return error.localizedDescription }
            }, relaunch: { Self.relaunch() }, form: form)
            let w = NSWindow(contentViewController: NSHostingController(rootView: view))
            w.title = "Dive"
            w.styleMask = [.titled, .closable]
            w.isReleasedWhenClosed = false
            w.center()
            window = w
        }
        NSApp.activate(ignoringOtherApps: true)
        window?.makeKeyAndOrderFront(nil)
    }

    private static func relaunch() {
        let c = NSWorkspace.OpenConfiguration()
        c.createsNewApplicationInstance = true
        NSWorkspace.shared.openApplication(at: Bundle.main.bundleURL, configuration: c) { _, _ in
            DispatchQueue.main.async { NSApp.terminate(nil) }
        }
    }

    /// Unsichtbar, aber nötig: ohne dieses Menü geht ⌘V im Schlüsselfeld nicht.
    private static func editMenu() -> NSMenu {
        let edit = NSMenu(title: "Bearbeiten")
        edit.addItem(withTitle: "Ausschneiden", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        edit.addItem(withTitle: "Kopieren", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        edit.addItem(withTitle: "Einsetzen", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        edit.addItem(withTitle: "Alles auswählen", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
        let window = NSMenu(title: "Fenster")
        window.addItem(withTitle: "Schließen", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        let main = NSMenu()
        for m in [NSMenu(title: "Dive"), edit, window] {
            let i = NSMenuItem(title: m.title, action: nil, keyEquivalent: "")
            i.submenu = m
            main.addItem(i)
        }
        return main
    }

    static func menuIcon() -> NSImage {
        let image = NSImage(size: NSSize(width: 18, height: 18), flipped: false) { _ in
            guard let c = NSGraphicsContext.current?.cgContext else { return false }
            Paint.menu(c, 18)
            return true
        }
        image.isTemplate = true
        image.accessibilityDescription = "Dive"
        return image
    }

    #if PRUEFEN
    /// Nur in der Mess-Fassung: führt Handgriffe aus einer Datei aus und schreibt danach auf, was zu sehen ist.
    /// Fängt erst an, wenn eine Weile niemand am Mac war, und hört beim ersten Berühren auf.
    private func runSteps(_ file: URL) async {
        let folder = file.deletingLastPathComponent(), begun = Date()
        nonisolated(unsafe) var lines: [String] = []
        let lock = OSAllocatedUnfairLock()
        func write() { try? lock.withLock { lines.joined(separator: "\n") }.write(to: folder.appending(path: "ergebnis.txt"), atomically: true, encoding: .utf8) }
        let note: @Sendable (String) -> Void = { s in lock.withLock { lines.append(String(format: "%7.2f  ", Date().timeIntervalSince(begun)) + s) } }
        func end(_ s: String) { note(s); write(); try? "fertig".write(to: folder.appending(path: "fertig.txt"), atomically: true, encoding: .utf8); NSApp.terminate(nil) }
        guard let data = try? Data(contentsOf: file), var steps = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]] else { end("Datei nicht lesbar"); return }
        // Nur bewegen: kein Klick, keine Taste. So geht es auch, wenn eine Meldung offen ist, die nur der Nutzer beantworten darf.
        let still = CommandLine.arguments.contains("--nur-bewegen")
        if still { steps = steps.filter { $0["tool"] as? String == "mouse_move" } }
        let latest = Date().addingTimeInterval(1500)
        while Lab.idle() < 60 || !still && Lab.question() || CGDisplayIsAsleep(CGMainDisplayID()) != 0 && !CommandLine.arguments.contains("--wecken") {
            if Date() > latest { end(Lab.question() ? "NICHT GESTARTET: Eine Meldung von macOS ist offen oder es läuft ein Anruf" : "NICHT GESTARTET: Der Mac war die ganze Zeit in Benutzung"); return }
            try? await Task.sleep(for: .seconds(1))
        }
        Keys.loadLayout(); hands.eyes.measure(); hands.apps.refresh()
        input.onTouch = { [halt, hands] in
            halt.set(); hands.letGo(all: true)
            DispatchQueue.main.async { end("ABGEBROCHEN: Der Nutzer ist am Mac") }
        }
        input.watchTrackpad(true); input.arm(afterClick: false)
        ring.show(); ring.set(.acting)
        hands.onCalm = { note("      " + $0) }
        remember()
        // Wo der Zeiger zu sehen ist, Bild für Bild: So fällt jeder Sprung auf.
        nonisolated(unsafe) var path: [(Date, CGPoint)] = []
        let eye = Task.detached { [ring] in
            while !Task.isCancelled { path.append((Date(), ring.shown())); try? await Task.sleep(for: .milliseconds(8)) }
        }
        func looks() {
            eye.cancel()
            let hops = zip(path.dropFirst(), path).map { (hypot($0.1.x - $1.1.x, $0.1.y - $1.1.y), $0.0.timeIntervalSince($1.0)) }
            note("Zeiger: \(path.count) Blicke, größter Schritt \(Int(hops.map(\.0).max() ?? 0)) pt, die fünf größten: " + hops.sorted { $0.0 > $1.0 }.prefix(5).map { "\(Int($0.0)) pt in \(Int($0.1 * 1000)) ms" }.joined(separator: ", "))
        }
        for (n, s) in steps.enumerated() {
            guard !halt.isSet else { return }
            if !still, Lab.question() { note("ABGEBROCHEN: Eine Meldung von macOS ist aufgegangen oder es kam ein Anruf"); break }
            let tool = s["tool"] as? String ?? "", t = Date()
            if let f = s["fenster"] as? [Double], f.count == 4, let app = NSWorkspace.shared.frontmostApplication, app.bundleIdentifier == s["app"] as? String,
               let w = Outline.element(Outline.attr(Outline.root(app.processIdentifier), kAXFocusedWindowAttribute)) { // andere Fenstergröße zum Üben
                var o = CGPoint(x: f[0], y: f[1]), z = CGSize(width: f[2], height: f[3])
                AXUIElementSetAttributeValue(w, kAXPositionAttribute as CFString, AXValueCreate(.cgPoint, &o)!)
                AXUIElementSetAttributeValue(w, kAXSizeAttribute as CFString, AXValueCreate(.cgSize, &z)!)
                try? await Task.sleep(for: .milliseconds(500))
                note("\(n) Fenster jetzt \(Outline.stage().map { "\($0.window)" } ?? "?")")
            }
            if let said = s["satz"] as? String { // wie gesprochen: kleines Modell, Gedächtnis, Hände
                if mini?.isReady != true { await mini?.start() }
                let plan = await mini?.decide(said)
                note("\(said) → \(plan.map { $0.rest ? "Rest an Claude" : "\($0.steps.count) Schritte" } ?? "Claude") nach \(Int(Date().timeIntervalSince(t) * 1000)) ms")
                for q in plan?.steps ?? [] {
                    let c = Brain.call(q), b = Date()
                    do { let o = try await hands.perform(c.tool, computer: c.computer, input: c.input); note("   \(c.doing) → \(o.text) · \(Int(Date().timeIntervalSince(b) * 1000)) ms") }
                    catch { note("   \(c.doing) → FEHLER \(error.localizedDescription) · \(Int(Date().timeIntervalSince(b) * 1000)) ms"); break }
                }
            } else if !tool.isEmpty {
                do {
                    var input = s["input"] as? [String: Any] ?? [:]
                    if tool == "way", let raw = input["steps"], let d = try? JSONSerialization.data(withJSONObject: raw) { input["steps"] = (try? JSONDecoder().decode([Memory.Step].self, from: d)) ?? [] }
                    let o = try await hands.perform(tool, computer: s["computer"] as? Bool ?? false, input: input)
                    note("\(n) \(tool) \(s["input"] ?? "") → \(o.text) · \(Int(Date().timeIntervalSince(t) * 1000)) ms")
                } catch { note("\(n) \(tool) \(s["input"] ?? "") → FEHLER \(error.localizedDescription) · \(Int(Date().timeIntervalSince(t) * 1000)) ms") }
            }
            try? await Task.sleep(for: .seconds(s["warten"] as? Double ?? 0.8))
            if s["baum"] as? Bool == true, let b = NSWorkspace.shared.frontmostApplication?.bundleIdentifier { try? Lab.tree(b).joined(separator: "\n").write(to: folder.appending(path: "baum-\(n).txt"), atomically: true, encoding: .utf8) }
            if s["bild"] as? Bool != false, let i = try? await hands.eyes.frame() { try? Eyes.jpeg(i, 0.7).write(to: folder.appending(path: "bild-\(n).jpg")) }
            write()
        }
        looks()
        end("fertig")
    }

    /// Nur in der Mess-Fassung: führt Sätze aus, als wären sie gesprochen, und schreibt jede Zeit mit.
    private func runPlay(_ sentences: [String]) async {
        let file = URL(fileURLWithPath: NSTemporaryDirectory() + "wirbel-play.txt"), begun = Date()
        nonisolated(unsafe) var lines: [String] = []
        let lock = OSAllocatedUnfairLock()
        let note: @Sendable (String) -> Void = { s in
            lock.withLock { lines.append(String(format: "%7.2f  ", Date().timeIntervalSince(begun)) + s) }
        }
        func write() { try? lock.withLock { lines.joined(separator: "\n") }.write(to: file, atomically: true, encoding: .utf8) }
        guard access.control, access.screen, KeyStore.load() != nil else { note("FREIGABEN FEHLEN"); write(); NSApp.terminate(nil); return }
        let idle = CGEventSource.secondsSinceLastEventType(.hidSystemState, eventType: CGEventType(rawValue: ~0)!)
        guard idle > 60 else { note("NICHT GESTARTET: Der Nutzer ist am Mac (\(Int(idle)) s)"); write(); NSApp.terminate(nil); return }
        Keys.loadLayout(); hands.eyes.measure(); hands.apps.refresh()
        let body = TimedBody(hands, note), b = Brain(body: body, claude: claude, halt: halt)
        b.decide = { [weak self] s in await self?.mini?.decide(s) }
        mini?.onScreen = { Outline.spoken($0) }
        remember(); b.memory = memory
        hands.onCalm = { note("    ruhig? " + $0) }
        // Sobald du selbst etwas machst, ist die Messung vorbei.
        input.onTouch = { [halt, hands] in
            halt.set(); hands.letGo(all: true); note("ABGEBROCHEN: Der Nutzer ist am Mac"); write()
            DispatchQueue.main.async { NSApp.terminate(nil) }
        }
        input.watchTrackpad(true); input.arm(afterClick: false)
        b.onTrace = { note("· " + $0) }; b.onSay = { note("sagt: " + $0) }; b.onProblem = { note("PROBLEM " + $0.localizedDescription) }
        claude.onReply = { note("Claude: erstes Zeichen \(Int($0.firstToken * 1000)), fertig \(Int($0.total * 1000)) ms, \(String(format: "%.3f", $0.cents)) Cent") }
        ring.show(); await mini?.start()
        try? await claude.warmUp(); await claude.preload()
        b.open()
        for s in sentences {
            let t = Date()
            note("=== " + s)
            b.lull(s)
            try? await Task.sleep(for: .milliseconds(240)) // so lange dauert die Sprechpause am Satzende
            b.hear(s)
            while b.phase != .listening, Date().timeIntervalSince(t) < 75 { try? await Task.sleep(for: .milliseconds(10)) }
            note(String(format: "=== fertig nach %.2f s%@", Date().timeIntervalSince(t), b.phase == .listening ? "" : " (abgebrochen)"))
            write()
            if CommandLine.arguments.contains("--bild"), let i = try? await hands.eyes.frame() {
                try? await Task.sleep(for: .seconds(1.2))
                let late = (try? await hands.eyes.frame()) ?? i
                try? Eyes.jpeg(late, 0.7).write(to: URL(fileURLWithPath: NSTemporaryDirectory() + "wirbel-play.jpg"))
            }
            try? await Task.sleep(for: .milliseconds(600))
        }
        b.close(); mini?.stop(); write()
        NSApp.terminate(nil)
    }
    #endif

    /// `--check`: misst mit den echten Freigaben, ob alles greift. Schreibt nur
    /// Zeiten und Anzahlen, nie Inhalte vom Bildschirm.
    private func runCheck() async {
        if CommandLine.arguments.contains("--tempo") {
            try? await SelfTest.tempo().joined(separator: "\n").write(to: URL(fileURLWithPath: NSTemporaryDirectory() + "wirbel-tempo.txt"), atomically: true, encoding: .utf8)
            NSApp.terminate(nil); return
        }
        var out = ["Bedienungshilfen \(access.control)", "Bildschirm \(access.screen)", "Mikrofon \(access.mic)", "Schlüssel \(KeyStore.load() != nil)"]
        out.append("Eigener Zeiger \(SystemPointer.hide())"); SystemPointer.show()
        out.append("Esc-Wächter \(input.isRunning)")
        out.append("Beim Anmelden bereit \(SettingsForm.startsAtLogin)")
        input.watchTrackpad(true)
        out.append("Touchpads \(input.padCount)")
        input.watchTrackpad(false)
        if access.screen {
            for _ in 0..<3 {
                let t = Date()
                let seen = try? await hands.look()
                out.append("Blick \(Int(Date().timeIntervalSince(t) * 1000)) ms, Bild \((seen?.jpeg.count ?? 0) / 1024) KB, Zeilen \(seen?.outline.split(separator: "\n").count ?? 0)")
            }
        }
        if let claude = NSRunningApplication.runningApplications(withBundleIdentifier: "com.anthropic.claudefordesktop").first {
            let box = Outline.composer(pid: claude.processIdentifier)
            out.append("Claude-Feld \(box != nil), Entwurf \(box.map(Outline.hasDraft) ?? false), Zeichen \(box.map { Outline.value($0).count } ?? 0), Platzhalter \(box.map { Outline.placeholder($0).count } ?? 0)")
        }
        if access.screen {
            var ms: [Int] = []
            for _ in 0..<5 { let t = Date(); _ = try? await hands.eyes.tiny(); ms.append(Int(Date().timeIntervalSince(t) * 1000)) }
            let t = Date(), c = await hands.calm(0.05)
            out.append("Kleines Bild \(ms) ms, Ruhe erkannt (\(c)) nach \(Int(Date().timeIntervalSince(t) * 1000)) ms, Menüpunkte \(Outline.menuNames().count)")
        }
        if let fine = ears.fine {
            let t = Date()
            fine.start()
            for _ in 0..<1500 where !fine.isReady { try? await Task.sleep(for: .milliseconds(20)) }
            out.append("Genaues Ohr wach \(fine.isReady) nach \(Int(Date().timeIntervalSince(t) * 1000)) ms")
            fine.stop()
        } else { out.append("Genaues Ohr fehlt") }
        if let mini {
            var t = Date()
            await mini.start()
            out.append("Kleines Modell bereit \(mini.isReady) nach \(Int(Date().timeIntervalSince(t) * 1000)) ms")
            t = Date()
            let q = await mini.decide("Mach bitte lauter")
            out.append("Entscheidung \(q.map { "\($0)" } ?? "keine") in \(Int(Date().timeIntervalSince(t) * 1000)) ms")
            mini.stop()
        } else { out.append("Kleines Modell fehlt") }
        if KeyStore.load() != nil, !CommandLine.arguments.contains("--sparen") { out += await SelfTest.liveAPI() }
        try? out.joined(separator: "\n").write(to: URL(fileURLWithPath: NSTemporaryDirectory() + "wirbel-check.txt"), atomically: true, encoding: .utf8)
        NSApp.terminate(nil)
    }
}

@main
enum Main {
    @MainActor static func main() {
        if let i = CommandLine.arguments.firstIndex(of: "--selftest") {
            SelfTest.run(Array(CommandLine.arguments.dropFirst(i + 1)))
            return
        }
        let app = NSApplication.shared
        let delegate = AppDelegate()
        app.delegate = delegate
        app.setActivationPolicy(.accessory)
        withExtendedLifetime(delegate) { app.run() }
    }
}
