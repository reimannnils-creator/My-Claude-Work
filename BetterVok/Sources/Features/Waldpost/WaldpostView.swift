import SwiftUI

// ============================================================================
// Die Waldpost (Bär): Tagesbericht mit echten Zahlen, Fehlermuster (KI) und Lesetext mit Fragen (ReadingPassage).
// Ohne KI-Engine gibt es den Tagesbericht trotzdem, Lesetext und Fehlermuster brauchen eine.
// ============================================================================

@MainActor struct WaldpostView: View {
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var services: AppServices
    @EnvironmentObject private var router: AppRouter

    @State private var passage: ReadingPassage? = nil
    @State private var loading = false
    @State private var loadError: String? = nil
    @State private var report: WeaknessReport? = nil
    @State private var reportLoading = false
    @State private var reportNote: String? = nil

    private var today: String {
        return Date().formatted(Date.FormatStyle().weekday(.wide).day().month(.wide).locale(Locale(identifier: "de_DE")))
    }

    var body: some View {
        VStack(spacing: 0) {
            HStack {
                IconButton(icon: "x", label: "Schließen") { router.dismissCover() }
                Spacer()
            }
            .padding(.horizontal, 8)
            ScrollView {
                VStack(spacing: 16) {
                    masthead
                    dayReport
                    weakness
                    reading
                }
                .padding(.horizontal, 16).padding(.bottom, 30)
                .bvColumn(Theme.column)
            }
        }
        .bvScreen()
    }

    // MARK: Zeitungskopf

    private var masthead: some View {
        VStack(spacing: 6) {
            MascotView(kind: .baer, mood: store.learnedToday ? .happy : .idle, width: 150)
            Text("Die Waldpost").bvDisplay(34, relativeTo: .largeTitle).foregroundStyle(Theme.woodInk).accessibilityAddTraits(.isHeader)
            Text(today).bvFont(14, .heavy, relativeTo: .footnote).foregroundStyle(Theme.woodInk.opacity(0.8))
        }
        .frame(maxWidth: .infinity)
    }

    // MARK: Tagesbericht

