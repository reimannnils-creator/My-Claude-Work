import SwiftUI

/// Apps-Tab: alle Straw-Apps und Studio-Bereiche als Liquid-Glass-Kacheln.
struct AppsHomeView: View {
    @Environment(\.kit) private var kit
    @Environment(AppModel.self) private var app
    @State private var path: [StrawApp] = []

    struct StrawApp: Identifiable, Hashable {
        var id: String
        var title: String
        var symbol: String
        var info: String
    }

    static let create: [StrawApp] = [
        StrawApp(id: "widgetgen", title: "WidgetGen", symbol: "square.grid.3x3.square", info: "Eigene Widgets für Home- und Sperrbildschirm"),
        StrawApp(id: "sound", title: "StrawSound", symbol: "music.note", info: "Echte Songs als MP3 – mit Gesang oder instrumental"),
        StrawApp(id: "presentations", title: "Präsentationen", symbol: "rectangle.on.rectangle.angled", info: "Folien vom Agenten gestalten lassen"),
        StrawApp(id: "media", title: "Medien", symbol: "photo.stack", info: "Bilder, Videos, Musik und Podcasts"),
        StrawApp(id: "myapps", title: "Meine Apps", symbol: "app.badge", info: "Von der KI gebaute Apps"),
    ]

    static let tools: [StrawApp] = [
        StrawApp(id: "sun", title: "StrawSun", symbol: "sun.max", info: "Wetter und 7-Tage-Vorschau"),
        StrawApp(id: "notes", title: "StrawNotes", symbol: "note.text", info: "Notizen mit Tags"),
        StrawApp(id: "date", title: "StrawDate", symbol: "calendar", info: "Termine und Erinnerungen"),
        StrawApp(id: "cloud", title: "StrawCloud", symbol: "icloud", info: "Deine Dateien"),
        StrawApp(id: "qr", title: "StrawQR", symbol: "qrcode", info: "QR-Codes mit Scan-Zähler"),
        StrawApp(id: "draw", title: "StrawDraw", symbol: "pencil.and.scribble", info: "Zeichnen mit Apple Pencil"),
        StrawApp(id: "docs", title: "StrawDocs", symbol: "doc.richtext", info: "Texte schreiben"),
        StrawApp(id: "sheets", title: "StrawSheets", symbol: "tablecells", info: "Tabellen mit Formeln"),
        StrawApp(id: "converter", title: "Converter", symbol: "arrow.triangle.2.circlepath", info: "Bilder umwandeln, PDFs bauen"),
        StrawApp(id: "tournament", title: "KI-Turniere", symbol: "trophy", info: "Modelle blind vergleichen"),
        StrawApp(id: "livingdocs", title: "Lebende Dokumente", symbol: "doc.text.magnifyingglass", info: "Halten sich selbst aktuell"),
        StrawApp(id: "surveys", title: "Umfragen", symbol: "list.bullet.clipboard", info: "Fragen stellen, teilen, auswerten"),
    ]

    static var all: [StrawApp] { create + tools }

    var body: some View {
        NavigationStack(path: $path) {
            ZStack {
                StyleBackground(glow: true)
                ScrollView {
                    VStack(alignment: .leading, spacing: Space.xl) {
                        grid("Erstellen", Self.create, offset: 1)
                        grid("Werkzeuge", Self.tools, offset: 0)
                    }
                    .padding(.horizontal, Space.l)
                    .padding(.top, Space.s)
                    .padding(.bottom, Space.xxl)
                    .readableWidth(900)
                }
            }
            .navigationTitle("Apps")
            .navigationDestination(for: StrawApp.self) { a in
                destination(a)
                    .navigationTitle(a.title)
                    .navigationBarTitleDisplayMode(.inline)
            }
        }
        .onChange(of: app.openAppId, initial: true) { _, id in
            guard let id else { return }
            app.openAppId = nil
            if let a = Self.all.first(where: { $0.id == id }) { path = [a] } else { path = [] }
        }
    }

    private func grid(_ title: String, _ apps: [StrawApp], offset: Int) -> some View {
        VStack(alignment: .leading, spacing: Space.m) {
            SectionLabel(text: title)
            GlassEffectContainer(spacing: 16) {
                LazyVGrid(columns: [GridItem(.adaptive(minimum: Pad.isPad ? 104 : 72, maximum: Pad.isPad ? 140 : 110), spacing: Space.m)], spacing: Pad.isPad ? Space.xl : Space.l) {
                    ForEach(Array(apps.enumerated()), id: \.element.id) { i, a in
                        NavigationLink(value: a) {
                            VStack(spacing: Space.s) {
                                GlassAppTile(symbol: a.symbol, style: Brand.tiles[(i + offset * 3) % Brand.tiles.count], size: Pad.isPad ? 76 : 56)
                                Text(a.title)
                                    .font(Pad.isPad ? .footnote.weight(.thin) : .caption2.weight(.thin))
                                    .foregroundStyle(Brand.ink)
                                    .lineLimit(2)
                                    .multilineTextAlignment(.center)
                            }
                        }
                        .buttonStyle(.plain)
                        .hoverEffect(.lift)
                        .accessibilityHint(a.info)
                    }
                }
            }
        }
    }

    @ViewBuilder
    private func destination(_ a: StrawApp) -> some View {
        switch a.id {
        case "widgetgen": WidgetGenHome()
        case "sound": SoundAppView()
        case "presentations": StudioPane { PresentationsSection() }
        case "media": StudioPane { MediaSection() }
        case "myapps": StudioPane { AppsSection() }
        case "sun": SunAppView()
        case "notes": NotesAppView()
        case "date": DateAppView()
        case "cloud": CloudAppView()
        case "qr": QRAppView()
        case "draw": DrawAppView()
        case "docs": DocsAppView()
        case "sheets": SheetsAppView()
        case "converter": ConverterAppView()
        case "tournament": TournamentAppView()
        case "livingdocs": LivingDocsAppView()
        default: SurveysAppView()
        }
    }
}

/// App-Kachel aus Liquid Glass: heller Verlauf (Gelb oder Rosa) unter Glas, Symbol in kräftigerer Strichstärke.
struct GlassAppTile: View {
    var symbol: String
    var style: TileStyle
    var size: CGFloat = 56

    var body: some View {
        let shape = RoundedRectangle(cornerRadius: size * 0.28, style: .continuous)
        Image(systemName: symbol)
            .font(.system(size: size * 0.40, weight: .regular))
            .foregroundStyle(style.symbol)
            .frame(width: size, height: size)
            .background(LinearGradient(colors: style.colors, startPoint: .topLeading, endPoint: .bottomTrailing).opacity(0.88), in: shape)
            .strawGlass(in: shape, interactive: true)
    }
}
