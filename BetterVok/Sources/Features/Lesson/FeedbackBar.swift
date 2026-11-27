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

    private var tint: (bg: Color, fg: Color, tone: ChunkyTone, head: String, icon: String) {
        switch feedback.kind {
        case .correct: return (Theme.greenL, Theme.greenInk, .green, "Richtig!", "check")
        case .typo: return (Theme.goldL, Theme.goldInk, .gold, "Fast richtig!", "info")
        case .wrong: return (Theme.redL, Theme.redInk, .red, "Nicht ganz.", "x")
        case .skipped: return (Theme.redL, Theme.redInk, .red, "Das ist die Lösung.", "info")
        }
    }

    private var card: EnrichedCard? { return question?.card ?? question?.cards.first }

    var body: some View {
        let t = tint
        return VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .top, spacing: 10) {
                MascotView(kind: store.profile.companion, mood: feedback.kind == .correct || feedback.kind == .typo ? .happy : .sad, width: 64)
                VStack(alignment: .leading, spacing: 4) {
                    HStack(spacing: 6) {
                        ArtIcon.ic(t.icon, 20, tint: t.fg)
                        Text(t.head).bvDisplay(22, relativeTo: .title3).foregroundStyle(t.fg)
                        if feedback.heartLost {
                            Text("−1 Herz").bvFont(13, .heavy, relativeTo: .caption).foregroundStyle(Theme.redInk)
                                .padding(.horizontal, 8).padding(.vertical, 2)
                                .background(Capsule().fill(Color.white.opacity(0.7)))
                        }
                    }
                    if !feedback.line.isEmpty {
                        Text(feedback.line).bvFont(15, .bold, relativeTo: .subheadline).foregroundStyle(t.fg)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                }
                Spacer(minLength: 0)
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
                .background(RoundedRectangle(cornerRadius: Theme.rS, style: .continuous).fill(Color.white.opacity(0.7)))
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
        .background(t.bg.ignoresSafeArea(edges: .bottom))
        .onAppear {
            if store.profile.speak, let c = card, feedback.kind == .correct, question?.t != .build {
                services.speech.speak(feedback.correctText.isEmpty ? c.card.a : feedback.correctText, lang: c.tts)
            }
        }
        .accessibilityElement(children: .contain)
    }
}
