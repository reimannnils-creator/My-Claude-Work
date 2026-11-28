import SwiftUI

// ============================================================================
// Teilen-Karte (Verbesserung 17): Ergebnis oder Serie als Bild (ImageRenderer) + ShareLink.
// ============================================================================

struct SharePayload: Identifiable {
    let id = UUID()
    var title: String
    var subtitle: String
    var stats: [(label: String, value: String)]
    var streak: Int
    var name: String
}

/// Die Karte selbst (fest 360 × 450 Punkte, wird für das Bild 3× gerendert).
@MainActor struct ShareCardArt: View {
    let payload: SharePayload

    var body: some View {
        VStack(spacing: 14) {
            HStack(spacing: 0) {
                Text("better").foregroundStyle(Theme.ink)
                Text("/").foregroundStyle(Theme.green)
                Text("vok").foregroundStyle(Theme.ink)
            }
            .bvDisplay(24)
            MascotView(kind: .piks, mood: .cheer, width: 150, animated: false, autoBlink: false)
            Text(payload.title).bvDisplay(30).foregroundStyle(Theme.goldInk).multilineTextAlignment(.center)
            if !payload.subtitle.isEmpty {
                Text(payload.subtitle).bvFont(16, .bold).foregroundStyle(Theme.wolf).multilineTextAlignment(.center)
            }
            HStack(spacing: 10) {
                ForEach(payload.stats.indices, id: \.self) { i in
                    VStack(spacing: 2) {
                        Text(payload.stats[i].value).bvDisplay(20).foregroundStyle(Theme.ink).minimumScaleFactor(0.7).lineLimit(1)
                        Text(payload.stats[i].label).bvFont(12, .heavy).foregroundStyle(Theme.wolf)
                    }
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 10)
                    .background(RoundedRectangle(cornerRadius: 16, style: .continuous).fill(Theme.snow))
                }
            }
            Text(payload.name == "Du" ? "Lernt mit better/vok" : "\(payload.name) lernt mit better/vok")
                .bvFont(13, .heavy).foregroundStyle(Theme.wolf)
        }
        .padding(24)
        .frame(width: 360, height: 450)
        .background(
            LinearGradient(colors: [Theme.honeyL, Color(hex: 0xFFE6A0)], startPoint: .top, endPoint: .bottom)
        )
        .clipShape(RoundedRectangle(cornerRadius: 28, style: .continuous))
    }
}

@MainActor struct ShareCardSheet: View {
    let payload: SharePayload
    @Environment(\.dismiss) private var dismiss
    @State private var image: UIImage? = nil

    var body: some View {
        VStack(spacing: 16) {
            SheetHeader(title: "Teilen")
            ShareCardArt(payload: payload)
                .scaleEffect(0.86)
                .frame(width: 360 * 0.86, height: 450 * 0.86)
                .accessibilityElement()
                .accessibilityLabel("\(payload.title). \(payload.stats.map { "\($0.label) \($0.value)" }.joined(separator: ", "))")
            if let img = image {
                ShareLink(item: Image(uiImage: img), preview: SharePreview("better/vok: \(payload.title)", image: Image(uiImage: img))) {
                    Text("Bild teilen").bvFont(19, .heavy).foregroundStyle(.white)
                        .frame(maxWidth: .infinity, minHeight: 54)
                        .background(Capsule().fill(Theme.green))
                }
            } else {
                ProgressView()
            }
            Text("Das Bild enthält nur diese Karte. Es wird nichts hochgeladen.")
                .bvFont(13, .bold, relativeTo: .caption).foregroundStyle(Theme.wolf)
        }
        .padding(20)
        .frame(maxWidth: .infinity)
        .bvSheetStyle([.large])
        .onAppear { render() }
    }

    private func render() {
        let renderer = ImageRenderer(content: ShareCardArt(payload: payload).environment(\.colorScheme, .light))
        renderer.scale = 3
        image = renderer.uiImage
    }
}

/// Vollbild-Variante für „Serie teilen“ im Profil.
@MainActor struct ShareCardView: View {
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var router: AppRouter

    var body: some View {
        ShareCardSheet(payload: SharePayload(
            title: store.streak > 0 ? "\(store.streak) \(store.streak == 1 ? "Tag" : "Tage") in Folge" : "Ich lerne mit Piks",
            subtitle: store.currentCourse?.title ?? "",
            stats: [("XP", Fmt.n(store.xp)), ("Stufe", "\(store.level.n)"), ("Beste Serie", "\(store.maxStreak)")],
            streak: store.streak, name: store.profile.displayName))
    }
}
