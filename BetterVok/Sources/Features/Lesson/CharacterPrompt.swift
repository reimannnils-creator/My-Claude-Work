import SwiftUI

// ============================================================================
// Figur mit Sprechblase: Die Fach-Figur (Latein → Prof. Fuchs, Englisch → Otti, Mathe → Nuss …) „sagt“ die Aufgabe.
// Tippen auf die Blase liest vor (wenn eine Stimme da ist). Beim Vorlesen bewegt die Figur den Mund.
// ============================================================================

@MainActor struct CharacterPrompt: View {
    let text: String
    var lang: String? = nil
    var courseID: String = ""
    var size: CGFloat = 30
    var task: QuestionType? = nil      // zu welcher Aufgabe die Figur gehört (bestimmt Figur und Gesicht)
    var dir: String = "ab"
    /// Figur, die der Kurs für diese Aufgabe vorgibt (Kurs-ZIP, Feld „character“); überstimmt die Standard-Figur.
    var character: CharacterKind? = nil
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var services: AppServices
    @ObservedObject private var speech: SpeechService

    init(text: String, lang: String? = nil, courseID: String = "", size: CGFloat = 30, task: QuestionType? = nil, dir: String = "ab", character: CharacterKind? = nil, speech: SpeechService) {
        self.text = text
        self.lang = lang
        self.courseID = courseID
        self.size = size
        self.task = task
        self.dir = dir
        self.character = character
        self._speech = ObservedObject(wrappedValue: speech)
    }

    private var subjectKind: CharacterKind {
        CharacterKind.forSubject(store.course(id: courseID)?.subj ?? "")
    }

    private var role: ExerciseRole? {
        guard let t = task else { return nil }
        return ExerciseRole.of(t, dir: dir, subject: subjectKind)
    }

    private var kind: CharacterKind { character ?? role?.kind ?? subjectKind }

    private var canSpeak: Bool { lang == nil ? false : speech.hasVoice(for: lang ?? "") }

    var body: some View {
        HStack(alignment: .bottom, spacing: 4) {
            MascotView(kind: kind, mood: role?.mood ?? .idle, width: kind == .piks ? 124 : 112, talking: speech.isSpeaking)
                .frame(width: kind == .piks ? 124 : 112)
            Button {
                if canSpeak { speech.speak(text, lang: lang) }
            } label: {
                SpeechBubble(tail: .left) {
                    HStack(alignment: .firstTextBaseline, spacing: 10) {
                        if canSpeak {
                            ArtIcon.ic("speaker", 22, tint: Theme.blue)
                                .alignmentGuide(.firstTextBaseline) { d in d[.bottom] - 4 }
                        }
                        Text(text)
                            .bvDisplay(size, relativeTo: .title)
                            .foregroundStyle(Theme.ink)
                            .multilineTextAlignment(.leading)
                            .fixedSize(horizontal: false, vertical: true)
                            .underline(canSpeak, pattern: .dot, color: Theme.hare)
                    }
                }
                .padding(.leading, 10)
                .padding(.bottom, 30)
            }
            .buttonStyle(PressableStyle(scale: 0.98))
            .disabled(!canSpeak)
            .accessibilityLabel(text)
            .accessibilityHint(canSpeak ? "Tippen zum Vorlesen" : "")
            Spacer(minLength: 0)
        }
    }
}
