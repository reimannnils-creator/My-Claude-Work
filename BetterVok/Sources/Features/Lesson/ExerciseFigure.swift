import SwiftUI

// ============================================================================
// Zu jeder Aufgabe die passende Figur, mit passendem Gesicht und einem kurzen Satz.
//  - Übersetzen, Auswählen, Tippen, Satz bauen: die Fach-Figur (Latein → Prof. Fuchs, Englisch → Otti, Mathe → Nuss …) denkt mit.
//  - Hören, Diktat, Sprechen: Hoppel (große Ohren).
//  - Paare, „Was passt nicht?“: Rocco (Spiele). Wissen, Erklären, Sortieren, „Stimmt das?“: Bruno.
//  - Buchstaben legen, Reihenfolge: Tilda (in Ruhe). Formen und Stammformen: Prof. Fuchs. Rechnen: Nuss.
// ============================================================================

struct ExerciseRole: Equatable {
    var kind: CharacterKind
    var mood: MascotMood
    var tip: String

    /// subject = Figur des Fachs (aus CharacterKind.forSubject).
    static func of(_ t: QuestionType, dir: String = "ab", subject: CharacterKind) -> ExerciseRole {
        switch t {
        case .intro:
            return ExerciseRole(kind: subject, mood: .happy, tip: "Schau dir das Wort an. Gleich übst du es.")
        case .mc:
            switch dir {
            case "hr": return ExerciseRole(kind: .hoppel, mood: .happy, tip: "Spitz die Ohren, dann wähle die Übersetzung.")
            case "cz": return ExerciseRole(kind: subject, mood: .think, tip: "Welches Wort passt in die Lücke?")
            default:   return ExerciseRole(kind: subject, mood: .think, tip: "Welche Übersetzung stimmt?")
            }
        case .type:
            return ExerciseRole(kind: subject, mood: .think, tip: "Schreib das Wort.")
        case .dictation:
            return ExerciseRole(kind: .hoppel, mood: .happy, tip: "Ich lese vor. Schreib, was du hörst.")
        case .build:
            return ExerciseRole(kind: subject, mood: .think, tip: "Bring die Wörter in die richtige Reihenfolge.")
        case .match:
            return ExerciseRole(kind: .rocco, mood: .happy, tip: "Tippe links, dann rechts. Finde alle Paare.")
        case .speak:
            return ExerciseRole(kind: .hoppel, mood: .happy, tip: "Sag es laut. Ich höre zu.")
        case .trueFalse:
            return ExerciseRole(kind: .bruno, mood: .think, tip: "Stimmt das wirklich? Denk kurz nach.")
        case .forms:
            return ExerciseRole(kind: .fuchs, mood: .think, tip: "Schau auf die Endung.")
        case .gender:
            return ExerciseRole(kind: .fuchs, mood: .think, tip: "Welches Geschlecht hat das Wort?")
        case .parts:
            return ExerciseRole(kind: .fuchs, mood: .think, tip: "Welche Form fehlt?")
        case .oddOne:
            return ExerciseRole(kind: .rocco, mood: .wink, tip: "Eins gehört nicht dazu.")
        case .spell:
            return ExerciseRole(kind: .tilda, mood: .think, tip: "Leg das Wort Buchstabe für Buchstabe.")
        case .numeric:
            return ExerciseRole(kind: .nuss, mood: .think, tip: "Rechne in Ruhe nach.")
        case .explain:
            return ExerciseRole(kind: .bruno, mood: .happy, tip: "Erklär es in eigenen Worten.")
        case .order:
            return ExerciseRole(kind: .tilda, mood: .think, tip: "Was kommt zuerst?")
        case .sort:
            return ExerciseRole(kind: .bruno, mood: .think, tip: "Welche Gruppe passt?")
        }
    }
}

/// Figur mit kurzer Sprechblase unter dem Aufgabentitel (für Aufgaben ohne Satz, den die Figur „sagt“).
@MainActor struct TaskCompanion: View {
    let question: Question
    var moves = false              // Mund bewegt sich, solange das Handy vorliest
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var services: AppServices

