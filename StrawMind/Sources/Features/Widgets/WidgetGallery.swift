import SwiftUI

/// Zeigt die Widgets der App und wie man sie hinzufügt (auch Demo-Bildschirm „widgets“).
struct WidgetGallery: View {
    @Environment(AppModel.self) private var app
    @Environment(\.kit) private var kit

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Space.xl) {
                VStack(alignment: .leading, spacing: 4) {
                    Text("Widgets").strawTitle(.title)
                    Text("Halte den Home-Bildschirm gedrückt, tippe auf „Bearbeiten“ → „Widget hinzufügen“ und suche nach StrawMind. Auf dem Sperrbildschirm gibt es die kleinen Varianten.")
                        .font(.footnote)
                        .foregroundStyle(kit.secondaryText)
                }
                SectionLabel(text: "Agent")
                HStack(alignment: .top, spacing: Space.l) {
                    tile(AgentWidgetView(snapshot: snapshot, family: "systemSmall"), width: 158)
                    VStack(spacing: Space.m) {
                        lock(AgentWidgetView(snapshot: snapshot, family: "accessoryRectangular"), width: 158, height: 66)
                        lock(AgentWidgetView(snapshot: snapshot, family: "accessoryCircular"), width: 66, height: 66)
                    }
                }
                tile(AgentWidgetView(snapshot: snapshot, family: "systemMedium"), width: 338)
                SectionLabel(text: "Frag StrawMind")
                HStack(alignment: .top, spacing: Space.l) {
                    tile(AskWidgetView(family: "systemSmall"), width: 158)
                    VStack(spacing: Space.m) {
                        lock(AskWidgetView(family: "accessoryRectangular"), width: 158, height: 66)
                        lock(AskWidgetView(family: "accessoryCircular"), width: 66, height: 66)
                    }
                }
            }
            .padding(Space.l)
            .readableWidth(560)
        }
        .background { StyleBackground() }
        .navigationTitle("Widgets")
        .navigationBarTitleDisplayMode(.inline)
    }

    private var snapshot: WidgetSnapshot {
        let s = WidgetStore.load()
        return s.agents.isEmpty ? .preview : s
    }

    private func tile(_ content: some View, width: CGFloat) -> some View {
        content
            .padding(14)
            .frame(width: width, height: 158)
            .background { WidgetGlowBackground() }
            .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
            .shadow(color: .black.opacity(0.08), radius: 10, y: 4)
    }

    /// Sperrbildschirm-Variante: einfarbig auf dunklem Grund.
    private func lock(_ content: some View, width: CGFloat, height: CGFloat) -> some View {
        content
            .foregroundStyle(.white)
            .tint(.white)
            .padding(8)
            .frame(width: width, height: height)
            .background(Color.black.opacity(0.78), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
    }
}
