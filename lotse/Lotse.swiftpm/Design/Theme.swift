// Theme.swift – Design-Tokens (Farben, Schrift, Abstände, Radien, Bewegung) und Basis-Bausteine.
// Helles Erscheinungsbild, Dunkelblau als zurückhaltender Akzent, Liquid Glass nur auf der Bedienebene.

import SwiftUI

extension Color {
    init(hex: UInt32, opacity: Double = 1) {
        self.init(.sRGB,
                  red: Double((hex >> 16) & 0xFF) / 255,
                  green: Double((hex >> 8) & 0xFF) / 255,
                  blue: Double(hex & 0xFF) / 255,
                  opacity: opacity)
    }
}

enum Theme {
    // Akzent (Dunkelblau)
    static let accent = Color(hex: 0x1F3A6B)          // Navy, Kontrast auf Weiß ≈ 11:1
    static let accentPressed = Color(hex: 0x172C52)
    static let accentMid = Color(hex: 0x3A5A94)
    static let accentSoft = Color(hex: 0xE9EFF8)      // weiche Fläche (Nutzerblase, Auswahl)
    static let accentFaint = Color(hex: 0xF3F6FB)
    static let accentLine = Color(hex: 0xC9D5EA)

    // Text
    static let ink = Color(hex: 0x111827)
    static let inkSecondary = Color(hex: 0x4B5563)
    static let inkTertiary = Color(hex: 0x8A93A3)

    // Flächen
    static let canvas = Color(hex: 0xF7F8FA)
    static let surface = Color.white
    static let surfaceRaised = Color(hex: 0xFCFDFE)
    static let hairline = Color(hex: 0xE4E7EC)
    static let codeBackground = Color(hex: 0xF3F5F8)

    // Status
    static let success = Color(hex: 0x1E7A4F)
    static let warning = Color(hex: 0xA15C07)
    static let danger = Color(hex: 0xB42318)

    // Radien
    static let radiusS: CGFloat = 10
    static let radiusM: CGFloat = 16
    static let radiusL: CGFloat = 22
    static let radiusXL: CGFloat = 28

    // Abstände (8-Punkt-Raster)
    static let s1: CGFloat = 4
    static let s2: CGFloat = 8
    static let s3: CGFloat = 12
    static let s4: CGFloat = 16
    static let s5: CGFloat = 20
    static let s6: CGFloat = 24
    static let s8: CGFloat = 32

    static let maxReadableWidth: CGFloat = 760

    // Bewegung
    static let spring = Animation.spring(response: 0.38, dampingFraction: 0.86)
    static let quick = Animation.spring(response: 0.26, dampingFraction: 0.9)
    static let gentle = Animation.smooth(duration: 0.45)
}

enum Typo {
    static let greeting = Font.system(.largeTitle, design: .serif).weight(.regular)
    static let screenTitle = Font.system(.title2, design: .default).weight(.semibold)
    static let body = Font.system(.body)
    static let bodyMedium = Font.system(.body).weight(.medium)
    static let callout = Font.system(.callout)
    static let caption = Font.system(.caption)
    static let captionStrong = Font.system(.caption).weight(.semibold)
    static let mono = Font.system(.callout, design: .monospaced)
    static let monoSmall = Font.system(.footnote, design: .monospaced)
    static let sectionLabel = Font.system(.footnote).weight(.semibold)
}

// MARK: - Hintergrund

/// Ruhiger Hintergrund mit sehr leichtem Blauverlauf oben – gibt dem Glas etwas zum Brechen.
struct AppBackground: View {
    var body: some View {
        ZStack {
            Theme.canvas
            LinearGradient(colors: [Color(hex: 0xE6EDF8), Color(hex: 0xF1F4FA).opacity(0.6), .clear],
                           startPoint: .top, endPoint: .center)
            RadialGradient(colors: [Color(hex: 0xDCE6F6).opacity(0.55), .clear],
                           center: UnitPoint(x: 0.92, y: 0.02), startRadius: 10, endRadius: 420)
        }
        .ignoresSafeArea()
    }
}

// MARK: - Bausteine

/// Farbige Symbol-Kachel für Listen (Einstellungen).
struct IconTile: View {
    var symbol: String
    var tint: Color = Theme.accent
    var size: CGFloat = 30
    var body: some View {
        Image(systemName: symbol)
            .font(.system(size: size * 0.5, weight: .semibold))
            .foregroundStyle(.white)
            .frame(width: size, height: size)
            .background(tint.gradient, in: RoundedRectangle(cornerRadius: size * 0.27, style: .continuous))
            .accessibilityHidden(true)
    }
}

/// Kleine Kapsel (Modell-Chip, Status, Skill).
struct Pill: View {
    var text: String
    var symbol: String? = nil
    var tint: Color = Theme.accent
    var filled = false
    var body: some View {
        HStack(spacing: 5) {
            if let symbol { Image(systemName: symbol).font(.caption.weight(.semibold)) }
            Text(text).font(Typo.captionStrong).lineLimit(1)
        }
        .padding(.horizontal, 10)
        .padding(.vertical, 5)
        .foregroundStyle(filled ? .white : tint)
        .background(filled ? AnyShapeStyle(tint) : AnyShapeStyle(tint.opacity(0.1)), in: Capsule())
    }
}

