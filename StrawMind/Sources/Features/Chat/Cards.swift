import SwiftUI
import QuickLook
import Charts
import MapKit
import AVKit

/// Ergebnis-Karte eines Werkzeugs (Bild, Datei, Timer, Diagramm …).
struct ResultCard: View {
    var card: JSONValue

    var body: some View {
        switch card["type"].string ?? "" {
        case "image": ImageCard(card: card)
        case "video": VideoCard(card: card)
        case "audio", "podcast": AudioCard(card: card)
        case "song": SongCard(card: card)
        case "file": FileCard(card: card)
        case "model3d": FileCard(card: card.merged(["name": card["name"]]))
        case "qr": QRCard(card: card)
        case "timer": TimerCard(card: card)
        case "chart": ChartCard(card: card)
        case "map": MapCard(card: card)
        case "weather": WeatherCard(city: card["city"].string ?? "Hamburg")
        case "app": AppCard(card: card)
        case "survey": SurveyCard(card: card)
        case "plant": PlantCard(card: card)
        case "agent": AgentCard(card: card)
        case "widget": WidgetResultCard(card: card)
        case "sources": SourcesCard(card: card)
        case "memory": SimpleCard(symbol: "brain", title: "Gemerkt", text: card["text"].string ?? "")
        case "note": SimpleCard(symbol: "note.text", title: "Notiz angelegt", text: card["title"].string ?? "")
        case "event": SimpleCard(symbol: "calendar.badge.plus", title: "Termin eingetragen", text: "\(card["title"].string ?? "") · \(card["date"].string ?? "") \(card["time"].string ?? "")")
        default: EmptyView()
        }
    }
}

extension JSONValue {
    func merged(_ extra: [String: JSONValue]) -> JSONValue {
        var o = object
        for (k, v) in extra { o[k] = v }
        return .object(o)
    }
}

/// Gemeinsamer Rahmen der KI-Karten: weiße Fläche mit feiner Linie und weichem Schatten,
/// links ein kleines Symbol-Plättchen (abwechselnd Hellgelb oder Hellrosa, nie gemischt).
struct CardFrame<Content: View>: View {
    @Environment(\.kit) private var kit
    var symbol: String
    var title: String
    var subtitle: String? = nil
    @ViewBuilder var content: Content

    private var warm: Bool { symbol.unicodeScalars.reduce(0) { $0 + Int($1.value) } % 2 == 0 }

    var body: some View {
        let shape = RoundedRectangle(cornerRadius: 20, style: .continuous)
        VStack(alignment: .leading, spacing: Space.m) {
            HStack(spacing: 10) {
                Image(systemName: symbol)
                    .font(.system(size: 14, weight: .regular))
                    .foregroundStyle(warm ? Brand.ink : Brand.berry)
                    .frame(width: 32, height: 32)
                    .background(warm ? Brand.lightYellow : Brand.blush.opacity(0.6), in: RoundedRectangle(cornerRadius: 9, style: .continuous))
                VStack(alignment: .leading, spacing: 1) {
                    Text(title).font(.subheadline.weight(.light)).lineLimit(2)
                    if let subtitle { Text(subtitle).font(.caption).foregroundStyle(Brand.ink3).lineLimit(1) }
                }
                Spacer(minLength: 0)
            }
            content
        }
        .padding(14)
        .background(Color.white, in: shape)
        .overlay(shape.stroke(Brand.line, lineWidth: 0.75))
        .shadow(color: .black.opacity(0.05), radius: 12, y: 4)
        .frame(maxWidth: 520, alignment: .leading)
    }
}

struct SimpleCard: View {
    var symbol: String
    var title: String
    var text: String
    var body: some View {
        CardFrame(symbol: symbol, title: title, subtitle: text) { EmptyView() }
    }
}

struct ImageCard: View {
    @Environment(\.kit) private var kit
    var card: JSONValue
    @State private var fullscreen = false

