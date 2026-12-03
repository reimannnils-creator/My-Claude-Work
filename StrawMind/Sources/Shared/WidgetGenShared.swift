import SwiftUI

// WidgetGen: eigene Widgets aus HTML, Fotos und Live-Daten.
// Dieser Teil wird von der App (Editor, Vorschau) und von der Widget-Erweiterung (Anzeige) genutzt.

/// Größen eines Widgets (Home- und Sperrbildschirm).
enum WGFamily: String, Codable, CaseIterable, Identifiable, Sendable {
    case small, medium, large, extraLarge, rectangular, circular, inline

    var id: String { rawValue }

    var title: String {
        switch self {
        case .small: return "Klein"
        case .medium: return "Mittel"
        case .large: return "Groß"
        case .extraLarge: return "Extragroß · iPad"
        case .rectangular: return "Sperrbildschirm"
        case .circular: return "Rund"
        case .inline: return "Zeile"
        }
    }

    var symbol: String {
        switch self {
        case .small: return "square"
        case .medium: return "rectangle"
        case .large: return "square.split.1x2"
        case .extraLarge: return "ipad.landscape"
        case .rectangular: return "lock.rectangle"
        case .circular: return "circle"
        case .inline: return "minus"
        }
    }

    /// Entwurfsgröße in Punkten (so groß rendert auch das HTML).
    var designSize: CGSize {
        switch self {
        case .small: return CGSize(width: 170, height: 170)
        case .medium: return CGSize(width: 364, height: 170)
        case .large: return CGSize(width: 364, height: 382)
        case .extraLarge: return CGSize(width: 720, height: 338)
        case .rectangular: return CGSize(width: 172, height: 76)
        case .circular: return CGSize(width: 76, height: 76)
        case .inline: return CGSize(width: 234, height: 26)
        }
    }

    var isLockScreen: Bool { self == .rectangular || self == .circular || self == .inline }
    var cornerRadius: CGFloat { isLockScreen ? (self == .circular ? 38 : 14) : 24 }
}

/// Live-Daten und Texte, die über dem Hintergrund liegen.
enum WGLayerKind: String, Codable, CaseIterable, Identifiable, Sendable {
    case time, date, weekday, battery, countdown, text, greeting, week

    var id: String { rawValue }

    var title: String {
        switch self {
        case .time: return "Uhrzeit"
        case .date: return "Datum"
        case .weekday: return "Wochentag"
        case .battery: return "Akku"
        case .countdown: return "Countdown"
        case .text: return "Text"
        case .greeting: return "Begrüßung"
        case .week: return "Kalenderwoche"
        }
    }

    var symbol: String {
        switch self {
        case .time: return "clock"
        case .date: return "calendar"
        case .weekday: return "calendar.day.timeline.left"
        case .battery: return "battery.75percent"
        case .countdown: return "hourglass"
        case .text: return "textformat"
        case .greeting: return "hand.wave"
        case .week: return "number"
        }
    }
}

/// Position einer Ebene im Widget.
enum WGPosition: String, Codable, CaseIterable, Identifiable, Sendable {
    case topLeading, top, topTrailing, leading, center, trailing, bottomLeading, bottom, bottomTrailing

    var id: String { rawValue }
    var alignment: Alignment {
        switch self {
        case .topLeading: return .topLeading
        case .top: return .top
        case .topTrailing: return .topTrailing
        case .leading: return .leading
        case .center: return .center
        case .trailing: return .trailing
        case .bottomLeading: return .bottomLeading
        case .bottom: return .bottom
        case .bottomTrailing: return .bottomTrailing
        }
    }
    var horizontal: HorizontalAlignment {
        switch self {
        case .topLeading, .leading, .bottomLeading: return .leading
        case .topTrailing, .trailing, .bottomTrailing: return .trailing
        default: return .center
        }
    }
    var title: String {
        switch self {
        case .topLeading: return "Oben links"
        case .top: return "Oben"
        case .topTrailing: return "Oben rechts"
        case .leading: return "Links"
        case .center: return "Mitte"
        case .trailing: return "Rechts"
        case .bottomLeading: return "Unten links"
        case .bottom: return "Unten"
        case .bottomTrailing: return "Unten rechts"
        }
    }
}