struct SectionLabel: View {
    var text: String
    var body: some View {
        Text(text.uppercased())
            .font(Typo.sectionLabel)
            .tracking(0.6)
            .foregroundStyle(Theme.inkTertiary)
    }
}

/// Karte auf der Inhaltsebene (kein Glas).
struct CardBackground: ViewModifier {
    var padding: CGFloat = Theme.s4
    func body(content: Content) -> some View {
        content
            .padding(padding)
            .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.radiusM, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: Theme.radiusM, style: .continuous).strokeBorder(Theme.hairline, lineWidth: 0.75))
            .shadow(color: Color(hex: 0x0B1B3A, opacity: 0.04), radius: 10, x: 0, y: 4)
    }
}

extension View {
    func card(padding: CGFloat = Theme.s4) -> some View { modifier(CardBackground(padding: padding)) }

    /// Lesbare Breite auf dem iPad.
    func readableWidth() -> some View {
        frame(maxWidth: Theme.maxReadableWidth).frame(maxWidth: .infinity)
    }
}

/// Runder Glas-Knopf für Werkzeugleisten und schwebende Aktionen.
struct GlassIconButton: View {
    var symbol: String
    var size: CGFloat = 44
    var tint: Color? = nil
    var label: String
    var action: () -> Void
    var body: some View {
        Button(action: action) {
            Image(systemName: symbol)
                .font(.system(size: size * 0.4, weight: .semibold))
                .foregroundStyle(tint ?? Theme.ink)
                .frame(width: size, height: size)
                .contentShape(Circle())
        }
        .buttonStyle(.plain)
        .glassEffect(.regular.interactive(), in: .circle)
        .accessibilityLabel(label)
    }
}

/// Text mit wanderndem Glanz – für „Denkt nach …“.
struct ShimmerText: View {
    var text: String
    @State private var phase: CGFloat = -1
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    var body: some View {
        Text(text)
            .font(Typo.callout.weight(.medium))
            .foregroundStyle(Theme.inkTertiary)
            .overlay {
                if !reduceMotion {
                    GeometryReader { geo in
                        LinearGradient(colors: [.clear, Theme.accent.opacity(0.85), .clear],
                                       startPoint: .leading, endPoint: .trailing)
                            .frame(width: geo.size.width * 0.6)
                            .offset(x: phase * geo.size.width * 1.3)
                    }
                    .mask(Text(text).font(Typo.callout.weight(.medium)))
                    .allowsHitTesting(false)
                }
            }
            .onAppear {
                guard !reduceMotion else { return }
                withAnimation(.linear(duration: 1.6).repeatForever(autoreverses: false)) { phase = 1 }
            }
    }
}

/// Drei pulsierende Punkte.
struct TypingDots: View {
    @State private var on = false
    var body: some View {
        HStack(spacing: 5) {
            ForEach(0..<3, id: \.self) { i in
                Circle()
                    .fill(Theme.accentMid)
                    .frame(width: 7, height: 7)
                    .scaleEffect(on ? 1 : 0.55)
                    .opacity(on ? 1 : 0.35)
                    .animation(.easeInOut(duration: 0.55).repeatForever().delay(Double(i) * 0.16), value: on)
            }
        }
        .onAppear { on = true }
        .accessibilityLabel("Antwort wird erstellt")
    }
}

/// Hinweis-Einblendung oben.
struct ToastView: View {
    var toast: AppStore.Toast
    var body: some View {
        HStack(spacing: 10) {
            Image(systemName: toast.symbol)
                .foregroundStyle(toast.isError ? Theme.danger : Theme.accent)
            Text(toast.text)
                .font(Typo.callout.weight(.medium))
                .foregroundStyle(Theme.ink)
                .lineLimit(3)
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 12)
        .glassEffect(.regular, in: .capsule)
        .padding(.horizontal, 24)
        .accessibilityElement(children: .combine)
    }
}

/// Leerer Zustand für Listen.
struct EmptyStateView: View {
    var symbol: String
    var title: String
    var message: String
    var actionTitle: String? = nil
    var action: (() -> Void)? = nil
    var body: some View {
        VStack(spacing: 14) {
            Image(systemName: symbol)
                .font(.system(size: 40, weight: .light))
                .foregroundStyle(Theme.accentMid)
                .symbolRenderingMode(.hierarchical)
            Text(title).font(.title3.weight(.semibold)).foregroundStyle(Theme.ink)
            Text(message)
                .font(Typo.callout)
                .foregroundStyle(Theme.inkSecondary)
                .multilineTextAlignment(.center)
                .frame(maxWidth: 340)
            if let actionTitle, let action {
                Button(actionTitle, action: action)
                    .buttonStyle(.glassProminent)
                    .tint(Theme.accent)
                    .padding(.top, 4)
            }
        }
        .padding(32)
        .frame(maxWidth: .infinity)
    }
}

/// Fortschrittsring (Downloads).
struct ProgressRing: View {
    var fraction: Double
    var lineWidth: CGFloat = 3
    var body: some View {
        ZStack {
            Circle().stroke(Theme.accent.opacity(0.15), lineWidth: lineWidth)
            Circle()
                .trim(from: 0, to: max(0.02, min(1, fraction)))
                .stroke(Theme.accent, style: StrokeStyle(lineWidth: lineWidth, lineCap: .round))
                .rotationEffect(.degrees(-90))
                .animation(.smooth, value: fraction)
        }
    }
}
