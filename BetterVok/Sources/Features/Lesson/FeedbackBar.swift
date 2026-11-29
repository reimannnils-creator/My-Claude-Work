import SwiftUI

// ============================================================================
// Rückmeldung nach der Antwort: Farbe nach Ergebnis, Satz der Begleitfigur im gewählten Ton, richtige Lösung, „Warum?“, Weiter.
// ============================================================================

@MainActor struct FeedbackBar: View {
    let feedback: AnswerFeedback
    let question: Question?
    var onWhy: () -> Void
    var onNext: () -> Void

    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var services: AppServices
    @State private var iconIn = false
    @State private var headIn = false

    /// Ab 5 richtigen in Folge: Combo-Stil (türkis-blau statt grün).
    private var comboStyle: Bool { return feedback.kind == .correct && feedback.comboNow >= 5 }

    private static let praise = ["Richtig!", "Super!", "Klasse!", "Genau so!", "Stark!", "Perfekt!", "Sehr gut!", "Spitze!"]

    private var tint: (bg: Color, fg: Color, tone: ChunkyTone, head: String, icon: String, solid: Color) {
        switch feedback.kind {
        case .correct:
            let i = abs((question?.id.uuidString ?? "").hashValue) % Self.praise.count
            if feedback.comboNow >= 5 {
                return (Color(light: 0xD7F7FF, dark: 0x0F3442), Theme.blueInk, .blue, Self.praise[i], "check", Theme.blue)
            }
            return (Theme.greenL, Theme.greenInk, .green, Self.praise[i], "check", Theme.green)
        case .typo: return (Theme.goldL, Theme.goldInk, .gold, "Fast richtig!", "info", Theme.goldD)
        case .wrong: return (Theme.redL, Theme.redInk, .red, "Nicht ganz.", "x", Theme.red)
        case .skipped: return (Theme.redL, Theme.redInk, .red, "Das ist die Lösung.", "info", Theme.red)
        }
    }

    private var card: EnrichedCard? { return question?.card ?? question?.cards.first }

    var body: some View {
        let t = tint
        return VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .center, spacing: 12) {
                ZStack {
                    Circle().fill(Theme.snow)
                    ArtIcon.ic(t.icon, 24, tint: t.solid)
                }
                .frame(width: 44, height: 44)
                .scaleEffect(iconIn ? 1 : 0.2)
                .rotationEffect(.degrees(iconIn ? 0 : -120))
                VStack(alignment: .leading, spacing: 4) {
                    HStack(spacing: 8) {
                        Text(t.head).bvDisplay(25, relativeTo: .title2).foregroundStyle(t.fg)
                            .scaleEffect(headIn ? 1 : 0.6, anchor: .leading)
                            .opacity(headIn ? 1 : 0)
                        if feedback.heartLost {
                            Text("−1 Herz").bvFont(13, .heavy, relativeTo: .caption).foregroundStyle(Theme.redInk)
                                .padding(.horizontal, 8).padding(.vertical, 2)
                                .background(Capsule().fill(Theme.snow.opacity(0.7)))
                        }
                    }
                    if !feedback.line.isEmpty {
                        Text(feedback.line).bvFont(15, .bold, relativeTo: .subheadline).foregroundStyle(t.fg)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                }
                Spacer(minLength: 0)
                MascotView(kind: store.profile.companion, mood: feedback.kind == .correct || feedback.kind == .typo ? .happy : .sad, width: store.profile.companion == .piks ? 82 : 60)
            }
            if feedback.kind != .correct && !feedback.correctText.isEmpty {
                HStack(spacing: 8) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Richtig ist").bvFont(12, .heavy, relativeTo: .caption).foregroundStyle(t.fg.opacity(0.8))
                        Text(feedback.correctText).bvFont(19, .heavy).foregroundStyle(t.fg)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    Spacer()
                    if let c = card, question?.t != .build {
                        SpeakerButton(text: feedback.correctText, lang: c.tts, size: 22)
                    }
                }
                .padding(12)
                .background(RoundedRectangle(cornerRadius: Theme.rS, style: .continuous).fill(Theme.snow.opacity(0.75)))
                .accessibilityElement(children: .combine)
                .accessibilityLabel("Richtig ist: \(feedback.correctText)")
            }
            HStack(spacing: 12) {
                ChunkyButton(tone: .white, small: true, action: onWhy, label: {
                    HStack(spacing: 6) {
                        MascotView(kind: .fuchs, mood: .think, width: 26, animated: false, autoBlink: false)
                        Text("Warum?")
                    }
                })
                ChunkyButton(tone: t.tone, wide: true, action: onNext, label: { Text("Weiter") })
            }
        }
        .padding(.horizontal, 20)
        .padding(.top, 14)
        .padding(.bottom, 10)
        .frame(maxWidth: 640)
        .frame(maxWidth: .infinity)
        .background(
            VStack(spacing: 0) {
                Rectangle().fill(t.solid.opacity(0.35)).frame(height: 2)
                t.bg.shineSweep(feedback.kind == .correct, period: comboStyle ? 1.6 : 3.2, opacity: comboStyle ? 0.5 : 0.35)
            }
            .ignoresSafeArea(edges: .bottom)
        )
        .onAppear {
            withAnimation(.spring(response: 0.42, dampingFraction: 0.5).delay(0.05)) { iconIn = true }
            withAnimation(.spring(response: 0.38, dampingFraction: 0.6).delay(0.12)) { headIn = true }
            if store.profile.speak, let c = card, feedback.kind == .correct, question?.t != .build {
                services.speech.speak(feedback.correctText.isEmpty ? c.card.a : feedback.correctText, lang: c.tts)
            }
        }
        .accessibilityElement(children: .contain)
    }
}