/// Farben für Text-Ebenen (nur Markenfarben, Weiß und Schwarz).
enum WGColor: String, Codable, CaseIterable, Identifiable, Sendable {
    case ink, white, magenta, berry, yellow, ivory, blush

    var id: String { rawValue }
    var color: Color {
        switch self {
        case .ink: return .black
        case .white: return .white
        case .magenta: return Color(hex: 0xFF009E)
        case .berry: return Color(hex: 0xE5007F)
        case .yellow: return Color(hex: 0xFFEB00)
        case .ivory: return Color(hex: 0xFFFDD5)
        case .blush: return Color(hex: 0xFFC3E7)
        }
    }
}

struct WGLayer: Codable, Hashable, Identifiable, Sendable {
    var id = UUID().uuidString
    var kind: WGLayerKind
    var text: String = ""
    var target: Date? = nil
    var position: WGPosition = .topLeading
    var size: Double = 28
    var weight: String = "ultraLight"
    var color: WGColor = .ink

    init(id: String = UUID().uuidString, kind: WGLayerKind, text: String = "", target: Date? = nil, position: WGPosition = .topLeading, size: Double = 28, weight: String = "ultraLight", color: WGColor = .ink) {
        self.id = id; self.kind = kind; self.text = text; self.target = target
        self.position = position; self.size = size; self.weight = weight; self.color = color
    }

    /// Tolerant lesen: fehlende Felder bekommen Standardwerte (die KI liefert nicht immer alles).
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = (try? c.decode(String.self, forKey: .id)) ?? UUID().uuidString
        kind = (try? c.decode(WGLayerKind.self, forKey: .kind)) ?? .text
        text = (try? c.decode(String.self, forKey: .text)) ?? ""
        target = WGDate.decode(c, .target)
        position = (try? c.decode(WGPosition.self, forKey: .position)) ?? .topLeading
        size = (try? c.decode(Double.self, forKey: .size)) ?? 28
        weight = (try? c.decode(String.self, forKey: .weight)) ?? "ultraLight"
        color = (try? c.decode(WGColor.self, forKey: .color)) ?? .ink
    }

    var fontWeight: Font.Weight {
        switch weight {
        case "light": return .light
        case "regular": return .regular
        case "semibold": return .semibold
        case "bold": return .bold
        default: return .ultraLight
        }
    }
}

/// Hintergrund: Farbe, Verlauf, Foto oder HTML (als Bild gerendert).
enum WGBackgroundKind: String, Codable, CaseIterable, Identifiable, Sendable {
    case color, gradient, photo, html

    var id: String { rawValue }
    var title: String {
        switch self {
        case .color: return "Farbe"
        case .gradient: return "Verlauf"
        case .photo: return "Foto"
        case .html: return "HTML"
        }
    }
}

struct WGWidget: Codable, Hashable, Identifiable, Sendable {
    var id: String = UUID().uuidString
    var name: String = "Mein Widget"
    var family: WGFamily = .small
    var background: WGBackgroundKind = .gradient
    /// Hex-Farben für Farbe (erste) oder Verlauf (alle).
    var colors: [UInt32] = [0xFFFFA2, 0xFFFDD5]
    var html: String = ""
    /// Dateiname des gerenderten HTML-Bildes im WidgetGen-Ordner.
    var htmlImage: String? = nil
    /// Dateiname des Fotos im WidgetGen-Ordner.
    var photoFile: String? = nil
    /// Adresse eines KI-Fotos (zum Laden auf anderen Geräten).
    var photoURL: String? = nil
    var layers: [WGLayer] = []
    var updated = Date()
    /// Von der KI gebaut.
    var ai: Bool = true