    private var role: ExerciseRole {
        let cid = (question.card ?? question.cards.first)?.courseID ?? ""
        let subject = CharacterKind.forSubject(store.course(id: cid)?.subj ?? "")
        var r = ExerciseRole.of(question.t, dir: question.dir, subject: subject)
        // Kurs-ZIP: Die Aufgabe kann ihre Figur und ihren eigenen Hinweis mitbringen.
        if let c = question.character { r = ExerciseRole(kind: c, mood: r.mood, tip: r.tip) }
        if !question.tip.isEmpty { r = ExerciseRole(kind: r.kind, mood: r.mood, tip: question.tip) }
        return r
    }

    var body: some View {
        let r = role
        HStack(alignment: .bottom, spacing: 4) {
            SpeakingMascot(kind: r.kind, mood: r.mood, width: 84, enabled: moves, speech: services.speech)
            SpeechBubble(tail: .left) {
                Text(r.tip)
                    .bvFont(16, .heavy, relativeTo: .subheadline)
                    .foregroundStyle(Theme.ink)
                    .fixedSize(horizontal: false, vertical: true)
            }
            .padding(.leading, 6)
            .padding(.bottom, 14)
            Spacer(minLength: 0)
        }
        .accessibilityElement(children: .combine)
        .accessibilityLabel("\(r.kind.title): \(r.tip)")
    }
}

/// Figur, die den Mund bewegt, solange vorgelesen wird (beobachtet den Sprachdienst selbst).
@MainActor private struct SpeakingMascot: View {
    let kind: CharacterKind
    let mood: MascotMood
    let width: CGFloat
    let enabled: Bool
    @ObservedObject var speech: SpeechService

    var body: some View {
        MascotView(kind: kind, mood: mood, width: width, talking: enabled && speech.isSpeaking)
            .frame(width: width)
    }
}

/// Einzelwort-Karte (Referenz 7368): große Karte mit Stapelkanten dahinter, die Figur lugt über die Oberkante.
/// Die Figur steht hinter der Karte, ihre untere Hälfte ist verdeckt.
@MainActor struct VocabPeekCard: View {
    let text: String
    let kind: CharacterKind
    var mood: MascotMood = .think
    var subtitle: String? = nil
    var figureWidth: CGFloat = 118
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var up = false

    var body: some View {
        ZStack(alignment: .top) {
            MascotView(kind: kind, mood: mood, width: figureWidth)
                .frame(width: figureWidth)
                .offset(y: up || reduceMotion ? 0 : 36)
                .opacity(up || reduceMotion ? 1 : 0)
            ZStack {
                RoundedRectangle(cornerRadius: 26, style: .continuous).fill(Theme.swan)
                    .padding(.horizontal, 22).offset(y: 12)
                RoundedRectangle(cornerRadius: 26, style: .continuous).fill(Theme.swan)
                    .padding(.horizontal, 11).offset(y: 6)
                RoundedRectangle(cornerRadius: 26, style: .continuous).fill(Theme.snow)
                    .overlay(RoundedRectangle(cornerRadius: 26, style: .continuous).strokeBorder(Theme.swan, lineWidth: 2))
                VStack(spacing: 4) {
                    Text(text).bvDisplay(34, relativeTo: .largeTitle)
                        .foregroundStyle(Theme.ink)
                        .multilineTextAlignment(.center)
                        .minimumScaleFactor(0.6)
                    if let sub = subtitle, !sub.isEmpty {
                        Text(sub).bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf)
                    }
                }
                .padding(.horizontal, 18)
            }
            .frame(height: 112)
            .padding(.top, figureWidth * 0.62)
            .padding(.bottom, 14)
        }
        .frame(maxWidth: .infinity)
        .onAppear { withAnimation(.spring(response: 0.55, dampingFraction: 0.62).delay(0.08)) { up = true } }
        .accessibilityElement(children: .combine)
        .accessibilityLabel(text)
    }
}
