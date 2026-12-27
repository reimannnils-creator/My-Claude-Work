import AppKit
import AVFoundation
import SwiftUI
import os

/// Hände-Attrappe: merkt sich, was passiert wäre, und bewegt nichts.
final class FakeBody: Body, @unchecked Sendable {
    let halt: Halt
    let lock = NSLock()
    private var log: [String] = []
    var actions: [String] { lock.withLock { log } }
    var delay = 0.03
    let image: Data
    init(halt: Halt) {
        self.halt = halt
        image = try! Eyes.jpeg(Paint.canvas(CGSize(width: 1344, height: 840), scale: 1) { c in
            c.setFillColor(Paint.rgb(0xDCE3EA)); c.fill(CGRect(x: 0, y: 0, width: 1344, height: 840))
            c.setFillColor(Paint.rgb(0xFFFFFF)); c.fill(CGRect(x: 200, y: 120, width: 900, height: 600))
        }, 0.62)
    }
    var onAction: (String) -> Void = { _ in }
    func perform(_ tool: String, computer: Bool, input: [String: Any]) async throws -> Outcome {
        onAction("\(tool) \(input["text"] ?? input["name"] ?? input["url"] ?? "")")
        let end = Date().addingTimeInterval(delay)
        while Date() < end { try halt.check(); try await Task.sleep(for: .milliseconds(5)) }
        try halt.check()
        let detail = input["text"] ?? input["name"] ?? input["url"] ?? input["coordinate"] ?? ""
        if !missing.isEmpty, "\(detail)" == missing { throw HandError.failed("„\(missing)“ ist nicht zu sehen") }
        if tool == "way" {
            let steps = input["steps"] as? [Memory.Step] ?? []
            if !missing.isEmpty, steps.contains(where: { $0.text == missing }) { throw HandError.failed("„\(missing)“ ist nicht zu sehen") }
            lock.withLock { log.append("way " + steps.map(\.text).joined(separator: "+")) }
            return Outcome()
        }
        if tool == "add_cubes" {
            let list = Cube.list(input["cubes"]), read = list.compactMap(Cube.init)
            guard !list.isEmpty, read.count == list.count else { throw HandError.failed("Würfel 1 lässt sich nicht lesen: {}. So muss er aussehen: \(Cube.example)") }
            lock.withLock { log.append("add_cubes " + read.map(\.name).joined(separator: "+") + (input["more"] as? Bool == true ? " weiter" : input["new_model"] as? Bool == true ? " neu" : "")) }
            return Outcome(text: "\(read.count) Würfel stehen im Modell")
        }
        lock.withLock { log.append("\(tool) \(detail)") }
        if tool == "click_on" { return Outcome(step: .init(kind: .click, text: "\(detail)")) }
        return Outcome(fresh: tool == "open_app" && freshApps.contains(input["name"] as? String ?? ""))
    }
    func look() async throws -> (outline: String, jpeg: Data) { lock.withLock { looks += 1 }; return ("Vorne: Finder, Fenster „Downloads“\nKnopf \"Neuer Ordner\" @640,80", image) }
    @MainActor func wipe() {}
    private(set) var letGoes = 0
    func letGo(all: Bool) { if all { lock.withLock { letGoes += 1 } } }
    var isAsking = false
    /// Die nächste Aktion bewirkt angeblich nichts.
    var idle = false
    /// So oft meldet die Attrappe: Es lädt noch.
    var stillLoading = 0
    func calm(_ least: Double) async -> Calm {
        try? await Task.sleep(for: .milliseconds(10))
        if idle { idle = false; return .nothing }
        return lock.withLock { stillLoading > 0 ? { stillLoading -= 1; return .loading }() : .still }
    }
    /// Diese Apps tun so, als wären sie gerade erst gestartet.
    var freshApps: Set<String> = []
    var front = "test.app"
    /// Ab jetzt gehen Klicks auf diesen Knopf schief.
    var missing = ""
    private(set) var looks = 0
}

@MainActor
enum SelfTest {
    private static var failed = 0
    private static func check(_ name: String, _ ok: Bool, _ detail: @autoclosure () -> String = "") {
        print((ok ? "ok      " : "FEHLER  ") + name + (ok ? "" : "  → " + detail()))
        if !ok { failed += 1 }
    }

    static func run(_ args: [String]) {
        setvbuf(stdout, nil, _IOLBF, 0)
        _ = NSApplication.shared
        Task { @MainActor in
            switch args.first {
            case "leitung": await line(args[1])
            case "logic": logic(); lookingBack(); remembering(); erasing(); light(); words(); await holding()
            case "read": read(args[1])
            case "pictures": pictures(args[1])
            case "ring": await ring()
            case "settings": await settings(args[1])
            case "speech": await speech(Array(args.dropFirst()))
            case "brain": await brain(URL(string: args[1])!)
            case "hearing": hearing(args.count > 1 ? args[1] : nil)
            case "mini": await mini()
            case "files": files(args[1])
            case "whole": await whole(Array(args.dropFirst()))
            case "echtzeit": await realtime(busy: false, Array(args.dropFirst()))
            case "dazwischen": await realtime(busy: true, Array(args.dropFirst()))
            default: print("logic | pictures ordner | speech dateien | brain url")
            }
            exit(failed == 0 ? 0 : 1)
        }
        RunLoop.main.run()
    }

    /// Liest Text aus einem gemalten Bild und misst, wie genau und wie schnell.
    private static func read(_ file: String) {
        guard let s = CGImageSourceCreateWithURL(URL(fileURLWithPath: file) as CFURL, nil), let image = CGImageSourceCreateImageAtIndex(s, 0, nil) else { check("Bild da", false); return }
        for (want, x, y) in [("Knopf", 0.758, 0.866), ("Weiter", 0.59, 0.176), ("Hier klicken", 0.26, 0.176)] {
            let t = Date(), hit = Eyes.find(want, in: image)
            check("„\(want)“ gelesen in \(Int(Date().timeIntervalSince(t) * 1000)) ms", hit.map { abs($0.point.x - x) < 0.05 && abs($0.point.y - y) < 0.04 } ?? false, "\(String(describing: hit))")
        }
        check("nichts erfunden", Eyes.find("Papierkorb", in: image) == nil)
    }

    // MARK: Logik

    private static func logic() {
        Keys.loadLayout()
        func key(_ s: String) -> Chord? { try? Keys.parse(s) }
        check("Return", key("Return")?.code == 36)
        check("cmd+t", key("cmd+t") == Chord(code: 17, flags: .maskCommand), "\(String(describing: key("cmd+t")))")
        check("super+shift+4 behält Umschalt", key("super+shift+4")?.flags.contains([.maskCommand, .maskShift]) == true)
        check("cmd+Delete ist die Rücktaste", key("cmd+Delete")?.code == 51)
        check("Pfeil", key("Left")?.code == 123)
        check("volume_up ist eine Medientaste", key("volume_up")?.media == 0)
        check("cmd++", key("cmd++")?.flags.contains(.maskCommand) == true)
        check("Unsinn wird abgelehnt", key("cmd+quatsch") == nil)
        for c in ["z", "y", "ö", "ß", "@", "/", "A"] { print("        Taste \(c): \(key(c).map { "\($0.code) \($0.flags.rawValue)" } ?? "fehlt")") }

        check("Stopp!", Reflex.isStop("Stopp!") && !Reflex.isStop("Stopp die Musik"))
        check("Summen-Geister verschwinden", Phantom.strip("Thank you you you you") == "" && Phantom.strip("you Öffne Safari you") == "Öffne Safari" && Phantom.strip("You Tube öffnen") == "You Tube öffnen")

        let apps = AppIndex(); apps.refresh()
        for (say, id) in [("Safari", "com.apple.Safari"), ("Systemeinstellungen", "com.apple.systempreferences"), ("Notizen", "com.apple.Notes"),
                          ("Rechner", "com.apple.calculator"), ("VS Code", "com.microsoft.VSCode"), ("Claude", "com.anthropic.claudefordesktop"), ("Finder", "com.apple.finder")] {
            // Auf dem Mac bei GitHub fehlen manche Apps.
            guard NSWorkspace.shared.urlForApplication(withBundleIdentifier: id) != nil else { print("        App „\(say)“ ist hier nicht installiert"); continue }
            check("App „\(say)“", apps.exact(say)?.bundleID == id, "\(apps.exact(say)?.bundleID ?? "nichts"), ähnlich \(apps.similar(say))")
        }
        check("App Store gesperrt (Link)", Hands.allowedURL("https://apps.apple.com/de/app/x") == nil && Hands.allowedURL("macappstore://x") == nil)
        check("Datei-Link gesperrt", Hands.allowedURL("file:///etc/hosts") == nil)
        check("Webadresse erlaubt", Hands.allowedURL("https://de.wikipedia.org") != nil)

        let w = InputWatch()
        check("2× Esc reicht nicht", !w.escPressed(at: 1_000_000_000) && !w.escPressed(at: 1_200_000_000))
        check("3× Esc löst aus", w.escPressed(at: 1_400_000_000))
        check("zu langsam zählt nicht", !w.escPressed(at: 5_000_000_000) && !w.escPressed(at: 5_700_000_000) && !w.escPressed(at: 6_500_000_000))
        touch(w)

        var s = Segmenter()
        s.result("Öffne", start: 0, end: 0.5, isFinal: false, now: 0.5)
        check("Verb allein wartet", s.due(now: 1.2, quietFor: 1, caughtUp: true, patience: { _ in nil }) == nil)
        s.result("Öffne Safari", start: 0, end: 1, isFinal: false, now: 1.3)
        check("mitten im Wort wird nicht abgeschnitten", s.due(now: 1.9, quietFor: 0.6, caughtUp: false, patience: { _ in 0.12 }) == nil)
        check("Befehl geht schnell raus", s.due(now: 1.5, quietFor: 0.3, caughtUp: true, patience: { _ in 0.12 }) == "Öffne Safari")
        s.result("Öffne Safari", start: 0, end: 1, isFinal: true, now: 1.6)
        check("nichts doppelt", s.text.isEmpty, s.text)
        s.result("Öffne Safari und dann Mail", start: 0, end: 2, isFinal: false, now: 2)
        check("überlappender Rest wird abgeschnitten", s.text == "und dann Mail", s.text)
    }

