import SwiftUI

/// Die Straw-Apps als Raster mit Verlaufskacheln.
struct AppsHomeView: View {
    @Environment(\.kit) private var kit

    struct StrawApp: Identifiable, Hashable {
        var id: String
        var title: String
        var symbol: String
        var colors: [UInt32]
        var info: String
    }

    static let apps: [StrawApp] = [
        StrawApp(id: "sun", title: "StrawSun", symbol: "sun.max.fill", colors: [0xF59E0B, 0xF97316], info: "Wetter und 7-Tage-Vorschau"),
        StrawApp(id: "notes", title: "StrawNotes", symbol: "note.text", colors: [0xFACC15, 0xF59E0B], info: "Notizen mit Tags"),
        StrawApp(id: "date", title: "StrawDate", symbol: "calendar", colors: [0xEF4444, 0xEC4899], info: "Termine und Erinnerungen"),
        StrawApp(id: "cloud", title: "StrawCloud", symbol: "icloud.fill", colors: [0x0EA5E9, 0x2563EB], info: "Deine Dateien"),
        StrawApp(id: "qr", title: "StrawQR", symbol: "qrcode", colors: [0x111827, 0x4B5563], info: "QR-Codes mit Scan-Zähler"),
        StrawApp(id: "draw", title: "StrawDraw", symbol: "pencil.and.scribble", colors: [0xEC4899, 0xA855F7], info: "Zeichnen mit Apple Pencil"),
        StrawApp(id: "docs", title: "StrawDocs", symbol: "doc.richtext.fill", colors: [0x2563EB, 0x6366F1], info: "Texte schreiben"),
        StrawApp(id: "sheets", title: "StrawSheets", symbol: "tablecells.fill", colors: [0x16A34A, 0x0D9488], info: "Tabellen mit Formeln"),
        StrawApp(id: "converter", title: "Converter", symbol: "arrow.triangle.2.circlepath", colors: [0x64748B, 0x0EA5E9], info: "Bilder umwandeln, PDFs bauen"),
        StrawApp(id: "tournament", title: "KI-Turniere", symbol: "trophy.fill", colors: [0xEAB308, 0xF97316], info: "Modelle blind vergleichen"),
        StrawApp(id: "livingdocs", title: "Lebende Dokumente", symbol: "doc.text.magnifyingglass", colors: [0x0D9488, 0x16A34A], info: "Halten sich selbst aktuell"),
        StrawApp(id: "surveys", title: "Umfragen", symbol: "list.bullet.clipboard.fill", colors: [0xA855F7, 0x6366F1], info: "Fragen stellen, teilen, auswerten"),
    ]

    var body: some View {
        NavigationStack {
            ZStack {
                StyleBackground()
                ScrollView {
                    LazyVGrid(columns: [GridItem(.adaptive(minimum: 96, maximum: 140), spacing: Space.l)], spacing: Space.xl) {
                        ForEach(Self.apps) { a in
                            NavigationLink(value: a) {
                                VStack(spacing: Space.s) {
                                    SymbolTile(symbol: a.symbol, colors: a.colors.map { Color(hex: $0) }, size: 66)
                                    Text(a.title).font(.caption.weight(.semibold)).foregroundStyle(.primary).lineLimit(2).multilineTextAlignment(.center)
                                }
                            }
                            .buttonStyle(.plain)
                            .accessibilityHint(a.info)
                        }
                    }
                    .padding(Space.xl)
                    .readableWidth(900)
                }
            }
            .navigationTitle("Apps")
            .toolbar { ToolbarItem(placement: .topBarTrailing) { AvatarButton() } }
            .navigationDestination(for: StrawApp.self) { a in destination(a).navigationTitle(a.title) }
        }
    }

    @ViewBuilder
    private func destination(_ a: StrawApp) -> some View {
        switch a.id {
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