    var body: some View {
        let url = card["url"].string
        VStack(alignment: .leading, spacing: 8) {
            RemoteImage(url: url, contentMode: .fit)
                .frame(maxWidth: 520, maxHeight: 520)
                .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
                .onTapGesture { fullscreen = true }
            HStack(spacing: Space.l) {
                Text(card["title"].string ?? "Bild").font(.caption).foregroundStyle(.secondary).lineLimit(1)
                Spacer()
                if let url, let u = URL(string: url) {
                    ShareLink(item: u) { Image(systemName: "square.and.arrow.up") }
                }
            }
            .font(.footnote)
        }
        .fullScreenCover(isPresented: $fullscreen) {
            ZStack(alignment: .topTrailing) {
                Color.black.ignoresSafeArea()
                RemoteImage(url: url, contentMode: .fit)
                Button { fullscreen = false } label: { Image(systemName: "xmark").font(.headline.weight(.ultraLight)).frame(width: 44, height: 44) }
                    .buttonStyle(.glass)
                    .buttonBorderShape(.circle)
                    .padding()
            }
        }
    }
}

struct VideoCard: View {
    var card: JSONValue
    var body: some View {
        CardFrame(symbol: "film", title: card["title"].string ?? "Video") {
            if let s = card["url"].string, let u = URL(string: s) {
                VideoPlayer(player: AVPlayer(url: u))
                    .aspectRatio(16 / 9, contentMode: .fit)
                    .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
                ShareLink(item: u) { Label("Teilen", systemImage: "square.and.arrow.up") }.font(.footnote)
            }
        }
    }
}

struct AudioCard: View {
    @Environment(\.kit) private var kit
    var card: JSONValue

    var body: some View {
        let url = card["url"].string ?? ""
        let playing = Speaker.shared.playingURL == url
        CardFrame(symbol: card["type"].string == "podcast" ? "mic.fill" : "waveform", title: card["title"].string ?? "Audio", subtitle: card["voice"].string.map { "Stimme: \($0.capitalized)" } ?? card["mood"].string.map { "Stimmung: \($0)" }) {
            HStack(spacing: Space.m) {
                Button { Speaker.shared.play(url: url) } label: {
                    Image(systemName: playing ? "pause.fill" : "play.fill").font(.title3).frame(width: 48, height: 48)
                }
                .buttonStyle(.glassProminent)
                .buttonBorderShape(.circle)
                .tint(kit.accent)
                WaveformBars(active: playing)
                if let u = URL(string: url) { ShareLink(item: u) { Image(systemName: "square.and.arrow.up") } }
            }
        }
    }
}

/// Dekorative Pegelanzeige.
struct WaveformBars: View {
    @Environment(\.kit) private var kit
    var active: Bool
    var body: some View {
        TimelineView(.animation(minimumInterval: 0.1, paused: !active)) { ctx in
            let t = ctx.date.timeIntervalSinceReferenceDate
            HStack(alignment: .center, spacing: 3) {
                ForEach(0..<28, id: \.self) { i in
                    let base = 0.3 + 0.7 * abs(sin(Double(i) * 0.7))
                    let wobble = active ? 0.35 * abs(sin(t * 6 + Double(i))) : 0
                    Capsule().fill(kit.gradient).frame(width: 3, height: 6 + 26 * min(1, base * 0.7 + wobble))
                }
            }
            .frame(height: 34)
        }
    }
}

struct SongCard: View {
    var card: JSONValue
    var body: some View {
        CardFrame(symbol: "music.note", title: card["title"].string ?? "Song", subtitle: "\(card["bpm"].int ?? 90) BPM · \(card["notes"].array.count) Noten") {
            if let lyrics = card["lyrics"].string { Text(lyrics).font(.callout).lineLimit(8) }
            SongPlayerButton(card: card)
        }
    }
}

/// Spielt die Melodie mit einem einfachen Synthesizer (AVAudioEngine) zur Stimme.
struct SongPlayerButton: View {
    @Environment(\.kit) private var kit
    var card: JSONValue
    @State private var synth = MelodySynth()

    var body: some View {
        Button {
            if synth.playing { synth.stop() } else {
                synth.play(notes: card["notes"].array.map { ($0["note"].string ?? "R", $0["beats"].double ?? 1) }, bpm: card["bpm"].double ?? 90)
                if let v = card["voice_url"].string { Speaker.shared.play(url: v) }
            }
        } label: {
            Label(synth.playing ? "Stopp" : "Abspielen", systemImage: synth.playing ? "stop.fill" : "play.fill")
        }
        .buttonStyle(.glassProminent)
        .tint(kit.accent)
    }
}

struct FileCard: View {
    var card: JSONValue
    @State private var preview: URL?
    @State private var loading = false
    @State private var error: String?