    private var dayReport: some View {
        let goal = max(1, store.profile.goal)
        let xp = store.xpToday
        let weak = store.weakCards().count
        return VStack(alignment: .leading, spacing: 10) {
            Text("Tagesbericht").bvDisplay(22, relativeTo: .title3).foregroundStyle(Theme.woodInk)
            Text(headline(xp: xp, goal: goal)).bvFont(17, .bold).foregroundStyle(Theme.ink).fixedSize(horizontal: false, vertical: true)
            BVProgressBar(value: Double(min(xp, goal)) / Double(goal), tint: xp >= goal ? Theme.gold : Theme.greenB, height: 12)
            VStack(spacing: 0) {
                line("XP heute", "\(Fmt.n(xp)) von \(goal)")
                SoftDivider()
                line("Lektionen heute", Fmt.n(store.lessonsToday))
                SoftDivider()
                line("Serie", "\(store.streak) \(store.streak == 1 ? "Tag" : "Tage")")
                SoftDivider()
                line("Heute fällig", store.dueCount == 0 ? "nichts" : Fmt.plural(store.dueCount, "Wort", "Wörter"))
                SoftDivider()
                line("Zum Üben", weak == 0 ? "nichts" : Fmt.plural(weak, "Wort", "Wörter"))
            }
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(RoundedRectangle(cornerRadius: Theme.rL, style: .continuous).fill(Theme.honeyL))
        .overlay(RoundedRectangle(cornerRadius: Theme.rL, style: .continuous).strokeBorder(Theme.woodD.opacity(0.6), lineWidth: 2.5))
    }

    private func headline(xp: Int, goal: Int) -> String {
        if xp >= goal { return "Tagesziel geschafft. Mehr XP gehen immer." }
        if xp > 0 { return "Noch \(goal - xp) XP bis zum Tagesziel." }
        return "Heute steht noch nichts in der Zeitung. Eine Lektion ändert das."
    }

    private func line(_ t: String, _ v: String) -> some View {
        HStack {
            Text(t).bvFont(15, .bold, relativeTo: .subheadline).foregroundStyle(Theme.woodInk)
            Spacer()
            Text(v).bvFont(15, .heavy, relativeTo: .subheadline).foregroundStyle(Theme.ink)
        }
        .frame(minHeight: 40)
        .accessibilityElement(children: .combine)
    }

    // MARK: Fehlermuster

    @ViewBuilder private var weakness: some View {
        let weak = store.weakCards()
        if !weak.isEmpty {
            VStack(alignment: .leading, spacing: 10) {
                Text("Was hakt?").bvDisplay(22, relativeTo: .title3).foregroundStyle(Theme.ink)
                if let r = report {
                    Text(r.summary).bvFont(16, .bold).foregroundStyle(Theme.ink).fixedSize(horizontal: false, vertical: true)
                    ForEach(r.tips.indices, id: \.self) { i in
                        HStack(alignment: .top, spacing: 8) {
                            Text("\(i + 1).").bvFont(15, .heavy).foregroundStyle(Theme.greenInk)
                            Text(r.tips[i]).bvFont(15, .bold, relativeTo: .subheadline).foregroundStyle(Theme.wolf).fixedSize(horizontal: false, vertical: true)
                        }
                    }
                } else {
                    Text("Der Bär schaut sich deine \(Fmt.plural(weak.count, "schwaches Wort", "schwachen Wörter")) an und sucht nach einem Muster.")
                        .bvFont(15, .bold, relativeTo: .subheadline).foregroundStyle(Theme.wolf).fixedSize(horizontal: false, vertical: true)
                    ChunkyButton(tone: .white, small: true, wide: true, action: { analyse(weak) }) { Text(reportLoading ? "Er liest …" : "Fehlermuster prüfen") }
                        .disabled(reportLoading)
                }
                if let n = reportNote { NoticeCard(style: .info, text: n) }
            }
            .padding(16)
            .frame(maxWidth: .infinity, alignment: .leading)
            .bvCard()
        }
    }

    private func analyse(_ cards: [EnrichedCard]) {
        reportLoading = true
        reportNote = nil
        Task { @MainActor in
            let r = await services.ai.analyseWeakness(cards: Array(cards.prefix(30)))
            reportLoading = false
            if let r = r { report = r } else {
                reportNote = "Dafür braucht der Bär eine KI-Engine. Richte eine in den Einstellungen unter KI-Zentrale ein."
            }
        }
    }

    // MARK: Lesetext

    @ViewBuilder private var reading: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("Lesetext").bvDisplay(22, relativeTo: .title3).foregroundStyle(Theme.ink)
            if let p = passage {
                PassageView(passage: p, onAgain: { passage = nil; loadError = nil }, speakLang: speakLang(for: p))
            } else if store.currentCourse == nil {
                Text("Für einen Lesetext brauche ich einen Kurs.").bvFont(15, .bold, relativeTo: .subheadline).foregroundStyle(Theme.wolf)
            } else {
                Text("Der Bär schreibt dir einen kurzen Text zu „\(store.currentCourse?.title ?? "")“ mit drei Fragen. Für jede richtige Antwort gibt es 2 XP.")
                    .bvFont(15, .bold, relativeTo: .subheadline).foregroundStyle(Theme.wolf).fixedSize(horizontal: false, vertical: true)
                if let e = loadError { NoticeCard(style: .error, text: e, detail: "Der Lesetext braucht eine KI-Engine (KI-Zentrale) und ein Netz, wenn sie in der Cloud läuft.") }
                ChunkyButton(wide: true, action: { load() }) { Text(loading ? "Der Bär schreibt …" : "Lesetext holen") }
                    .disabled(loading)
            }
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .bvCard()
    }

    private func speakLang(for p: ReadingPassage) -> String? {
        let l = p.language
        let isCode = l.range(of: "^[a-z]{2,3}(-[A-Za-z]{2,4})?$", options: .regularExpression) != nil
        if isCode { return l }
        if let c = store.currentCourse { return store.subject(id: c.subj).tts }
        return nil
    }

