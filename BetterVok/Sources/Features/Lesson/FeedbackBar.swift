import SwiftUI

// ============================================================================
// Rückmeldung v6 – wie im Original gemessen:
//  richtig: Fläche #D7FFB8, Häkchen-Kreis 60 pt #58A700, Titel 24 pt fett #58A700, Knöpfe „ERKLÄR MIR MEINE ANTWORT“
//           (Umriss: Rand + Lippe #A5ED6E) und „WEITER“ (#58CC02 / Lippe #58A700);
//  Combo (ab 5 in Folge): Fläche #A7FFFE, Kreis/Knopf cyan, Text #1899D6, Lichtstreifen fährt durch;
//  falsch: Fläche #FFDFE0, Titel „Richtige Lösung:“ #EA2B2B, Lösung darunter, Knopf „OK“ rot.
//  Breit (iPad): Text links, Knöpfe rechts; schmal (iPhone): Knöpfe darunter über die ganze Breite.
// ============================================================================

@MainActor struct FeedbackBar: View {
    let feedback: AnswerFeedback
    let question: Question?
    var onWhy: () -> Void
    var onNext: () -> Void

    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var services: AppServices
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var iconIn = false
    @State private var headIn = false
    @State private var shake: CGFloat = 0

    /// Ab 5 richtigen in Folge: Combo-Stil (cyan statt grün).
    private var comboStyle: Bool { return feedback.kind == .correct && feedback.comboNow >= 5 }

    private static let praise = ["Super gemacht!", "Super!", "Klasse!", "Richtig!", "Stark!", "Sehr schön!", "Genau!", "Spitze!"]

    private struct Look {
        var bg: Color
        var ink: Color
        var circle: Color
        var glyph: String
        var head: String
        var primary: ChunkyTone
        var outline: ChunkyTone
        var nextTitle: String
    }

    /// Sprechaufgabe richtig: wie im Original „Schön! Du hast gesagt:“ und darunter der Satz.
    private var saidIt: Bool { return feedback.kind == .correct && question?.t == .speak }

    private var look: Look {
        let i = abs((question?.id.uuidString ?? "").hashValue) % Self.praise.count
        let praiseHead = saidIt ? "Schön! Du hast gesagt:" : Self.praise[i]
        switch feedback.kind {
        case .correct:
            if comboStyle {
                return Look(bg: Theme.comboBg, ink: Theme.comboInk, circle: Theme.comboBtn, glyph: "check", head: praiseHead,
                            primary: .combo, outline: .outline(fill: Theme.comboBg, border: Theme.comboBorder, text: Color(hex: 0x019EDC)),
                            nextTitle: "Weiter")
            }
            return Look(bg: Theme.greenL, ink: Theme.greenInk, circle: Theme.greenD, glyph: "check", head: praiseHead,
                        primary: .green, outline: .outline(fill: Theme.greenL, border: Theme.greenH, text: Theme.greenInk), nextTitle: "Weiter")
        case .typo:
            return Look(bg: Theme.greenL, ink: Theme.greenInk, circle: Theme.greenD, glyph: "check", head: "Achte auf Tippfehler",
                        primary: .green, outline: .outline(fill: Theme.greenL, border: Theme.greenH, text: Theme.greenInk), nextTitle: "Weiter")
        case .wrong:
            return Look(bg: Theme.redL, ink: Theme.redInk, circle: Theme.red, glyph: "x", head: "Richtige Lösung:",
                        primary: .red, outline: .outline(fill: Theme.redL, border: Color(hex: 0xFFB2B2), text: Theme.redInk), nextTitle: "OK")
        case .skipped:
            return Look(bg: Theme.redL, ink: Theme.redInk, circle: Theme.red, glyph: "x", head: "Richtige Lösung:",
                        primary: .red, outline: .outline(fill: Theme.redL, border: Color(hex: 0xFFB2B2), text: Theme.redInk), nextTitle: "OK")
        }
    }

    private var card: EnrichedCard? { return question?.card ?? question?.cards.first }
    private var showsSolution: Bool { return feedback.kind != .correct && !feedback.correctText.isEmpty }