    var body: some View {
        let name = card["name"].string ?? "Datei"
        CardFrame(symbol: FileKind.symbol(for: name), title: name, subtitle: FileKind.size(card["size"].int)) {
            HStack(spacing: Space.m) {
                Button {
                    Task {
                        loading = true
                        do { preview = try await FileLoader.download(fileId: card["file_id"].string, name: name) } catch { self.error = error.localizedDescription }
                        loading = false
                    }
                } label: {
                    HStack { if loading { ProgressView() }; Text("Öffnen") }
                }
                .buttonStyle(.glass)
                if let error { Text(error).font(.caption).foregroundStyle(Brand.berry) }
            }
        }
        .quickLookPreview($preview)
    }
}

struct QRCard: View {
    var card: JSONValue
    var body: some View {
        let data = card["data"].string ?? ""
        CardFrame(symbol: "qrcode", title: card["label"].string ?? "QR-Code", subtitle: card["tracked"].bool == true ? "Mit Scan-Zähler" : data) {
            if let img = QRCode.image(for: data) {
                Image(uiImage: img).interpolation(.none).resizable().scaledToFit().frame(maxWidth: 200)
                    .padding(10).background(.white, in: RoundedRectangle(cornerRadius: 12))
                ShareLink(item: Image(uiImage: img), preview: SharePreview("QR-Code", image: Image(uiImage: img))) { Label("Teilen", systemImage: "square.and.arrow.up") }
                    .font(.footnote)
            }
        }
    }
}

/// Timer, Wecker und Stoppuhr – laufen lokal, mit Mitteilung beim Ablauf.
struct TimerCard: View {
    @Environment(\.kit) private var kit
    var card: JSONValue
    @State private var start: Date?
    @State private var running = false
    @State private var id = UUID().uuidString

    var body: some View {
        let kind = card["kind"].string ?? "timer"
        CardFrame(symbol: kind == "alarm" ? "alarm" : kind == "stopwatch" ? "stopwatch" : "timer", title: card["label"].string ?? "Timer", subtitle: kind == "alarm" ? "Wecker um \(card["time"].string ?? "")" : nil) {
            TimelineView(.periodic(from: .now, by: 0.5)) { ctx in
                Text(display(now: ctx.date, kind: kind))
                    .font(.system(size: 44, weight: .ultraLight, design: .rounded).monospacedDigit())
                    .contentTransition(.numericText())
            }
            HStack {
                Button(running ? "Stopp" : "Start") { toggle(kind: kind) }
                    .buttonStyle(.glassProminent).tint(Brand.ink)
                Button("Zurücksetzen") { reset() }.buttonStyle(.glass)
            }
        }
        .onAppear { if start == nil { toggle(kind: kind) } }
    }

    private var seconds: Double { card["seconds"].double ?? 60 }

    private func display(now: Date, kind: String) -> String {
        guard let start, running else {
            return kind == "stopwatch" ? "00:00" : kind == "alarm" ? (card["time"].string ?? "--:--") : format(seconds)
        }
        let elapsed = now.timeIntervalSince(start)
        switch kind {
        case "stopwatch": return format(elapsed)
        case "alarm": return card["time"].string ?? "--:--"
        default: return format(max(0, seconds - elapsed))
        }
    }

    private func format(_ s: Double) -> String {
        let t = Int(s.rounded(.up))
        return t >= 3600 ? String(format: "%d:%02d:%02d", t / 3600, (t % 3600) / 60, t % 60) : String(format: "%02d:%02d", t / 60, t % 60)
    }

    private func toggle(kind: String) {
        if running { reset(); return }
        start = Date()
        running = true
        switch kind {
        case "timer":
            Task { await Notifier.schedule(id: id, title: card["label"].string ?? "Timer", body: "Die Zeit ist um.", after: seconds) }
        case "alarm":
            if let t = card["time"].string, let fire = nextDate(for: t) {
                Task { await Notifier.schedule(id: id, title: card["label"].string ?? "Wecker", body: "Es ist \(t) Uhr.", after: fire.timeIntervalSinceNow) }
            }
        default: break
        }
    }

    private func reset() {
        running = false
        start = nil
        Notifier.cancel(id: id)
    }

    private func nextDate(for time: String) -> Date? {
        let p = time.split(separator: ":").compactMap { Int($0) }
        guard p.count == 2 else { return nil }
        var d = Calendar.current.date(bySettingHour: p[0], minute: p[1], second: 0, of: Date())
        if let x = d, x < Date() { d = Calendar.current.date(byAdding: .day, value: 1, to: x) }
        return d
    }
}

