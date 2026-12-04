import SwiftUI
import AVFoundation

// MARK: - Wiedergabe

/// Spielt Songs (MP3) ab, mit Fortschritt und Spulen. Eine Wiedergabe zur Zeit in der ganzen App.
@MainActor
@Observable
final class MusicPlayer {
    static let shared = MusicPlayer()
    private(set) var url: String?
    private(set) var playing = false
    private(set) var loading = false
    var time: Double = 0
    var duration: Double = 0
    private var player: AVPlayer?
    private var timeObserver: Any?
    private var endObserver: NSObjectProtocol?

    func isCurrent(_ u: String) -> Bool { !u.isEmpty && url == u }

    func toggle(_ urlString: String, duration hint: Double = 0) {
        if url == urlString, let player {
            if playing { player.pause() } else { player.play() }
            playing.toggle()
            return
        }
        stop()
        guard let u = URL(string: urlString) else { return }
        Speaker.shared.stop()
        try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .default)
        try? AVAudioSession.sharedInstance().setActive(true)
        let item = AVPlayerItem(url: u)
        let p = AVPlayer(playerItem: item)
        player = p
        url = urlString
        duration = hint
        time = 0
        loading = true
        timeObserver = p.addPeriodicTimeObserver(forInterval: CMTime(seconds: 0.25, preferredTimescale: 600), queue: .main) { [weak self] t in
            MainActor.assumeIsolated {
                guard let self else { return }
                self.time = t.seconds.isFinite ? t.seconds : 0
                if let d = self.player?.currentItem?.duration.seconds, d.isFinite, d > 0 { self.duration = d }
                if self.time > 0 { self.loading = false }
            }
        }
        endObserver = NotificationCenter.default.addObserver(forName: .AVPlayerItemDidPlayToEndTime, object: item, queue: .main) { [weak self] _ in
            MainActor.assumeIsolated {
                self?.player?.seek(to: .zero)
                self?.player?.pause()
                self?.playing = false
                self?.time = 0
            }
        }
        p.play()
        playing = true
    }

    func seek(_ fraction: Double) {
        guard let player, duration > 0 else { return }
        let target = max(0, min(1, fraction)) * duration
        time = target
        player.seek(to: CMTime(seconds: target, preferredTimescale: 600))
    }

    func stop() {
        if let timeObserver { player?.removeTimeObserver(timeObserver) }
        if let endObserver { NotificationCenter.default.removeObserver(endObserver) }
        timeObserver = nil
        endObserver = nil
        player?.pause()
        player = nil
        url = nil
        playing = false
        loading = false
        time = 0
    }

    static func format(_ s: Double) -> String {
        guard s.isFinite, s > 0 else { return "0:00" }
        let v = Int(s.rounded())
        return "\(v / 60):" + String(format: "%02d", v % 60)
    }
}

/// Wellenform eines Songs: gespielte Balken im warmen Logo-Verlauf, der Rest grau. Tippen oder Ziehen spult.
struct MusicWave: View {
    var seed: String
    var progress: Double
    var active: Bool
    var onSeek: ((Double) -> Void)? = nil

    private static let warm = LinearGradient(colors: [Brand.gold, Brand.orange, Brand.magenta], startPoint: .bottom, endPoint: .top)

    var body: some View {
        GeometryReader { geo in
            let count = max(18, Int(geo.size.width / 6))
            TimelineView(.animation(minimumInterval: 0.08, paused: !active)) { ctx in
                let t = ctx.date.timeIntervalSinceReferenceDate
                HStack(alignment: .center, spacing: 2) {
                    ForEach(0..<count, id: \.self) { i in
                        let base = Self.level(seed: seed, i: i)
                        let wobble = active ? 0.10 * sin(t * 5 + Double(i) * 0.8) : 0
                        let played = Double(i) / Double(count) < progress
                        Capsule()
                            .fill(played ? AnyShapeStyle(Self.warm) : AnyShapeStyle(Brand.ink.opacity(0.13)))
                            .frame(maxWidth: .infinity)
                            .frame(height: max(4, geo.size.height * min(1, base + wobble)))
                    }
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
            }
            .contentShape(Rectangle())
            .gesture(DragGesture(minimumDistance: 0).onEnded { v in
                guard geo.size.width > 0 else { return }
                onSeek?(min(1, max(0, v.location.x / geo.size.width)))
            })
        }
    }

    /// Feste, aus dem Titel abgeleitete Balkenhöhen (sieht wie eine echte Wellenform aus).
    static func level(seed: String, i: Int) -> Double {
        var h: UInt64 = 1469598103934665603
        for b in seed.utf8 { h = (h ^ UInt64(b)) &* 1099511628211 }
        h = (h ^ UInt64(i &* 7919 &+ 17)) &* 1099511628211
        h ^= h >> 29
        let r = Double(h % 1000) / 1000
        let env = 0.55 + 0.45 * abs(sin(Double(i) * 0.21 + r * 0.6))
        return 0.18 + 0.78 * (0.45 * r + 0.55 * env) * env
    }
}

/// Abspielzeile: runder Knopf, Wellenform, Zeit.
struct MusicPlayerRow: View {
    @Environment(\.kit) private var kit
    var url: String
    var seed: String
    var duration: Double

