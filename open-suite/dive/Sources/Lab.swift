#if PRUEFEN
import IOKit.pwr_mgt
import AppKit

/// Nur in der Mess-Fassung: zeigt, wie eine App aufgebaut ist, und übt Klickwege.
enum Lab {
    /// Steht gerade eine Frage von macOS auf dem Bildschirm? Die beantwortet nur der Nutzer, also bleibt der Zeiger weg.
    static func question() -> Bool {
        let list = CGWindowListCopyWindowInfo([.optionOnScreenOnly], kCGNullWindowID) as? [[String: Any]] ?? []
        // Auch während eines Anrufs bleibt der Zeiger weg: Wer telefoniert, berührt das Touchpad lange nicht.
        var raw: Unmanaged<CFDictionary>?
        if IOPMCopyAssertionsByProcess(&raw) == kIOReturnSuccess, let all = raw?.takeRetainedValue() as? [NSNumber: [[String: Any]]],
           all.values.joined().contains(where: { ($0["AssertName"] as? String ?? "").contains("A/V conference") }) { return true }
        return list.contains { ["UserNotificationCenter", "SecurityAgent", "universalAccessAuthWarn", "CoreServicesUIAgent", "coreautha"].contains($0[kCGWindowOwnerName as String] as? String ?? "") }
    }
    static func idle() -> Double { CGEventSource.secondsSinceLastEventType(.hidSystemState, eventType: CGEventType(rawValue: ~0)!) }

    /// Der Aufbau der Fenster. Liest nur, holt nichts nach vorne und schreibt keine Inhalte mit.
    static func tree(_ bundle: String, menus: Bool = false) -> [String] {
        guard let p = NSRunningApplication.runningApplications(withBundleIdentifier: bundle).first else { return ["\(bundle) läuft nicht"] }
        var out = ["Ruhe seit \(Int(idle())) s, vorne: \(p.isActive), versteckt: \(p.isHidden)"], count = 0
        let begun = Date()
        func walk(_ e: AXUIElement, _ d: Int) {
            guard count < 1500, d < 16 else { return }
            count += 1
            let n = Outline.read(e)
            let private_ = ["AXTextArea", "AXStaticText", "AXTextField", "AXWindow", "AXHeading"].contains(n.role)
            let f = n.frame
            out.append(String(repeating: " ", count: d) + "\(n.role)\(n.subrole.isEmpty ? "" : "/" + n.subrole) „\(private_ ? "" : String(n.title.prefix(60)))“ \(Int(f.minX)),\(Int(f.minY)) \(Int(f.width))×\(Int(f.height))\(n.enabled ? "" : " grau")\(n.focused ? " aktiv" : "")")
            for k in n.children.prefix(80) { walk(k, d + 1) }
        }
        let app = Outline.root(p.processIdentifier)
        for w in Outline.attr(app, kAXWindowsAttribute) as? [AXUIElement] ?? [] { walk(w, 0) }
        out.append("\(count) Teile in \(Int(Date().timeIntervalSince(begun) * 1000)) ms")
        return out
    }

    /// Startet eine App im Hintergrund und schreibt mit, wann sie ihre Knöpfe meldet. `early`: nur ein einziges Mal und sofort fragen, wie Dive bis 5.3.
    static func wake(_ bundle: String, early: Bool) async -> [String] {
        guard NSRunningApplication.runningApplications(withBundleIdentifier: bundle).isEmpty, let url = NSWorkspace.shared.urlForApplication(withBundleIdentifier: bundle) else { return ["läuft schon oder fehlt"] }
        let c = NSWorkspace.OpenConfiguration(); c.activates = false; c.addsToRecentItems = false
        let begun = Date(); var out: [String] = [], last = -1, asked = false
        guard let p = try? await NSWorkspace.shared.openApplication(at: url, configuration: c) else { return ["startet nicht"] }
        while Date().timeIntervalSince(begun) < 8 {
            let e = AXUIElementCreateApplication(p.processIdentifier), t = Date().timeIntervalSince(begun)
            AXUIElementSetMessagingTimeout(e, 0.25)
            if !early || !asked { let r = AXUIElementSetAttributeValue(e, "AXManualAccessibility" as CFString, kCFBooleanTrue); if !asked || r != .success { out.append(String(format: "%.2f s gefragt, Antwort %d, fertig gestartet: %@", t, r.rawValue, "\(p.isFinishedLaunching)")) }; asked = true }
            var queue = Outline.attr(e, kAXWindowsAttribute) as? [AXUIElement] ?? [], i = 0, file = false
            let windows = queue.count
            while i < queue.count, i < 1500 { let n = Outline.read(queue[i]); i += 1; if n.value == "File" || n.title == "File" { file = true }; queue += n.children }
            if i != last { out.append(String(format: "%.2f s: %d Fenster, %d Teile, File: %@", t, windows, i, "\(file)")); last = i }
            try? await Task.sleep(for: .milliseconds(100))
        }
        p.terminate(); try? await Task.sleep(for: .seconds(1))
        return out + ["beendet: \(p.isTerminated)"]
    }

    /// „Letzte Befehle“ aus dem Menü der laufenden, eingebauten Fassung: Was hat sie gehört und getan?
    static func lastCommands() -> [String] {
        guard let p = NSRunningApplication.runningApplications(withBundleIdentifier: "com.nilsreimann.wirbel").first(where: { $0.processIdentifier != ProcessInfo.processInfo.processIdentifier && $0.bundleURL?.path.hasPrefix("/Applications/") == true }) else { return ["Dive läuft nicht"] }
        let app = AXUIElementCreateApplication(p.processIdentifier)
        func kids(_ e: AXUIElement) -> [AXUIElement] { Outline.attr(e, kAXChildrenAttribute) as? [AXUIElement] ?? [] }
        func title(_ e: AXUIElement) -> String { Outline.attr(e, kAXTitleAttribute) as? String ?? "" }
        guard let bar = Outline.element(Outline.attr(app, "AXExtrasMenuBar")), let item = kids(bar).first else { return ["kein Menüsymbol"] }
        func lines() -> [String] {
            for m in kids(item) { for i in kids(m) where title(i) == "Letzte Befehle" { return kids(i).flatMap(kids).map(title) } }
            return []
        }
        var out = lines()
        if !out.isEmpty { return ["ohne Öffnen"] + out }
        DispatchQueue.global().async { AXUIElementPerformAction(item, kAXPressAction as CFString) }
        for _ in 0..<60 { usleep(20_000); out = lines(); if !out.isEmpty { break } }
        if let m = kids(item).first { AXUIElementPerformAction(m, kAXCancelAction as CFString) }
        return ["mit Öffnen"] + out
    }
}
#endif