    var hasTime: Bool { layers.contains { $0.kind == .time || $0.kind == .countdown } }

    init(id: String = UUID().uuidString, name: String = "Mein Widget", family: WGFamily = .small, background: WGBackgroundKind = .gradient, colors: [UInt32] = [0xFFFFA2, 0xFFFDD5], html: String = "", htmlImage: String? = nil, photoFile: String? = nil, photoURL: String? = nil, layers: [WGLayer] = [], updated: Date = Date(), ai: Bool = true) {
        self.id = id; self.name = name; self.family = family; self.background = background; self.colors = colors
        self.html = html; self.htmlImage = htmlImage; self.photoFile = photoFile; self.photoURL = photoURL
        self.layers = layers; self.updated = updated; self.ai = ai
    }

    /// Tolerant lesen (Server-JSON der KI, ältere Ablagen).
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = (try? c.decode(String.self, forKey: .id)) ?? UUID().uuidString
        name = (try? c.decode(String.self, forKey: .name)) ?? "Mein Widget"
        family = (try? c.decode(WGFamily.self, forKey: .family)) ?? .small
        background = (try? c.decode(WGBackgroundKind.self, forKey: .background)) ?? .html
        colors = (try? c.decode([UInt32].self, forKey: .colors)) ?? []
        html = (try? c.decode(String.self, forKey: .html)) ?? ""
        htmlImage = try? c.decode(String.self, forKey: .htmlImage)
        photoFile = try? c.decode(String.self, forKey: .photoFile)
        photoURL = try? c.decode(String.self, forKey: .photoURL)
        layers = (try? c.decode([WGLayer].self, forKey: .layers)) ?? []
        updated = WGDate.decode(c, .updated) ?? Date()
        ai = (try? c.decode(Bool.self, forKey: .ai)) ?? true
    }

    /// Aus dem „spec“-Text des Servers.
    static func fromSpec(_ spec: String?, id: String? = nil) -> WGWidget? {
        guard let data = spec?.data(using: .utf8), var w = try? JSONDecoder().decode(WGWidget.self, from: data) else { return nil }
        if let id { w.id = id }
        return w
    }
}

/// Datumswerte als ISO-Text mit oder ohne Sekundenbruchteile, oder als Zahl.
enum WGDate {
    static func decode<K: CodingKey>(_ c: KeyedDecodingContainer<K>, _ key: K) -> Date? {
        if let s = try? c.decode(String.self, forKey: key) {
            let f = ISO8601DateFormatter()
            f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
            if let d = f.date(from: s) { return d }
            f.formatOptions = [.withInternetDateTime]
            if let d = f.date(from: s) { return d }
            f.formatOptions = [.withFullDate, .withTime, .withColonSeparatorInTime]
            return f.date(from: s)
        }
        if let n = try? c.decode(Double.self, forKey: key) { return Date(timeIntervalSinceReferenceDate: n) }
        return nil
    }
}

// MARK: - Ablage (App Group, damit die Widget-Erweiterung mitlesen kann)

enum WGStore {
    static let appGroup = "group.com.nilsreimann.strawmind"

    static var folder: URL {
        let base = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: appGroup)
            ?? FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
        let dir = base.appendingPathComponent("WidgetGen", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir
    }

    private static var indexURL: URL { folder.appendingPathComponent("widgets.json") }

    static func load() -> [WGWidget] {
        guard let data = try? Data(contentsOf: indexURL) else { return [] }
        return (try? JSONDecoder().decode([WGWidget].self, from: data)) ?? []
    }

    /// Ein Widget ablegen oder ersetzen (z. B. wenn die KI im Chat eins gebaut hat).
    static func upsert(_ w: WGWidget) {
        var items = load()
        if let i = items.firstIndex(where: { $0.id == w.id }) { items[i] = w } else { items.insert(w, at: 0) }
        save(items)
    }

