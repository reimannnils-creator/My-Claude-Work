import SwiftUI

// ============================================================================
// Ansichten der v3-Aufgaben: Stimmt das?, Form, Genus, Was passt nicht?, Buchstaben legen, Stammform, Rechnen,
// Erklären, Reihenfolge, Sortieren. Alle mit großen Kacheln (≥ 56 pt), Unterkante, Klang beim Antippen.
// Die Antwort liegt im AnswerDraft; „Prüfen“ in der unteren Leiste schickt sie an die LessonSession.
// ============================================================================

/// Kachel mit Unterkante (gleicher Stil wie die Auswahl-Aufgaben).
@MainActor struct TaskTile: View {
    let text: String
    var selected = false
    var state: TileState = .plain
    var big = false
    var action: () -> Void
    enum TileState { case plain, right, wrong, dim }

    private var colors: (face: Color, lip: Color, ink: Color) {
        switch state {
        case .right: return (Theme.greenL, Theme.greenB, Theme.greenInk)
        case .wrong: return (Theme.redL, Theme.heart, Theme.redInk)
        case .dim: return (Theme.snow, Theme.swan, Theme.wolf)
        case .plain: return selected ? (Theme.blueL, Theme.blueT, Theme.blueInk) : (Theme.snow, Theme.swan, Theme.ink)
        }
    }

    var body: some View {
        Button(action: action) {
            Text(text)
                .bvFont(big ? 22 : 18, .heavy)
                .foregroundStyle(colors.ink)
                .multilineTextAlignment(.center)
                .padding(.horizontal, 14)
                .frame(maxWidth: .infinity, minHeight: big ? 96 : 58)
                .background(
                    ZStack {
                        RoundedRectangle(cornerRadius: 16, style: .continuous).fill(colors.lip).offset(y: 4)
                        RoundedRectangle(cornerRadius: 16, style: .continuous).fill(colors.face)
                        RoundedRectangle(cornerRadius: 16, style: .continuous).strokeBorder(colors.lip, lineWidth: 2)
                    }
                )
        }
        .buttonStyle(NodePressStyle())
        .accessibilityAddTraits(selected ? .isSelected : [])
    }
}

/// Großer Begriff in der Mitte der Aufgabe.
@MainActor struct TaskSubject: View {
    let text: String
    var lang: String? = nil
    var body: some View {
        HStack(spacing: 10) {
            if let l = lang { SpeakerButton(text: text, lang: l) }
            Text(text).bvFont(28, .black, relativeTo: .title).foregroundStyle(Theme.ink).multilineTextAlignment(.leading)
                .fixedSize(horizontal: false, vertical: true)
            Spacer(minLength: 0)
        }
        .padding(.vertical, 6)
    }
}

// MARK: - Auswahl: Stimmt das?, Form, Genus, Was passt nicht?

@MainActor struct ChoiceTaskView: View {
    let question: Question
    @ObservedObject var draft: AnswerDraft
    let locked: Bool
    let feedback: AnswerFeedback?
    @EnvironmentObject private var services: AppServices

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            QuestionTitle(text: question.prompt)
            TaskCompanion(question: question)
            if !question.subject.isEmpty {
                TaskSubject(text: question.subject, lang: question.t == .trueFalse ? nil : question.card?.tts)
            }
            if question.t == .trueFalse {
                HStack(spacing: 12) {
                    ForEach(question.opts) { o in tile(o, big: true) }
                }
            } else {
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 150), spacing: 12)], spacing: 14) {
                    ForEach(question.opts) { o in tile(o, big: false) }
                }
            }
        }
    }

    private func tile(_ o: McOption, big: Bool) -> some View {
        var st: TaskTile.TileState = .plain
        if locked, feedback != nil {
            if o.id == question.correctID { st = .right } else if o.id == draft.selected { st = .wrong } else { st = .dim }
        }
        return TaskTile(text: o.text, selected: draft.selected == o.id, state: st, big: big) {
            guard !locked else { return }
            services.feedback.play(.select)
            draft.selected = o.id
        }
    }
}

