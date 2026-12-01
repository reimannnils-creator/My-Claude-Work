import SwiftUI
import UIKit

// MARK: - Logo (Oktagramm als Form, kein Bild)

/// Achtzackiger Stern: zwei um 45° gedrehte Quadrate, gefüllt mit dem Markenverlauf.
struct Octagram: Shape {
    var inset: CGFloat = 0.12
    func path(in rect: CGRect) -> Path {
        let c = CGPoint(x: rect.midX, y: rect.midY)
        let outer = min(rect.width, rect.height) / 2
        let inner = outer * (1 - inset) * 0.765
        var p = Path()
        for i in 0..<16 {
            let angle = Double(i) * .pi / 8 - .pi / 2
            let r = i.isMultiple(of: 2) ? outer : inner
            let pt = CGPoint(x: c.x + CGFloat(cos(angle)) * r, y: c.y + CGFloat(sin(angle)) * r)
            if i == 0 { p.move(to: pt) } else { p.addLine(to: pt) }
        }
        p.closeSubpath()
        return p
    }
}

struct StrawLogo: View {
    @Environment(\.kit) private var kit
    var size: CGFloat = 44
    var animated = false
    @State private var spin = false

    var body: some View {
        ZStack {
            Octagram()
                .fill(kit.gradient)
                .shadow(color: kit.gradientColors[1 % kit.gradientColors.count].opacity(0.35), radius: size * 0.18, y: size * 0.06)
            Octagram(inset: 0.12)
                .fill(.white.opacity(0.92))
                .frame(width: size * 0.34, height: size * 0.34)
                .rotationEffect(.degrees(22.5))
        }
        .frame(width: size, height: size)
        .rotationEffect(.degrees(spin ? 360 : 0))
        .animation(animated ? .linear(duration: 14).repeatForever(autoreverses: false) : .default, value: spin)
        .onAppear { if animated { spin = true } }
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
                .font(.system(size: 40, weight: .semibold))
                .foregroundStyle(kit.gradient)
                .padding(.bottom, Space.xs)
            Text(title).font(.title3.weight(.semibold)).fontDesign(kit.titleDesign)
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
        Text(kit.design == .studio ? text.uppercased() : text)
            .font(kit.design == .studio ? .caption.weight(.semibold) : .footnote.weight(.semibold))
            .tracking(kit.design == .studio ? 1.2 : 0)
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
                    .font(.system(size: size * 0.42, weight: .semibold))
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
            .font(.caption.weight(.semibold))
            .padding(.horizontal, 10)
            .padding(.vertical, 5)
            .foregroundStyle(color)
            .background(color.opacity(0.14), in: Capsule())
            .symbolEffect(.pulse, isActive: state == .running)
    }

    private var color: Color {
        switch state {
        case .running, .queued: return Color(hex: 0x0EA5E9)
        case .waiting: return Color(hex: 0xF59E0B)
        case .sleeping, .paused: return .indigo
        case .done: return .green
        case .failed: return .red
        case .stopped: return .gray
        }
    }
}

/// Avatar-Knopf oben rechts (öffnet Profil und Einstellungen).
struct AvatarButton: View {
    @Environment(AppModel.self) private var app
    @Environment(\.kit) private var kit

    var body: some View {
        Button {
            app.showSettings = true
        } label: {
            ZStack(alignment: .topTrailing) {
                Text(app.user?.initials ?? "S")
                    .font(.footnote.weight(.bold))
                    .foregroundStyle(kit.onAccent)
                    .frame(width: 32, height: 32)
                    .background(kit.gradient, in: Circle())
                if app.unreadNotifications > 0 {
                    Circle().fill(.red).frame(width: 9, height: 9).offset(x: 2, y: -2)
                }
            }
        }
        .accessibilityLabel("Profil und Einstellungen")
    }
}

/// Fortschrittsring (Nutzung, Speicher).
struct RingView: View {
    @Environment(\.kit) private var kit
    var fraction: Double
    var lineWidth: CGFloat = 6

    var body: some View {
        ZStack {
            Circle().stroke(Color.primary.opacity(0.08), lineWidth: lineWidth)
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
            Image(systemName: symbol).foregroundStyle(color).font(.headline)
            Text(text).font(.subheadline).frame(maxWidth: .infinity, alignment: .leading)
            if let action {
                Button(action.title, action: action.run).font(.subheadline.weight(.semibold)).buttonStyle(.borderless)
            }
        }
        .padding(Space.m)
        .background(color.opacity(0.12), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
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
        case .info: return .blue
        case .warning: return .orange
        case .error: return .red
        case .success: return .green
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
