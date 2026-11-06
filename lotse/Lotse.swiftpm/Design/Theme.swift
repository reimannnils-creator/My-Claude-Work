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
    // Akzent (Dunkelblau) – nur für eine Hauptaktion pro Ansicht, Auswahl und Links
    static let accent = Color(hex: 0x1F3A6B)          // Navy, Kontrast auf Papierweiß 10,6 : 1
    static let accentPressed = Color(hex: 0x172C52)
    static let accentMid = Color(hex: 0x3A5A94)       // nur für kleine Grafik (Punkte, Linien)
    static let accentSoft = Color(hex: 0xECF0F6)      // Nutzerblase, Auswahl
    static let accentFaint = Color(hex: 0xF3F5F9)     // sehr leichte Fläche
    static let accentLine = Color(hex: 0xCFD8E7)
    static let accentTile = Color(hex: 0xE6EBF3)      // Hintergrund von Symbol-Kacheln

    // Text – Navy-Schwarz statt reinem Schwarz, alle Stufen ≥ 4,5 : 1 außer `inkQuaternary`
    static let ink = Color(hex: 0x15181E)
    static let inkSecondary = Color(hex: 0x555B67)
    static let inkTertiary = Color(hex: 0x6B7180)
    static let inkQuaternary = Color(hex: 0xA3A7AF)   // nur Deaktiviertes/Deko, kein Lesetext

    // Flächen – warmes Papierweiß, Weiß nur für erhöhte Flächen
    static let canvas = Color(hex: 0xFAF9F6)
    static let grouped = Color(hex: 0xF3F2EE)
    static let surface = Color.white
    static let surfaceRaised = Color.white
    static let sunken = Color(hex: 0xF0EFEB)
    static let hairline = Color(hex: 0xE4E2DD)
    static let codeBackground = Color(hex: 0xF3F2EE)

    // Status – dunkel und entsättigt, damit sie neben Navy ruhig bleiben
    static let success = Color(hex: 0x287251)
    static let successTint = Color(hex: 0xEAF1ED)
    static let warning = Color(hex: 0x9A5B0B)
    static let warningTint = Color(hex: 0xF7F0E6)
    static let danger = Color(hex: 0xB3261E)
    static let dangerTint = Color(hex: 0xF9EEED)

    // Radien (kontinuierlich): 8 Chips · 12 Code/Vorschauen · 20 Blasen · 26 Karten
    static let radiusXS: CGFloat = 8
    static let radiusS: CGFloat = 12
    static let radiusM: CGFloat = 18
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

    /// Lesespalte auf dem iPad (entspricht der „readable content“-Breite von UIKit).
    static let maxReadableWidth: CGFloat = 700

    // Bewegung: vier ruhige Federn, kaum Nachfedern
    static let quick = Animation.snappy(duration: 0.22)            // Drücken, Umschalten
    static let spring = Animation.smooth(duration: 0.35)           // Erscheinen, Chips, Listen
    static let gentle = Animation.smooth(duration: 0.45)           // Seitenleiste, Panels
    static let settle = Animation.spring(duration: 0.4, bounce: 0.12) // Loslassen, Morphen
}

enum Typo {
    /// Begrüßung und große Titel: New York (Serif) – nur an wenigen Stellen.
    static let greeting = Font.system(.largeTitle, design: .serif, weight: .medium)
    static let display = Font.system(.title, design: .serif, weight: .medium)
    static let screenTitle = Font.system(.title2, design: .default).weight(.semibold)
    static let body = Font.system(.body)
    static let bodyMedium = Font.system(.body).weight(.medium)
    static let callout = Font.system(.callout)
    static let subhead = Font.system(.subheadline)
    static let caption = Font.system(.caption)
    static let captionStrong = Font.system(.caption).weight(.semibold)
    static let mono = Font.system(.callout, design: .monospaced)
    static let monoSmall = Font.system(.footnote, design: .monospaced)
    static let sectionLabel = Font.system(.footnote).weight(.semibold)
    static let footnote = Font.system(.footnote)
    static let footnoteMedium = Font.system(.footnote).weight(.medium)
}

// MARK: - Hintergrund