// MARK: - Buchstaben legen

@MainActor struct SpellTaskView: View {
    let question: Question
    @ObservedObject var draft: AnswerDraft
    let locked: Bool
    @EnvironmentObject private var services: AppServices

    /// Benutzte Buchstaben als Index in question.items (gleiche Buchstaben können mehrfach vorkommen).
    @State private var used: [Int] = []

    var body: some View {
        VStack(alignment: .leading, spacing: 18) {
            QuestionTitle(text: question.prompt)
            TaskCompanion(question: question)
            TaskSubject(text: question.subject)
            // Antwortzeile
            HStack(spacing: 6) {
                ForEach(Array(used.enumerated()), id: \.offset) { pos, idx in
                    letter(question.items[idx], filled: true) {
                        guard !locked else { return }
                        services.feedback.play(.pop)
                        used.remove(at: pos)
                        sync()
                    }
                }
                if used.isEmpty {
                    Text("Tippe die Buchstaben an").bvFont(15, .bold).foregroundStyle(Theme.wolf).frame(minHeight: 52)
                }
            }
            .frame(maxWidth: .infinity, minHeight: 64)
            .overlay(alignment: .bottom) { Rectangle().fill(Theme.swan).frame(height: 3) }
            // Buchstaben
            FlowLayout(spacing: 8, lineSpacing: 10) {
                ForEach(Array(question.items.enumerated()), id: \.offset) { idx, l in
                    letter(l, filled: false, gone: used.contains(idx)) {
                        guard !locked, !used.contains(idx) else { return }
                        services.feedback.play(.select)
                        used.append(idx)
                        sync()
                    }
                }
            }
        }
        .onChange(of: question.id) { _, _ in used = [] }
    }

    private func sync() { draft.typed = used.map { question.items[$0] }.joined() }

    private func letter(_ l: String, filled: Bool, gone: Bool = false, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(l).bvFont(24, .black).foregroundStyle(gone ? Color.clear : Theme.ink)
                .frame(width: 50, height: 54)
                .background(
                    ZStack {
                        RoundedRectangle(cornerRadius: 12, style: .continuous).fill(gone ? Theme.polar : Theme.swan).offset(y: gone ? 0 : 3)
                        RoundedRectangle(cornerRadius: 12, style: .continuous).fill(gone ? Theme.polar : (filled ? Theme.blueL : Theme.snow))
                    }
                )
        }
        .buttonStyle(NodePressStyle())
        .disabled(gone)
        .accessibilityLabel("Buchstabe \(l)")
    }
}

// MARK: - Stammform, Rechnen, Erklären (Eingabe)

@MainActor struct EntryTaskView: View {
    let question: Question
    @ObservedObject var draft: AnswerDraft
    let locked: Bool
    var onSubmit: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            QuestionTitle(text: question.prompt)
            TaskCompanion(question: question)
            TaskSubject(text: question.subject, lang: question.t == .parts ? question.card?.tts : nil)
            if question.t == .explain {
                ZStack(alignment: .topLeading) {
                    if draft.typed.isEmpty {
                        Text("In ein, zwei Sätzen …").bvFont(17, .bold).foregroundStyle(Theme.wolf).padding(.horizontal, 16).padding(.vertical, 14)
                    }
                    TextEditor(text: $draft.typed)
                        .bvFont(17, .bold)
                        .scrollContentBackground(.hidden)
                        .padding(10)
                        .frame(minHeight: 140)
                        .disabled(locked)
                }
                .background(RoundedRectangle(cornerRadius: Theme.rS, style: .continuous).fill(Theme.polar))
                Text("Prof. Fuchs bewertet nach dem Sinn, nicht nach dem genauen Wortlaut.")
                    .bvFont(13, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf)
            } else {
                BVField(placeholder: question.t == .numeric ? "Ergebnis, z. B. 7/8 oder 0,875" : "Fehlende Form",
                        text: $draft.typed,
                        keyboard: question.t == .numeric ? .numbersAndPunctuation : .default,
                        capitalization: .never, autocorrect: false, autoFocus: true, submit: onSubmit)
                    .disabled(locked)
            }
        }
    }
}

