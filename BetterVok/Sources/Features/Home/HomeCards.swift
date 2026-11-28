import SwiftUI

// ============================================================================
// Karten auf dem Home-Bildschirm: „Nächster Schritt“, Piks-Tipp, Waldpost (Bär), Heute fällig.
// ============================================================================

@MainActor struct NextStepCard: View {
    let step: NextStep
    var onGo: () -> Void

    private var icon: String {
        switch step.kind {
        case .continueUnit: return "acorn"
        case .dueReview: return "calendar"
        case .weakTraining: return "dumbbell"
        case .newCourse: return "camera"
        case .readNews: return "book"
        case .dailyGoal: return "timer"
        }
    }

    private var buttonTitle: String {
        switch step.kind {
        case .continueUnit: return "Weiter"
        case .dueReview: return "Wiederholen"
        case .weakTraining: return "Üben"
        case .newCourse: return "Kurs erstellen"
        case .readNews: return "Lesen"
        case .dailyGoal: return "Starten"
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 12) {
                ArtIcon.il(icon, 36)
                    .frame(width: 56, height: 56)
                    .background(RoundedRectangle(cornerRadius: 16, style: .continuous).fill(Theme.goldL))
                VStack(alignment: .leading, spacing: 2) {
                    SectionLabel(text: "Nächster Schritt")
                    Text(step.title).bvDisplay(22, relativeTo: .title3).foregroundStyle(Theme.ink)
                    Text(step.detail).bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf)
                        .fixedSize(horizontal: false, vertical: true)
                }
                Spacer(minLength: 0)
            }
            HStack {
                Text("ca. \(step.minutes) Min.").bvFont(14, .heavy, relativeTo: .footnote).foregroundStyle(Theme.wolf)
                Spacer()
                ChunkyButton(small: true, action: onGo, label: { Text(buttonTitle) })
            }
        }
        .padding(16)
        .background(RoundedRectangle(cornerRadius: Theme.rL, style: .continuous).fill(Theme.snow))
        .lift()
        .accessibilityElement(children: .contain)
    }
}

@MainActor struct PiksTipCard: View {
    let text: String

    var body: some View {
        HStack(alignment: .center, spacing: 10) {
            MascotView(kind: .piks, mood: .idle, width: 84)
            SpeechBubble(tail: .left) {
                Text(text).bvFont(15, .heavy, relativeTo: .subheadline).foregroundStyle(Theme.ink)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
        .accessibilityElement(children: .combine)
        .accessibilityLabel("Piks sagt: \(text)")
    }
}

/// „Die Waldpost“: Bär mit Zeitung, Tagesbericht und Lesetext.
@MainActor struct WaldpostCard: View {
    @EnvironmentObject private var store: AppStore
    var onOpen: () -> Void

    private var summary: String {
        var parts: [String] = []
        if store.xpToday > 0 { parts.append("\(store.xpToday) XP heute") }
        if store.lessonsToday > 0 { parts.append(Fmt.plural(store.lessonsToday, "Lektion", "Lektionen")) }
        if store.streak > 0 { parts.append("Serie \(store.streak)") }
        if parts.isEmpty { return "Heute steht noch nichts in der Zeitung. Eine Lektion ändert das." }
        return parts.joined(separator: " · ")
    }

    var body: some View {
        Button(action: onOpen) {
            HStack(spacing: 12) {
                MascotView(kind: .baer, mood: .idle, width: 92)
                VStack(alignment: .leading, spacing: 3) {
                    Text("Die Waldpost").bvDisplay(22, relativeTo: .title3).foregroundStyle(Theme.woodInk)
                    Text(summary).bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(Theme.woodInk.opacity(0.85))
                        .multilineTextAlignment(.leading)
                    Text("Tagesbericht und Lesetext lesen").bvFont(14, .heavy, relativeTo: .footnote).foregroundStyle(Theme.greenInk)
                }
                Spacer(minLength: 0)
            }
            .padding(14)
            .background(RoundedRectangle(cornerRadius: Theme.rL, style: .continuous).fill(Theme.wood.opacity(0.55)))
            .contentShape(Rectangle())
        }
        .buttonStyle(PressableStyle())
        .accessibilityLabel("Die Waldpost, Tagesbericht und Lesetext von Bär Waldpost")
    }
}

@MainActor struct SampleCoursesSheet: View {
    @EnvironmentObject private var store: AppStore
    @Environment(\.dismiss) private var dismiss
    var onAdded: () -> Void = {}

    private let ids = ["en", "la", "bio", "ma", "ge"]

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                SheetHeader(title: "Beispielkurse", subtitle: "Fertig gebaut, damit du den Ablauf siehst. Du kannst sie später löschen.")
                ForEach(ids, id: \.self) { id in
                    let s = store.subject(id: id)
                    let have = store.course(id: "s-" + id) != nil
                    Button {
                        if let c = store.addSampleCourse(subject: id) { store.currentCourseID = c.id }
                        onAdded()
                        dismiss()
                    } label: {
                        HStack(spacing: 12) {
                            Text(SubjectFlag.text(id)).bvFont(15, .heavy).foregroundStyle(.white)
                                .frame(minWidth: 44, minHeight: 36)
                                .background(RoundedRectangle(cornerRadius: 10, style: .continuous).fill(Theme.green))
                            Text(s.name).bvFont(17, .heavy).foregroundStyle(Theme.ink)
                            Spacer()
                            if have { Text("schon dabei").bvFont(13, .bold, relativeTo: .caption).foregroundStyle(Theme.wolf) }
                            ArtIcon.ic("plus", 20, tint: Theme.green)
                        }
                        .padding(12)
                        .frame(minHeight: 60)
                        .background(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).fill(Theme.polar))
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(PressableStyle())
                }
            }
            .padding(20)
        }
        .bvSheetStyle()
    }
}
