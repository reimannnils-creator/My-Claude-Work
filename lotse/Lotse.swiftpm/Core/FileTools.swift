// FileTools.swift – Dateien erzeugen (Text, Markdown, CSV, JSON, HTML, SVG, PDF), SVG prüfen,
// JavaScript sicher auf dem Gerät ausführen (JavaScriptCore, ohne Netzwerk) und lokale Mitteilungen.

import Foundation
import JavaScriptCore
import UserNotifications
import CoreText
#if canImport(UIKit)
import UIKit
#endif

// MARK: - Datenmodell

struct GeneratedFile: Codable, Identifiable, Equatable, Sendable {
    var id: String = UUID().uuidString
    /// Anzeigename inklusive Endung.
    var name: String
    /// txt, md, csv, json, html, svg oder pdf
    var format: String
    /// Pfad relativ zum Ordner „Dateien“ (Unterordner je Datei, damit der Name beim Teilen erhalten bleibt).
    var storedName: String
    var byteSize: Int
    var createdAt: Date = Date()
    var conversationID: String? = nil
}

enum FileToolError: LocalizedError {
    case invalidSVG
    case tooLarge
    case writeFailed(String)

    var errorDescription: String? {
        switch self {
        case .invalidSVG: return "Der SVG-Code ist ungültig. Er muss mit <svg …> beginnen und mit </svg> enden."
        case .tooLarge: return "Der Inhalt ist zu groß (höchstens 400 000 Zeichen)."
        case .writeFailed(let s): return "Die Datei konnte nicht gespeichert werden: \(s)"
        }
    }
}

enum FileFormat {
    static let supported = ["txt", "md", "csv", "json", "html", "svg", "pdf"]
    /// Quelltext-Endungen bleiben erhalten (früher wurde aus „app.py“ fälschlich „app.txt“).
    static let code = ["py", "js", "mjs", "ts", "tsx", "jsx", "swift", "css", "xml", "yaml", "yml", "sh", "sql", "kt", "java",
                       "c", "cpp", "h", "hpp", "rb", "go", "rs", "toml", "ini", "tex", "php", "lua", "r", "ipynb", "log"]

    static func normalize(_ requested: String?, name: String) -> String {
        if let r = requested?.lowercased().trimmingCharacters(in: CharacterSet(charactersIn: ". ")), supported.contains(r) || code.contains(r) { return r }
        let ext = (name as NSString).pathExtension.lowercased()
        if supported.contains(ext) || code.contains(ext) { return ext }
        return "txt"
    }

    static func symbol(_ format: String) -> String {
        switch format {
        case "pdf": return "doc.richtext"
        case "csv": return "tablecells"
        case "json": return "curlybraces"
        case "html": return "globe"
        case "svg": return "photo.artframe"
        case "md": return "text.alignleft"
        default: return code.contains(format) ? "chevron.left.forwardslash.chevron.right" : "doc.text"
        }
    }

    static func label(_ format: String) -> String {
        switch format {
        case "pdf": return "PDF"
        case "csv": return "CSV-Tabelle"
        case "json": return "JSON"
        case "html": return "HTML"
        case "svg": return "SVG-Grafik"
        case "md": return "Markdown"
        default: return code.contains(format) ? "Code (.\(format))" : "Textdatei"
        }
    }

    /// Dateiname ohne Pfad und Sonderzeichen, mit passender Endung.
    static func safeName(_ raw: String, format: String) -> String {
        var base = (raw as NSString).lastPathComponent
        let ext = (base as NSString).pathExtension.lowercased()
        if supported.contains(ext) || code.contains(ext) { base = (base as NSString).deletingPathExtension }
        let bad = CharacterSet(charactersIn: "/\\:*?\"<>|\n\r\t")
        base = base.components(separatedBy: bad).joined(separator: "-").trimmingCharacters(in: .whitespaces)
        if base.isEmpty { base = "Datei" }
        if base.count > 60 { base = String(base.prefix(60)) }
        return base + "." + format
    }
}

// MARK: - Dateien herstellen

enum FileFactory {
    static func prettyJSON(_ text: String) -> Data {
        let raw = Data(text.utf8)
        if let obj = try? JSONSerialization.jsonObject(with: raw, options: [.fragmentsAllowed]),
           let pretty = try? JSONSerialization.data(withJSONObject: obj, options: [.prettyPrinted, .sortedKeys, .withoutEscapingSlashes]) {
            return pretty
        }
        return raw
    }