    var body: some View {
        let player = MusicPlayer.shared
        let current = player.isCurrent(url)
        let total = current && player.duration > 0 ? player.duration : duration
        let progress = current && total > 0 ? player.time / total : 0
        HStack(spacing: Space.m) {
            Button { player.toggle(url, duration: duration) } label: {
                ZStack {
                    if current && player.loading { ProgressView().tint(kit.onAccent) } else {
                        Image(systemName: current && player.playing ? "pause.fill" : "play.fill").font(.title3)
                    }
                }
                .frame(width: Pad.s(46), height: Pad.s(46))
            }
            .buttonStyle(.glassProminent)
            .buttonBorderShape(.circle)
            .tint(kit.accent)
            .disabled(url.isEmpty)
            .accessibilityLabel(current && player.playing ? "Pause" : "Abspielen")
            VStack(alignment: .leading, spacing: 4) {
                MusicWave(seed: seed, progress: progress, active: current && player.playing) { f in
                    if current { player.seek(f) }
                }
                .frame(height: Pad.s(34))
                HStack {
                    Text(MusicPlayer.format(current ? player.time : 0))
                    Spacer()
                    Text(MusicPlayer.format(total))
                }
                .font(.caption2.monospacedDigit())
                .foregroundStyle(Brand.ink3)
            }
        }
    }
}

// MARK: - Karte im Chat, Agenten und in den Medien

/// Karte für einen echten Song (Typ „music“, MP3 von Google Lyria).
struct MusicCard: View {
    var card: JSONValue
    @State private var showLyrics = false

    init(card: JSONValue) { self.card = card }

    init(item: MediaItem) {
        var o: [String: JSONValue] = ["type": .string("music"), "title": .string(item.title ?? "Song"), "url": .string(item.url ?? "")]
        for k in ["style", "mood", "lyrics", "instrumental", "duration"] { if let v = item.meta?[k], v != .null { o[k] = v } }
        self.card = .object(o)
    }

    var body: some View {
        let url = card["url"].string ?? ""
        let title = card["title"].string ?? "Song"
        let instrumental = card["instrumental"].bool ?? false
        let duration = card["duration"].double ?? 0
        let subtitle = [card["style"].string ?? "", instrumental ? "Instrumental" : "Mit Gesang", duration > 0 ? MusicPlayer.format(duration) : ""]
            .filter { !$0.isEmpty }.joined(separator: " · ")
        CardFrame(symbol: "music.note", title: title, subtitle: subtitle) {
            MusicPlayerRow(url: url, seed: title + url, duration: duration)
            HStack(spacing: Space.l) {
                if let lyrics = card["lyrics"].string, !lyrics.isEmpty, !instrumental {
                    Button { withAnimation(.snappy) { showLyrics.toggle() } } label: {
                        Label(showLyrics ? "Songtext ausblenden" : "Songtext", systemImage: "text.quote")
                    }
                }
                Spacer(minLength: 0)
                if let u = URL(string: url), !url.isEmpty {
                    ShareLink(item: u, subject: Text(title)) { Label("Teilen", systemImage: "square.and.arrow.up") }
                }
            }
            .font(.subheadline.weight(.thin))
            .foregroundStyle(Brand.ink)
            .buttonStyle(.borderless)
            if showLyrics, let lyrics = card["lyrics"].string {
                Text(lyrics).font(.callout).foregroundStyle(Brand.ink2).textSelection(.enabled)
                    .transition(.opacity.combined(with: .move(edge: .top)))
            }
        }
    }
}

// MARK: - StrawSound

/// Eigene Songs als MP3: Idee, Stil, Stimmung, Songtext (selbst oder von der KI), Länge.
struct SoundAppView: View {
    @Environment(AppModel.self) private var app
    @Environment(\.kit) private var kit
    @State private var options: JSONValue = .null
    @State private var title = ""
    @State private var idea = ""
    @State private var style = "Pop"
    @State private var mood = "fröhlich"
    @State private var instrumental = false
    @State private var lyrics = ""
    @State private var lyricsOpen = false
    @State private var duration: Double = 60
    @State private var items: [MediaItem] = []
    @State private var busy = false
    @State private var lyricsBusy = false
    @State private var error: String?
    @State private var info: String?
    @State private var loaded = false