// MARK: - Reihenfolge

@MainActor struct OrderTaskView: View {
    let question: Question
    @ObservedObject var draft: AnswerDraft
    let locked: Bool
    @EnvironmentObject private var services: AppServices

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            QuestionTitle(text: question.prompt)
            TaskCompanion(question: question)
            VStack(spacing: 8) {
                ForEach(Array(draft.built.enumerated()), id: \.offset) { i, item in
                    HStack(spacing: 10) {
                        Text("\(i + 1)").bvFont(16, .black).foregroundStyle(.white)
                            .frame(width: 32, height: 32).background(Circle().fill(Theme.blueT))
                        Text(item).bvFont(18, .heavy).foregroundStyle(Theme.ink)
                        Spacer()
                    }
                    .padding(.horizontal, 12).frame(minHeight: 54)
                    .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(Theme.blueL))
                    .onTapGesture {
                        guard !locked else { return }
                        services.feedback.play(.pop)
                        draft.built.remove(at: i)
                    }
                    .accessibilityElement(children: .combine)
                    .accessibilityHint("Tippen nimmt das Element zurück")
                }
                if draft.built.count < question.items.count {
                    RoundedRectangle(cornerRadius: 14, style: .continuous)
                        .strokeBorder(Theme.swan, style: StrokeStyle(lineWidth: 2.5, dash: [7, 6]))
                        .frame(height: 54)
                        .overlay(Text("Platz \(draft.built.count + 1)").bvFont(15, .bold).foregroundStyle(Theme.wolf))
                }
            }
            FlowLayout(spacing: 10, lineSpacing: 10) {
                ForEach(remaining, id: \.self) { item in
                    TaskTile(text: item) {
                        guard !locked else { return }
                        services.feedback.play(.select)
                        draft.built.append(item)
                    }
                    .fixedSize()
                }
            }
        }
    }

    private var remaining: [String] {
        var left = question.items
        for b in draft.built { if let i = left.firstIndex(of: b) { left.remove(at: i) } }
        return left
    }
}

// MARK: - Sortieren in zwei Gruppen

@MainActor struct SortTaskView: View {
    let question: Question
    @ObservedObject var draft: AnswerDraft
    let locked: Bool
    @EnvironmentObject private var services: AppServices

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            QuestionTitle(text: question.prompt)
            TaskCompanion(question: question)
            ForEach(Array(question.items.enumerated()), id: \.offset) { i, item in
                HStack(spacing: 10) {
                    Text(item).bvFont(18, .heavy).foregroundStyle(Theme.ink).frame(maxWidth: .infinity, alignment: .leading)
                    ForEach(question.groups, id: \.self) { g in
                        let chosen = draft.sorted[i] == g
                        let right = locked && question.answers.indices.contains(i) && question.answers[i] == g
                        Button {
                            guard !locked else { return }
                            services.feedback.play(.select)
                            draft.sorted[i] = g
                        } label: {
                            Text(g).bvFont(14, .heavy, relativeTo: .footnote)
                                .foregroundStyle(chosen ? .white : Theme.ink)
                                .padding(.horizontal, 12).frame(minHeight: 44)
                                .background(Capsule().fill(chosen ? (locked ? (right ? Theme.greenB : Theme.heart) : Theme.blueT) : (right ? Theme.greenL : Theme.polar)))
                        }
                        .buttonStyle(PressableStyle(scale: 0.95))
                        .accessibilityLabel("\(item) zu \(g)")
                    }
                }
                .padding(.horizontal, 12).padding(.vertical, 6)
                .bvTile(radius: 14)
            }
        }
    }
}
