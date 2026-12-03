import SwiftUI
import UIKit

// MARK: - Logo

/// Das M-Logo in einer Größe, die zu Symbolen passt: `size` ist die gedachte Höhe eines Symbols,
/// das breite Logo wird entsprechend breiter gezeichnet.
struct StrawLogo: View {
    var size: CGFloat = 44
    var animated = false

    var body: some View {
        BrandLogoMark()
            .frame(width: size * 2.4)
            .accessibilityHidden(true)
    }
}

// MARK: - Kleine Bausteine

/// „Denkt nach“-Anzeige: drei Punkte im Markenverlauf.
struct ThinkingDots: View {
    @Environment(\.kit) private var kit
    var body: some View {
        TimelineView(.animation(minimumInterval: 1.0 / 24.0)) { ctx in
            let t = ctx.date.timeIntervalSinceReferenceDate
            HStack(spacing: 5) {
                ForEach(0..<3, id: \.self) { i in
                    Circle()
                        .fill(kit.gradient)
                        .frame(width: 8, height: 8)
                        .scaleEffect(0.6 + 0.4 * abs(sin(t * 3.2 + Double(i) * 0.7)))
                        .opacity(0.5 + 0.5 * abs(sin(t * 3.2 + Double(i) * 0.7)))
                }
            }
        }
        .accessibilityLabel("Denkt nach")
    }
}

struct EmptyStateView: View {
    @Environment(\.kit) private var kit
    var symbol: String
    var title: String
    var text: String
    var action: (title: String, run: () -> Void)?

    var body: some View {
        VStack(spacing: Space.m) {
            Image(systemName: symbol)
                .font(.system(size: 40, weight: .ultraLight))
                .foregroundStyle(kit.gradient)
                .padding(.bottom, Space.xs)
            Text(title).font(.title3.weight(.ultraLight)).fontDesign(kit.titleDesign)
            Text(text).font(.subheadline).foregroundStyle(kit.secondaryText).multilineTextAlignment(.center)
            if let action {
                Button(action.title, action: action.run)
                    .buttonStyle(.glassProminent)
                    .tint(kit.accent)
                    .padding(.top, Space.s)
            }
        }
        .padding(Space.xxl)
        .frame(maxWidth: 420)
        .frame(maxWidth: .infinity)
    }
}

struct SectionLabel: View {
    @Environment(\.kit) private var kit
    var text: String
    var body: some View {
        Text(text)
            .font(.footnote.weight(.ultraLight))
            .foregroundStyle(kit.secondaryText)
            .frame(maxWidth: .infinity, alignment: .leading)
    }
}

/// Runde Kachel mit Verlauf und SF Symbol (Straw-Apps, Modi).
struct SymbolTile: View {
    var symbol: String
    var colors: [Color]
    var size: CGFloat = 56

    var body: some View {
        RoundedRectangle(cornerRadius: size * 0.28, style: .continuous)
            .fill(LinearGradient(colors: colors, startPoint: .topLeading, endPoint: .bottomTrailing))
            .frame(width: size, height: size)
            .overlay(
                Image(systemName: symbol)
                    .font(.system(size: size * 0.42, weight: .ultraLight))
                    .foregroundStyle(.white)
                    .symbolRenderingMode(.hierarchical)
            )
            .shadow(color: (colors.first ?? .black).opacity(0.25), radius: 8, y: 4)
    }
}

/// Status-Abzeichen für Agenten-Aufgaben.
struct StateBadge: View {
    var state: AgentState
    var body: some View {
        Label(state.label, systemImage: state.symbol)
            .font(.caption.weight(.ultraLight))
            .padding(.horizontal, 10)
            .padding(.vertical, 5)
            .foregroundStyle(color)
            .background(state == .waiting ? Brand.lightYellow : color.opacity(0.10), in: Capsule())
            .symbolEffect(.pulse, isActive: state == .running)
    }

    private var color: Color {
        switch state {
        case .running, .queued: return Brand.magenta
        case .waiting: return Brand.ink
        case .sleeping, .paused, .stopped: return Brand.ink2
        case .done: return Brand.hotPink
        case .failed: return Brand.berry
        }
    }
}

/// Fortschrittsring (Nutzung, Speicher).
struct RingView: View {
    @Environment(\.kit) private var kit
    var fraction: Double
    var lineWidth: CGFloat = 6

    var body: some View {
        ZStack {
            Circle().stroke(Brand.line, lineWidth: lineWidth)
            Circle()
                .trim(from: 0, to: max(0.001, min(1, fraction)))
                .stroke(kit.gradient, style: StrokeStyle(lineWidth: lineWidth, lineCap: .round))
                .rotationEffect(.degrees(-90))
        }
    }
}

/// Meldungsleiste (Fehler, Hinweise, Limits).
struct Banner: View {
    enum Kind { case info, warning, error, success }
    var kind: Kind
    var text: String
    var action: (title: String, run: () -> Void)?

    var body: some View {
        HStack(alignment: .top, spacing: Space.m) {
            Image(systemName: symbol).foregroundStyle(color).font(.headline.weight(.ultraLight))
            Text(text).font(.subheadline).frame(maxWidth: .infinity, alignment: .leading)
            if let action {
                Button(action.title, action: action.run).font(.subheadline.weight(.ultraLight)).buttonStyle(.borderless)
            }
        }
        .padding(Space.m)
        .background(kind == .warning ? Brand.lightYellow.opacity(0.8) : color.opacity(0.10), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
    }

    private var symbol: String {
        switch kind {
        case .info: return "info.circle.fill"
        case .warning: return "exclamationmark.triangle.fill"
        case .error: return "xmark.octagon.fill"
        case .success: return "checkmark.circle.fill"
        }
    }
    private var color: Color {
        switch kind {
        case .info: return Brand.ink2
        case .warning: return Brand.ink
        case .error: return Brand.berry
        case .success: return Brand.hotPink
        }
    }
}

// MARK: - System-Hüllen

struct ShareSheet: UIViewControllerRepresentable {
    var items: [Any]
    func makeUIViewController(context: Context) -> UIActivityViewController {
        UIActivityViewController(activityItems: items, applicationActivities: nil)
    }
    func updateUIViewController(_ vc: UIActivityViewController, context: Context) {}
}

extension View {
    /// Liest die maximale Lesebreite (iPad) und zentriert.
    func readableWidth(_ width: CGFloat = Space.readable) -> some View {
        frame(maxWidth: width).frame(maxWidth: .infinity)
    }
}

/// Lädt Bilder aus URLs mit einfacher Platzhalter-Anzeige.
struct RemoteImage: View {
    var url: String?
    var contentMode: ContentMode = .fill

    var body: some View {
        AsyncImage(url: url.flatMap(URL.init(string:)), transaction: Transaction(animation: .smooth)) { phase in
            switch phase {
            case .success(let image): image.resizable().aspectRatio(contentMode: contentMode)
            case .failure: Image(systemName: "photo").font(.title).foregroundStyle(.secondary).frame(maxWidth: .infinity, maxHeight: .infinity)
            default: ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
            }
        }
    }
}