    private var allowed: Bool { options["allowed"].bool ?? false }
    private var maxSeconds: Double { Double(options["max_seconds"].int ?? 60) }
    private var units: Int { options["units"].int ?? 100 }
    private var styles: [String] { options["styles"].array.compactMap(\.string).nonEmpty ?? ["Pop", "Lo-Fi", "Rock", "Elektro", "Hip-Hop", "Synthwave", "Ambient", "Klassik", "Filmmusik", "Jazz", "Kinderlied", "Akustik"] }
    private var moods: [String] { options["moods"].array.compactMap(\.string).nonEmpty ?? ["fröhlich", "ruhig", "traurig", "episch", "verträumt", "energiegeladen"] }
    private var pendingIds: [String] { items.filter { $0.meta?["status"].string == "pending" }.map(\.id) }

    var body: some View {
        ZStack {
            StyleBackground()
            ScrollView {
                if Pad.isPad {
                    HStack(alignment: .top, spacing: Space.xl) {
                        composer.frame(width: 430)
                        library.frame(maxWidth: .infinity)
                    }
                    .padding(Space.xl)
                } else {
                    VStack(alignment: .leading, spacing: Space.xl) {
                        composer
                        library
                    }
                    .padding(Space.l)
                    .readableWidth(680)
                }
            }
        }
        .task { await load() }
        .task(id: pendingIds) { await poll() }
        .refreshable { await load() }
    }

    // MARK: Erstellen

