import SwiftUI

/// Apps-Tab: alle Straw-Apps und Studio-Bereiche als Liquid-Glass-Kacheln.
struct AppsHomeView: View {
    @Environment(\.kit) private var kit

    struct StrawApp: Identifiable, Hashable {
        var id: String
        var title: String
        var symbol: String
        var info: String
    }

    static let create: [StrawApp] = [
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

    var body: some View {
        NavigationStack {
            ZStack {
                StyleBackground(glow: true)
                ScrollView {
                    VStack(alignment: .leading, spacing: Space.xl) {
                        grid("Erstellen", Self.create, offset: 1)
                        grid("Werkzeuge", Self.tools, offset: 0)
                    }
                    .padding(.horizontal, Space.xl)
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
    }

    private func grid(_ title: String, _ apps: [StrawApp], offset: Int) -> some View {
        VStack(alignment: .leading, spacing: Space.m) {
            SectionLabel(text: title)
            GlassEffectContainer(spacing: 20) {
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 88, maximum: 130), spacing: Space.l)], spacing: Space.xl) {
                    ForEach(Array(apps.enumerated()), id: \.element.id) { i, a in
                        NavigationLink(value: a) {
                            VStack(spacing: Space.s) {
                                GlassAppTile(symbol: a.symbol, colors: Brand.tileSets[(i + offset * 3) % Brand.tileSets.count])
                                Text(a.title)
                                    .font(.caption.weight(.ultraLight))
                                    .foregroundStyle(Brand.ink)
                                    .lineLimit(2)
                                    .multilineTextAlignment(.center)
                            }
                        }
                        .buttonStyle(.plain)
                        .accessibilityHint(a.info)
                    }
                }
            }
        }
    }

    @ViewBuilder
    private func destination(_ a: StrawApp) -> some View {
        switch a.id {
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

/// App-Kachel aus Liquid Glass mit Symbol im Markenverlauf.
struct GlassAppTile: View {
    var symbol: String
    var colors: [Color]
    var size: CGFloat = 70

    var body: some View {
        Image(systemName: symbol)
            .font(.system(size: size * 0.4, weight: .ultraLight))
            .foregroundStyle(LinearGradient(colors: colors, startPoint: .topLeading, endPoint: .bottomTrailing))
            .frame(width: size, height: size)
            .strawGlass(in: RoundedRectangle(cornerRadius: size * 0.3, style: .continuous), tint: colors.first?.opacity(0.10), interactive: true)
    }
}
