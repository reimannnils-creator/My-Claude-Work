import SwiftUI

// ============================================================================
// Bausteine für Einstellungs-Seiten: Seitenrahmen mit Titel, Gruppenkarte, Zeile.
// ============================================================================

@MainActor struct PageScaffold<Content: View>: View {
    let title: String
    @ViewBuilder var content: () -> Content
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 4) {
                Button { dismiss() } label: {
                    ArtIcon.ic("back", 24, tint: Theme.wolf).frame(width: 48, height: 48).contentShape(Rectangle())
                }
                .buttonStyle(PressableStyle(scale: 0.9))
                .accessibilityLabel("Zurück")
                Text(title).bvFont(22, .heavy, relativeTo: .title2).foregroundStyle(Theme.ink).accessibilityAddTraits(.isHeader)
                Spacer()
            }
            .padding(.horizontal, 8)
            .frame(minHeight: 56)
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    content()
                }
                .padding(.horizontal, 16)
                .padding(.bottom, 32)
                .frame(maxWidth: Theme.columnWide)
                .frame(maxWidth: .infinity)
            }
            .scrollDismissesKeyboard(.interactively)
        }
        .bvScreen()
        .toolbar(.hidden, for: .navigationBar)
    }
}

@MainActor struct SettingsGroup<Content: View>: View {
    var title: String? = nil
    @ViewBuilder var content: () -> Content

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            if let t = title { SectionLabel(text: t).padding(.leading, 4) }
            VStack(alignment: .leading, spacing: 14) {
                content()
            }
            .padding(16)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).fill(Theme.snow))
            .liftSmall()
        }
    }
}

/// Zeile, die eine Seite öffnet.
@MainActor struct NavRow: View {
    let icon: String          // il-Name
    let title: String
    var detail: String? = nil
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(spacing: 12) {
                ArtIcon.il(icon, 30)
                VStack(alignment: .leading, spacing: 2) {
                    Text(title).bvFont(17, .heavy).foregroundStyle(Theme.ink)
                    if let d = detail { Text(d).bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf).multilineTextAlignment(.leading) }
                }
                Spacer(minLength: 4)
                ArtIcon.ic("caret", 18, tint: Theme.hare).rotationEffect(.degrees(-90))
            }
            .frame(minHeight: 52)
            .contentShape(Rectangle())
        }
        .buttonStyle(PressableStyle(scale: 0.98))
    }
}

@MainActor struct LabeledField<C: View>: View {
    let title: String
    @ViewBuilder var content: () -> C
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(title).bvFont(13, .heavy, relativeTo: .caption).foregroundStyle(Theme.wolf)
            content()
        }
    }
}