    /// Einfaches, sauberes PDF aus (Markdown-)Text: Überschriften, Listen, mehrere Seiten.
    static func pdf(from text: String, title: String) -> Data {
        #if canImport(UIKit)
        let page = CGRect(x: 0, y: 0, width: 595.2, height: 841.8)
        let margin: CGFloat = 56
        let fmt = UIGraphicsPDFRendererFormat()
        fmt.documentInfo = [kCGPDFContextTitle as String: title, kCGPDFContextCreator as String: "Lotse"]
        let renderer = UIGraphicsPDFRenderer(bounds: page, format: fmt)
        let attributed = styled(text)
        return renderer.pdfData { ctx in
            let framesetter = CTFramesetterCreateWithAttributedString(attributed as CFAttributedString)
            var location = 0
            var pages = 0
            let box = CGRect(x: margin, y: margin, width: page.width - 2 * margin, height: page.height - 2 * margin)
            repeat {
                ctx.beginPage()
                let cg = ctx.cgContext
                cg.saveGState()
                cg.textMatrix = .identity
                cg.translateBy(x: 0, y: page.height)
                cg.scaleBy(x: 1, y: -1)
                let path = CGPath(rect: box, transform: nil)
                let frame = CTFramesetterCreateFrame(framesetter, CFRange(location: location, length: 0), path, nil)
                CTFrameDraw(frame, cg)
                let visible = CTFrameGetVisibleStringRange(frame)
                cg.restoreGState()
                if visible.length == 0 { break }
                location += visible.length
                pages += 1
            } while location < attributed.length && pages < 300
        }
        #else
        return Data(text.utf8)
        #endif
    }

    #if canImport(UIKit)
    private static func styled(_ text: String) -> NSAttributedString {
        let out = NSMutableAttributedString()
        let body = UIFont.systemFont(ofSize: 11)
        let ink = UIColor(red: 0.08, green: 0.09, blue: 0.12, alpha: 1)
        func add(_ s: String, font: UIFont, space: CGFloat = 3, indent: CGFloat = 0) {
            let p = NSMutableParagraphStyle()
            p.paragraphSpacing = space
            p.lineSpacing = 2
            p.firstLineHeadIndent = 0
            p.headIndent = indent
            out.append(NSAttributedString(string: s + "\n", attributes: [.font: font, .foregroundColor: ink, .paragraphStyle: p]))
        }
        for rawLine in text.replacingOccurrences(of: "\r\n", with: "\n").components(separatedBy: "\n") {
            var line = rawLine
            if line.hasPrefix("### ") { add(clean(String(line.dropFirst(4))), font: .boldSystemFont(ofSize: 13), space: 4) }
            else if line.hasPrefix("## ") { add(clean(String(line.dropFirst(3))), font: .boldSystemFont(ofSize: 16), space: 6) }
            else if line.hasPrefix("# ") { add(clean(String(line.dropFirst(2))), font: .boldSystemFont(ofSize: 21), space: 8) }
            else if line.hasPrefix("- ") || line.hasPrefix("* ") {
                line = "•  " + clean(String(line.dropFirst(2)))
                add(line, font: body, indent: 14)
            } else if line.hasPrefix("    ") || line.hasPrefix("```") {
                add(line.hasPrefix("```") ? "" : line, font: UIFont.monospacedSystemFont(ofSize: 10, weight: .regular))
            } else {
                add(clean(line), font: body)
            }
        }
        return out
    }
    #endif

    private static func clean(_ s: String) -> String {
        s.replacingOccurrences(of: "**", with: "").replacingOccurrences(of: "__", with: "").replacingOccurrences(of: "`", with: "")
    }
}

// MARK: - SVG prüfen