    static func save(_ items: [WGWidget]) {
        let enc = JSONEncoder()
        enc.dateEncodingStrategy = .iso8601
        if let data = try? enc.encode(items) { try? data.write(to: indexURL, options: .atomic) }
    }

    static func widget(_ id: String?) -> WGWidget? {
        guard let id else { return load().first }
        return load().first { $0.id == id }
    }

    @discardableResult
    static func write(_ data: Data, name: String) -> String {
        try? data.write(to: folder.appendingPathComponent(name), options: .atomic)
        return name
    }

    static func image(_ name: String?) -> UIImage? {
        guard let name else { return nil }
        return UIImage(contentsOfFile: folder.appendingPathComponent(name).path)
    }

    static func remove(_ name: String?) {
        guard let name else { return }
        try? FileManager.default.removeItem(at: folder.appendingPathComponent(name))
    }

    /// Letzter bekannter Akkustand (die App schreibt ihn, falls die Erweiterung ihn nicht lesen kann).
    static var lastBattery: Double? {
        get { let v = UserDefaults(suiteName: appGroup)?.double(forKey: "wg.battery") ?? 0; return v > 0 ? v : nil }
        set { UserDefaults(suiteName: appGroup)?.set(newValue ?? 0, forKey: "wg.battery") }
    }
}

// MARK: - Anzeige

/// Zeichnet ein eigenes Widget – in der App (Editor) und in der Widget-Erweiterung gleich.
struct WGWidgetView: View {
    var widget: WGWidget
    var date: Date = .now
    var battery: Double? = nil
    var html: UIImage? = nil
    var photo: UIImage? = nil
    /// true: Sperrbildschirm-Darstellung ohne eigenen Hintergrund (iOS färbt selbst ein).
    var systemTinted = false