    private func load() {
        guard let c = store.currentCourse else { return }
        loading = true
        loadError = nil
        Task { @MainActor in
            do {
                let p = try await services.ai.readingPassage(course: c, level: store.profile.level)
                passage = p
            } catch {
                let msg = (error as NSError).localizedDescription
                loadError = msg.isEmpty ? "Der Lesetext konnte nicht gebaut werden." : msg
            }
            loading = false
        }
    }
}

// MARK: - Lesetext mit Fragen

@MainActor struct PassageView: View {
    let passage: ReadingPassage
    var onAgain: () -> Void
    var speakLang: String?

    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var services: AppServices
    @State private var answers: [UUID: Int] = [:]
    @State private var awarded = false

    private var correct: Int { return passage.questions.filter { answers[$0.id] == $0.correctIndex }.count }
    private var allAnswered: Bool { return !passage.questions.isEmpty && answers.count == passage.questions.count }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text(passage.title).bvFont(19, .heavy).foregroundStyle(Theme.ink)
            Text(passage.text).bvFont(17, .bold).foregroundStyle(Theme.eel).lineSpacing(4).fixedSize(horizontal: false, vertical: true)
                .textSelection(.enabled)
            if services.speech.hasVoice(for: speakLang ?? "") {
                HStack(spacing: 10) {
                    Button { services.speech.speak(passage.text, lang: speakLang) } label: {
                        HStack(spacing: 6) { ArtIcon.ic("speaker", 18, tint: Theme.blue); Text("Vorlesen").bvFont(15, .heavy, relativeTo: .subheadline).foregroundStyle(Theme.blueInk) }
                            .frame(minHeight: 44).padding(.horizontal, 6)
                    }
                    Button { services.speech.stop() } label: {
                        Text("Stopp").bvFont(15, .heavy, relativeTo: .subheadline).foregroundStyle(Theme.wolf).frame(minHeight: 44).padding(.horizontal, 6)
                    }
                }
            }
            ForEach(passage.questions.indices, id: \.self) { idx in
                let q = passage.questions[idx]
                QuestionCard(number: idx + 1, q: q, picked: answers[q.id], onPick: { pick(q, $0) })
            }
            if allAnswered {
                NoticeCard(style: correct == passage.questions.count ? .good : .info,
                           text: "\(correct) von \(passage.questions.count) richtig.",
                           detail: awarded && correct > 0 ? "+\(correct * 2) XP" : nil)
                ChunkyButton(tone: .white, small: true, wide: true, action: { onAgain() }) { Text("Neuer Lesetext") }
            }
        }
    }

    private func pick(_ q: ReadingQuestion, _ i: Int) {
        if answers[q.id] != nil { return }
        answers[q.id] = i
        services.feedback.play(i == q.correctIndex ? .correct : .wrong)
        if allAnswered && !awarded {
            awarded = true
            if correct > 0 { store.addXp(correct * 2) }
        }
    }
}

@MainActor struct QuestionCard: View {
    let number: Int
    let q: ReadingQuestion
    let picked: Int?
    let onPick: (Int) -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("\(number). \(q.q)").bvFont(16, .heavy).foregroundStyle(Theme.ink).fixedSize(horizontal: false, vertical: true)
            ForEach(q.options.indices, id: \.self) { i in
                let state: GameTile.Mode = {
                    guard let p = picked else { return .normal }
                    if i == q.correctIndex { return .ok }
                    if i == p { return .bad }
                    return .normal
                }()
                GameTile(text: q.options[i], state: state, minHeight: 48, action: { onPick(i) })
                    .disabled(picked != nil)
            }
            if picked != nil && !q.explanation.isEmpty {
                Text(q.explanation).bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf).fixedSize(horizontal: false, vertical: true)
            }
        }
        .padding(12)
        .background(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).fill(Theme.polar))
    }
}