    var body: some View {
        let l = look
        return ViewThatFits(in: .horizontal) {
            HStack(alignment: .center, spacing: 16) {
                info(l)
                Spacer(minLength: 12)
                buttons(l, compact: false)
            }
            .frame(minWidth: 760)
            VStack(alignment: .leading, spacing: 14) {
                info(l)
                buttons(l, compact: true)
            }
        }
        .padding(.horizontal, 24)
        .padding(.top, 20)
        .padding(.bottom, 14)
        .frame(maxWidth: 1080)
        .frame(maxWidth: .infinity)
        .background(
            l.bg
                .overlay { if comboStyle { ComboStreak() } }
                .ignoresSafeArea(edges: .bottom)
        )
        .onAppear {
            withAnimation(.spring(response: 0.42, dampingFraction: 0.5).delay(0.05)) { iconIn = true }
            withAnimation(.spring(response: 0.38, dampingFraction: 0.62).delay(0.1)) { headIn = true }
            if (feedback.kind == .wrong || feedback.kind == .skipped) && !reduceMotion {
                withAnimation(.linear(duration: 0.45).delay(0.32)) { shake = 1 }
            }
            if store.profile.speak, let c = card, feedback.kind == .correct, question?.t != .build {
                services.speech.speak(feedback.correctText.isEmpty ? c.card.a : feedback.correctText, lang: c.tts)
            }
        }
        .accessibilityElement(children: .contain)
    }

    @ViewBuilder private func info(_ l: Look) -> some View {
        HStack(alignment: showsSolution ? .top : .center, spacing: 14) {
            ZStack {
                Circle().fill(l.circle)
                ArtIcon(.raw(l.glyph == "check" ? "gl-check" : "gl-x"), size: 30, tint: .white)
            }
            .frame(width: 60, height: 60)
            .scaleEffect(iconIn ? 1 : 0.2)
            .rotationEffect(.degrees(iconIn ? 0 : -90))
            .modifier(ShakeEffect(amount: shake))       // falsch: kurzes Kopfschütteln nach dem Einspringen
            VStack(alignment: .leading, spacing: 6) {
                HStack(spacing: 8) {
                    Text(l.head).bvFont(24, .heavy, relativeTo: .title2).foregroundStyle(l.ink)
                        .scaleEffect(headIn ? 1 : 0.7, anchor: .leading)
                        .opacity(headIn ? 1 : 0)
                    if feedback.heartLost {
                        Text("−1 Herz").bvFont(13, .black, relativeTo: .caption).foregroundStyle(Theme.redInk)
                            .padding(.horizontal, 8).padding(.vertical, 3)
                            .background(Capsule().fill(Theme.snow))
                    }
                }
                if showsSolution {
                    HStack(spacing: 8) {
                        Text(feedback.correctText).bvFont(19, .bold).foregroundStyle(l.ink)
                            .fixedSize(horizontal: false, vertical: true)
                        if let c = card, question?.t != .build {
                            SpeakerButton(text: feedback.correctText, lang: c.tts, size: 20)
                        }
                    }
                    .accessibilityElement(children: .combine)
                    .accessibilityLabel("Richtige Lösung: \(feedback.correctText)")
                } else if saidIt, let c = card {
                    HStack(spacing: 8) {
                        Text(TextClean.display(c.card.a)).bvFont(19, .bold).foregroundStyle(l.ink)
                            .fixedSize(horizontal: false, vertical: true)
                        SpeakerButton(text: c.card.a, lang: c.tts, size: 20)
                    }
                    .accessibilityElement(children: .combine)
                } else if !feedback.line.isEmpty {
                    Text(feedback.line).bvFont(19, .bold).foregroundStyle(l.ink)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
        }
    }

    @ViewBuilder private func buttons(_ l: Look, compact: Bool) -> some View {
        if compact {
            VStack(spacing: 10) {
                ChunkyButton(tone: l.primary, wide: true, action: onNext, label: { Text(l.nextTitle) })
                ChunkyButton(tone: l.outline, wide: true, action: onWhy, label: { Text("Erklär mir meine Antwort") })
            }
        } else {
            HStack(spacing: 14) {
                ChunkyButton(tone: l.outline, action: onWhy, label: { Text("Erklär mir meine Antwort") })
                    .frame(width: 306)
                ChunkyButton(tone: l.primary, wide: true, action: onNext, label: { Text(l.nextTitle) })
                    .frame(width: 150)
            }
        }
    }
}

/// Combo: ein heller Cyan-Streifen fährt schräg durch die Leiste (wie im Original), alle 1,8 s.
@MainActor private struct ComboStreak: View {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    var body: some View {
        GeometryReader { geo in
            TimelineView(.animation(minimumInterval: 1.0 / 40.0, paused: reduceMotion)) { tl in
                let t = tl.date.timeIntervalSinceReferenceDate
                let u = (t.truncatingRemainder(dividingBy: 1.8)) / 1.8
                let x = -80 + (geo.size.width + 160) * CGFloat(u)
                Rectangle().fill(Color.white.opacity(0.55))
                    .frame(width: 34, height: geo.size.height * 1.6)
                    .rotationEffect(.degrees(18))
                    .position(x: x, y: geo.size.height / 2)
                    .opacity(reduceMotion ? 0 : 1)
            }
        }
        .clipped()
        .allowsHitTesting(false)
    }
}