    var body: some View {
        GeometryReader { geo in
            let design = widget.family.designSize
            let scale = min(geo.size.width / design.width, geo.size.height / design.height)
            ZStack {
                if !systemTinted { background }
                ForEach(groups, id: \.0) { pos, layers in
                    VStack(alignment: pos.horizontal, spacing: 2 * scale) {
                        ForEach(layers) { l in layerView(l, scale: scale) }
                    }
                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: pos.alignment)
                    .padding(padding(scale))
                }
            }
            .frame(width: geo.size.width, height: geo.size.height)
        }
    }

    private func padding(_ scale: CGFloat) -> CGFloat {
        switch widget.family {
        case .inline: return 0
        case .circular: return 6 * scale
        case .rectangular: return 6 * scale
        case .extraLarge: return 18 * scale
        default: return 14 * scale
        }
    }

    /// Ebenen nach Position gruppiert, Reihenfolge wie angelegt.
    private var groups: [(WGPosition, [WGLayer])] {
        var order: [WGPosition] = []
        var map: [WGPosition: [WGLayer]] = [:]
        for l in widget.layers {
            if map[l.position] == nil { order.append(l.position) }
            map[l.position, default: []].append(l)
        }
        return order.map { ($0, map[$0] ?? []) }
    }

    @ViewBuilder
    private var background: some View {
        switch widget.background {
        case .color:
            Color(hex: widget.colors.first ?? 0xFFFFFF)
        case .gradient:
            LinearGradient(colors: (widget.colors.isEmpty ? [0xFFFFA2, 0xFFFDD5] : widget.colors).map { Color(hex: $0) }, startPoint: .topLeading, endPoint: .bottomTrailing)
        case .photo:
            if let photo {
                Image(uiImage: photo).resizable().scaledToFill()
            } else {
                Color(hex: 0xFFFDD5).overlay(Image(systemName: "photo").font(.title2.weight(.ultraLight)).foregroundStyle(.black.opacity(0.3)))
            }
        case .html:
            if let html {
                Image(uiImage: html).resizable().scaledToFill()
            } else {
                Color.white.overlay(Image(systemName: "chevron.left.forwardslash.chevron.right").font(.title3.weight(.ultraLight)).foregroundStyle(.black.opacity(0.3)))
            }
        }
    }

    @ViewBuilder
    private func layerView(_ l: WGLayer, scale: CGFloat) -> some View {
        let font = Font.system(size: max(8, l.size * scale), weight: l.fontWeight)
        let color = systemTinted ? Color.primary : l.color.color
        switch l.kind {
        case .time:
            Text(date, format: .dateTime.hour(.twoDigits(amPM: .omitted)).minute(.twoDigits))
                .font(font.monospacedDigit()).foregroundStyle(color)
        case .date:
            Text(date, format: .dateTime.day().month(.wide))
                .font(font).foregroundStyle(color)
        case .weekday:
            Text(date, format: .dateTime.weekday(.wide))
                .font(font).foregroundStyle(color)
        case .week:
            Text("KW \(Calendar(identifier: .iso8601).component(.weekOfYear, from: date))")
                .font(font.monospacedDigit()).foregroundStyle(color)
        case .battery:
            HStack(spacing: 4 * scale) {
                Image(systemName: batterySymbol)
                Text(battery.map { "\(Int(($0 * 100).rounded())) %" } ?? "– %")
            }
            .font(font.monospacedDigit()).foregroundStyle(color)
        case .countdown:
            VStack(alignment: .leading, spacing: 0) {
                if !l.text.isEmpty {
                    Text(l.text).font(.system(size: max(8, l.size * 0.45 * scale), weight: .light)).foregroundStyle(color.opacity(0.8))
                }
                Text(countdown(l.target)).font(font.monospacedDigit()).foregroundStyle(color)
            }
        case .text:
            Text(l.text.isEmpty ? "Text" : l.text)
                .font(font).foregroundStyle(color).multilineTextAlignment(.leading)
        case .greeting:
            Text(greeting).font(font).foregroundStyle(color)
        }
    }

    private var batterySymbol: String {
        guard let b = battery else { return "battery.50percent" }
        return b > 0.85 ? "battery.100percent" : b > 0.6 ? "battery.75percent" : b > 0.35 ? "battery.50percent" : b > 0.15 ? "battery.25percent" : "battery.0percent"
    }

    private var greeting: String {
        let h = Calendar.current.component(.hour, from: date)
        return h < 5 ? "Gute Nacht" : h < 11 ? "Guten Morgen" : h < 17 ? "Hallo" : h < 22 ? "Guten Abend" : "Gute Nacht"
    }

    /// „12 Tage“, „5 Std.“, „Heute“ – ändert sich mit jedem Zeitleisten-Eintrag.
    private func countdown(_ target: Date?) -> String {
        guard let target else { return "–" }
        let s = target.timeIntervalSince(date)
        if s <= 0 { return "Heute" }
        let days = Int(s / 86400)
        if days >= 1 { return days == 1 ? "1 Tag" : "\(days) Tage" }
        let hours = Int(s / 3600)
        if hours >= 1 { return "\(hours) Std." }
        return "\(max(1, Int(s / 60))) Min."
    }
}

/// Platzhalter im HTML ({{date}}, {{weekday}}, {{name}}) ersetzen.
enum WGTokens {
    static func fill(_ html: String, name: String = "", date: Date = .now) -> String {
        let f = DateFormatter()
        f.locale = Locale(identifier: "de_DE")
        f.dateFormat = "d. MMMM"
        let w = DateFormatter()
        w.locale = Locale(identifier: "de_DE")
        w.dateFormat = "EEEE"
        return html
            .replacingOccurrences(of: "{{date}}", with: f.string(from: date))
            .replacingOccurrences(of: "{{weekday}}", with: w.string(from: date))
            .replacingOccurrences(of: "{{name}}", with: name)
    }
}