enum SVGSanitizer {
    /// Liefert bereinigten SVG-Code ohne aktive Inhalte oder nil, wenn kein SVG erkennbar ist.
    static func clean(_ raw: String) -> String? {
        var s = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let start = s.range(of: "<svg", options: .caseInsensitive),
              let end = s.range(of: "</svg>", options: [.caseInsensitive, .backwards]),
              start.lowerBound < end.upperBound else { return nil }
        s = String(s[start.lowerBound..<end.upperBound])
        let patterns = [
            "<script[\\s\\S]*?</script>",
            "<foreignObject[\\s\\S]*?</foreignObject>",
            "<iframe[\\s\\S]*?</iframe>",
            "<audio[\\s\\S]*?</audio>",
            "<video[\\s\\S]*?</video>",
            "\\son[a-zA-Z]+\\s*=\\s*\"[^\"]*\"",
            "\\son[a-zA-Z]+\\s*=\\s*'[^']*'",
            "\\s(xlink:)?href\\s*=\\s*\"\\s*(https?:|javascript:|//)[^\"]*\"",
            "\\s(xlink:)?href\\s*=\\s*'\\s*(https?:|javascript:|//)[^']*'",
            "javascript:"
        ]
        for p in patterns {
            s = s.replacingOccurrences(of: p, with: "", options: [.regularExpression, .caseInsensitive])
        }
        if !s.contains("xmlns=") {
            if let r = s.range(of: "<svg", options: .caseInsensitive) {
                s.insert(contentsOf: " xmlns=\"http://www.w3.org/2000/svg\"", at: r.upperBound)
            }
        }
        return s
    }
}

// MARK: - Speichern im AppStore

extension AppStore {
    func saveFiles() {
        if demo { return }
        JSONStore.save(files, to: AppPaths.state.appendingPathComponent("files.json"))
    }

    func file(_ id: String) -> GeneratedFile? { files.first { $0.id == id } }

    func fileURL(_ f: GeneratedFile) -> URL { AppPaths.files.appendingPathComponent(f.storedName) }