struct ChartCard: View {
    @Environment(\.kit) private var kit
    var card: JSONValue

    private struct Point: Identifiable {
        var id: String { "\(series)-\(label)" }
        var series: String
        var label: String
        var value: Double
    }

    var body: some View {
        let labels = card["labels"].array.compactMap(\.string)
        let points: [Point] = card["series"].array.flatMap { s in
            s["values"].array.enumerated().compactMap { i, v in
                i < labels.count ? Point(series: s["name"].string ?? "Werte", label: labels[i], value: v.double ?? 0) : nil
            }
        }
        let type = card["chart"].string ?? "bar"
        CardFrame(symbol: type == "pie" ? "chart.pie.fill" : type == "line" ? "chart.xyaxis.line" : "chart.bar.fill", title: card["title"].string ?? "Diagramm", subtitle: card["unit"].string) {
            Chart(points) { p in
                switch type {
                case "line":
                    LineMark(x: .value("X", p.label), y: .value("Wert", p.value))
                        .foregroundStyle(by: .value("Reihe", p.series))
                        .interpolationMethod(.catmullRom)
                    AreaMark(x: .value("X", p.label), y: .value("Wert", p.value))
                        .foregroundStyle(kit.accent.opacity(0.15))
                case "pie":
                    SectorMark(angle: .value("Wert", p.value), innerRadius: .ratio(0.55), angularInset: 1.5)
                        .foregroundStyle(by: .value("X", p.label))
                default:
                    BarMark(x: .value("X", p.label), y: .value("Wert", p.value))
                        .foregroundStyle(by: .value("Reihe", p.series))
                }
            }
            .chartForegroundStyleScale(range: [Brand.magenta, Brand.yellow, Brand.rose, Brand.berry, Brand.candy, Brand.lilac])
            .frame(height: 220)
        }
    }
}

struct MapCard: View {
    var card: JSONValue
    var body: some View {
        let coord = CLLocationCoordinate2D(latitude: card["lat"].double ?? 53.55, longitude: card["lng"].double ?? 10.0)
        let title = card["title"].string ?? "Ort"
        CardFrame(symbol: "map.fill", title: title) {
            Map(initialPosition: .region(MKCoordinateRegion(center: coord, latitudinalMeters: 4000, longitudinalMeters: 4000))) {
                Marker(title, coordinate: coord)
            }
            .frame(height: 200)
            .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
            Button {
                let item = MKMapItem(location: CLLocation(latitude: coord.latitude, longitude: coord.longitude), address: nil)
                item.name = title
                item.openInMaps()
            } label: { Label("In Karten öffnen", systemImage: "arrow.up.right.square") }
            .font(.footnote)
        }
    }
}

struct WeatherCard: View {
    @Environment(\.kit) private var kit
    var city: String
    @State private var weather: WeatherNow?
    @State private var error: String?

    var body: some View {
        CardFrame(symbol: weather.map { WeatherService.symbol($0.code) } ?? "cloud.sun", title: weather?.place ?? city, subtitle: weather.map { WeatherService.text($0.code) }) {
            if let w = weather {
                HStack(alignment: .firstTextBaseline) {
                    Text("\(Int(w.temperature.rounded()))°").font(.system(size: 48, weight: .ultraLight, design: .rounded))
                    Text("Wind \(Int(w.wind.rounded())) km/h").font(.subheadline).foregroundStyle(.secondary)
                }
                HStack(spacing: 0) {
                    ForEach(w.daily.prefix(5)) { d in
                        VStack(spacing: 4) {
                            Text(dayName(d.date)).font(.caption2).foregroundStyle(.secondary)
                            Image(systemName: WeatherService.symbol(d.code)).symbolRenderingMode(.multicolor)
                            Text("\(Int(d.max.rounded()))°").font(.caption.weight(.ultraLight))
                        }
                        .frame(maxWidth: .infinity)
                    }
                }
            } else if let error {
                Text(error).font(.caption).foregroundStyle(.secondary)
            } else {
                ProgressView()
            }
        }
        .task {
            do { weather = try await WeatherService.load(city: city) } catch { self.error = error.localizedDescription }
        }
    }

    private func dayName(_ iso: String) -> String {
        let f = DateFormatter()
        f.dateFormat = "yyyy-MM-dd"
        guard let d = f.date(from: iso) else { return "" }
        f.locale = Locale(identifier: "de_DE")
        f.dateFormat = "EE"
        return f.string(from: d)
    }
}