    private static func words() {
        for s in ["Mach den Dunkelmodus an", "Mach bitte das Fenster zu", "Schalt das WLAN ein", "Öffne Safari und mach den Ton an", "Mach das Bild größer bitte", "Klick auf Weiter bitte"] { check("fertig: \(s)", !Segmenter.dangles(s)) }
        for s in ["Klick auf", "Mach mir ein", "Geh auf", "Öffne Safari und", "Mach das mit", "Schreib bitte", "Klick bitte auf die", "Schreib an", "Mal mir ein", "Klick auf den Knopf mit", "Mach auf", "Geh mal zu", "Klick auf die bitte"] { check("geht weiter: \(s)", Segmenter.dangles(s)) }

        check("Teilsätze", Slots.clauses("Öffne Safari und dann geh auf YouTube") == ["Öffne Safari", "geh auf YouTube"] && Slots.clauses("Such nach Tim und Struppi") == ["Such nach Tim und Struppi"] && Slots.clauses("Öffne Safari und") == ["Öffne Safari"], "\(Slots.clauses("Öffne Safari und dann geh auf YouTube"))")
        check("Knöpfe finden", Match.score("Weiter", "Weiter") == 1 && Match.score("Exportiren", "Exportieren") > 0.7 && Match.score("Weiter", "Weitere Infos") < 0.8 && Match.score("Weiter", "Abbrechen") == 0 && Match.score("neues Dokument", "Neues Dokument …") == 1)
        check("Adresse gesprochen", Slots.site("Geh auf bettervok punkt de") == .site("https://bettervok.de", "bettervok.de") && Slots.site("Öffne meine Hausaufgaben") == nil)
        check("Klick mit Folgen geht an Claude", Slots.click("klick auf Jetzt kaufen") == nil && Slots.click("klick auf Alles akzeptieren") == nil && Slots.click("klick mal auf den Knopf Neues Dokument") == .click("Neues Dokument"))
        check("Text während des Schreibens", StreamParser.partialText(#"{"text":"Hallo \"Du\"\nda\u00"#) == "Hallo \"Du\"\nda" && StreamParser.partialText(#"{"text": "a\ud83c"#) == "a" && StreamParser.partialText(#"{"te"#) == nil && StreamParser.partialText(#"{"text":"fertig"}"#) == "fertig")
        check("Willkommensfenster", Outline.welcome("Neu in Pages Schreibwerkzeuge", ["", "Weiter"]) == "Weiter" && Outline.welcome("Willkommen Bitte die Nutzungsbedingungen lesen", ["Weiter"]) == nil && Outline.welcome("Dokument sichern", ["Weiter"]) == nil)
        check("merkt, wenn derselbe Klick nichts bringt", Brain.stuck([["„Dunkel“"], [], ["„Dunkel“"], ["„Dunkel“", "x"]]) == "„Dunkel“" && Brain.stuck([["a"], ["b"], ["a"], ["c"]]) == nil)
        let j = Job("mach es", Ahead())
        check("Rückfragen", Brain.pushBack("Soll ich weitermachen?", "erledigt", j) != nil && Brain.pushBack("Die Seite lädt noch", "erledigt", j) != nil && Brain.pushBack("Pages lässt sich nicht öffnen", "geht_nicht", j) != nil
            && Brain.pushBack("Pages ist offen", "erledigt", j) == nil && Brain.pushBack("Soll ich das wirklich löschen?", "brauche_nutzer", j) == nil && Brain.pushBack("Berlin hat 3,7 Millionen Einwohner", "antwort", j) == nil)
    }

    /// Drücken und Halten, ohne wirklich eine Taste zu drücken: Die Ereignisse landen in einer Liste.
    private static func holding() async {
        let lock = NSLock()
        nonisolated(unsafe) var log: [String] = [], front: pid_t = 1, turned = (0, 0)
        let g = Grip(source: CGEventSource(stateID: .privateState), post: { e in
            lock.withLock {
                let c = e.getIntegerValueField(.keyboardEventKeycode), again = e.getIntegerValueField(.keyboardEventAutorepeat) == 1, shift = e.flags.contains(.maskShift) ? "⇧" : ""
                switch e.type {
                case .keyDown: log.append((again ? "=" : "+") + shift + "\(c)")
                case .keyUp: log.append("-" + shift + "\(c)")
                case .flagsChanged: log.append("f" + shift + "\(c)")
                case .leftMouseDown: log.append("+L"); case .leftMouseUp: log.append("-L"); case .rightMouseDown: log.append("+R"); case .rightMouseUp: log.append("-R")
                default: turned.0 += Int(e.getIntegerValueField(.mouseEventDeltaX)); turned.1 += Int(e.getIntegerValueField(.mouseEventDeltaY))
                }
            }
        }, front: { front })
        func take() -> [String] { lock.withLock { defer { log = [] }; return log } }
        func k(_ n: String...) -> [Chord] { try! Grip.keys(n) }
        let h = Halt()
        let virtual = Machine.facts.contains("(Virtual)") // der Mac bei GitHub ist langsamer
        try? await g.play([.init(keys: k("w"), seconds: 0.7)], halt: h)
        var l = take()
        check("Taste halten wiederholt sich wie auf einer echten Tastatur", l.first == "+13" && l.last == "-13" && l.filter { $0 == "=13" }.count > (virtual ? 4 : 6) && l.filter { $0 == "+13" }.count == 1, "\(l)")
        try? await g.play([.init(keys: k("W", "shift"), seconds: 0.05), .init(keys: k("w", "space"), button: .left, seconds: 0.05)], halt: h)
        l = take()
        check("mehrere zugleich, W läuft durch", l == ["f⇧56", "+⇧13", "f56", "+49", "+L", "-13", "-49", "-L"], "\(l)")
        check("Kombination wird zu einzelnen Tasten", k("ctrl+w").map(\.code) == [59, 13] && k("W").first?.flags == [])
        try? await g.play([.init(keys: k("w"), seconds: 0.05)], then: .stick, halt: h)
        check("ohne Dauer bleibt sie unten", g.isSticky && take() == ["+13"])
        try? await g.play([.init(keys: k("space"), seconds: 0.05, times: 2)], adding: true, halt: h)
        l = take()
        check("springen beim Laufen", l == ["+49", "-49", "+49", "-49"] && g.isSticky, "\(l)")
        try? await g.play([.init(keys: k("s"), seconds: 0.05)], then: .stick, adding: true, halt: h)
        l = take()
        check("zurück ersetzt vorwärts", l == ["-13", "+1"], "\(l)")
        g.release(); _ = take()
        try? await g.play([.init(keys: k("ctrl", "w"), seconds: 0.05)], then: .stick, game: true, halt: h)
        try? await g.play([.init(button: .left, seconds: 0.05)], adding: true, game: true, halt: h)
        l = take()
        check("abbauen beim Rennen ohne Strg, sonst wäre es ein Rechtsklick", l == ["f59", "+13", "f59", "+L", "-L", "f59"], "\(l)")
        try? await g.play([.init(keys: k("s"), seconds: 0.05)], then: .stick, halt: h); _ = take()
        front = 2
        try? await Task.sleep(for: .milliseconds(90))
        check("andere App vorne: losgelassen", take() == ["-1"] && !g.isHolding)
        front = 1
        try? await g.play([.init(turn: CGVector(dx: 90, dy: -30))], halt: h)
        check("Blick drehen: 90 Grad sind 600 Punkte", turned == (600, -200), "\(turned)")
        let long = Task { try await g.play([.init(keys: k("w"), button: .right, seconds: 5)], halt: h) }
        try? await Task.sleep(for: .milliseconds(80)); _ = take()
        h.set(); let t = Date(); _ = await long.result
        l = take()
        check("Anhalten lässt sofort alles los (\(Int(Date().timeIntervalSince(t) * 1000)) ms)", l == ["-13", "-R"] && Date().timeIntervalSince(t) < 0.05, "\(l)")
        h.clear()

        func hold(_ s: String) -> Hold? { Slots.hold(s) }
        check("gesprochenes Halten", hold("Halte W gedrückt") == Hold(keys: ["w"]) && hold("halte die Leertaste drei Sekunden lang gedrückt") == Hold(keys: ["space"], seconds: 3)
            && hold("Halt die rechte Maustaste gedrückt") == Hold(mouse: "right") && hold("Halte W und Leertaste gedrückt") == Hold(keys: ["w", "space"]) && hold("Halte den Pfeil nach oben gedrückt") == Hold(keys: ["up"])
            && hold("Halte den Knopf Aufnahme zwei Sekunden gedrückt") == Hold(name: "Aufnahme", seconds: 2), "\(String(describing: hold("Halte den Knopf Aufnahme zwei Sekunden gedrückt")))")
        check("kein Halten", hold("Wie lange ist das Video auf YouTube") == nil && hold("Klick halt auf Weiter") == nil && hold("Halte den Termin im Kalender fest") == nil && hold("Halte den Knopf Löschen gedrückt") == nil)
        func move(_ id: String, _ s: String) -> Move? { if case .move(let m)? = Slots.move(id, s) { return m }; return nil }
        check("Spielzüge", move("walk", "Geh vorwärts")?.seconds == nil && abs((move("walk", "Geh zehn Blöcke vor")?.seconds ?? 0) - 2.33) < 0.01 && move("sprint", "Renn drei Sekunden")?.seconds == 3 && move("turn_left", "Dreh dich ein bisschen nach links")?.right == -25
            && move("turn_right", "Dreh dich 45 Grad nach rechts")?.right == 45 && move("slot", "Nimm das dritte Item")?.keys == ["3"] && move("jump", "Spring dreimal")?.times == 3 && move("jump", "Spring mal")?.times == 1 && move("hit", "Schlag zwei mal zu")?.times == 2 && move("slot", "Nimm das Schwert") == nil)
        check("Browser und Claude bleiben offen", Hands.stays("com.apple.Safari") && Hands.stays("net.imput.helium") && Hands.stays("com.anthropic.claudefordesktop") && !Hands.stays("com.apple.iWork.Pages") && !Hands.stays("com.apple.Photos"))
        check("Dive kennt den Mac: \(Machine.facts)", (Machine.facts.hasPrefix("MacBook") || virtual) && Machine.facts.contains("macOS 2"))
        let blank = Eyes.gray(Paint.canvas(CGSize(width: 1637, height: 1024), scale: 1) { c in c.setFillColor(Paint.rgb(0xFFFFFF)); c.fill(CGRect(x: 0, y: 0, width: 1637, height: 1024)); c.setFillColor(Paint.rgb(0x888888)); c.fill(CGRect(x: 0, y: 960, width: 1637, height: 64)) })
        let page = Eyes.gray(Paint.canvas(CGSize(width: 1637, height: 1024), scale: 1) { c in c.setFillColor(Paint.rgb(0xFFFFFF)); c.fill(CGRect(x: 0, y: 0, width: 1637, height: 1024)); c.setFillColor(Paint.rgb(0x3366CC)); c.fill(CGRect(x: 680, y: 600, width: 272, height: 92)) })
        check("leere Seite von einer sparsamen unterscheiden", Eyes.isEmpty(blank) && !Eyes.isEmpty(page))
    }

    private static func touch(_ w: InputWatch) {
        nonisolated(unsafe) var hits = 0
        w.onTouch = { hits += 1 }
        func move(own: Bool) {
            let src = CGEventSource(stateID: .privateState)
            src?.userData = own ? ownEventMark : 0
            w.seen(.mouseMoved, CGEvent(mouseEventSource: src, mouseType: .mouseMoved, mouseCursorPosition: .zero, mouseButton: .left)!)
        }
        move(own: false); check("ohne Arbeit kein Stopp", hits == 0)
        w.arm(afterClick: false)
        move(own: true); check("eigene Mausbewegung stoppt nicht", hits == 0)
        move(own: false); check("deine Bewegung stoppt sofort", hits == 1)
        move(own: false); check("nur einmal", hits == 1)
        w.arm(afterClick: true)
        move(own: false); check("Zittern direkt nach dem Klick zählt nicht", hits == 1)
        usleep(380_000)
        move(own: false); check("danach wieder scharf", hits == 2)
    }

    /// Löschen-Taste: wischt Gemaltes weg und löscht darunter nichts.
    private static func erasing() {
        let w = InputWatch(), hands = Hands(halt: Halt())
        nonisolated(unsafe) var wiped = 0
        w.takeDrawing = { hands.takeDrawing() }
        w.onErase = { wiped += 1 }
        func press(_ key: CGKeyCode = 51, again: Bool = false, _ flags: CGEventFlags = [], own: Bool = false) -> Bool {
            let src = CGEventSource(stateID: .privateState)
            src?.userData = own ? ownEventMark : 0
            let e = CGEvent(keyboardEventSource: src, virtualKey: key, keyDown: true)!
            e.flags = flags
            if again { e.setIntegerValueField(.keyboardEventAutorepeat, value: 1) }
            return w.seen(.keyDown, e)
        }
        check("ohne Gemaltes löscht die Taste ganz normal", !press() && !press(again: true) && wiped == 0)
        let c = Canvas(), item = Canvas.Item(kind: .line, points: [CGPoint(x: 0, y: 0), CGPoint(x: 1, y: 1)], text: "")
        c.add([item])
        check("andere Tasten, ⌘⌫ und eigenes Tippen gehen durch", !press(0) && !press(51, .maskCommand) && !press(own: true) && wiped == 0)
        check("Löschen wischt weg, die App darunter merkt nichts", press() && wiped == 1)
        check("gehalten löscht sie auch nichts", press(again: true) && press(again: true) && wiped == 1)
        check("beim nächsten Druck wieder normal", !press() && !press(again: true) && wiped == 1)
        c.add([item])
        check("auch Entfernen (fn ⌫)", press(117) && wiped == 2)
        c.add([item]); c.clear()
        check("nach „wisch das weg“ ist die Taste frei", !press() && wiped == 2)
    }

    /// Das Licht beim Klick läuft einmal durch und hört wieder auf.
    private static func light() {
        let areas = stride(from: CGFloat(0), through: 1, by: 0.1).map { t in RingView.beam(t).map { $0.boundingBox.width } ?? 0 }
        check("Klick-Licht läuft durch alle Arme", areas.first == 0 || areas[0] < 1, "\(areas.map { Int($0) })")
        check("Klick-Licht ist in der Mitte am größten und endet", (areas.max() ?? 0) > 80 && areas.last == 0)
        let whole = CGMutablePath(); Arm.all.forEach { $0.add(to: whole) }
        let b = whole.boundingBox
        check("Ring \(Int(b.width))×\(Int(b.height)) passt in sein Fenster", b.width > 80 && hypot(b.width, b.height) / 2 * 1.2 < RingView.side / 2 + 12)
        check("Zeigerspitze liegt oben links von der Mitte", Paint.tip.x < 0 && Paint.tip.y > 0)
    }

    // MARK: Bilder

    private static func pictures(_ dir: String) {
        func render(_ v: NSView, in c: CGContext, at p: CGPoint) {
            c.saveGState(); c.translateBy(x: p.x, y: p.y); v.layer!.layoutIfNeeded(); v.layer!.render(in: c); c.restoreGState()
        }
        let looks: [(Phase, CGFloat, CGFloat, String)] = [(.listening, 0, 9, "Ich höre zu"), (.listening, 0.9, 9, "Öffne Safari und such nach dem Wetter"), (.acting, 0, 0.13, "Klicke auf Weiter"),
                                                 (.acting, 0, 0.27, "Tippe „wetter berlin“"), (.paused, 0, 9, "Angehalten. Klick auf den Kreis zum Weitermachen")]
        let image = Paint.canvas(CGSize(width: 1000, height: 480), scale: 2) { c in
            for (row, bg) in [Paint.rgb(0xF3F1EC), Paint.rgb(0x1B2430)].enumerated() {
                c.setFillColor(bg); c.fill(CGRect(x: 0, y: row * 240, width: 1000, height: 240))
                for (i, l) in looks.enumerated() {
                    let v = RingView(frame: .zero)
                    CATransaction.begin(); CATransaction.setDisableActions(true)
                    v.phase = l.0; v.level = l.1
                    v.jump(angle: CGFloat(i) * 0.35, size: 1 + l.1 * 0.2, flashed: l.2)
                    CATransaction.commit()
                    let x = CGFloat(i) * 200 + 100
                    render(v, in: c, at: CGPoint(x: x - RingView.side / 2, y: CGFloat(row) * 240 + 74))
                    let b = BubbleView(frame: .zero)
                    let s = b.fit(l.3)
                    b.frame = CGRect(origin: .zero, size: s)
                    let rep = b.bitmapImageRepForCachingDisplay(in: b.bounds)!
                    b.cacheDisplay(in: b.bounds, to: rep)
                    let f = min(1, 190 / s.width)
                    c.draw(rep.cgImage!, in: CGRect(x: x - s.width * f / 2, y: CGFloat(row) * 240 + 40, width: s.width * f, height: s.height * f))
                }
            }
        }
        write(image, dir + "/kreis.png")
        let sign = Paint.canvas(CGSize(width: 160, height: 60), scale: 4) { c in
            c.setFillColor(Paint.rgb(0xF3F1EC)); c.fill(CGRect(x: 0, y: 0, width: 160, height: 60))
            for (x, k) in [(10.0, 1.0), (50.0, 3.0)] { c.saveGState(); c.translateBy(x: x, y: 3); c.scaleBy(x: k, y: k); Paint.menu(c, 18); c.restoreGState() }
        }
        write(sign, dir + "/menue.png")
        check("Bilder geschrieben", true)
    }

    /// Zeigt den echten Kreis kurz an und misst, ob er flüssig läuft.
    private static func ring() async {
        let r = Ring()
        r.show()
        let screen = NSScreen.main!.frame
        for (p, words) in [(Phase.listening, "Ich höre zu"), (.thinking, "Denke nach"), (.acting, "Klicke"), (.paused, "")] {
            r.set(p)
            if !words.isEmpty { r.tell(words) }
            if p == .listening { r.level(0.8) }
            let from = r.frames, cpu = clock(), t = Date()
            for i in 0..<9 {
                if p == .acting { r.move(CGPoint(x: screen.width * 0.4 + CGFloat(i) * 40, y: screen.height * 0.4)) }
                try? await Task.sleep(for: .milliseconds(100))
            }
            let s = Date().timeIntervalSince(t)
            let fps = Double(r.frames - from) / s, load = Double(clock() - cpu) / Double(CLOCKS_PER_SEC) / s * 100
            check("\(p): \(Int(fps)) Bilder/s, \(Int(load)) % eines Kerns", fps > 50)
        }
        r.hide()
    }

    private static func settings(_ dir: String) async {
        let view = NSHostingView(rootView: SettingsView(access: Access(), checkKey: { nil }, relaunch: {}, form: SettingsForm()))
        let size = view.fittingSize
        let w = NSWindow(contentRect: CGRect(origin: CGPoint(x: -4000, y: -4000), size: size), styleMask: [.titled], backing: .buffered, defer: false)
        w.contentView = view
        view.layoutSubtreeIfNeeded()
        try? await Task.sleep(for: .milliseconds(400))
        let rep = view.bitmapImageRepForCachingDisplay(in: view.bounds)!
        view.cacheDisplay(in: view.bounds, to: rep)
        try? rep.representation(using: .png, properties: [:])?.write(to: URL(fileURLWithPath: dir + "/einstellungen.png"))
        check("Einstellungen \(Int(size.width))×\(Int(size.height))", size.height > 200)
    }

    private static func write(_ image: CGImage, _ path: String) {
        try? NSBitmapImageRep(cgImage: image).representation(using: .png, properties: [:])?.write(to: URL(fileURLWithPath: path))
    }

    // MARK: Spracherkennung mit Aufnahmen statt Mikrofon

    private static func speech(_ files: [String]) async {
        let apps = AppIndex(); apps.refresh()
        let fine = await wakeEar()
        for path in files {
            let ears = Ears()
            ears.fine = fine
            ears.hints = apps.names
            ears.patience = { Reflex.isStop($0) ? 0.1 : nil }
            let url = URL(fileURLWithPath: path)
            let length = (try? AVAudioFile(forReading: url)).map { Double($0.length) / $0.processingFormat.sampleRate } ?? 0
            nonisolated(unsafe) var begun = Date(), first: Double?, got: [(String, Double)] = []
            ears.onPartial = { _ in if first == nil { first = Date().timeIntervalSince(begun) } }
            ears.onLull = { print("        Pause bei \(Int(Date().timeIntervalSince(begun) * 1000)) ms: \($0)") }
            ears.onSentence = { got.append(($0, Date().timeIntervalSince(begun))) }
            ears.onStatus = { print("        " + $0) }
            let t = Date()
            do { try await ears.start(file: url) } catch { check(url.lastPathComponent, false, "\(error)"); continue }
            begun = Date().addingTimeInterval(Ears.testLead)
            print("        Start \(Int(Date().timeIntervalSince(t) * 1000)) ms, Aufnahme \(String(format: "%.2f", length)) s")
            try? await Task.sleep(for: .seconds(length + 1.7 + Ears.testLead))
            await ears.stop()
            let noise = url.pathExtension == "wav" // Geräusche: hier soll nichts herauskommen
            check(url.lastPathComponent + (noise ? " (bleibt still)" : ""), got.isEmpty == noise, noise ? "\(got.map(\.0))" : "nichts erkannt")
            for (s, at) in got { print("        „\(s)“ nach \(Int((at - length) * 1000)) ms (ab Ende der Aufnahme), erstes Wort bei \(Int((first ?? 0) * 1000)) ms") }
        }
    }

    // MARK: Zwei Ohren, ein Satz

    private static func wakeEar() async -> FineEar? {
        guard ProcessInfo.processInfo.environment["WIRBEL_EINOHR"] == nil, let f = FineEar() else { return nil }
        let t = Date()
        f.start()
        for _ in 0..<3000 where !f.isReady { try? await Task.sleep(for: .milliseconds(20)) }
        check("genaues Ohr wach nach \(Int(Date().timeIntervalSince(t) * 1000)) ms", f.isReady)
        return f
    }

    /// Datei: je Zeile richtig, genaues Ohr, Diktat (mit Tab getrennt).
    private static func hearing(_ path: String?) {
        let pairs = [("Um Kreise den Knopf zu speichern.", "Um Kaiser den Knopf zu speichern", "Umkreise den Knopf zu speichern"), ("Such auf YouTube nach mein Kräfträztone Tutorial.", "Such auf YouTube nach Minecraft Redstone Tutorial", "Such auf YouTube nach Minecraft Redstone Tutorial"),
            ("Mal ein Erz auf den Bildschirm.", "Mal ein Herz auf den Bildschirm", "Mal ein Herz auf den Bildschirm"), ("Such auf YouTube nach Minicraft Redstone Tutorial.", "Such auf YouTube Minecraft Royal", "Such auf YouTube nach Minecraft Redstone Tutorial"),
            ("Schreibt Claude, dass er fertig ist.", "Schreib Claudia dass er fertig ist", "Schreib Claude, dass er fertig ist"), ("Hilf mir beim Rechnen.", "Hilf mir beim Rechner", "Hilf mir beim Rechnen"),
            ("Mach eine Erinnerung.", "Macht eine Erinnerungen", "Mach eine Erinnerung"), ("Macht ihr mit?", "Macht ihr mit", "Macht ihr mit?"), ("", "Leiser", "Leiser"), ("Liza", "Leiser", "Leiser"), ("Such auf YouTube nach mein Kräfträztone-Tutorial.", "Such auf YouTube nach Minecraft Redstone Tutorial", "Such auf YouTube nach Minecraft Redstone Tutorial"), ("Mein Add-on ist kaputt.", "Mein Add-on ist kaputt", "Mein Add-on ist kaputt"), ("Leiser.", "", "Leiser"), ("Kommt ihr auch?", "Kommt ihr auch", "Kommt ihr auch?")]
        for (f, l, want) in pairs { let got = Hearing.best(fine: f, live: l, apps: ["rechner", "erinnerungen"]); check("„\(want)“", got == want, got) }
        check("Summen ist kein Wort", Phantom.strip("mmmmmhmMMMMM") == "" && Phantom.strip("Nnnnnnhnnnn") == "" && Phantom.strip("Schifffahrt nach Kiel") == "Schifffahrt nach Kiel")
        guard let path, let all = try? String(contentsOfFile: path, encoding: .utf8) else { return }
        var good = (0, 0, 0), n = 0
        for row in all.split(separator: "\n").map({ $0.split(separator: "\t", omittingEmptySubsequences: false).map(String.init) }) where row.count == 3 {
            let want = Segmenter.plain(row[0]), got = Hearing.best(fine: row[1], live: row[2])
            n += 1; good.0 += Segmenter.plain(row[2]) == want ? 1 : 0; good.1 += Segmenter.plain(row[1]) == want ? 1 : 0; good.2 += Segmenter.plain(got) == want ? 1 : 0
            if Segmenter.plain(got) != want { print("        „\(row[0])“: \(got)\(Hearing.differs(got, row[2]) ? "  / Claude sieht auch: \(row[2])" : "")") }
        }
        print("        Wort für Wort richtig: Diktat \(good.0), genaues Ohr \(good.1), beide zusammen \(good.2) von \(n)")
        check("zusammen besser als einzeln", good.2 > max(good.0, good.1))
    }

    // MARK: Kleines Modell

    /// Scrollen und Zoomen wie mit zwei Fingern.
    private static func fingers() {
        func g(_ s: String) -> Glide? { Slots.glide(s) }
        for (say, want) in [("Zoom rein", Glide(way: .bigger, much: 1.6)), ("Zoom mal bitte ein bisschen näher ran", Glide(way: .bigger, much: 1.25)), ("Zoome weit raus", Glide(way: .smaller, much: 2.8)),
                            ("Kannst du reinzoomen", Glide(way: .bigger, much: 1.6)), ("Etwas rauszoomen bitte", Glide(way: .smaller, much: 1.25)), ("Zoom dreimal ran", Glide(way: .bigger, much: 3)),
                            ("Zoom doppelt so nah", Glide(way: .bigger, much: 2)), ("Zoom oben links rein", Glide(way: .bigger, much: 1.6, spot: [0.25, 0.25])), ("Zoom zwanzig Prozent raus", Glide(way: .smaller, much: 1.2)),
                            ("Zoom ganz raus", Glide(way: .smaller, much: 6)), ("Zoom das Bild größer", Glide(way: .bigger, much: 1.6)), ("Scroll ein bisschen runter", Glide(way: .down, much: 0.35)),
                            ("Scrolle weit nach oben", Glide(way: .up, much: 2.2)), ("Scroll nach rechts", Glide(way: .right)), ("Skroll zwei Seiten runter", Glide(way: .down, much: 1.8)), ("Kannst du mal hochscrollen", Glide(way: .up)), ("Scroll weiter", Glide(way: .up))] {
            check("„\(say)“", g(say) == want, "\(String(describing: g(say)))")
        }
        for say in ["Zoom auf das Gesicht", "Scroll bis zu den Kommentaren", "Zoom auf 200 Prozent", "Scroll ganz nach unten", "Zoom nicht so weit rein", "Öffne Zoom und scroll runter", "Mach das Bild größer", "Scroll in Safari runter"] { check("Dafür braucht es Augen: „\(say)“", g(say) == nil, "\(String(describing: g(say)))") }
        check("Zoom als App bleibt eine App", Slots.clauses("Öffne Zoom") == ["Öffne Zoom"] && g("Zoom auf") == nil && g("Zoom") == Glide(way: .bigger, much: 1.6))
        for f in [1.25, 1.6, 6, 0.5, 0.1] {
            let p = Fingers.parts(f), all = p.reduce(1.0) { $0 * (1 + $1) }
            check("Zoom um \(f) kommt genau heraus", abs(all / f - 1) < 0.001 && p.allSatisfy { abs($0) < 0.3 }, "\(all), größtes Stück \(p.map(abs).max() ?? 0)")
        }
        check("Scrollweg geht genau auf", [640, -640, 30, -5000].allSatisfy { Fingers.strides($0).reduce(0, +) == $0 })
        // Das Entscheidende: Liest macOS daraus wirklich eine Zoom-Geste?
        let src = CGEventSource(stateID: .hidSystemState); src?.userData = ownEventMark
        let e = Fingers.pinch(0.05, .changed, at: CGPoint(x: 300, y: 200), src), n = e.flatMap(NSEvent.init(cgEvent:))
        check("macOS erkennt die Zwei-Finger-Geste", n?.type == .magnify, "\(String(describing: n))")
        if let n, n.type == .magnify { check("mit richtigem Maß und Ablauf", abs(n.magnification - 0.05) < 0.001 && n.phase == .changed, "\(n.magnification) \(n.phase)") }
        check("Dive hält sich nicht selbst für deinen Finger", e?.getIntegerValueField(.eventSourceUserData) == ownEventMark)
        let s = Fingers.scroll(0, -40, .changed, at: CGPoint(x: 300, y: 200), [], src).flatMap(NSEvent.init(cgEvent:))
        check("macOS erkennt weiches Scrollen", s?.type == .scrollWheel && s?.hasPreciseScrollingDeltas == true && s?.phase == .changed && (s?.scrollingDeltaY ?? 0) == -40, "\(String(describing: s))")
        // Und zoomt eine echte Ansicht damit?
        let view = NSScrollView(frame: NSRect(x: 0, y: 0, width: 400, height: 300)), inside = NSView(frame: NSRect(x: 0, y: 0, width: 800, height: 600))
        view.allowsMagnification = true; view.minMagnification = 0.1; view.maxMagnification = 20; view.documentView = inside
        for (part, phase) in [(0, .began)] + Fingers.parts(2).map({ ($0, Fingers.Phase.changed) }) + [(0, .ended)] { if let x = Fingers.pinch(part, phase, at: CGPoint(x: 200, y: 150), src).flatMap(NSEvent.init(cgEvent:)), x.type == .magnify { view.magnify(with: x) } }
        check("eine Bildansicht wird doppelt so groß", abs(view.magnification - 2) < 0.1, "\(view.magnification)")
    }

    private static func mini() async {
        let apps = AppIndex(); apps.refresh()
        guard let m = Mini(apps: apps) else { check("kleines Modell gefunden", false); return }
        let t = Date()
        await m.start()
        check("bereit nach \(Int(Date().timeIntervalSince(t) * 1000)) ms", m.isReady)
        func one(_ q: Quick) -> Plan { Plan(steps: [q]) }
        func google(_ q: String) -> Quick { .site("https://www.google.com/search?q=" + q.addingPercentEncoding(withAllowedCharacters: .alphanumerics)!, "Google: " + q) }
        let wants: [(String, Plan)] = [
            ("Öffne Pages", one(.open("Pages", new: true))), ("Mach mal Safari auf", one(.open("Safari"))), ("Ich brauche den Taschenrechner", one(.open("Rechner"))), ("Starte Blockbench bitte", one(.open("Blockbench"))),
            ("Lauter", one(.press("volume_up", "Lauter"))), ("Neuer Tab", one(.press("cmd+t", "Neuer Tab"))), ("Scroll nach unten", one(.glide(Glide(way: .down)))),
            ("Und jetzt scroll nach unten", one(.glide(Glide(way: .down)))), ("Öffne Safari und geh auf Wikipedia", Plan(steps: [.open("Safari"), .site("https://de.wikipedia.org", "Wikipedia")])),
            ("Such nach dem Wetter in Berlin", one(google("Wetter in Berlin"))), ("Such auf YouTube nach Minecraft Häusern", one(.site("https://www.youtube.com/results?search_query=Minecraft%20H%C3%A4usern", "YouTube: Minecraft Häusern"))),
            ("Geh auf YouTube und such nach Pinguinen", Plan(steps: [.site("https://youtube.com", "YouTube"), .site("https://www.youtube.com/results?search_query=Pinguinen", "YouTube: Pinguinen")])),
            ("Mach mal bitte die Musik etwas leiser", one(.press("volume_down", "Leiser"))), ("Öffne YouTube", one(.site("https://youtube.com", "YouTube"))), ("Klick auf Weiter", one(.click("Weiter"))), ("Schreib hallo Welt", one(.write("hallo Welt"))), ("Mach Pages zu", one(.quit("Pages"))),
            ("Öffne Pages und bau eine schöne Einladung", Plan(steps: [.open("Pages", new: true)], rest: true)), ("Such nach Tim und Struppi", one(google("Tim und Struppi"))),
            ("Klick auf Weiter und dann klick auf Fertig", Plan(steps: [.click("Weiter"), .click("Fertig")])), ("Tab zu und dann lauter bitte", Plan(steps: [.press("cmd+w", "Tab zu"), .press("volume_up", "Lauter")])), ("Tab zu und den Ordner auf", Plan(steps: [.press("cmd+w", "Tab zu")], rest: true)),
            ("Klick auf Löschen", .ask), ("Klick auf den ersten Eintrag", .ask), ("Schreib einen Brief an Oma", .ask), ("Schreib Oma dass wir kommen", .ask), ("Such die Datei Hausaufgaben", .ask), ("Scroll ganz nach unten", one(.press("cmd+Down", "Ganz unten"))),
            ("Zoom rein", one(.glide(Glide(way: .bigger, much: 1.6)))), ("Geh näher ran", one(.glide(Glide(way: .bigger, much: 1.6)))), ("Zoom auf das Gesicht", .ask), ("Mach das Bild größer", .ask),
            ("Bau mir in Blockbench ein Schwert", .ask), ("Lösch die Datei", .ask), ("Spiel 2048 im Browser", .ask), ("Mach das nicht zu", .ask),
            ("Schreib frohe Weihnachten auf den Bildschirm", one(.note("frohe Weihnachten"))), ("Wisch das bitte weg", one(.wipe)), ("Umkreise mal den Knopf Teilen", one(.mark("Teilen"))), ("Mal einen Drachen", .ask), ("Mal einen Kreis um den Knopf Weiter", .ask),
            ("Halte W gedrückt", one(.hold(Hold(keys: ["w"])))), ("Drück und halte die Leertaste", one(.hold(Hold(keys: ["space"])))), ("Halte die rechte Maustaste vier Sekunden gedrückt", one(.hold(Hold(mouse: "right", seconds: 4)))), ("Lass die Taste wieder los", one(.release)),
            ("Schließ alle Apps die du geöffnet hast", one(.quitMine)), ("Mach bitte alle Apps zu", one(.quitMine)), ("Schließ alle Tabs", .ask),
            ("Öffne den App Store", .ask), ("Das Essen ist gleich fertig", .ignore)]
        var times: [Double] = []
        for (say, want) in wants {
            let t = Date(), got = await m.decide(say)
            times.append(Date().timeIntervalSince(t) * 1000)
            check("„\(say)“ → \(want)", got == want, "\(String(describing: got))")
        }
        for (say, what) in [("Mal ein Herz", "Herz"), ("Zeichne mir einen Tannenbaum auf den Bildschirm", "Tannenbaum"), ("Mal drei blaue Sterne", "Stern")] {
            let got = await m.decide(say)
            check("„\(say)“ → sofort gemalt", got?.rest == false && got?.steps.first?.isDrawing(what) == true, "\(String(describing: got))")
        }
        m.inGame = { true }
        func go(_ m: Move) -> Plan { one(.move(m)) }
        let play: [(String, Plan)] = [("Lauf mal geradeaus", go(Move(name: "Laufe", keys: ["w"], seconds: nil))), ("Geh zurück", go(Move(name: "Gehe zurück", keys: ["s"], seconds: 0.8))), ("Spring dreimal", go(Move(name: "Springe", keys: ["space"], seconds: 0.12, times: 3))),
            ("Bau das bitte ab", go(Move(name: "Baue ab", mouse: "left", seconds: 3))), ("Dreh dich um", go(Move(name: "Drehe um", right: 180))), ("Bleib stehen", one(.release)), ("Mach mal das Inventar auf", go(Move(name: "Inventar", keys: ["e"]))),
            ("Bau mir ein Schloss", .ask), ("Hol mir zehn Holz", .ask), ("Mach mal lauter", one(.press("volume_up", "Lauter"))), ("Öffne Safari", one(.open("Safari"))), ("Halte W gedrückt", one(.hold(Hold(keys: ["w"])))),
            ("Dreh dich nach links und lauf los", Plan(steps: [.move(Move(name: "Drehe nach links", right: -90)), .move(Move(name: "Laufe", keys: ["w"], seconds: nil))]))]
        for (say, want) in play { let got = await m.decide(say); check("im Spiel: „\(say)“", got == want, "\(String(describing: got))") }
        m.inGame = { false }
        // Beendet macOS das Modell, muss es von selbst wiederkommen.
        let first = m.pid
        if let first { kill(first, SIGKILL) }
        try? await Task.sleep(for: .milliseconds(300))
        let gone = !m.isReady, back = await until(12) { m.isReady && m.pid != first }
        check("kleines Modell startet nach einem Abschuss neu", gone && back)
        m.onScreen = { $0 == "kursiv" ? .menu("Kursiv") : nil }
        let menu = await m.decide("Mach das kursiv"), loose = await m.decide("Mach das nicht kursiv")
        check("genannter Menüpunkt geht sofort", menu == one(.menu("Kursiv")) && loose == .ask, "\(String(describing: menu)) \(String(describing: loose))")
        times.sort()
        check("schnell genug: Mitte \(Int(times[times.count / 2])) ms, langsamster \(Int(times.last!)) ms", times[times.count / 2] < 60)
        m.stop()
        try? await Task.sleep(for: .milliseconds(300))
        check("nach dem Beenden aus", !m.isReady)
        let nothing = await m.decide("Neuer Satz")
        check("ohne Modell geht alles an Claude", nothing == nil)
    }

    /// Alles zusammen: Aufnahme → Ohren → kleines Modell → Aktion (Attrappe). Die Zeit zählt
    /// ab dem Moment, in dem das letzte Wort wirklich zu Ende ist.
    private static func whole(_ files: [String]) async {
        let apps = AppIndex(); apps.refresh()
        guard let m = Mini(apps: apps) else { check("kleines Modell gefunden", false); return }
        await m.start()
        let fine = await wakeEar()
        for path in files {
            let url = URL(fileURLWithPath: path), game = url.lastPathComponent.hasPrefix("spiel-")
            m.inGame = { game }
            guard let file = try? AVAudioFile(forReading: url), let b = AVAudioPCMBuffer(pcmFormat: file.processingFormat, frameCapacity: AVAudioFrameCount(file.length)),
                  (try? file.read(into: b)) != nil, let d = b.floatChannelData?[0] else { check(path, false); continue }
            var last = 0; for i in 0..<Int(b.frameLength) where abs(d[i]) > 0.012 { last = i }
            let end = Double(last) / file.processingFormat.sampleRate
            let (brain, body, _) = make(URL(string: "http://127.0.0.1:9")!) // Claude ist hier absichtlich nicht erreichbar
            let ears = Ears(), clear = OSAllocatedUnfairLock(initialState: ("", 0.0))
            ears.hints = apps.names
            ears.fine = fine
            brain.decide = { await m.decide($0) }
            brain.onClear = { w, h in clear.withLock { $0 = (w, h) } }
            nonisolated(unsafe) var begun = Date(), said: [String] = [], acted: [(String, Double)] = []
            body.onAction = { acted.append(($0, Date().timeIntervalSince(begun))) }
            ears.patience = { s in Reflex.isStop(s) ? 0.1 : clear.withLock { !$0.0.isEmpty && $0.0 == Segmenter.plain(s) ? $0.1 : nil } }
            ears.onPartial = { s in DispatchQueue.main.async { brain.partial(s) } }
            ears.onLull = { s in DispatchQueue.main.async { brain.lull(s) } }
            ears.onDropped = { print("        verworfen"); DispatchQueue.main.async { brain.dropped() } }
            ears.onSentence = { s in said.append(s); DispatchQueue.main.async { brain.hear(s) } }
            brain.open()
            guard (try? await ears.start(file: url)) != nil else { check(path, false); continue }
            begun = Date().addingTimeInterval(Ears.testLead)
            try? await Task.sleep(for: .seconds(end + 1.6 + Ears.testLead))
            await ears.stop()
            print("        \(url.lastPathComponent): \(said) → " + acted.map { "\($0.0) \(Int(($0.1 - end) * 1000)) ms nach dem letzten Wort" }.joined(separator: ", "))
            check(url.lastPathComponent, !said.isEmpty)
            brain.close()
        }
        m.stop()
    }

    // MARK: Dateien und Zeichnung

    /// Aufnahme rein, Handgriff raus, mit nachgespieltem Claude (Training/echtzeit.js, 650 ms je Antwort).
    /// `busy`: Dive arbeitet schon an etwas anderem, während du sprichst.
    private static func realtime(busy: Bool, _ files: [String]) async {
        let apps = AppIndex(); apps.refresh()
        guard let m = Mini(apps: apps) else { check("kleines Modell gefunden", false); return }
        await m.start()
        m.inGame = { false }
        let fine = await wakeEar(), base = URL(string: "http://127.0.0.1:47812")!
        var firsts: [Double] = []
        for path in files {
            let url = URL(fileURLWithPath: path)
            guard let file = try? AVAudioFile(forReading: url), let b = AVAudioPCMBuffer(pcmFormat: file.processingFormat, frameCapacity: AVAudioFrameCount(file.length)),
                  (try? file.read(into: b)) != nil, let d = b.floatChannelData?[0] else { check(path, false); continue }
            var last = 0; for i in 0..<Int(b.frameLength) where abs(d[i]) > 0.012 { last = i }
            let end = Double(last) / file.processingFormat.sampleRate
            let (brain, body, _) = make(base)
            body.delay = 0.12
            let ears = Ears(), clear = OSAllocatedUnfairLock(initialState: ("", 0.0))
            ears.hints = apps.names; ears.fine = fine
            brain.decide = { await m.decide($0) }
            brain.second = { [ears] in ears.second($0) }
            brain.onClear = { w, h in clear.withLock { $0 = (w, h) } }
            nonisolated(unsafe) var begun = Date(), said: [String] = [], acted: [(String, Double)] = []
            body.onAction = { acted.append(($0, Date().timeIntervalSince(begun))) }
            ears.patience = { s in Reflex.isStop(s) ? 0.1 : clear.withLock { !$0.0.isEmpty && $0.0 == Segmenter.plain(s) ? $0.1 : nil } }
            let shows = ProcessInfo.processInfo.environment["WIRBEL_ZEITEN"] != nil
            let at: @Sendable (String, String) -> Void = { what, s in if shows { print(String(format: "           %+5.0f ms    ", (Date().timeIntervalSince(begun) - end) * 1000) + what + " " + s) } }
            ears.onPartial = { s in at("Wort", s); DispatchQueue.main.async { brain.partial(s); brain.anticipate() } }
            ears.onVoice = { at("Stimme", ""); DispatchQueue.main.async { brain.anticipate() } }
            ears.onGap = { s in at("Lücke", s); DispatchQueue.main.async { brain.gap(s) } }
            ears.onLull = { s in at("Pause", s); DispatchQueue.main.async { brain.lull(s) } }
            ears.onDropped = { DispatchQueue.main.async { brain.dropped() } }
            ears.onSentence = { s in at("Satz", s); said.append(s); DispatchQueue.main.async { brain.hear(s) } }
            brain.open()
            guard (try? await ears.start(file: url)) != nil else { check(path, false); continue }
            begun = Date().addingTimeInterval(Ears.testLead)
            if busy { brain.hear("Dauerauftrag mach das bitte alles fertig") }
            try? await Task.sleep(for: .seconds(end + 2.6 + Ears.testLead))
            await ears.stop()
            brain.close()
            let mine = acted.filter { !$0.0.contains("Arbeit") }
            if let f = mine.first { firsts.append(f.1 - end) }
            let count = (try? await URLSession.shared.data(from: base.appending(path: "zahl"))).map { String(decoding: $0.0, as: UTF8.self) } ?? ""
            print("        \(url.lastPathComponent) (\(String(format: "%.1f", end)) s) \(said) \(count)")
            for a in mine { print(String(format: "           %+5.0f ms  ", (a.1 - end) * 1000) + a.0) }
            if busy { print("           alte Arbeit danach noch: \(acted.filter { $0.0.contains("Arbeit") && $0.1 > (mine.first?.1 ?? end) }.count)") }
            check(url.lastPathComponent, !mine.isEmpty)
        }
        firsts.sort()
        if !firsts.isEmpty { print("        Mitte \(Int(firsts[firsts.count / 2] * 1000)) ms, im Schnitt \(Int(firsts.reduce(0, +) / Double(firsts.count) * 1000)) ms nach dem letzten Wort") }
        m.stop()
    }
    /// Das Gedächtnis: Sätze vergleichen, Knöpfe wiederfinden, Wege merken und vergessen.
    private static func remembering() {
        func same(_ a: String, _ b: String) -> Bool { Memory.key(a) != nil && Memory.key(a) == Memory.key(b) }
        check("gleicher Auftrag, andere Worte", same("Leg eine Tabelle an", "Erstelle bitte mal eine Tabelle") && same("Mach die Tabelle blau", "färbe die Tabelle blau") && same("Schreibe darunter ein Gedicht", "schreib ein Gedicht")
            && same("mache die Schrift fett und blau", "Mach den Text blau und fett") && same("erstelle darunter einen Kreis", "Füge einen Kreis ein"), "\(["Leg eine Tabelle an", "mache die Schrift fett und blau", "Schreibe darunter ein Gedicht"].map { Memory.key($0) ?? "-" })")
        check("anderer Auftrag", !same("Mach die Tabelle blau", "Mach die Tabelle rot") && !same("Lösche die Tabelle", "Erstelle eine Tabelle") && Memory.key("Mach die Tabelle nicht blau") == nil && !same("Leg eine Tabelle mit fünf Spalten an", "Leg eine Tabelle an"))

        let dir = FileManager.default.temporaryDirectory.appending(path: "wirbel-gedaechtnis-\(getpid())"), app = "test.app"
        defer { try? FileManager.default.removeItem(at: dir) }
        let m = Memory(folder: dir), w = CGRect(x: 100, y: 50, width: 1000, height: 700)
        func b(_ n: String, _ x: Double, _ y: Double, _ role: String = "AXButton") -> Memory.Glance { .init(name: n, role: role, box: CGRect(x: x - 10, y: y - 10, width: 20, height: 20)) }
        let bar = [b("Tabelle", 500, 80), b("Form", 540, 80), b("Format", 1000, 80), b("Doppelt", 200, 200), b("Doppelt", 300, 200), b("Liebe Oma, das hier ist ein ziemlich langer Text", 400, 400), b("nils@example.com", 400, 500)]
        m.note(bar, window: w, app: app, title: "Test", version: "1")
        m.note(bar + [b("Blau", 480, 200), b("Rot", 520, 200)], window: w, app: app, title: "Test", version: "1", after: "Tabelle", before: Set(bar.map { Memory.id($0.name) }))
        check("Knopf wiedergefunden", m.spot("Tabelle", in: app, window: w) == CGPoint(x: 500, y: 80))
        check("Fenster verschoben: Knopf wandert mit", m.spot("Tabelle", in: app, window: w.offsetBy(dx: 200, dy: 30)) == CGPoint(x: 700, y: 110))
        check("andere Fenstergröße: lieber nachsehen", m.spot("Tabelle", in: app, window: CGRect(x: 100, y: 50, width: 800, height: 700)) == nil)
        // Andere Fenstergrößen: Es gibt nur ein paar mögliche Stellen, und mit jeder Größe weiß Dive es genauer.
        let big = CGRect(x: 0, y: 0, width: 1400, height: 900), id2 = "groesse.app", mg = Memory(folder: nil)
        func near(_ p: CGPoint?, _ x: Double, _ y: Double) -> Bool { p.map { hypot($0.x - x, $0.y - y) < 3 } ?? false }
        mg.note([b("Links", 160, 90), b("Rechts", 1040, 100), b("Unten", 600, 730)], window: w, app: id2, title: "T", version: "1")
        check("anderes Fenster: Der Knopf ist unter den vermuteten Stellen", mg.spots("Links", in: id2, window: big).contains { near($0, 60, 40) } && mg.spots("Rechts", in: id2, window: big).contains { near($0, 1340, 50) }
            && mg.spots("Unten", in: id2, window: big).contains { near($0, 700, 880) } && mg.spots("Links", in: id2, window: big).count <= 16, "\(mg.spots("Unten", in: id2, window: big))")
        mg.note([b("Links", 60, 40), b("Rechts", 1340, 50), b("Unten", 700, 880)], window: big, app: id2, title: "T", version: "1")
        let small = CGRect(x: 20, y: 30, width: 820, height: 610)
        check("nach zwei Größen weiß Dive, an welchem Rand er klebt", near(mg.spots("Links", in: id2, window: small).first, 80, 70) && near(mg.spots("Rechts", in: id2, window: small).first, 780, 80) && near(mg.spots("Unten", in: id2, window: small).first, 430, 620),
              "\(["Links", "Rechts", "Unten"].map { mg.spots($0, in: id2, window: small).first ?? .zero })")
        mg.note([b("Links", 160, 90), b("Farbe", 700, 90)], window: w, app: id2, title: "T", version: "1")
        mg.note([b("Links", 160, 90), b("Farbe", 700, 90), b("Himmel", 720, 160)], window: w, app: id2, title: "T", version: "1", after: "Farbe", before: ["links", "farbe"])
        check("Aufgeklapptes hängt an seinem Knopf", near(mg.spots("Himmel", in: id2, window: big, door: ("Farbe", CGPoint(x: 900, y: 40))).first, 920, 110), "\(mg.spots("Himmel", in: id2, window: big, door: ("Farbe", CGPoint(x: 900, y: 40))))")
        check("doppelte Namen, Texte und Adressen zählen nicht", m.spot("Doppelt", in: app, window: w) == nil && m.spot("nils@example.com", in: app, window: w) == nil && m.spot("Liebe Oma, das hier ist ein ziemlich langer Text", in: app, window: w) == nil)
        check("weiß, was hinter einem Knopf steckt", m.behind("Tabelle", in: app) == ["Blau", "Rot"] && m.door("Blau", in: app) == "Tabelle" && m.door("Form", in: app) == nil && m.card(app) == "„Tabelle“ öffnet: Blau, Rot\n", m.card(app))
        let blue = [Memory.Step(kind: .click, text: "Tabelle"), Memory.Step(kind: .click, text: "Blau")]
        m.learn("Mach die Tabelle blau", blue, in: app)
        check("Weg gemerkt", m.way("Färbe bitte die Tabelle blau", in: app)?.steps == blue && m.way("Mach die Tabelle blau", in: "andere.app") == nil)
        check("aus Blau wird Rot, wenn der Knopf bekannt ist", m.way("Mach die Tabelle rot", in: app)?.steps.last?.text == "Rot" && m.way("Mach die Tabelle grün", in: app) == nil && m.way("Mach den Kreis blau", in: app) == nil)
        for bad in ["Lösch die Tabelle", "Schick das ab", "Klick auf das zweite Bild", "Mach das da blau", "Mach es nicht blau"] { m.learn(bad, blue, in: app) }
        m.learn("Mach alles fertig", [Memory.Step(kind: .click, text: "Jetzt kaufen")], in: app)
        check("merkt sich nichts Heikles und nichts Unklares", ["Lösch die Tabelle", "Schick das ab", "Klick auf das zweite Bild", "Mach das da blau", "Mach alles fertig"].allSatisfy { m.way($0, in: app) == nil })
        for id in ["com.apple.Safari", "com.anthropic.claudefordesktop", "com.apple.Passwords", "com.apple.AppStore"] { m.note(bar, window: w, app: id, title: "x", version: "1"); m.learn("Mach die Tabelle blau", blue, in: id) }
        check("Browser, Claude, Passwörter und App Store bleiben außen vor", !m.knows("com.apple.Safari") && m.way("Mach die Tabelle blau", in: "com.anthropic.claudefordesktop") == nil && m.apps == ["Test"], "\(m.apps)")
        m.flush()
        let again = Memory(folder: dir)
        check("nach dem Neustart noch da", again.way("Mach die Tabelle blau", in: app)?.steps == blue && again.spot("Form", in: app, window: w) == CGPoint(x: 540, y: 80))
        let text = (try? String(contentsOf: dir.appending(path: app + ".json"), encoding: .utf8)) ?? "", mode = (try? FileManager.default.attributesOfItem(atPath: dir.appending(path: app + ".json").path))?[.posixPermissions] as? Int
        check("nur Knöpfe auf der Festplatte, nur für dich lesbar", !text.isEmpty && !text.contains("Oma") && !text.contains("example.com") && mode == 0o600)
        again.judge("Mach die Tabelle blau", in: app, good: false); again.judge("Mach die Tabelle blau", in: app, good: false)
        check("ging er zweimal schief, wird er vergessen", again.way("Mach die Tabelle blau", in: app) == nil)
        again.learn("Mach die Tabelle blau", [blue[1]], in: app)
        check("und neu gelernt", again.way("Mach die Tabelle blau", in: app)?.steps == [blue[1]])
        again.note([b("Neu", 300, 80)], window: w, app: app, title: "Test", version: "2")
        check("neue Fassung der App: Knöpfe neu lernen", again.spot("Form", in: app, window: w) == nil && again.spot("Neu", in: app, window: w) != nil)

        let said = ["Öffne Pages", "lege eine Tabelle an", "mache die Tabelle blau", "schreibe darunter ein Gedicht", "mache die Schrift fett und blau", "erstelle darunter einen Kreis"]
        check("ein langer Auftrag, mit und ohne Komma", Slots.clauses("Öffne Pages, lege eine Tabelle an, mache die Tabelle blau, schreibe darunter ein Gedicht und mache die Schrift fett und blau, und erstelle darunter einen Kreis.") == said
            && Slots.clauses("Öffne Pages lege eine Tabelle an mache die Tabelle blau schreibe darunter ein Gedicht und mache die Schrift fett und blau und erstelle darunter einen Kreis") == said,
              "\(Slots.clauses("Öffne Pages lege eine Tabelle an mache die Tabelle blau schreibe darunter ein Gedicht und mache die Schrift fett und blau und erstelle darunter einen Kreis"))")
        for whole in ["Schreib ich komme gleich mach schon mal Tee", "Such nach Leg dich nicht mit Zohan an", "Kannst du mir sagen wie ich ein Bild drehe", "Tippe öffne das Fenster", "Klick auf Tabelle", "Geh auf Öffne dich punkt de"] { check("bleibt ganz: \(whole)", Slots.clauses(whole) == [whole], "\(Slots.clauses(whole))") }
        // Was Dive von Anfang an kennt
        let book = Memory(folder: nil, given: Bundle.main.url(forResource: "wege", withExtension: "json"))
        func kinds(_ said: String, _ app: String = "com.apple.Pages") -> [Memory.Step.Kind] { book.way(said, in: app)?.steps.map(\.kind) ?? [] }
        check("Klickwege für Pages dabei", kinds("Leg eine Tabelle an") == [.near, .click] && kinds("Mach die Tabelle blau") == [.near, .near] && kinds("Schreib darunter ein Gedicht") == [.page, .keys, .compose]
            && kinds("Mach die Schrift fett und blau") == [.grab, .on, .near, .spot] && kinds("Erstelle darunter einen Kreis") == [.click, .click], "\(kinds("Mach die Schrift fett und blau"))")
        check("neuer blauer Kreis ist nicht „den Kreis blau“", !same("Erstelle einen blauen Kreis", "Mach den Kreis blau") && kinds("Erstelle einen blauen Kreis") != kinds("Mach den Kreis blau") && !kinds("Erstelle einen blauen Kreis").isEmpty)
        check("Gedicht mit Thema", book.way("Schreib ein Gedicht über den Winter", in: "com.apple.Pages")?.steps.last?.text == Poems.theme("Winter") && Poems.theme("Winter") != nil && Poems.theme("Steuererklärung") == nil && Poems.pick("") != nil)
        check("Klickwege für Pixelmator Pro dabei", kinds("Erstelle einen Kreis", "com.apple.pixelmator").contains(.pull) && kinds("Füge einen Würfel hinzu", "blockbench") == [.cube] && kinds("Erstelle einen Würfel", "blockbench") == [.cube] && kinds("Erstelle ein neues Modell", "blockbench") == [.model])
        fingers()
        let docs = "com.nilsreimann.opendocs"
        check("Klickwege für die Open Suite dabei", kinds("Füge eine Fußzeile ein", docs) == [.near, .click] && kinds("Mach den Text fett", docs) == [.click, .click] && kinds("Übertrage das Format", docs) == [.click, .click]
            && ["openboards", "openforms", "opengraphs", "openicons", "opennotes", "openpics", "opensheets", "opensites", "openslides", "opensounds", "openvids"].allSatisfy { kinds("Versionsverlauf", "com.nilsreimann.\($0)").count == 2 }, "\(kinds("Füge eine Fußzeile ein", docs))")
        check("nichts Heikles unter den Klickwegen der Suite", ["Lösche die Seite", "Blatt löschen", "Veröffentlichen", "Alles zurücksetzen"].allSatisfy { t in ["opendocs", "opensheets", "opensites", "openpics"].allSatisfy { kinds(t, "com.nilsreimann.\($0)").isEmpty } })
        // Vor dem Ziehen immer erst abwählen, sonst wird die alte Form verändert.
        check("neue Form lässt die alte in Ruhe", ["Erstelle einen Kreis", "Erstelle ein rotes Herz", "Erstelle einen gelben Stern"].allSatisfy { t in
            guard let s = book.way(t, in: "com.apple.pixelmator")?.steps, let p = s.firstIndex(where: { $0.kind == .pull }) else { return false }
            return s[..<p].contains { $0.kind == .keys && $0.when == "Proportionen erhalten" }
        })
        let short = try? JSONDecoder().decode([Memory.Step].self, from: Data(#"[{"kind":"near","text":"Form","spot":[3,4],"unless":"Rand"},{"kind":"pull","spot":[0.5,0.5,90,90]}]"#.utf8))
        check("kurze Schreibweise gelesen", short == [.init(kind: .near, text: "Form", spot: [3, 4], unless: "Rand"), .init(kind: .pull, spot: [0.5, 0.5, 90, 90])])
        check("Farbtafel zählt nach Lage", Outline.lanes([1088, 1126, 1088.5, 1164, 1126]) == [1088, 1126, 1164] && Outline.lanes([]).isEmpty)
        check("Zähler in Blockbench", Outline.count("1 / 8") == 8 && Outline.count("0/0") == 0 && Outline.count("16 x 16") == nil && Outline.count("9/8") == nil && Outline.count("a/b") == nil)
        func cube(_ s: String) -> Cube? { Cube(try? JSONSerialization.jsonObject(with: Data(s.utf8))) }
        let head = cube(#"{"name":"kopf","position":[-4,24,-4],"size":[8,8,8]}"#)
        check("Würfel in jeder Schreibweise", head?.size == [8, 8, 8] && head?.position == [-4, 24, -4]
            && [#"{"name":"kopf","position":"[-4, 24, -4]","size":"8 8 8"}"#, #"{"name":"kopf","position":["-4","24","-4"],"size":["8","8","8"]}"#, #"{"name":"kopf","from":[-4,24,-4],"to":[4,32,4]}"#, #"{"name":"kopf","origin":[-4,24,-4],"size":{"x":8,"y":8,"z":8}}"#,
                #"{"name":"kopf","x":-4,"y":24,"z":-4,"width":8,"height":8,"depth":8}"#, #"{"name":"kopf","Position":{"x":-4,"y":24,"z":-4},"Size":[8,8,8]}"#, #"{"name":"kopf","from":[4,32,4],"to":[-4,24,-4]}"#].allSatisfy { cube($0) == head }
            && cube(#"{"name":"kopf"}"#) == nil && cube(#"{"position":[1,2],"size":[1,1,1]}"#) == nil && Cube.list(#"[{"name":"a"}]"#).count == 1 && Cube.list(["b": ["size": [1, 1, 1]]]).count == 1)
        let half = #"{"new_model": true, "cubes": [{"name": "a}", "position": [0,0,0], "size": [1,1,1]}, {"name": "b", "pos"#
        check("fertige Würfel aus unfertiger Antwort", Cube.ready(in: half)?.cubes.count == 1 && Cube.ready(in: half)?.fresh == true && Cube.ready(in: #"{"cubes": [{"a": 1}"#) == nil)
        check("Listen mit Verb am Ende", Slots.clauses("Kannst du Pages öffnen und eine Tabelle anlegen und die blau machen") == ["Kannst du Pages öffnen", "eine Tabelle anlegen", "die blau machen"]
            && Slots.clauses("Öffne Pages dann eine Tabelle") == ["Öffne Pages", "eine Tabelle"] && ["Mach es danach groß", "Mach das Fenster dann zu", "Mach mir dann eine Tabelle", "Zeig mir danach die Einstellungen"].allSatisfy { Slots.clauses($0) == [$0] }
            && Slots.clauses("Wenn du fertig bist dann ist gut") == ["Wenn du fertig bist dann ist gut"], "\(Slots.clauses("Kannst du Pages öffnen und eine Tabelle anlegen und die blau machen"))")
        check("was schon beim Sprechen losläuft", ["Öffne Pages", "lege eine Tabelle an", "schreibe darunter ein Gedicht", "erstelle einen Kreis", "baue ein Haus", "mach den Text fett", "eine Tabelle anlegen"].allSatisfy(Slots.standsAlone)
            && !["schreib ich komme gleich", "schreib Mama eine Nachricht", "lösch das Bild", "kauf das", "wenn du fertig bist mach das zu", "schick das ab"].contains(where: Slots.standsAlone))
        check("mitten im Satz schon klar", ["Baue ein Haus", "Erstelle in Blockbench einen Skin", "Füge hier Würfel ein", "Mach mir ein Auto"].allSatisfy(Slots.isClear)
            && !["Meine Mutter baut ein Haus", "Lösch das ganze Bild", "Schreib Mama eine Nachricht", "Mach das nicht so", "Baue Haus", "Wenn du fertig bist mach es zu"].contains(where: Slots.isClear),
              "\(["Baue ein Haus", "Erstelle in Blockbench einen Skin", "Füge hier Würfel ein", "Mach mir ein Auto", "Meine Mutter baut ein Haus", "Lösch das ganze Bild", "Schreib Mama eine Nachricht", "Mach das nicht so", "Baue Haus", "Wenn du fertig bist mach es zu"].map(Slots.isClear))")
        let apps = ["Blockbench", "Pixelmator Pro", "App Store", "Safari", "Uhr"]
        check("genannte App erkannt", Slots.within("Erstelle in Blockbench", apps) == "Blockbench" && Slots.within("Male mit Pixelmator Pro ein Herz", apps) == "Pixelmator Pro" && Slots.within("Such im App Store", apps) == nil && Slots.within("Blockbench ist toll", apps) == nil && Slots.within("Komm um acht Uhr", apps) == nil
            && Slots.within("Mach ein Album mit Fotos", ["Fotos"]) == nil && Slots.within("Such in Fotos", ["Fotos"]) == "Fotos")
        check("wann das stärkere Modell drankommt", ["Baue mir einen Minecraft Skin", "Füge hier Würfel ein"].allSatisfy { Slots.isHard($0, in: "blockbench") } && Slots.isHard("Baue in Blockbench ein Schwert", in: "x") && Slots.isHard("Programmier mir eine Uhr", in: "x")
            && !["Öffne Pages", "Mach den Dunkelmodus an", "Baue mir ein Haus", "Klick auf den roten Knopf"].contains { Slots.isHard($0, in: "com.apple.Pages") } && !Slots.isHard("Speichere das bitte", in: "blockbench"))
        check("Verhörtes merkt sich Dive nicht", !Memory.makesSense("Erstelle dam geb Modell", []) && Memory.makesSense("Mach die Tabelle blau", blue) && Memory.makesSense("Öffne das Menü Quibbelzang", [.init(kind: .click, text: "Quibbelzang")]))
        check("weiterer Punkt oder etwas anderes", ["Mach sie blau", "und dann erstelle einen Kreis", "Nun leg eine Tabelle an", "eine Tabelle anlegen"].allSatisfy(Slots.adds)
            && !["Nein mach sie rot", "Mach sie doch lieber rot", "Meine Mutter wusste gar nichts", "Wie spät ist es", "Stopp", "Was machst du da"].contains(where: Slots.adds))
        let times = [30.0, 74, 300, 800, 1500, 1800, 4000].map(Hands.flight)
        check("Zeiger immer sichtbar unterwegs, nie länger als eine Drittelsekunde", times.min()! > 0.09 && times.max()! <= 0.3201 && times == times.sorted(), "\(times)")
        check("alle Würfel eines Auftrags in ein Modell", Cube.needsModel(asked: true, more: false, parts: 3) && !Cube.needsModel(asked: true, more: true, parts: 1) && !Cube.needsModel(asked: true, more: false, parts: 0)
            && !Cube.needsModel(asked: false, more: false, parts: 5) && Cube.needsModel(asked: false, more: false, parts: nil) && !Cube.needsModel(asked: true, more: true, parts: nil))
        check("Würfel nur über die Oberfläche", Brain.tools.contains { $0["name"] as? String == "add_cubes" })
        check("„Nein, falsch“ erkannt", Brain.isNo("Nein, falsch") && Brain.isNo("nee") && !Brain.isNo("Neues Dokument") && !Brain.isNo("Nenn mir ein Tier"))
    }

    /// Rückblick, Mithören und Vorlesen, ohne Bildschirm und ohne Ton.
    private static func lookingBack() {
        func image(_ dot: CGRect?, _ hex: UInt32) -> CGImage {
            Paint.canvas(CGSize(width: 640, height: 400), scale: 1) { c in
                c.setFillColor(Paint.rgb(0xFFFFFF)); c.fill(CGRect(x: 0, y: 0, width: 640, height: 400))
                if let dot { c.setFillColor(Paint.rgb(hex)); c.fill(dot) }
            }
        }
        let white = Recall.grid(image(nil, 0)), red = Recall.grid(image(CGRect(x: 480, y: 280, width: 160, height: 120), 0xD22828)) // AppKit zählt nach oben: rechts oben
        let c = Recall.change(white, red)
        check("Änderung: wo und welche Farbe", c.place == "oben rechts" && c.color == "rot" && c.share > 0.05 && c.share < 0.12, "\(c)")
        check("keine Änderung", Recall.change(red, red).share == 0)
        let now = Date(), begun = now.addingTimeInterval(-290)
        var d = Recall.Diary(name: "Testfenster", begun: begun), packed = 0
        for i in 0...290 { // rot nur in den Sekunden 100 bis 129, also vor 190 bis vor 161 s
            d.add((100..<130).contains(i) ? red : white, at: begun.addingTimeInterval(Double(i))) { packed += 1; return Data([UInt8((100..<130).contains(i) ? 1 : 0)]) }
        }
        d.heard = [.init(at: now.addingTimeInterval(-170), text: "Der Knopf ist rot")]
        check("behält nur, was sich ändert", packed < 45 && d.events.count == 2, "\(packed) Bilder, \(d.events.count) Änderungen")
        let then = try? Recall.tell(d, from: 180, to: 165, now: now)
        check("sieht zurück: damals war es rot", then.map { !$0.images.isEmpty && $0.images.allSatisfy { $0 == Data([1]) } && $0.text.contains("Der Knopf ist rot") } ?? false, "\(String(describing: then))")
        let late = try? Recall.tell(d, from: 15, to: 0, now: now)
        check("und jetzt nicht mehr", late.map { !$0.images.isEmpty && $0.images.allSatisfy { $0 == Data([0]) } && $0.text.contains("nichts geändert") } ?? false, "\(String(describing: late))")
        let all = try? Recall.tell(d, from: 300, to: 0, now: now)
        check("höchstens sechs Bilder, der Reihe nach", (all?.images.count ?? 0) <= 6 && all?.images.contains(Data([1])) == true && all?.text.contains("vor 190 s: Änderung oben rechts") == true, "\(String(describing: all?.text))")
        check("ohne Mitverfolgen gibt es keinen Rückblick", (try? Recall().look(from: 10, to: 0)) == nil)
        for i in 291...700 { d.add(white, at: begun.addingTimeInterval(Double(i))) { Data() } }
        check("vergisst nach fünf Minuten", d.shots.first!.at >= begun.addingTimeInterval(400) && d.events.isEmpty && d.heard.isEmpty)

        var cut = Listener.Cutter(), pieces: [Int] = []
        let quiet = [Float](repeating: 0, count: 1600), loud = (0..<1600).map { Float(sin(Double($0) / 9)) * 0.2 }
        for part in Array(repeating: quiet, count: 30) + Array(repeating: loud, count: 20) + Array(repeating: quiet, count: 10) + Array(repeating: loud, count: 130) { if let p = cut.add(part) { pieces.append(p.count) } }
        check("Ton in Stücken, Stille fällt weg", pieces.count == 2 && (36_000...46_000).contains(pieces[0]) && (192_000..<194_000).contains(pieces[1]), "\(pieces)")

        let said = "Vor zwei Minuten war dort ein rotes Fenster mit einem Knopf zu sehen"
        check("eigene Stimme überhört", Voice.isEcho("zwei Minuten war dort ein rotes", of: said) && Voice.isEcho("rote Fenster mit einem Knopf", of: said))
        check("du kommst trotzdem durch", !Voice.isEcho("Öffne bitte Pages", of: said) && !Voice.isEcho("stopp", of: said) && !Voice.isEcho("nein mach das zu", of: said))

        var lines = Harness.Lines()
        let whole = Data("{\"do\":\"open\"}\n{\"id\":3,\"text\":\"Grüße\"}\nkaputt\n{\"id\":4".utf8)
        let got = whole.flatMap { lines.take(Data([$0])) }
        check("Leitung zu OpenHarness liest Zeilen", got.count == 2 && got[0]["do"] as? String == "open" && got[1]["text"] as? String == "Grüße" && lines.take(Data("}\n".utf8)).count == 1)
        check("Freigaben bestätigt nur der Nutzer", Hands.approves("Einmal erlauben") && Hands.approves("Für diesen Chat erlauben") && !Hands.approves("Ablehnen") && !Hands.approves("Neuer Chat"))
        let names = Set(Brain.tools.compactMap { $0["name"] as? String })
        check("neue Werkzeuge da und benannt", names.isSuperset(of: ["watch_window", "look_back", "openharness"]) && ["watch_window", "look_back", "openharness"].allSatisfy { Brain.label($0, [:]) != "Klicke" })
    }

    /// Dive gegen die echte Leitung von OpenHarness (tests/dive-link.test.mjs startet das Gegenstück).
    private static func line(_ path: String) async {
        setenv("DIVE_LEITUNG", path, 1)
        let h = Harness(), halt = Halt(), orders = OSAllocatedUnfairLock(initialState: [String]())
        h.onOrder = { what, on in orders.withLock { $0.append("\(what) \(on)") } }
        h.tell(phase: .listening, watching: nil, speaks: true, ready: true)
        h.start()
        for _ in 0..<100 where !h.isConnected { try? await Task.sleep(for: .milliseconds(50)) }
        check("verbunden", h.isConnected)
        guard h.isConnected else { return }
        do { let a = try await h.ask("Wie heißt die Seite?", halt: halt); check("Antwort von OpenHarness", a == "Antwort: Wie heißt die Seite?", a) } catch { check("Antwort von OpenHarness", false, "\(error)") }
        do { _ = try await h.ask("fehler", halt: halt); check("Fehler kommt an", false) } catch { check("Fehler kommt an", error.localizedDescription == "Kein Modell gewählt.", error.localizedDescription) }
        Task { try? await Task.sleep(for: .milliseconds(300)); halt.set() }
        do { _ = try await h.ask("dauert", halt: halt); check("Stopp hält auch OpenHarness an", false) } catch { check("Stopp hält auch OpenHarness an", halt.isSet) }
        for _ in 0..<40 where orders.withLock({ $0.count }) < 2 { try? await Task.sleep(for: .milliseconds(50)) }
        check("OpenHarness steuert Dive", orders.withLock { $0 } == ["open true", "speaks false"], "\(orders.withLock { $0 })")
    }

    private static func files(_ dir: String) {
        Files.root = URL(fileURLWithPath: dir).appending(path: "wirbel-dateien-\(getpid())")
        func fails(_ f: () throws -> Void) -> Bool { do { try f(); return false } catch { return true } }
        do {
            let a = try Files.create([("Notiz.txt", "Hallo")]), b = try Files.create([("Notiz.txt", "Zwei")])
            check("überschreibt nie", a != b && (try? String(contentsOf: a, encoding: .utf8)) == "Hallo", b.path)
            let site = try Files.create([("Seite/index.html", "<p>Hi"), ("Seite/bilder/a.svg", "<svg/>")])
            check("Ordner mit mehreren Dateien", FileManager.default.fileExists(atPath: site.appending(path: "bilder/a.svg").path))
            let icon = try Files.create([("Logo.icon/icon.json", "{}"), ("Logo.icon/Assets/a.svg", "<svg/>")])
            check("Icon-Composer-Projekt", icon.lastPathComponent == "Logo.icon")
        } catch { check("Dateien", false, "\(error)") }
        for bad in ["../weg.txt", "a/../../weg.txt", "/etc/x.txt", ".zshrc", "start.command", "start.sh", "App.app/x.txt", "x.plist"] {
            check("abgelehnt: \(bad)", bad == "App.app/x.txt" ? fails { _ = try Files.create([(bad, "x")]) } : fails { _ = try Files.create([(bad, "x")]) })
        }
        check("3D-Modelle entstehen in der App, nicht als Datei", fails { _ = try Files.create([("Schwert.bbmodel", "{}")]) } && !Brain.tools.contains { $0["name"] as? String == "create_model" })
        let items = [Canvas.Item(kind: .text, points: [CGPoint(x: 260, y: 60)], text: "Hier klicken und dann auf Weiter"), Canvas.Item(kind: .arrow, points: [CGPoint(x: 260, y: 90), CGPoint(x: 420, y: 210)], text: ""),
                     Canvas.Item(kind: .circle, points: [CGPoint(x: 400, y: 200), CGPoint(x: 540, y: 270)], text: "Knopf"), Canvas.Item(kind: .box, points: [CGPoint(x: 60, y: 160), CGPoint(x: 200, y: 260)], text: "")]
        sketches(dir)
        write(Paint.canvas(CGSize(width: 620, height: 340), scale: 2) { c in
            c.setFillColor(Paint.rgb(0xF3F1EC)); c.fill(CGRect(x: 0, y: 0, width: 310, height: 340))
            c.setFillColor(Paint.rgb(0x1B2430)); c.fill(CGRect(x: 310, y: 0, width: 310, height: 340))
            let host = CALayer(); host.frame = CGRect(x: 0, y: 0, width: 620, height: 340)
            for i in items { Canvas.layers(i, height: 340, scale: 2).forEach(host.addSublayer) }
            host.layoutIfNeeded(); host.render(in: c)
        }, dir + "/zeichnung.png")
    }

    /// Alle eingebauten Bilder und ein SVG, wie Claude es schreibt, in kleinen Stücken gelesen.
    private static func sketches(_ dir: String) {
        let words = ["Herz", "Stern", "Kreis", "Punkt", "Quadrat", "Rechteck", "Dreieck", "Pfeil", "Kreuz", "Haken", "Haus", "Smiley", "Sonne", "Mond", "Wolke", "Blitz", "Blume", "Baum", "Tannenbaum", "Schneemann", "Geschenk", "Regenbogen"]
        let screen = CGSize(width: 1344, height: 840)
        var all: [Shape] = [], missing: [String] = []
        for (i, w) in words.enumerated() {
            guard let d = Motif.picture([w.lowercased()]) else { missing.append(w); continue }
            var r = SVGReader()
            all += r.take(d.svg, whole: true, into: CGRect(x: 20 + (i % 8) * 165, y: 20 + (i / 8) * 165, width: 145, height: 145), screen: screen)
        }
        check("eingebaute Bilder", missing.isEmpty, "\(missing)")
        let cat = ##"<svg viewBox="0 0 200 200"><!-- Katze --><g transform="translate(0,10)"><ellipse cx="100" cy="130" rx="52" ry="46" fill="#F2A65A"/><path d="M60 60 L52 18 L86 44z" fill="#F2A65A"/><path d="m140 60 8-42-34 26z" fill="#F2A65A"/><circle cx="100" cy="76" r="44" fill="#F6B26B"/><circle cx="84" cy="70" r="7" fill="#2B2B2B"/><circle cx="116" cy="70" r="7" fill="#2B2B2B"/><path d="M94 86h12l-6 7z" fill="#E07A8B"/><path d="M100 93q-9 11-18 4M100 93q9 11 18 4" fill="none" stroke="#2B2B2B" stroke-width="3"/><path d="M150 140a30 30 0 1 1 20-40" fill="none" stroke="#F2A65A" stroke-width="14"/><g stroke="#2B2B2B" stroke-width="2"><line x1="70" y1="86" x2="40" y2="80"/><line x1="130" y1="86" x2="160" y2="80"/></g></g><text x="100" y="196" text-anchor="middle" font-size="16">Meine Katze</text></svg>"##
        var r = SVGReader(), live: [Shape] = [], steps = 0
        for n in stride(from: 7, through: cat.count + 6, by: 7) {
            let new = r.take(String(cat.prefix(n)), whole: n >= cat.count, into: CGRect(x: 1010, y: 350, width: 320, height: 460), screen: screen)
            if !new.isEmpty { steps += 1 }
            live += new
        }
        check("Bild entsteht schon beim Schreiben", live.count == 12 && steps > 9 && live.last?.text == "Meine Katze", "\(live.count) Formen in \(steps) Schritten")
        check("Malbefehle", Slots.draw("Mal mir ein großes rotes Herz")?.isDrawing("Herz") == true && Slots.draw("Kannst du drei gelbe Sterne malen")?.isDrawing("Stern") == true && Slots.draw("Mal einen Drachen") == nil && Slots.draw("Mal die Oma") == nil
            && Slots.clauses("Öffne Safari und mal ein Herz") == ["Öffne Safari", "mal ein Herz"], "\(String(describing: Slots.draw("Mal mir ein großes rotes Herz")))")
        check("auf den Bildschirm schreiben", Slots.note("Schreib Hallo Oma auf den Bildschirm") == .note("Hallo Oma") && Slots.note("Schreib auf den Bildschirm frohe Weihnachten") == .note("frohe Weihnachten") && Slots.note("Schreib Hallo Oma") == nil)
        check("umkreisen", Slots.mark("Umkreise den Knopf Weiter") == .mark("Weiter") && Slots.mark("Zeig mir wo der Knopf Teilen ist") == .mark("Teilen") && Slots.mark("Umkreise den Knopf zu speichern") == .mark("speichern") && Slots.mark("Wo finde ich die Einstellungen") == nil && Slots.mark("Kreis den Knopf ein") == nil && Slots.mark("Umkreise das da") == nil)
        check("Klick rückt auf den Knopf", Outline.snap(CGPoint(x: 104, y: 20), [CGRect(x: 40, y: 10, width: 60, height: 20), CGRect(x: 300, y: 10, width: 60, height: 20)]) == CGPoint(x: 70, y: 20)
            && Outline.snap(CGPoint(x: 105, y: 20), [CGRect(x: 40, y: 10, width: 60, height: 20), CGRect(x: 110, y: 10, width: 60, height: 20)]) == nil && Outline.snap(CGPoint(x: 160, y: 20), [CGRect(x: 40, y: 10, width: 60, height: 20)]) == nil)
        write(Paint.canvas(screen, scale: 1) { c in
            c.setFillColor(Paint.rgb(0xDDE7EF)); c.fill(CGRect(origin: .zero, size: screen))
            let host = CALayer(); host.frame = CGRect(origin: .zero, size: screen)
            (all + live).forEach { host.addSublayer(Canvas.layer($0, height: 840, scale: 1).0) }
            host.layoutIfNeeded(); host.render(in: c)
        }, dir + "/bilder.png")
    }

    // MARK: Kopf gegen einen lokalen Testserver

    private static func make(_ base: URL?) -> (Brain, FakeBody, Halt) {
        let halt = Halt(), body = FakeBody(halt: halt), claude = Claude()
        if let base { claude.base = base; claude.key = { "test" }; claude.model = { .haiku } }
        let brain = Brain(body: body, claude: claude, halt: halt)
        brain.proves = false
        return (brain, body, halt)
    }

    private static func until(_ seconds: Double = 5, _ ok: () -> Bool) async -> Bool {
        let end = Date().addingTimeInterval(seconds)
        while Date() < end { if ok() { return true }; try? await Task.sleep(for: .milliseconds(5)) }
        return ok()
    }

    private static func brain(_ base: URL) async {
        guard base.host() == "127.0.0.1" else { check("nur lokal", false); return }
        func fresh() -> (Brain, FakeBody, Halt, () -> [String]) {
            let (b, body, halt) = make(base)
            nonisolated(unsafe) var said: [String] = []
            b.onSay = { said.append($0) }
            b.onProblem = { said.append("PROBLEM " + $0.localizedDescription) }
            b.open()
            return (b, body, halt, { said })
        }
        do {
            let (b, body, _, said) = fresh()
            b.hear("Szenario einfach")
            _ = await until { b.phase == .listening }
            check("Aktionen in Reihenfolge", body.actions == ["key cmd+t", "type wetter\n"], "\(body.actions)")
            check("Antwort gezeigt", said().last == "Erledigt", "\(said())")
            b.hear("Szenario einfach")
            _ = await until { b.phase == .listening }
            check("zweiter Auftrag im selben Gespräch", body.actions.count == 4, "\(body.actions)")
        }
        do { // Lernen: das erste Mal mit Claude, danach ohne Internet. Und vorausdenken, während der Zeiger fährt.
            let (b, body, _, said) = fresh(), m = Memory(folder: nil), w = CGRect(x: 0, y: 0, width: 1000, height: 700)
            func g(_ n: String) -> Memory.Glance { .init(name: n, role: "AXButton", box: CGRect(x: 10, y: 10, width: 20, height: 20)) }
            m.note([g("Tabelle")], window: w, app: "test.app", title: "Test", version: "1")
            m.note([g("Tabelle"), g("Blau"), g("Rot")], window: w, app: "test.app", title: "Test", version: "1", after: "Tabelle", before: ["tabelle"])
            b.memory = m
            b.decide = { s in m.way(s, in: "test.app").map { Plan(steps: [.way(s, $0.steps)]) } ?? .ask }
            nonisolated(unsafe) var replies: [Date] = [], ended: [Date] = []
            b.claude.onReply = { _ in replies.append(Date()) }
            body.delay = 0.35
            body.onAction = { a in if a == "click_on Blau" { ended.append(Date()) } }
            b.hear("Szenario voraus Tabelle blau")
            _ = await until { b.phase == .listening }
            check("denkt schon weiter, während der Zeiger fährt", body.actions == ["click_on Tabelle", "click_on Blau"] && said().last == "Tabelle ist blau" && body.looks == 1, "\(body.actions) \(said()) \(body.looks)× hingesehen")
            check("nächster Klick ohne Wartezeit", replies.count == 2 && ended.count == 1 && ended[0].timeIntervalSince(replies[0]) < 0.42, "\(replies.count) \(ended.first.map { $0.timeIntervalSince(replies[0]) } ?? -1)")
            body.delay = 0.03
            b.hear("Szenario voraus Tabelle blau")
            _ = await until { b.phase == .listening }
            check("beim zweiten Mal ganz ohne Claude", replies.count == 2 && body.actions.last == "way Tabelle+Blau", "\(replies.count) \(body.actions)")
            body.missing = "Blau"
            b.hear("Szenario voraus Tabelle blau")
            _ = await until(8) { b.phase == .listening }
            check("Weg geht nicht mehr: Claude übernimmt", replies.count > 2 && body.actions.filter { $0 == "click_on Tabelle" }.count >= 2, "\(replies.count) \(body.actions) \(said())")
            body.missing = ""
            b.hear("Szenario voraus Tabelle blau")
            _ = await until(8) { b.phase == .listening }
            b.hear("Nein, falsch")
            _ = await until(8) { b.phase == .listening }
            check("„Nein, falsch“: Der Weg ist vergessen", m.way("Szenario voraus Tabelle blau", in: "test.app") == nil)
        }
        do {
            let (b, body, _, said) = fresh()
            b.decide = { s in
                s == "Öffne Safari" ? Plan(steps: [.open("Safari")], early: true) : s == "Lauter" ? Plan(steps: [.press("volume_up", "Lauter")]) : s == "Leiser" ? Plan(steps: [.press("volume_down", "Leiser")], early: true)
                    : s == "Klick auf Weiter" ? Plan(steps: [.click("Weiter")]) : s == "Klick auf Weiter und dann auf" ? Plan(steps: [.click("Weiter")], rest: true) : s == "Gerede" ? .ignore : .ask
            }
            nonisolated(unsafe) var clear = ""
            b.onClear = { w, _ in clear = w }
            b.lull("Öffne Safari")
            _ = await until(1) { !body.actions.isEmpty }
            check("App geht schon in der Sprechpause auf", body.actions == ["open_app Safari"] && b.phase == .listening && clear == "öffne safari", "\(body.actions) \(clear)")
            b.hear("Öffne Safari")
            _ = await until { said().last == "Safari ist offen" }
            check("kleines Modell braucht kein Claude", said().last == "Safari ist offen" && body.actions.count == 1 && b.phase == .listening, "\(said())")
            b.lull("Lauter")
            try? await Task.sleep(for: .milliseconds(80))
            check("Tasten warten auf das Satzende", body.actions.count == 1)
            b.hear("Lauter")
            _ = await until(1) { body.actions.count == 2 }
            check("dann sofort", body.actions.last == "key volume_up", "\(body.actions)")
            b.hear("Gerede")
            try? await Task.sleep(for: .milliseconds(80))
            check("Gerede wird überhört", body.actions.count == 2 && b.phase == .listening)
            b.partial("Leiser")
            _ = await until(1) { body.actions.count == 3 }
            check("Harmloses wirkt schon mitten im Sprechen", body.actions.last == "key volume_down" && b.phase == .listening, "\(body.actions)")
            b.hear("Leiser")
            _ = await until(1) { said().last == "Leiser" && b.phase == .listening }
            try? await Task.sleep(for: .milliseconds(60))
            check("und danach nicht noch einmal", body.actions.count == 3, "\(body.actions)")
            b.partial("Klick auf Weiter")
            try? await Task.sleep(for: .milliseconds(80))
            check("Klicken wartet, ob der Satz weitergeht", body.actions.count == 3)
            b.partial("Klick auf Weiter und dann auf")
            _ = await until(1) { body.actions.count == 4 }
            check("nach „und dann“ steht der erste Teil fest", body.actions.last == "click_on Weiter", "\(body.actions)")
            b.dropped()
        }
        do {
            let (b, body, _, said) = fresh()
            b.hear("Szenario frage")
            _ = await until { b.phase == .listening }
            check("„Soll ich …?“ wird nicht durchgelassen, Claude macht es selbst", body.actions == ["key cmd+n"] && said().last == "Dokument ist da" && !said().contains { $0.contains("Soll ich") }, "\(body.actions) \(said())")
        }
        do {
            let (b, body, _, said) = fresh()
            nonisolated(unsafe) var rounds = 0
            b.claude.onReply = { _ in rounds += 1 }
            b.hear("Szenario schluss")
            _ = await until { b.phase == .listening }
            check("Schlusssatz am letzten Schritt spart eine Runde", body.actions == ["click_on Weiter"] && said().last == "Weiter geklickt" && rounds == 1, "\(body.actions) \(said()) \(rounds)")
            body.idle = true
            b.hear("Szenario schluss")
            _ = await until { b.phase == .listening }
            check("hat der Klick nichts bewirkt, sieht Claude noch einmal hin", said().last == "Jetzt aber" && rounds == 3, "\(said()) \(rounds)")
            body.isAsking = true
            b.hear("Szenario dialog")
            _ = await until { b.phase == .listening }
            check("ist noch ein Fenster offen, ist nicht fertig", said().last == "Jetzt aber" && rounds == 5, "\(said()) \(rounds)")
            body.isAsking = false
            b.hear("Szenario punkte")
            _ = await until { b.phase == .listening }
            check("nach „Sichern …“ ist nie Schluss", said().last == "Jetzt aber" && rounds == 7, "\(said()) \(rounds)")
        }
        do {
            let (b, body, halt, said) = fresh()
            b.decide = { $0 == "Halte W" ? Plan(steps: [.hold(Hold(keys: ["w"]))]) : .ask }
            b.hear("Halte W")
            _ = await until(1) { b.phase == .listening }
            check("Halten geht ohne Claude", body.actions.count == 1 && said().last?.contains("lass los") == true, "\(body.actions) \(said())")
            b.hear("Stopp")
            check("„Stopp“ lässt los", body.letGoes > 0 && b.phase == .listening)
            body.delay = 1
            b.hear("Halte W")
            _ = await until(1) { b.phase == .acting }
            b.pause()
            _ = await until(1) { b.phase == .listening }
            check("Berühren beendet das Halten ganz", b.phase == .listening && !halt.isSet && said().last == "Losgelassen", "\(b.phase) \(said())")
        }
        do {
            let (b, body, _, said) = fresh()
            body.stillLoading = 1
            b.hear("Szenario laden")
            _ = await until { b.phase == .listening }
            check("lädt noch: wartet und macht weiter", body.actions == ["open_url https://example.com", "click_on Start"] && said().last == "Läuft", "\(body.actions) \(said())")
        }
        do {
            let (b, body, _, said) = fresh()
            b.hear("Szenario stur")
            _ = await until(8) { b.phase == .listening }
            check("„geht nicht“ erst nach mehreren Versuchen, dann mit Nachdenken", said().last == "Geht wirklich" && body.actions == ["key esc"], "\(body.actions) \(said())")
        }
        do {
            let (b, _, _, said) = fresh()
            b.hear("Szenario kauf")
            _ = await until { b.phase == .listening }
            check("beim Kaufen darf er fragen", said().last == "Soll ich das für 5 Euro kaufen?", "\(said())")
        }
        do {
            let (b, body, _, said) = fresh()
            body.delay = 0.005
            let t = Date()
            nonisolated(unsafe) var firstAt = 0.0
            body.onAction = { _ in if firstAt == 0 { firstAt = Date().timeIntervalSince(t) } }
            b.hear("Szenario brief")
            _ = await until { b.phase == .listening }
            let whole = body.actions.map { String($0.dropFirst(6)) }.joined()
            check("tippt schon, während Claude noch schreibt", whole == "Liebe Oma,\n„frohe“ Weihnachten 🎄 wünscht dir \\Nils/!" && body.actions.count > 3 && firstAt < 0.25 && said().last == "Brief steht", "\(firstAt) \(body.actions)")        }
        do {
            let (b, body, _, said) = fresh()
            let t = Date()
            b.lull("Szenario fertig")
            try? await Task.sleep(for: .milliseconds(250))
            check("Claude denkt schon, tut aber noch nichts", body.actions.isEmpty && b.phase == .listening)
            b.hear("Szenario fertig.")
            _ = await until { b.phase == .listening }
            check("Vorsprung genutzt, eine Runde reicht", body.actions == ["key cmd+t"] && said().last == "Tab ist da" && Date().timeIntervalSince(t) < 0.45, "\(body.actions) \(said()) \(Date().timeIntervalSince(t))")
        }
        do {
            let (b, body, _, said) = fresh()
            b.lull("Szenario offen")
            _ = await until(1) { !body.actions.isEmpty }
            check("nur Harmloses vor dem Satzende", body.actions == ["open_app Safari"], "\(body.actions)")
            b.hear("Szenario offen und dann Szenario fertig")
            _ = await until { b.phase == .listening }
            check("längerer Satz ersetzt den Anfang", body.actions == ["open_app Safari", "key cmd+t"] && said().last == "Tab ist da", "\(body.actions) \(said())")
        }
        do {
            let (b, body, _, said) = fresh()
            body.freshApps = ["Pages"]
            b.hear("Szenario app")
            _ = await until { b.phase == .listening }
            check("neue App: noch einmal hinsehen und weiterklicken", body.actions.count == 2 && body.actions[1].hasPrefix("left_click") && said().last == "Pages ist bereit", "\(body.actions) \(said())")
        }
        do {
            let (b, body, _, said) = fresh()
            let t = Date()
            nonisolated(unsafe) var firstAt = 0.0
            b.hear("Szenario strom")
            _ = await until { body.actions.count == 1 }
            firstAt = Date().timeIntervalSince(t)
            _ = await until { b.phase == .listening }
            check("erste Aktion läuft, während die Antwort noch kommt", firstAt < 0.4 && body.actions.count == 2 && said().last == "Beide", "\(firstAt) \(body.actions) \(said())")
        }
        do {
            let (b, body, _, said) = fresh()
            b.hear("Szenario riss")
            _ = await until(8) { b.phase == .listening }
            check("Verbindung reißt: nichts passiert doppelt", body.actions == ["key 1"] && said().last == "Weiter nach dem Riss", "\(body.actions) \(said())")
        }
        do {
            let (b, body, _, said) = fresh()
            b.hear("Szenario viel")
            _ = await until { b.phase == .listening }
            check("lange Aufgabe geht mit Zusammenfassung weiter", body.actions == ["key 7"] && said().last == "Lange Aufgabe geschafft", "\(body.actions) \(said())")
        }
        do {
            let (b, body, _, said) = fresh()
            b.hear("Szenario langsam")
            try? await Task.sleep(for: .milliseconds(300))
            b.hear("Szenario neu")
            _ = await until { b.phase == .listening }
            check("neues Wort bricht altes Nachdenken ab", said().last == "Neu verstanden" && body.actions.isEmpty, "\(said()) \(body.actions)")
        }
        do {
            let (b, body, _, _) = fresh()
            body.delay = 0.15
            b.hear("Szenario lang")
            _ = await until { body.actions.count == 2 }
            b.hear("Nein Szenario neu")
            _ = await until { b.phase == .listening }
            check("„Nein, …“ überspringt offene Aktionen", (2...3).contains(body.actions.count), "\(body.actions)")
        }
        do {
            let (b, body, halt, said) = fresh()
            body.delay = 0.15
            b.hear("Szenario lang")
            _ = await until { body.actions.count == 2 }
            halt.set(); b.pause()
            let n = body.actions.count
            try? await Task.sleep(for: .milliseconds(500))
            check("Touchpad: nichts läuft weiter", body.actions.count == n && b.phase == .paused, "\(body.actions.count) statt \(n), \(b.phase)")
            b.hear("Szenario neu")
            try? await Task.sleep(for: .milliseconds(200))
            check("Gesprochenes in der Pause wird nur gemerkt", b.phase == .paused && body.actions.count == n)
            b.resume()
            _ = await until { b.phase == .listening }
            check("nach dem Klick geht es weiter", said().last == "Neu verstanden", "\(said())")
        }
        do {
            let (b, body, halt, _) = fresh()
            b.hear("Szenario langsam")
            try? await Task.sleep(for: .milliseconds(200))
            halt.set(); b.pause()
            try? await Task.sleep(for: .milliseconds(100))
            check("Stopp beim Nachdenken", b.phase == .paused)
            b.close()
            try? await Task.sleep(for: .milliseconds(200))
            check("3× Esc beendet alles", b.phase == .closed && body.actions.isEmpty)
            b.open()
            b.hear("Szenario einfach")
            _ = await until { b.phase == .listening }
            check("danach wieder voll da", body.actions.count == 2, "\(body.actions)")
        }
        // Echtzeit: mitdenken beim Sprechen, zuhören beim Arbeiten
        do {
            let (b, body, _, said) = fresh()
            nonisolated(unsafe) var asked = 0
            b.claude.onReply = { _ in asked += 1 }
            b.gap("Szenario offen")
            try? await Task.sleep(for: .milliseconds(200))
            check("ab dem zweiten Wort denkt Claude mit, tut aber noch nichts", body.actions.isEmpty && b.phase == .listening && asked == 1, "\(body.actions) \(asked)")
            b.gap("Szenario offen Szenario fertig")
            try? await Task.sleep(for: .milliseconds(250))
            check("neues Wort, neuer Gedanke", body.actions.isEmpty && asked == 2, "\(body.actions) \(asked)")
            let t = Date()
            b.hear("Szenario offen Szenario fertig.")
            _ = await until { b.phase == .listening }
            check("beim letzten Wort ist die Antwort schon da", body.actions == ["key cmd+t"] && said().last == "Tab ist da" && asked == 2 && Date().timeIntervalSince(t) < 0.12, "\(body.actions) \(said()) \(asked) \(Date().timeIntervalSince(t))")
        }
        do {
            let (b, body, _, said) = fresh()
            b.decide = { _ in .ask }
            b.partial("Mach Szenario einfach und klick")
            _ = await until(1) { body.actions.count == 2 }
            check("der erste Teil läuft, während der Satz weitergeht", body.actions == ["key cmd+t", "type wetter\n"], "\(body.actions)")
            _ = await until { b.phase == .listening }
            nonisolated(unsafe) var asked = 0
            b.claude.onReply = { _ in asked += 1 }
            b.gap("Mach Szenario einfach und klick Szenario fertig")
            try? await Task.sleep(for: .milliseconds(150))
            check("über den Rest denkt Claude auch schon nach", body.actions.count == 2 && asked == 1 && b.phase == .listening, "\(body.actions) \(asked)")
            b.hear("Mach Szenario einfach und klick Szenario fertig")
            _ = await until { b.phase == .listening && said().last == "Tab ist da" }
            check("der Rest kommt danach, nichts doppelt", body.actions == ["key cmd+t", "type wetter\n", "key cmd+t"] && said().last == "Tab ist da", "\(body.actions) \(said())")
        }
        do {
            let (b, body, _, _) = fresh()
            b.decide = { _ in .ask }
            b.partial("Schreib Szenario brief und sag")
            b.partial("Kauf Szenario einfach und klick")
            try? await Task.sleep(for: .milliseconds(200))
            check("Texte und Käufe warten auf den ganzen Satz", body.actions.isEmpty && b.phase == .listening, "\(body.actions)")
        }
        do {
            let (b, body, _, said) = fresh()
            body.delay = 0.12
            b.hear("Szenario lang")
            _ = await until { body.actions.count == 1 }
            b.decide = { _ in .ask }
            b.partial("Klick Szenario")
            _ = await until { body.actions.count == 3 }
            check("beim Zuhören läuft die Arbeit weiter", body.actions == ["key 1", "key 2", "key 3"] && b.phase == .acting, "\(body.actions) \(b.phase)")
            b.gap("Nein klick Szenario fertig")
            try? await Task.sleep(for: .milliseconds(350))
            check("bei einem Auftrag hält die Arbeit kurz inne", (3...4).contains(body.actions.count) && b.phase == .acting, "\(body.actions)")
            let t = Date()
            b.hear("Nein klick Szenario fertig")
            _ = await until { b.phase == .listening }
            check("und die Antwort war schon da", Date().timeIntervalSince(t) < 0.3, "\(Date().timeIntervalSince(t))")
            check("„Nein, …“ beim Arbeiten gilt sofort", body.actions.count <= 5 && body.actions.last == "key cmd+t" && said().last == "Tab ist da", "\(body.actions) \(said())")
        }
        // Loslegen, bevor der Satz zu Ende ist
        do {
            let (b, body, _, said) = fresh()
            b.decide = { _ in .ask }
            b.partial("Baue Szenario würfel")
            _ = await until(2) { body.actions.count == 3 }
            check("baut schon, während du noch sprichst", body.actions == ["add_cubes kopf neu", "add_cubes arm {links} weiter", "add_cubes bein weiter"] && b.phase != .listening && said().last != "Die Figur steht", "\(body.actions) \(b.phase) \(said())")
            b.hear("Baue Szenario würfel")
            _ = await until(1) { b.phase == .listening }
            check("am Satzende ist es schon fertig, nichts doppelt", body.actions.count == 3 && said().last == "Die Figur steht", "\(body.actions) \(said())")
        }
        do {
            let (b, body, _, said) = fresh()
            b.decide = { _ in .ask }
            b.partial("Baue Szenario würfel")
            _ = await until(2) { !body.actions.isEmpty }
            b.partial("Baue Szenario würfel mit Hut")
            b.gap("Baue Szenario würfel mit Hut")
            b.lull("Baue Szenario würfel mit Hut")
            b.hear("Baue Szenario würfel mit Hut und klick Szenario fertig")
            _ = await until { b.phase == .listening && said().last == "Tab ist da" }
            check("der Rest des Satzes kommt dazu, statt von vorn zu beginnen", body.actions == ["add_cubes kopf neu", "add_cubes arm {links} weiter", "add_cubes bein weiter", "key cmd+t"] && said().last == "Tab ist da", "\(body.actions) \(said())")
        }
        do {
            let (b, body, _, said) = fresh()
            b.decide = { _ in .ask }
            b.partial("Mach bitte Szenario fertig")
            try? await Task.sleep(for: .milliseconds(450))
            check("Tasten und Tippen warten weiter auf das Satzende", body.actions.isEmpty && b.phase == .listening, "\(body.actions)")
            b.hear("Mach bitte Szenario fertig")
            _ = await until(1) { b.phase == .listening && !body.actions.isEmpty }
            check("dann sofort, die Antwort war schon da", body.actions == ["key cmd+t"] && said().last == "Tab ist da", "\(body.actions) \(said())")
            b.partial("Mach bitte Szenario schluss")
            try? await Task.sleep(for: .milliseconds(350))
            let early = body.actions.count
            b.gap("Mach bitte Szenario schluss") // jetzt ist es still
            _ = await until(1) { body.actions.count == 2 }
            check("Klicken wartet nur, bis du kurz innehältst", early == 1 && body.actions.last == "click_on Weiter", "\(early) \(body.actions)")
            b.dropped()
            check("war es doch kein Satz, ist wieder Ruhe", b.phase == .listening)
        }
        do {
            let (b, body, _, _) = fresh()
            b.decide = { _ in .ask }
            b.partial("Baue Szenario langsam")
            try? await Task.sleep(for: .milliseconds(400))
            b.partial("Baue Szenario langsam Szenario würfel")
            _ = await until(1.5) { body.actions.count == 3 }
            check("mehrere Anfragen gleichzeitig, die schnellere gewinnt", body.actions.count == 3, "\(body.actions)")
            b.hear("Baue Szenario langsam Szenario würfel")
            _ = await until(1) { b.phase == .listening }
            check("die langsamere stört nicht mehr", b.phase == .listening && body.actions.count == 3)
        }
        do {
            let (b, body, _, said) = fresh()
            nonisolated(unsafe) var asked = 0
            b.claude.onReply = { _ in asked += 1 }
            b.decide = { _ in .ask }
            b.appNames = { ["Blockbench", "Safari"] }
            b.partial("Erstelle in Blockbench")
            _ = await until(1) { !body.actions.isEmpty }
            try? await Task.sleep(for: .milliseconds(120))
            check("die genannte App geht mitten im Satz auf", body.actions == ["open_app Blockbench"] && asked == 0, "\(body.actions) \(asked)")
            b.partial("Erstelle in Blockbench Szenario würfel")
            _ = await until(2) { body.actions.count == 4 }
            b.hear("Erstelle in Blockbench Szenario würfel")
            _ = await until(1) { b.phase == .listening }
            check("und danach nur noch die Arbeit", body.actions.count == 4 && said().last == "Die Figur steht", "\(body.actions)")
        }
        do {
            let (b, body, halt, said) = fresh()
            b.decide = { _ in .ask }
            b.partial("Baue Szenario würfel")
            _ = await until(2) { !body.actions.isEmpty }
            b.hear("Baue Szenario würfel nein lieber Szenario fertig")
            _ = await until { b.phase == .listening }
            check("„nein, lieber …“ im selben Satz: neu gedacht", body.actions.last == "key cmd+t" && said().last == "Tab ist da", "\(body.actions) \(said())")
            let n = body.actions.count
            b.partial("Baue Szenario würfel")
            _ = await until(2) { body.actions.count > n }
            halt.set(); b.pause()
            let m = body.actions.count
            try? await Task.sleep(for: .milliseconds(300))
            check("Berühren stoppt auch, was beim Sprechen anfing", b.phase == .paused && body.actions.count == m, "\(b.phase) \(body.actions)")
        }
        do { // Schweres macht Sonnet
            let (b, body, _, said) = fresh()
            b.hear("Szenario stärke")
            _ = await until { b.phase == .listening }
            let light = said().last
            b.hear("Programmier Szenario stärke")
            _ = await until { b.phase == .listening }
            check("Einfaches mit Haiku, Schweres mit Sonnet 5.6", light == "claude-haiku-5-5" && said().last == "claude-sonnet-5-6", "\(said())")
            b.hear("Szenario schwer")
            _ = await until { b.phase == .listening }
            check("merkt Haiku selbst, dass es zu schwer ist, übernimmt Sonnet", body.actions == ["key 1"] && said().last == "Sonnet war es", "\(body.actions) \(said())")
            b.claude.model = { .opus }
            b.hear("Programmier Szenario stärke")
            _ = await until { b.phase == .listening }
            check("selbst ausgesuchtes Modell bleibt", said().last == "claude-opus-5-6", "\(said())")
        }
        do { // Eigene Arbeit nachprüfen
            let (b, body, _, said) = fresh()
            nonisolated(unsafe) var trace: [String] = []
            b.onTrace = { trace.append($0) }
            b.proves = true
            b.hear("Szenario prüfung")
            _ = await until { b.phase == .listening }
            check("erst fertig, dann nebenher nachprüfen", body.actions == ["click_on A", "click_on B"] && said().last == "Erledigt", "\(body.actions) \(said())")
            _ = await until(2) { trace.contains("Nachgeprüft: passt") }
            check("was fehlte, macht Dive von selbst fertig", body.actions == ["click_on A", "click_on B", "click_on C"] && said().last == "Jetzt stimmt es" && trace.contains("Nachgeprüft: C ist noch nicht angeklickt."), "\(body.actions) \(trace)")
            b.hear("Szenario spät")
            _ = await until { b.phase == .listening }
            b.hear("Szenario einfach")
            _ = await until { b.phase == .listening && body.actions.last == "type wetter\n" }
            try? await Task.sleep(for: .milliseconds(500))
            let checks = trace.filter { $0.hasPrefix("Nachgeprüft") }.count
            b.hear("Schick Mama eine Nachricht Szenario prüfung")
            _ = await until { b.phase == .listening && body.actions.last == "click_on B" }
            try? await Task.sleep(for: .milliseconds(200))
            check("Nachrichten und Ähnliches nie auf Verdacht ein zweites Mal", trace.filter { $0.hasPrefix("Nachgeprüft") }.count == checks && body.actions.suffix(2) == ["click_on A", "click_on B"], "\(trace.suffix(5))")
            check("sagst du schon das Nächste, stört das Nachprüfen nicht", body.actions.dropLast(2).suffix(4) == ["click_on A", "click_on B", "key cmd+t", "type wetter\n"], "\(body.actions)")
        }
        do { // Eine Liste mit Pausen dazwischen: Jeder Punkt kommt dran, keiner verdrängt den vorigen.
            let (b, body, _, said) = fresh()
            b.decide = { _ in .ask }
            body.delay = 0.05
            nonisolated(unsafe) var stops: [Date] = []
            body.onAction = { _ in stops.append(Date()) }
            b.hear("Szenario lang")
            _ = await until { body.actions.count == 2 }
            b.partial("Klick"); b.partial("Klick Szenario"); b.gap("Klick Szenario fertig"); b.lull("Klick Szenario fertig")
            try? await Task.sleep(for: .milliseconds(60))
            b.hear("Klick Szenario fertig")
            _ = await until { b.phase == .listening && said().last == "Tab ist da" }
            check("nächster Punkt der Liste kommt hinten dran", body.actions == ["key 1", "key 2", "key 3", "key 4", "key 5", "key 6", "key cmd+t"], "\(body.actions) \(said())")
            let gaps = zip(stops.dropFirst(), stops).map { $0.timeIntervalSince($1) }.prefix(5)
            check("die Arbeit stockt beim Zuhören nicht", (gaps.max() ?? 9) < 0.2, "\(gaps)")
        }
        do { // Dieselbe Liste ohne Pause: Punkt für Punkt, während der Satz noch läuft.
            let (b, body, _, said) = fresh()
            b.decide = { _ in .ask }
            b.partial("Nun erstelle Szenario einfach und leg")
            _ = await until(1) { body.actions.count == 2 }
            check("„Erstelle …“ läuft, sobald der nächste Punkt kommt", body.actions == ["key cmd+t", "type wetter\n"], "\(body.actions)")
            body.delay = 0.05
            b.partial("Nun erstelle Szenario einfach und leg Szenario lang an dann mach")
            _ = await until(2) { body.actions.count >= 4 }
            check("der zweite Punkt auch, noch mitten im Satz", body.actions.count >= 4 && body.actions[2] == "key 1", "\(body.actions)")
            b.partial("Nun erstelle Szenario einfach und leg Szenario lang an dann mach Szenario fertig")
            b.hear("Nun erstelle Szenario einfach und leg Szenario lang an dann mach Szenario fertig")
            _ = await until { b.phase == .listening && said().last == "Tab ist da" }
            check("alle drei Punkte genau einmal", body.actions == ["key cmd+t", "type wetter\n", "key 1", "key 2", "key 3", "key 4", "key 5", "key 6", "key cmd+t"], "\(body.actions)")
        }
        do { // Blockbench: Würfel für Würfel, noch während Claude schreibt
            let (b, body, _, said) = fresh()
            nonisolated(unsafe) var first: Date?, reply: Date?
            body.onAction = { _ in if first == nil { first = Date() } }
            b.claude.onReply = { _ in reply = Date() }
            b.hear("Szenario würfel")
            _ = await until { b.phase == .listening }
            check("jeder Würfel gleich, nichts doppelt", body.actions == ["add_cubes kopf neu", "add_cubes arm {links} weiter", "add_cubes bein weiter"] && said().last == "Die Figur steht", "\(body.actions) \(said())")
            check("der erste steht, bevor Claude fertig ist", first != nil && reply != nil && reply!.timeIntervalSince(first!) > 0.1, "\(reply.map { $0.timeIntervalSince(first ?? $0) } ?? -1)")
        }
        do {
            let (b, body, _, _) = fresh()
            nonisolated(unsafe) var told: [String] = [], trace: [String] = [], asked = 0
            b.onTell = { told.append($0) }; b.onTrace = { trace.append($0) }; b.claude.onReply = { _ in asked += 1 }
            b.hear("Szenario schleife")
            _ = await until(8) { b.phase == .listening }
            check("derselbe Fehler immer wieder: Dive hört auf und sagt es", b.phase == .listening && body.actions.isEmpty && asked == 4 && told.count == 1 && told[0].hasPrefix("Das klappt gerade nicht."), "\(asked) \(told)")
            check("Fehler stehen unter „Letzte Befehle“", trace.filter { $0.hasPrefix("Ging nicht: add_cubes") }.count == 4, "\(trace)")
            b.hear("Szenario doppelt")
            _ = await until(8) { b.phase == .listening }
            check("dasselbe Modell nicht zweimal bauen", body.actions == ["add_cubes a"], "\(body.actions)")
            check("gelesen wird nur, was wichtig ist", told.count == 1, "\(told)")
        }
        for (scene, want, last) in [("Szenario gerede", 6, "Erledigt"), ("Szenario wissen", 6, "Erledigt"), ("Szenario danach", 7, "Auch das")] {
            let (b, body, _, said) = fresh()
            body.delay = 0.06
            b.hear("Szenario lang")
            _ = await until { body.actions.count == 1 }
            b.decide = { _ in .ask }
            b.gap(scene); b.hear(scene)
            _ = await until { b.phase == .listening }
            check("beim Arbeiten gesagt: \(scene)", body.actions.count == want && Set(body.actions).count == want && said().last == last && (want == 7 || scene.hasSuffix("gerede") || said().contains("Es ist drei Uhr")), "\(body.actions) \(said())")
        }
        do {
            let (b, body, _, _) = fresh()
            body.delay = 0.1
            b.hear("Szenario lang")
            _ = await until { body.actions.count == 1 }
            b.partial("Stopp")
            let n = body.actions.count
            check("„Stopp“ wirkt schon beim ersten Wort", b.phase == .paused)
            try? await Task.sleep(for: .milliseconds(300))
            check("und es kommt nichts mehr nach", body.actions.count <= n, "\(body.actions)")
        }
        do {
            let (b, body, _, _) = fresh()
            b.decide = { $0 == "Lauter" ? Plan(steps: [.press("volume_up", "Lauter")], early: true) : .ask }
            body.delay = 0.08
            b.hear("Szenario lang")
            _ = await until { body.actions.count == 1 }
            b.partial("Lauter"); try? await Task.sleep(for: .milliseconds(20)); b.hear("Lauter")
            _ = await until { b.phase == .listening }
            check("Lauter geht nebenher, die Arbeit auch", body.actions.filter { $0 == "key volume_up" }.count == 1 && body.actions.count == 7, "\(body.actions)")
        }
        for (scene, want) in [("Szenario weg", "Wieder da"), ("Szenario voll", "Doch noch"), ("Szenario nein", "Dabei kann ich nicht helfen"), ("Szenario schlüssel", "PROBLEM Der API-Schlüssel wird nicht angenommen")] {
            let (b, _, _, said) = fresh()
            b.hear(scene)
            _ = await until { b.phase == .listening }
            check(scene, said().last == want, "\(said())")
        }
    }

    /// Echter Claude, nachgespielter Mac: Er kann nichts anfassen, aber Fenster laden langsam,
    /// Willkommensfenster stehen im Weg und Knöpfe tauchen erst nach und nach auf.
    /// Was bremst Claude: das Bild, seine Qualität oder einzelne Ausreißer? Nur mit nachgemalten Bildern, reihum gemischt.
    static func tempo() async -> [String] {
        let claude = Claude(), halt = Halt()
        claude.model = { .haiku }
        let body = SimBody(SimBody.scenes[0], halt: halt), brain = Brain(body: body, claude: claude, halt: halt)
        _ = brain
        try? await claude.warmUp(); await claude.preload()
        body.now = "wahl"
        guard let seen = try? await body.look(), let ns = NSBitmapImageRep(data: seen.jpeg), let big = ns.cgImage else { return ["kein Bild"] }
        let small = Paint.canvas(CGSize(width: 1008, height: 630), scale: 1) { $0.interpolationQuality = .high; $0.draw(big, in: CGRect(x: 0, y: 0, width: 1008, height: 630)) }
        let kinds: [(String, Data?)] = [("1344 Qualität 0,62", try? Eyes.jpeg(big, 0.62)), ("1344 Qualität 0,40", try? Eyes.jpeg(big, 0.4)), ("1008 Qualität 0,50", try? Eyes.jpeg(small, 0.5)), ("ohne Bild", nil)]
        var first: [String: [Double]] = [:], total: [String: [Double]] = [:], cents = 0.0
        nonisolated(unsafe) var last = Reply()
        claude.onReply = { last = $0 }
        for _ in 0..<8 {
            for (name, data) in kinds.shuffled() {
                var c: [[String: Any]] = [["type": "text", "text": "Nummer \(Int.random(in: 100_000...999_999)). Auftrag: Nimm die Vorlage Leer und erstelle das Dokument.\n<bildschirm>\n\(seen.outline)\n</bildschirm>"]]
                if let data { c.append(["type": "image", "source": ["type": "base64", "media_type": "image/jpeg", "data": data.base64EncodedString()]]) }
                guard (try? await claude.talk().send(c)) != nil else { continue }
                first[name, default: []].append(last.firstToken); total[name, default: []].append(last.total); cents += last.cents
            }
        }
        func ms(_ a: [Double], _ p: Double) -> Int { let s = a.sorted(); return s.isEmpty ? 0 : Int(s[min(Int(Double(s.count) * p), s.count - 1)] * 1000) }
        return kinds.map { k in "\(k.0) (\((k.1?.count ?? 0) / 1024) KB): erstes Zeichen Mitte \(ms(first[k.0] ?? [], 0.5)) ms, langsam \(ms(first[k.0] ?? [], 0.86)) ms, ganz Mitte \(ms(total[k.0] ?? [], 0.5)) ms, alle \((first[k.0] ?? []).map { Int($0 * 1000) })" }
            + ["Kosten \(String(format: "%.2f", cents)) Cent, zuletzt gelesen \(last.cached) aus dem Zwischenspeicher, neu \(last.input + last.written)"]
    }

    static func liveAPI() async -> [String] {
        var out: [String] = []
        let claude = Claude()
        claude.model = { .haiku }
        nonisolated(unsafe) var rounds: [String] = [], cents = 0.0
        claude.onReply = { rounds.append("\(Int($0.firstToken * 1000))/\(Int($0.total * 1000))"); cents += $0.cents }
        for (n, scene) in SimBody.scenes.enumerated() {
            let halt = Halt(), body = SimBody(scene, halt: halt), b = Brain(body: body, claude: claude, halt: halt)
            if n == 0 { try? await claude.warmUp(); await claude.preload() }
            rounds = []; cents = 0
            nonisolated(unsafe) var said = "", problem = "", trace: [String] = []
            b.onSay = { said = $0 }; b.onProblem = { problem = $0.localizedDescription }; b.onTrace = { trace.append($0) }
            b.open()
            let t = Date()
            b.hear(scene.order)
            _ = await until(30) { b.phase == .listening }
            out.append("\(body.reached ? "GESCHAFFT" : "NICHT GESCHAFFT (\(body.now))") „\(scene.order)“: erste Aktion \(body.first.map { "\(Int($0.timeIntervalSince(t) * 1000)) ms" } ?? "-"), fertig \(Int(Date().timeIntervalSince(t) * 1000)) ms, Runden \(rounds), \(String(format: "%.3f", cents)) Cent | \(body.log) | \(said) \(problem)")
            b.close()
            if !body.shapes.isEmpty { // zum Ansehen, wie gut das Bild geworden ist
                let size = CGSize(width: 1344, height: 840)
                write(Paint.canvas(size, scale: 1) { c in
                    c.setFillColor(Paint.rgb(0xDDE7EF)); c.fill(CGRect(origin: .zero, size: size))
                    let host = CALayer(); host.frame = CGRect(origin: .zero, size: size)
                    body.shapes.forEach { host.addSublayer(Canvas.layer($0, height: 840, scale: 1).0) }
                    host.layoutIfNeeded(); host.render(in: c)
                }, NSTemporaryDirectory() + "wirbel-bild.png")
            }
            if !problem.isEmpty { break }
        }
        return out
    }
}

/// Ein nachgespielter Mac aus wenigen Bildschirmen.
final class SimBody: Body, @unchecked Sendable {
    struct Screen { var app = "", window = "", items: [String] = [], loads = 0, next: [String: String] = [:] }
    struct Scene { let order: String, start: [String: String], screens: [String: Screen], goal: String, text: String }
    static let scenes = [
        Scene(order: "Öffne Pages und schreib einen kurzen Brief an Oma", start: ["open_app": "neu"], screens: [
            "neu": Screen(app: "Pages", window: "Neu in Pages", items: ["Text \"Neu in Pages\"", "Knopf \"Weiter\""], loads: 1, next: ["Weiter": "öffnen"]),
            "öffnen": Screen(app: "Pages", window: "Öffnen", items: ["Knopf \"Abbrechen\"", "Knopf \"Neues Dokument\""], next: ["Neues Dokument": "wahl", "cmd+n": "wahl"]),
            "wahl": Screen(app: "Pages", window: "Vorlage wählen", items: ["Auswahl \"Leer\"", "Auswahl \"Notiz\"", "Knopf \"Abbrechen\"", "Knopf \"Erstellen\""], next: ["Erstellen": "blatt", "return": "blatt"]),
            "blatt": Screen(app: "Pages", window: "Ohne Titel", items: ["Textfeld \"Dokument\" (aktiv)"]),
        ], goal: "blatt", text: "oma"),
        Scene(order: "Spiel auf YouTube das erste Video über Pinguine ab", start: ["open_url": "liste"], screens: [
            "liste": Screen(app: "Safari", window: "Pinguine - YouTube", items: ["Suchfeld \"Suchen\"", "Link \"Pinguine im Eis, Doku\"", "Link \"Lustige Pinguine\""], loads: 2, next: ["Pinguine im Eis, Doku": "film"]),
            "film": Screen(app: "Safari", window: "Pinguine im Eis, Doku - YouTube", items: ["Knopf \"Pause\"", "Text \"0:03 / 12:40\""], loads: 1),
        ], goal: "film", text: ""),
        Scene(order: "Mach den Dunkelmodus an", start: ["open_app": "system", "open_url": "bild"], screens: [
            "system": Screen(app: "Systemeinstellungen", window: "Allgemein", items: ["Suchfeld \"Suchen\"", "Zeile \"Allgemein\"", "Zeile \"Erscheinungsbild\"", "Zeile \"Ton\""], loads: 1, next: ["Erscheinungsbild": "bild"]),
            "bild": Screen(app: "Systemeinstellungen", window: "Erscheinungsbild", items: ["Auswahl \"Automatisch\"", "Auswahl \"Hell\" (an)", "Auswahl \"Dunkel\" (aus)"], next: ["Dunkel": "dunkel"]),
            "dunkel": Screen(app: "Systemeinstellungen", window: "Erscheinungsbild", items: ["Auswahl \"Automatisch\"", "Auswahl \"Hell\" (aus)", "Auswahl \"Dunkel\" (an)"]),
        ], goal: "dunkel", text: ""),
        Scene(order: "Exportier das Dokument als PDF", start: ["": "blatt"], screens: [
            "blatt": Screen(app: "Pages", window: "Brief", items: ["Textfeld \"Dokument\" (aktiv)"], next: ["PDF": "export", "PDF …": "export"]),
            "export": Screen(app: "Pages", window: "Dokument exportieren", items: ["Auswahl \"PDF\" (an)", "Auswahl \"Word\"", "Knopf \"Abbrechen\"", "Knopf \"Sichern …\""], next: ["Sichern": "sichern"]),
            "sichern": Screen(app: "Pages", window: "Sichern unter", items: ["Feld \"Sichern unter\" =\"Brief\"", "Knopf \"Abbrechen\"", "Knopf \"Exportieren\""], next: ["Exportieren": "fertig", "return": "fertig"]),
            "fertig": Screen(app: "Pages", window: "Brief", items: ["Textfeld \"Dokument\" (aktiv)"]),
        ], goal: "fertig", text: ""),
        Scene(order: "Lauf zu dem Baum da rechts", start: ["": "wiese"], screens: ["wiese": Screen(app: "Minecraft", window: "Minecraft 26.1"), "baum": Screen(app: "Minecraft", window: "Minecraft 26.1")], goal: "baum", text: ""),
        Scene(order: "Mal eine Katze auf den Bildschirm", start: ["draw": "gemalt"], screens: ["gemalt": Screen(app: "Finder", window: "Schreibtisch", items: ["Knopf \"Neuer Ordner\""])], goal: "gemalt", text: ""),
    ]
    let scene: Scene, halt: Halt
    fileprivate(set) var now = "", log: [String] = [], first: Date?, typed = ""
    private var left = 0, yaw = 0.0
    init(_ s: Scene, halt: Halt) { scene = s; self.halt = halt; now = s.start[""] ?? "" }
    private var reader = SVGReader()
    private(set) var shapes: [Shape] = []
    var reached: Bool { now == scene.goal && (scene.text.isEmpty || typed.lowercased().contains(scene.text)) }
    private var screen: Screen { scene.screens[now] ?? Screen(app: "Finder", window: "Schreibtisch", items: ["Knopf \"Neuer Ordner\""]) }
    private func go(_ to: String) { now = to; left = screen.loads }
    private func place(_ i: Int) -> CGPoint { CGPoint(x: 672, y: 180 + i * 70) }
    private func name(_ item: String) -> String { item.split(separator: "\"").dropFirst().first.map(String.init) ?? "" }

    func perform(_ tool: String, computer: Bool, input: [String: Any]) async throws -> Outcome {
        try halt.check()
        if tool == "draw", let svg = input["svg"] as? String {
            let b = input["box"] as? [Any] ?? [], v = b.compactMap { ($0 as? NSNumber)?.doubleValue }
            let new = reader.take(svg, whole: input["partial"] as? Bool != true, into: v.count == 4 ? CGRect(x: v[0], y: v[1], width: v[2] - v[0], height: v[3] - v[1]) : nil, screen: CGSize(width: 1344, height: 840))
            if first == nil, !new.isEmpty { first = Date() }
            shapes += new
            if shapes.count >= 5 { now = scene.start["draw"] ?? now }
            if input["partial"] as? Bool != true { log.append("draw \(shapes.count) Formen") }
            return Outcome()
        }
        if first == nil { first = Date() }
        let what = (input["name"] ?? input["text"] ?? input["url"] ?? input["coordinate"]).map { "\($0)" } ?? ""
        log.append("\(tool) \(what.prefix(40).replacingOccurrences(of: "\n", with: " "))")
        try await Task.sleep(for: .milliseconds(20))
        func press(_ want: String) -> Bool {
            left = 0 // wer wartet, sieht die fertige Seite
            guard let hit = screen.next.keys.first(where: { Match.score(want, $0) > 0.6 }) else { return screen.items.contains { Match.score(want, name($0)) > 0.6 } }
            go(screen.next[hit]!); return true
        }
        switch tool {
        case "open_app", "open_url": if let n = scene.start[tool] { go(n) }
        case "click_on":
            if !press(input["name"] as? String ?? "") {
                if input["optional"] as? Bool == true { return Outcome(text: "war nicht da, übersprungen") }
                try await Task.sleep(for: .milliseconds(300))
                throw HandError.failed("„\(what)“ ist nicht zu sehen")
            }
        case "left_click", "double_click":
            if let c = (input["coordinate"] as? [NSNumber])?.map(\.doubleValue), c.count == 2, let i = screen.items.indices.min(by: { abs(place($0).y - c[1]) < abs(place($1).y - c[1]) }), abs(place(i).y - c[1]) < 30 { _ = press(name(screen.items[i])) }
        case "menu":
            let path = input["path"] as? [String] ?? []
            log[log.count - 1] = "menu " + path.joined(separator: " > ")
            guard screen.app == "Pages", press(path.last ?? "") else { throw HandError.failed("Einen Menüpunkt „\(path.last ?? "")“ gibt es nicht") }
        case "key": if let n = screen.next[what.lowercased()] { go(n) }
        case "write" where !screen.items.contains { $0.contains("(aktiv)") }: throw HandError.failed("Kein Textfeld aktiv, nichts getippt. Zuerst hineinklicken")
        case "play":
            let steps = input["steps"] as? [[String: Any]] ?? [], turn = steps.compactMap { ($0["turn"] as? [NSNumber])?.first?.doubleValue }.reduce(0, +)
            log[log.count - 1] = "play " + steps.map { "\(($0["keys"] as? [String] ?? []).joined(separator: "+"))\(($0["turn"] as? [NSNumber]).map { " \($0)" } ?? "") \($0["seconds"] ?? "")" }.joined(separator: " | ").replacingOccurrences(of: "\n", with: "")
            yaw += turn
            if steps.contains(where: { ($0["keys"] as? [String] ?? []).contains("w") }), (12...38).contains(yaw) { go("baum") }
        case "type", "write": typed += input["text"] as? String ?? ""
        case "screenshot": return Outcome(text: "", image: try await look().jpeg)
        default: break
        }
        return Outcome()
    }
    func calm(_ least: Double) async -> Calm {
        try? await Task.sleep(for: .milliseconds(60))
        if left > 0 { left -= 1; return .loading }
        return .still
    }
    var isAsking: Bool { screen.items.contains { $0.contains("Abbrechen") } }
    func look() async throws -> (outline: String, jpeg: Data) {
        let s = screen, shown = left > 0 ? [] : s.items
        let image = Paint.canvas(CGSize(width: 1344, height: 840), scale: 1) { c in
            let dark = now == "dunkel"
            c.setFillColor(Paint.rgb(dark ? 0x22262B : 0xF2F4F6)); c.fill(CGRect(x: 0, y: 0, width: 1344, height: 840))
            if s.app == "Minecraft" { // Wiese mit einem Baum, 25 Grad rechts von der Mitte
                let x = 672 + (25 - yaw) * 13.4, near = now == "baum" ? 3.0 : 1.0
                for (color, r) in [(0x79A6FF, CGRect(x: 0, y: 0, width: 1344, height: 840)), (0x5E9D34, CGRect(x: 0, y: 0, width: 1344, height: 400)), (0x6B5130, CGRect(x: x - 22 * near, y: 340, width: 44 * near, height: 170 * near)),
                                   (0x2F6B1F, CGRect(x: x - 95 * near, y: 340 + 130 * near, width: 190 * near, height: 150 * near)), (0xFFFFFF, CGRect(x: 662, y: 419, width: 20, height: 2)), (0xFFFFFF, CGRect(x: 671, y: 410, width: 2, height: 20))] as [(UInt32, CGRect)] {
                    c.setFillColor(Paint.rgb(color)); c.fill(r)
                }
                return
            }
            for (i, item) in ([s.app + " – " + s.window] + shown).enumerated() {
                let p = i == 0 ? CGPoint(x: 672, y: 40) : place(i - 1)
                if i > 0 { c.setFillColor(Paint.rgb(item.contains("(an)") ? 0x9CCBFF : dark ? 0x6B7480 : 0xFFFFFF)); c.fill(CGRect(x: p.x - 200, y: 840 - p.y - 22, width: 400, height: 44)) }
                let line = CTLineCreateWithAttributedString(NSAttributedString(string: i == 0 ? item : item.contains("(aktiv)") && !typed.isEmpty ? String(typed.replacingOccurrences(of: "\n", with: " ").prefix(110)) : name(item), attributes: [.font: NSFont.systemFont(ofSize: 20), .foregroundColor: i == 0 && dark ? NSColor.white : NSColor.black]))
                c.textPosition = CGPoint(x: p.x - 180, y: 840 - p.y - 7)
                CTLineDraw(line, c)
            }
        }
        let lines = shown.enumerated().map { i, item in
            let cut = item.range(of: "\"", options: .backwards, range: item.startIndex..<item.endIndex)!.upperBound
            let text = item.contains("(aktiv)") && !typed.isEmpty ? " =\"\(typed.replacingOccurrences(of: "\n", with: " ").prefix(60))\"" : ""
            return item[..<cut] + " @\(Int(place(i).x)),\(Int(place(i).y))" + text + item[cut...]
        }
        return ((["Vorne: \(s.app), Fenster „\(s.window)“", s.app == "Pages" ? "Menüs: Pages, Ablage, Bearbeiten, Einfügen, Format, Anordnen, Darstellung, Fenster, Hilfe" : "Menüs: \(s.app), Ablage, Bearbeiten, Fenster"] + lines).joined(separator: "\n"), try Eyes.jpeg(image, 0.62))
    }
    @MainActor func wipe() {}
}

#if PRUEFEN
/// Reicht alles an die echten Hände weiter und schreibt mit, wie lange es dauerte.
final class TimedBody: Body, @unchecked Sendable {
    let hands: Hands, note: @Sendable (String) -> Void
    init(_ h: Hands, _ note: @escaping @Sendable (String) -> Void) { hands = h; self.note = note }
    private func timed<T>(_ what: String, _ f: () async throws -> T, _ more: (T) -> String = { _ in "" }) async throws -> T {
        let t = Date()
        do { let r = try await f(); note("  \(Int(Date().timeIntervalSince(t) * 1000)) ms  \(what)\(more(r))"); return r }
        catch { note("  \(Int(Date().timeIntervalSince(t) * 1000)) ms  \(what) → FEHLER \(error.localizedDescription)"); throw error }
    }
    func perform(_ tool: String, computer: Bool, input: [String: Any]) async throws -> Outcome {
        if input["partial"] as? Bool == true { return try await hands.perform(tool, computer: computer, input: input) }
        let what = "\(input.filter { $0.key != "svg" })".replacingOccurrences(of: "\n", with: " ").prefix(150)
        return try await timed("\(tool) \(what)", { try await hands.perform(tool, computer: computer, input: input) }) { $0.text.isEmpty ? "" : " → " + $0.text.prefix(120) }
    }
    func look() async throws -> (outline: String, jpeg: Data) { try await timed("hinsehen", { try await hands.look() }) { " \($0.jpeg.count / 1024) KB, \($0.outline.split(separator: "\n").count) Zeilen" } }
    func calm(_ least: Double) async -> Calm { let t = Date(), c = await hands.calm(least); note("  \(Int(Date().timeIntervalSince(t) * 1000)) ms  warten: \(c)"); return c }
    @MainActor func wipe() { hands.wipe() }
    func letGo(all: Bool) { hands.letGo(all: all) }
    var mine: [String] { hands.mine }
    var isAsking: Bool { hands.isAsking }
}
#endif