/// Ruhiges Papierweiß mit einem kaum sichtbaren, kühlen Schimmer oben (< 2 % Helligkeitsunterschied).
struct AppBackground: View {
    var body: some View {
        ZStack {
            Theme.canvas
            LinearGradient(colors: [Color(hex: 0xF1F3F7), Theme.canvas.opacity(0)],
                           startPoint: .top, endPoint: UnitPoint(x: 0.5, y: 0.42))
        }
        .ignoresSafeArea()
    }
}

// MARK: - Bausteine

/// Symbol-Kachel: Navy-Symbol auf hellem Navy-Grund – ruhig statt bunt.
/// `filled` zeigt die kräftige Variante (z. B. für das gewählte Element).
struct IconTile: View {
    var symbol: String
    var tint: Color = Theme.accent
    var size: CGFloat = 30
    var filled = false
    var body: some View {
        Image(systemName: symbol)
            .font(.system(size: size * 0.46, weight: .medium))
            .symbolRenderingMode(.hierarchical)
            .foregroundStyle(filled ? Color.white : tint)
            .frame(width: size, height: size)
            .background(filled ? AnyShapeStyle(tint) : AnyShapeStyle(tint == Theme.accent ? Theme.accentTile : tint.opacity(0.11)),
                        in: RoundedRectangle(cornerRadius: size * 0.3, style: .continuous))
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
        Text(text)
            .font(Typo.sectionLabel)
            .foregroundStyle(Theme.inkTertiary)
    }
}

/// Karte auf der Inhaltsebene (kein Glas).
struct CardBackground: ViewModifier {
    var padding: CGFloat = Theme.s4
    func body(content: Content) -> some View {
        content
            .padding(padding)
            .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.radiusL, style: .continuous))
            .softShadow()
    }
}

extension View {
    func card(padding: CGFloat = Theme.s4) -> some View { modifier(CardBackground(padding: padding)) }

    /// Zweilagiger, sehr weicher Schatten für Inhaltskarten (nie auf Glas, nie zusammen mit Rahmen).
    func softShadow() -> some View {
        self
            .shadow(color: Theme.ink.opacity(0.035), radius: 1, x: 0, y: 1)
            .shadow(color: Color(hex: 0x1F3A6B, opacity: 0.06), radius: 16, x: 0, y: 8)
    }

    /// Listen und Formulare auf warmem Papiergrau statt kühlem Systemgrau.
    func paperList() -> some View {
        scrollContentBackground(.hidden)
            .background(Theme.grouped)
    }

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
                        LinearGradient(colors: [.clear, Theme.ink, .clear],
                                       startPoint: .leading, endPoint: .trailing)
                            .frame(width: max(40, geo.size.width * 0.45))
                            .offset(x: phase * geo.size.width * 1.3)
                    }
                    .mask(Text(text).font(Typo.callout.weight(.medium)))
                    .allowsHitTesting(false)
                }
            }
            .onAppear {
                guard !reduceMotion else { return }
                withAnimation(.linear(duration: 1.8).repeatForever(autoreverses: false)) { phase = 1 }
            }
    }
}

/// Ruhiger, atmender Punkt, solange noch kein Text da ist (statt hüpfender Punkte).
struct TypingDots: View {
    @State private var on = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    var body: some View {
        Circle()
            .fill(Theme.accent)
            .frame(width: 10, height: 10)
            .scaleEffect(on ? 1 : 0.72)
            .opacity(on ? 0.95 : 0.45)
            .animation(reduceMotion ? nil : .easeInOut(duration: 0.9).repeatForever(autoreverses: true), value: on)
            .onAppear { on = true }
            .padding(.vertical, 6)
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

// MARK: - Schließen-Knopf für Blätter

private struct SheetRootKey: EnvironmentKey { static let defaultValue = false }
extension EnvironmentValues {
    /// true, wenn die Ansicht die oberste Seite eines Blatts ist (dann bekommt sie den Schließen-Knopf).
    var isSheetRoot: Bool {
        get { self[SheetRootKey.self] }
        set { self[SheetRootKey.self] = newValue }
    }
}

/// Schließen-Knopf im Stil von iOS 26 (rundes Glas mit ✕) – nur auf der obersten Seite eines Blatts.
struct SheetCloseToolbar: ToolbarContent {
    var dismiss: DismissAction
    var isRoot: Bool
    var body: some ToolbarContent {
        if isRoot {
            ToolbarItem(placement: .topBarTrailing) {
                Button(role: .close) { dismiss() }
                    .accessibilityLabel("Schließen")
            }
        }
    }
}