    private var composer: some View {
        VStack(alignment: .leading, spacing: Space.l) {
            HStack(spacing: Space.m) {
                GlassAppTile(symbol: "music.note", style: TileStyle(colors: [Brand.gold, Brand.orange], symbol: .white), size: Pad.s(48))
                VStack(alignment: .leading, spacing: 2) {
                    Text("Neuer Song").font(.title3.weight(.thin))
                    Text("Echte Musik als MP3 – mit Gesang oder instrumental").font(.caption).foregroundStyle(Brand.ink3)
                }
            }
            if loaded && !allowed {
                Banner(kind: .warning, text: options["kids"].bool == true ? "Musik ist im Kindermodus ausgeschaltet." : "Songs gibt es ab dem Plus-Plan.",
                       action: options["kids"].bool == true ? nil : (title: "Pläne", run: { app.showPaywall = true }))
            }
            VStack(alignment: .leading, spacing: Space.s) {
                TextField("Titel (optional)", text: $title)
                    .padding(.horizontal, 14).frame(height: Pad.s(44))
                    .background(Brand.fill, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                TextField("Worum geht es? z. B. Sommerabend an der Elbe", text: $idea, axis: .vertical)
                    .lineLimit(2...5)
                    .padding(14)
                    .background(Brand.fill, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            }
            SectionLabel(text: "Stil")
            ChoiceChips(options: styles, selection: $style)
            SectionLabel(text: "Stimmung")
            ChoiceChips(options: moods, selection: $mood)
            Toggle(isOn: $instrumental.animation(.snappy)) {
                Label("Instrumental (ohne Gesang)", systemImage: "pianokeys")
            }
            .tint(kit.accent)
            if !instrumental {
                VStack(alignment: .leading, spacing: Space.s) {
                    Button { withAnimation(.snappy) { lyricsOpen.toggle() } } label: {
                        HStack {
                            Label(lyrics.trimmed.isEmpty ? "Songtext (optional – sonst schreibt ihn die KI)" : "Songtext", systemImage: "text.quote")
                            Spacer()
                            Image(systemName: lyricsOpen ? "chevron.up" : "chevron.down").font(.caption)
                        }
                    }
                    .buttonStyle(.plain)
                    if lyricsOpen {
                        TextEditor(text: $lyrics)
                            .font(.callout)
                            .frame(minHeight: 150)
                            .scrollContentBackground(.hidden)
                            .padding(8)
                            .background(Brand.fill, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                        Button { Task { await writeLyrics() } } label: {
                            HStack(spacing: 6) {
                                if lyricsBusy { ProgressView() } else { Image(systemName: "sparkles") }
                                Text("Songtext von der KI · 2 E")
                            }
                        }
                        .buttonStyle(.glass)
                        .disabled(lyricsBusy || (idea.trimmed.isEmpty && title.trimmed.isEmpty))
                        Text("Gliedere mit [Verse], [Chorus] und [Bridge].").font(.caption).foregroundStyle(Brand.ink3)
                    }
                }
            }
            VStack(alignment: .leading, spacing: 4) {
                HStack {
                    Text("Länge").font(.subheadline)
                    Spacer()
                    Text(MusicPlayer.format(duration)).font(.subheadline.monospacedDigit()).foregroundStyle(Brand.ink2)
                }
                Slider(value: $duration, in: 15...max(30, maxSeconds), step: 15).tint(kit.accent)
                if maxSeconds < 180 { Text("Bis \(MusicPlayer.format(maxSeconds)) in deinem Plan, bis 3:00 ab Pro.").font(.caption).foregroundStyle(Brand.ink3) }
            }
            if let error { Banner(kind: .error, text: error) }
            if let info { Banner(kind: .info, text: info) }
            Button { Task { await create() } } label: {
                HStack(spacing: 8) {
                    if busy { ProgressView().tint(kit.onAccent) } else { Image(systemName: "music.note") }
                    Text("Song erstellen · \(units) E").font(.headline.weight(.regular))
                }
                .frame(maxWidth: .infinity)
                .frame(height: Pad.s(46))
            }
            .buttonStyle(.glassProminent)
            .tint(kit.accent)
            .disabled(busy || !allowed || (idea.trimmed.isEmpty && title.trimmed.isEmpty && lyrics.trimmed.isEmpty))
            Text("Die KI komponiert etwa eine Minute. Du kannst die App solange weiter nutzen. Fehlgeschlagene Songs kosten nichts.")
                .font(.caption).foregroundStyle(Brand.ink3)
        }
        .strawCard()
        .onChange(of: maxSeconds) { _, m in duration = min(duration, m) }
    }

    // MARK: Bibliothek

    private var library: some View {
        VStack(alignment: .leading, spacing: Space.m) {
            SectionLabel(text: "Meine Songs")
            if items.isEmpty && loaded {
                EmptyStateView(symbol: "music.note.list", title: "Noch keine Songs", text: "Beschreibe oben deine Idee. Songs aus dem Chat und vom Agenten landen auch hier.")
            }
            ForEach(items) { m in
                songRow(m)
                    .contextMenu {
                        if let u = m.url, let url = URL(string: u), !u.isEmpty { ShareLink(item: url) { Label("Teilen", systemImage: "square.and.arrow.up") } }
                        if let l = m.meta?["lyrics"].string, !l.isEmpty {
                            Button { UIPasteboard.general.string = l } label: { Label("Songtext kopieren", systemImage: "doc.on.doc") }
                        }
                        Button(role: .destructive) { Task { await delete(m) } } label: { Label("Löschen", systemImage: "trash") }
                    }
            }
        }
    }

    @ViewBuilder
    private func songRow(_ m: MediaItem) -> some View {
        switch m.meta?["status"].string ?? "done" {
        case "pending":
            HStack(spacing: Space.m) {
                ProgressView().frame(width: Pad.s(46), height: Pad.s(46))
                VStack(alignment: .leading, spacing: 4) {
                    Text(m.title ?? "Song").font(.headline.weight(.thin)).lineLimit(1)
                    Text("Wird komponiert … etwa eine Minute").font(.caption).foregroundStyle(Brand.ink3)
                    MusicWave(seed: (m.title ?? "") + m.id, progress: 0, active: true).frame(height: 22).opacity(0.6)
                }
            }
            .strawCard(padding: 14)
        case "failed":
            VStack(alignment: .leading, spacing: 6) {
                Text(m.title ?? "Song").font(.headline.weight(.thin))
                Banner(kind: .error, text: m.meta?["error"].string ?? "Der Song konnte nicht erstellt werden. Es wurden keine Einheiten berechnet.",
                       action: (title: "Entfernen", run: { Task { await delete(m) } }))
            }
            .strawCard(padding: 14)
        default:
            MusicCard(item: m)
        }
    }

    // MARK: Daten

    private func load() async {
        if app.isDemo {
            options = .object(["allowed": .bool(true), "units": .number(100), "max_seconds": .number(180)])
            items = DemoData.music
            loaded = true
            return
        }
        async let o = try? API.shared.call("music/options")
        async let l: [MediaItem]? = try? API.shared.get("music/list", ["limit": 60], key: "items")
        if let v = await o { options = v }
        if let v = await l { items = v }
        duration = min(duration, maxSeconds)
        loaded = true
    }

    private func poll() async {
        guard !app.isDemo, !pendingIds.isEmpty else { return }
        while !Task.isCancelled && !pendingIds.isEmpty {
            try? await Task.sleep(for: .seconds(5))
            for id in pendingIds {
                if let r = try? await API.shared.call("music/status", ["id": id]), let m = r["item"].decode(MediaItem.self),
                   let i = items.firstIndex(where: { $0.id == id }) {
                    items[i] = m
                    if m.meta?["status"].string == "done" { info = "„\(m.title ?? "Song")“ ist fertig." }
                }
            }
        }
    }

    private func create() async {
        error = nil
        info = nil
        busy = true
        defer { busy = false }
        var body: [String: Any] = ["title": title.trimmed, "prompt": idea.trimmed, "style": style, "mood": mood, "instrumental": instrumental, "duration": Int(duration)]
        if !instrumental && !lyrics.trimmed.isEmpty { body["lyrics"] = lyrics }
        if app.isDemo {
            items.insert(MediaItem(id: UUID().uuidString, kind: "music", title: title.trimmed.isEmpty ? (idea.trimmed.isEmpty ? style : idea.trimmed) : title.trimmed, prompt: idea, url: nil, mime: nil,
                                   meta: .object(["status": .string("pending"), "style": .string(style)]), created_date: ISO.string()), at: 0)
            return
        }
        do {
            let r = try await API.shared.call("music/create", body)
            if let m = r["item"].decode(MediaItem.self) { items.insert(m, at: 0) }
            title = ""
            idea = ""
            lyrics = ""
            info = "Dein Song wird komponiert. Er erscheint unten, sobald er fertig ist."
        } catch let e as APIError {
            error = e.message
            if e.isLimit { app.showPaywall = e.code == "plan" }
        } catch {
            self.error = error.localizedDescription
        }
    }

    private func writeLyrics() async {
        lyricsBusy = true
        defer { lyricsBusy = false }
        let topic = [title.trimmed, idea.trimmed, "Stil: \(style)", "Stimmung: \(mood)"].filter { !$0.isEmpty }.joined(separator: "\n")
        do {
            let r = try await Assist.run(app: "music", task: "lyrics", text: topic, demo: app.isDemo)
            if let t = r["text"].string { lyrics = t }
        } catch { self.error = error.localizedDescription }
    }

    private func delete(_ m: MediaItem) async {
        if MusicPlayer.shared.isCurrent(m.url ?? "") { MusicPlayer.shared.stop() }
        items.removeAll { $0.id == m.id }
        if !app.isDemo { _ = try? await API.shared.call("media/delete", ["id": m.id]) }
    }
}

/// Auswahl-Chips (eine Option aktiv).
struct ChoiceChips: View {
    @Environment(\.kit) private var kit
    var options: [String]
    @Binding var selection: String

    var body: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                ForEach(options, id: \.self) { o in
                    Button { withAnimation(.snappy) { selection = o } } label: {
                        Text(o).font(.subheadline.weight(.thin))
                            .padding(.horizontal, 13).padding(.vertical, 8)
                            .foregroundStyle(selection == o ? kit.onAccent : Brand.ink)
                            .background(selection == o ? AnyShapeStyle(kit.gradient) : AnyShapeStyle(Brand.fill), in: Capsule())
                    }
                    .buttonStyle(.plain)
                }
            }
        }
        .scrollClipDisabled()
    }
}

extension Array {
    /// nil, wenn leer – praktisch für Standardwerte.
    var nonEmpty: [Element]? { isEmpty ? nil : self }
}