    /// Erzeugt aus Text eine Datei im gewünschten Format und legt sie ab.
    @discardableResult
    func saveFile(name: String, format: String, content: String, conversationID: String?) throws -> GeneratedFile {
        guard content.count <= 400_000 else { throw FileToolError.tooLarge }
        let safe = FileFormat.safeName(name, format: format)
        let data: Data
        switch format {
        case "pdf":
            data = FileFactory.pdf(from: content, title: (safe as NSString).deletingPathExtension)
        case "svg":
            guard let svg = SVGSanitizer.clean(content) else { throw FileToolError.invalidSVG }
            data = Data(svg.utf8)
        case "json":
            data = FileFactory.prettyJSON(content)
        case "html":
            // Bugfix: HTML-Seiten ohne Zeichensatz zeigten Umlaute falsch an.
            let lower = content.lowercased()
            if !lower.contains("charset"), let r = content.range(of: "<head>", options: .caseInsensitive) {
                var c = content
                c.insert(contentsOf: "<meta charset=\"utf-8\">", at: r.upperBound)
                data = Data(c.utf8)
            } else if !lower.contains("<html") {
                data = Data(("<!doctype html><html><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"></head><body>\n" + content + "\n</body></html>").utf8)
            } else {
                data = Data(content.utf8)
            }
        default:
            data = Data(content.utf8)
        }
        return try saveFile(data: data, safeName: safe, format: format, conversationID: conversationID)
    }

    @discardableResult
    func saveFile(data: Data, safeName: String, format: String, conversationID: String?) throws -> GeneratedFile {
        let id = UUID().uuidString
        let folder = AppPaths.files.appendingPathComponent(id, isDirectory: true)
        do {
            try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
            try data.write(to: folder.appendingPathComponent(safeName), options: .atomic)
        } catch {
            throw FileToolError.writeFailed(error.localizedDescription)
        }
        let f = GeneratedFile(id: id, name: safeName, format: format, storedName: "\(id)/\(safeName)", byteSize: data.count, conversationID: conversationID)
        files.insert(f, at: 0)
        saveFiles()
        return f
    }

    func deleteFile(_ id: String) {
        guard let f = file(id) else { return }
        try? FileManager.default.removeItem(at: AppPaths.files.appendingPathComponent(id, isDirectory: true))
        files.removeAll { $0.id == f.id }
        saveFiles()
    }
}

// MARK: - JavaScript ausführen

enum CodeRunner {
    struct Output: Sendable {
        var text: String
        var isError: Bool
    }

    private final class Gate: @unchecked Sendable {
        private let lock = NSLock()
        private var open = true
        /// true nur beim ersten Aufruf
        func take() -> Bool { lock.withLock { let o = open; open = false; return o } }
    }

    private static let stuckLock = NSLock()
    private static var stuckRuns = 0

    /// Führt JavaScript aus. Kein Netzwerk, kein Dateizugriff, keine Timer. Wartet höchstens `timeout` Sekunden.
    static func runJavaScript(_ code: String, timeout: TimeInterval = 8) async -> Output {
        let stuck = stuckLock.withLock { stuckRuns }
        if stuck >= 1 {
            return Output(text: "Ein früherer Programmlauf hängt noch (vermutlich eine Endlosschleife). Bitte Lotse einmal schließen und neu öffnen, bevor Code erneut ausgeführt wird.", isError: true)
        }
        return await withCheckedContinuation { (cont: CheckedContinuation<Output, Never>) in
            let gate = Gate()
            let thread = Thread {
                let r = execute(code)
                if gate.take() { cont.resume(returning: r) }
                else { stuckLock.withLock { stuckRuns = max(0, stuckRuns - 1) } }
            }
            thread.stackSize = 16 << 20
            thread.qualityOfService = .utility
            thread.start()
            DispatchQueue.global(qos: .userInitiated).asyncAfter(deadline: .now() + timeout) {
                if gate.take() {
                    stuckLock.withLock { stuckRuns += 1 }
                    cont.resume(returning: Output(text: "Abgebrochen: Der Code lief länger als \(Int(timeout)) Sekunden (Endlosschleife?). Prüfe die Schleifenbedingungen.", isError: true))
                }
            }
        }
    }

    private static func execute(_ code: String) -> Output {
        guard let ctx = JSContext() else { return Output(text: "JavaScript ist auf diesem Gerät nicht verfügbar.", isError: true) }
        var lines: [String] = []
        var errorText: String?
        ctx.exceptionHandler = { _, exception in
            guard let exception else { return }
            var msg = exception.toString() ?? "Fehler"
            let line = exception.objectForKeyedSubscript("line")
            if let line, line.isNumber { msg += " (Zeile \(Int(line.toInt32())))" }
            errorText = msg
        }
        let log: @convention(block) () -> Void = {
            let args = JSContext.currentArguments() as? [JSValue] ?? []
            let parts = args.map { describe($0) }
            lines.append(parts.joined(separator: " "))
        }
        let logObj = unsafeBitCast(log, to: AnyObject.self)
        let console = JSValue(newObjectIn: ctx)
        for name in ["log", "info", "warn", "error", "debug"] { console?.setObject(logObj, forKeyedSubscript: name as NSString) }
        ctx.setObject(console, forKeyedSubscript: "console" as NSString)
        ctx.setObject(logObj, forKeyedSubscript: "print" as NSString)
        let result = ctx.evaluateScript(code)
        var out = lines.joined(separator: "\n")
        if errorText == nil, let result, !result.isUndefined, !result.isNull {
            let r = describe(result)
            if !r.isEmpty { out += (out.isEmpty ? "" : "\n") + "→ " + r }
        }
        if let errorText { out += (out.isEmpty ? "" : "\n") + "Fehler: " + errorText }
        if out.count > 8000 { out = String(out.prefix(8000)) + "\n… (gekürzt)" }
        if out.isEmpty { out = "(keine Ausgabe – nutze console.log(…), um Werte anzuzeigen)" }
        return Output(text: out, isError: errorText != nil)
    }

    private static func describe(_ v: JSValue) -> String {
        if v.isString { return v.toString() ?? "" }
        if v.isObject, let ctx = v.context, let json = ctx.objectForKeyedSubscript("JSON"),
           let s = json.invokeMethod("stringify", withArguments: [v]), s.isString {
            return s.toString() ?? ""
        }
        return v.toString() ?? ""
    }
}

// MARK: - Mitteilungen

enum Notifier {
    static func requestAuthorization() async -> Bool {
        let c = UNUserNotificationCenter.current()
        let s = await c.notificationSettings()
        switch s.authorizationStatus {
        case .authorized, .provisional, .ephemeral: return true
        case .denied: return false
        default:
            return (try? await c.requestAuthorization(options: [.alert, .sound])) ?? false
        }
    }

    /// Fragt nur beim allerersten Mal nach der Erlaubnis (Status „nicht festgelegt“).
    static func requestIfUndetermined() async {
        let c = UNUserNotificationCenter.current()
        let s = await c.notificationSettings()
        if s.authorizationStatus == .notDetermined {
            _ = try? await c.requestAuthorization(options: [.alert, .sound])
        }
    }

    /// Einmalige Erinnerung nach `seconds` Sekunden.
    @discardableResult
    static func schedule(title: String, body: String, after seconds: TimeInterval, id: String = UUID().uuidString, info: [String: String] = [:]) async -> Bool {
        guard await requestAuthorization() else { return false }
        let content = UNMutableNotificationContent()
        content.title = title
        content.body = body
        content.sound = .default
        content.userInfo = info
        let trigger = UNTimeIntervalNotificationTrigger(timeInterval: max(1, seconds), repeats: false)
        do {
            try await UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: id, content: content, trigger: trigger))
            return true
        } catch { return false }
    }