struct AppCard: View {
    @Environment(\.kit) private var kit
    var card: JSONValue
    @State private var open = false

    var body: some View {
        CardFrame(symbol: "app.badge.fill", title: card["title"].string ?? "App", subtitle: card["published"].bool == true ? "Öffentlich geteilt" : "Privat") {
            if let d = card["description"].string { Text(d).font(.callout) }
            HStack {
                Button { open = true } label: { Label("Öffnen", systemImage: "play.fill") }
                    .buttonStyle(.glassProminent).tint(kit.accent)
                if let p = card["public_url"].string, card["published"].bool == true, let u = URL(string: p) {
                    ShareLink(item: u) { Label("Link teilen", systemImage: "square.and.arrow.up") }.buttonStyle(.glass)
                }
            }
        }
        .fullScreenCover(isPresented: $open) {
            WebAppSheet(title: card["title"].string ?? "App", url: card["url"].string ?? "")
        }
    }
}

struct SurveyCard: View {
    var card: JSONValue
    var body: some View {
        CardFrame(symbol: "list.bullet.clipboard", title: card["title"].string ?? "Umfrage", subtitle: "\(card["questions"].int ?? 0) Fragen · Code \(card["code"].string ?? "")") {
            if let s = card["url"].string, let u = URL(string: s) {
                ShareLink(item: u) { Label("Link teilen", systemImage: "square.and.arrow.up") }.buttonStyle(.glass)
            }
        }
    }
}

struct PlantCard: View {
    var card: JSONValue
    var body: some View {
        let identified = card["identified"].bool != false
        CardFrame(symbol: "leaf.fill", title: identified ? (card["name"].string ?? "Pflanze") : "Keine Pflanze erkannt", subtitle: card["scientific"].string) {
            if identified {
                if let c = card["confidence"].double {
                    ProgressView(value: min(1, c > 1 ? c / 100 : c)) { Text("Sicherheit").font(.caption) }
                }
                Grid(alignment: .leading, horizontalSpacing: 12, verticalSpacing: 6) {
                    row("drop.fill", "Wasser", card["water"].string)
                    row("sun.max.fill", "Licht", card["light"].string)
                    row("thermometer.medium", "Temperatur", card["temperature"].string)
                    row("leaf.arrow.triangle.circlepath", "Erde", card["soil"].string)
                    row("exclamationmark.triangle.fill", "Giftig", card["toxic"].string)
                }
                .font(.callout)
            }
        }
    }

    @ViewBuilder
    private func row(_ symbol: String, _ label: String, _ value: String?) -> some View {
        if let value, !value.isEmpty {
            GridRow {
                Image(systemName: symbol).foregroundStyle(.secondary)
                Text(label).foregroundStyle(.secondary)
                Text(value)
            }
        }
    }
}

struct AgentCard: View {
    @Environment(AppModel.self) private var app
    @Environment(\.kit) private var kit
    var card: JSONValue
    var body: some View {
        let state = AgentState(rawValue: card["status"].string ?? "") ?? .queued
        CardFrame(symbol: "brain.head.profile", title: card["title"].string ?? "Agent", subtitle: state == .done ? "Fertig" : "Arbeitet im Agent-Tab weiter") {
            Button {
                app.tab = .agent
                app.openAgentId = card["task_id"].string
            } label: { Label(state == .done ? "Ergebnis ansehen" : "Fortschritt ansehen", systemImage: "arrow.right.circle.fill") }
            .buttonStyle(.glassProminent).tint(kit.accent)
        }
    }
}

struct SourcesCard: View {
    var card: JSONValue
    var body: some View {
        CardFrame(symbol: "link", title: "Quellen", subtitle: card["query"].string) {
            VStack(alignment: .leading, spacing: 6) {
                ForEach(Array(card["sources"].array.prefix(6).enumerated()), id: \.offset) { i, s in
                    if let u = URL(string: s["url"].string ?? "") {
                        Link(destination: u) {
                            HStack(spacing: 8) {
                                Text("\(i + 1)").font(.caption2.weight(.ultraLight)).frame(width: 18, height: 18).background(Brand.line, in: Circle())
                                Text(s["title"].string ?? u.host() ?? "Quelle").font(.callout).lineLimit(1)
                            }
                        }
                    }
                }
            }
        }
    }
}