    /// Wiederkehrende Erinnerung (z. B. täglich) – beim Tippen startet Lotse die Kette.
    @discardableResult
    static func scheduleRepeating(title: String, body: String, hour: Int, minute: Int, weekdays: [Int], id: String, info: [String: String]) async -> Bool {
        guard await requestAuthorization() else { return false }
        let center = UNUserNotificationCenter.current()
        await cancel(prefix: id)
        let days = weekdays.isEmpty ? [0] : weekdays
        var ok = true
        for d in days {
            var comps = DateComponents()
            comps.hour = hour
            comps.minute = minute
            if d != 0 { comps.weekday = d }
            let content = UNMutableNotificationContent()
            content.title = title
            content.body = body
            content.sound = .default
            content.userInfo = info
            let trigger = UNCalendarNotificationTrigger(dateMatching: comps, repeats: true)
            do { try await center.add(UNNotificationRequest(identifier: "\(id)#\(d)", content: content, trigger: trigger)) }
            catch { ok = false }
        }
        return ok
    }

    static func cancel(prefix: String) async {
        let center = UNUserNotificationCenter.current()
        let pending = await center.pendingNotificationRequests()
        let ids = pending.map(\.identifier).filter { $0.hasPrefix(prefix) }
        center.removePendingNotificationRequests(withIdentifiers: ids)
    }

    /// Meldung, wenn eine lange Antwort im Hintergrund fertig wurde.
    static func notifyDone(title: String, body: String) async {
        let center = UNUserNotificationCenter.current()
        let s = await center.notificationSettings()
        guard s.authorizationStatus == .authorized || s.authorizationStatus == .provisional else { return }
        let content = UNMutableNotificationContent()
        content.title = title
        content.body = body
        content.sound = .default
        let req = UNNotificationRequest(identifier: "done-\(UUID().uuidString)", content: content, trigger: UNTimeIntervalNotificationTrigger(timeInterval: 1, repeats: false))
        try? await center.add(req)
    }

    static func parseDate(_ s: String) -> Date? {
        let iso = ISO8601DateFormatter()
        iso.formatOptions = [.withInternetDateTime]
        if let d = iso.date(from: s) { return d }
        iso.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        if let d = iso.date(from: s) { return d }
        for f in ["yyyy-MM-dd'T'HH:mm:ss", "yyyy-MM-dd'T'HH:mm", "yyyy-MM-dd HH:mm", "yyyy-MM-dd HH:mm:ss", "dd.MM.yyyy HH:mm"] {
            let df = DateFormatter()
            df.locale = Locale(identifier: "en_US_POSIX")
            df.dateFormat = f
            if let d = df.date(from: s) { return d }
        }
        return nil
    }
}

/// Hält die Erinnerungen für Ketten mit Zeitplan aktuell.
enum ChainScheduler {
    @MainActor
    static func sync(_ chain: Chain, store: AppStore) async {
        let id = "chain-\(chain.id)"
        guard let s = chain.schedule else {
            await Notifier.cancel(prefix: id)
            return
        }
        let ok = await Notifier.scheduleRepeating(title: chain.name, body: "Tippe, um den Ablauf zu starten.",
                                                  hour: s.hour, minute: s.minute, weekdays: s.weekdays, id: id,
                                                  info: ["chainID": chain.id, "input": s.input])
        if !ok { store.show("Mitteilungen sind für Lotse ausgeschaltet", symbol: "bell.slash", error: true) }
    }
}

/// Verarbeitet Tipper auf Mitteilungen: startet die zugehörige Kette in einem neuen Chat.
final class NotificationRouter: NSObject, UNUserNotificationCenterDelegate, @unchecked Sendable {
    static let shared = NotificationRouter()
    var onChain: (@MainActor (String, String) -> Void)?

    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification) async -> UNNotificationPresentationOptions {
        [.banner, .list, .sound]
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse) async {
        let info = response.notification.request.content.userInfo
        guard let chainID = info["chainID"] as? String else { return }
        let input = (info["input"] as? String) ?? ""
        let handler = onChain
        await MainActor.run { handler?(chainID, input) }
    }
}
