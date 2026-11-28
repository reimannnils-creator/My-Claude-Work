import SwiftUI

// ============================================================================
// Vorschau vor dem Speichern: nur fertige, geprüfte Karten. Hinweise der Prüfung (DraftIssue), ehrliche Angaben zur Erkennung,
// Rohtext nur auf Wunsch. Alles bearbeitbar; „Kurs speichern“ legt den Kurs an und startet bei Erststart die erste Lektion.
// ============================================================================

@MainActor struct DraftPreviewView: View {
    let draft: CourseDraft
    let inputs: CourseInputs
    var firstCourse: Bool

    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var services: AppServices
    @EnvironmentObject private var router: AppRouter

    @State private var course: Course
    @State private var issues: [DraftIssue]
    @State private var checking = false
    @State private var rawText: String? = nil
    @State private var loadingRaw = false
    @State private var showRaw = false
    @State private var confirmClose = false
    @State private var error: String? = nil
    @State private var showTable = false

    init(draft: CourseDraft, inputs: CourseInputs, firstCourse: Bool) {
        self.draft = draft
        self.inputs = inputs
        self.firstCourse = firstCourse
        _course = State(initialValue: draft.course)
        _issues = State(initialValue: draft.issues)
    }

    private var subject: Subject { return store.subject(id: course.subj) }
    private var cardCount: Int { return course.units.reduce(0) { $0 + $1.cards.filter { !$0.a.bvTrimmed.isEmpty && !$0.b.bvTrimmed.isEmpty }.count } }

    var body: some View {
        VStack(spacing: 0) {
            HStack {
                Text("Vorschau").bvFont(20, .heavy, relativeTo: .title3).foregroundStyle(Theme.ink).accessibilityAddTraits(.isHeader)
                Spacer()
                Button { confirmClose = true } label: {
                    ArtIcon.ic("x", 22, tint: Theme.wolf).frame(width: 44, height: 44).contentShape(Rectangle())
                }
                .buttonStyle(PressableStyle(scale: 0.9))
                .accessibilityLabel("Schließen")
            }
            .padding(.horizontal, 16)
            .frame(minHeight: 56)

            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    summaryCard
                    if let t = course.info, !t.rows.isEmpty {
                        Button { showTable = true } label: {
                            HStack(spacing: 12) {
                                ArtIcon.il("table", 40)
                                VStack(alignment: .leading, spacing: 2) {
                                    Text("Info-Tabelle ansehen").bvFont(17, .heavy).foregroundStyle(Theme.ink)
                                    Text("\(t.rows.count) Einträge sortiert" + (t.facts.isEmpty ? "" : ", \(t.facts.count) Merksätze") + " · 2 Lesungen und 4 Analysen je Foto")
                                        .bvFont(13, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf)
                                }
                                Spacer()
                                ArtIcon.ic("caret", 16, tint: Theme.wolf).rotationEffect(.degrees(-90))
                            }
                            .padding(14)
                            .background(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).fill(Theme.snow))
                            .liftSmall()
                        }
                        .buttonStyle(PressableStyle(scale: 0.98))
                    }
                    recognitionNotices
                    if !issues.isEmpty { issueSummary }
                    ForEach($course.units) { $u in
                        let uid = u.id
                        UnitEditBlock(unit: $u, labelA: subject.labelA, labelB: subject.labelB,
                                      issues: issues.filter { i in u.cards.contains(where: { $0.id == i.cardID }) },
                                      startsOpen: course.units.first?.id == uid,
                                      onDeleteUnit: { course.units.removeAll { $0.id == uid } },
                                      onApply: { applySuggestion($0) },
                                      onDismiss: { dismissIssue($0) })
                    }
                    ChunkyButton(tone: .white, small: true, action: {
                        course.units.append(CardFactory.blankUnit(title: "Einheit \(course.units.count + 1)"))
                    }, label: { Text("Einheit hinzufügen") })
                    rawBlock
                    if let e = error { NoticeCard(style: .error, text: e) }
                }
                .padding(.horizontal, 20)
                .padding(.bottom, 24)
                .frame(maxWidth: 640)
                .frame(maxWidth: .infinity)
            }
            .scrollDismissesKeyboard(.interactively)

            footer
        }
        .sheet(isPresented: $showTable) {
            if let t = course.info { InfoTableView(table: t, title: course.title) }
        }
        .confirmationDialog("Entwurf verwerfen?", isPresented: $confirmClose, titleVisibility: .visible) {
            Button("Verwerfen", role: .destructive) { router.dismissCover() }
            Button("Weiter bearbeiten", role: .cancel) {}
        } message: {
            Text("Der Kurs wird nicht gespeichert.")
        }
    }

    // MARK: Teile

    private var summaryCard: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 12) {
                MascotView(kind: .piks, mood: .happy, width: 84)
                VStack(alignment: .leading, spacing: 3) {
                    Text("Fertig gebaut").bvFont(14, .heavy, relativeTo: .footnote).foregroundStyle(Theme.wolf)
                    Text("\(Fmt.plural(course.units.count, "Einheit", "Einheiten")) · \(Fmt.plural(cardCount, "Karte", "Karten"))")
                        .bvDisplay(22, relativeTo: .title3).foregroundStyle(Theme.ink)
                }
            }
            BVField(placeholder: "Kursname", text: $course.title, capitalization: .sentences)
            Text("Fach").bvFont(13, .heavy, relativeTo: .caption).foregroundStyle(Theme.wolf)
            FlowLayout(spacing: 8, lineSpacing: 8) {
                ForEach(store.allSubjects) { s in
                    BVChip(title: s.name, selected: course.subj == s.id) {
                        course.subj = s.id
                        course.kind = s.kind
                    }
                }
            }
            Text("Farbe").bvFont(13, .heavy, relativeTo: .caption).foregroundStyle(Theme.wolf)
            colorRow
        }
        .padding(16)
        .background(RoundedRectangle(cornerRadius: Theme.rL, style: .continuous).fill(Theme.snow))
        .lift()
    }

    private var colorRow: some View {
        HStack(spacing: 10) {
            ForEach(CourseTint.all, id: \.id) { c in
                Button { course.color = c.id } label: {
                    Circle().fill(CourseTint.of(c.id).c)
                        .frame(width: 34, height: 34)
                        .overlay(Circle().strokeBorder(Theme.snow, lineWidth: 3))
                        .overlay(Circle().strokeBorder(course.color == c.id ? Theme.ink : Color.clear, lineWidth: 2).padding(-3))
                        .frame(width: 44, height: 44)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(c.name)
                .accessibilityAddTraits(course.color == c.id ? .isSelected : [])
            }
        }
    }

    private var recognitionNotices: some View {
        VStack(alignment: .leading, spacing: 8) {
            if inputs.photos.isEmpty == false {
                if draft.usedVisionModel {
                    NoticeCard(style: .good, text: "Ein Bild-Modell hat deine Fotos angesehen.", detail: "Es versteht Tabellen und Layout besser als reine Texterkennung. Prüfe trotzdem die Karten.")
                } else {
                    NoticeCard(style: .info, text: "Deine Fotos wurden per Texterkennung gelesen.", detail: "Das Gerät liest Schrift, aber keine Bilder. Bei Handschrift oder Skizzen lohnt sich ein Blick auf jede Karte.")
                }
            }
            ForEach(draft.notes, id: \.self) { n in
                NoticeCard(style: .warn, text: n)
            }
        }
    }

    private var issueSummary: some View {
        NoticeCard(style: .warn,
                   text: issues.count == 1 ? "Piks hat 1 Stelle markiert." : "Piks hat \(issues.count) Stellen markiert.",
                   detail: "Die Einheiten mit Hinweis sind aufgeklappt. Übernimm den Vorschlag oder tippe „Passt so“.")
    }

    @ViewBuilder private var rawBlock: some View {
        if !inputs.photos.isEmpty {
            VStack(alignment: .leading, spacing: 8) {
                Button {
                    showRaw.toggle()
                    if showRaw && rawText == nil { loadRaw() }
                } label: {
                    HStack {
                        Text(showRaw ? "Erkannten Rohtext ausblenden" : "Erkannten Rohtext anzeigen")
                            .bvFont(15, .heavy, relativeTo: .subheadline).foregroundStyle(Theme.blueInk)
                        Spacer()
                        ArtIcon.ic("caret", 16, tint: Theme.blue).rotationEffect(.degrees(showRaw ? 180 : 0))
                    }
                    .frame(minHeight: 44)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                if showRaw {
                    if loadingRaw {
                        ProgressView()
                    } else {
                        Text(rawText?.isEmpty == false ? rawText! : "Auf den Fotos wurde kein Text erkannt.")
                            .bvFont(13, .bold, relativeTo: .caption).foregroundStyle(Theme.wolf)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .padding(12)
                            .background(RoundedRectangle(cornerRadius: Theme.rS, style: .continuous).fill(Theme.polar))
                            .textSelection(.enabled)
                    }
                }
            }
        }
    }

    private var footer: some View {
        VStack(spacing: 8) {
            HStack(spacing: 10) {
                ChunkyButton(tone: .white, small: true, action: { runCheck() }, label: { Text(checking ? "Prüft …" : "Nochmal prüfen") })
                    .disabled(checking)
                ChunkyButton(wide: true, action: { save() }, label: { Text(firstCourse ? "Speichern und loslegen" : "Kurs speichern") })
                    .disabled(cardCount == 0)
            }
        }
        .padding(.horizontal, 20)
        .padding(.top, 8)
        .padding(.bottom, 8)
        .frame(maxWidth: 640)
        .frame(maxWidth: .infinity)
        .background(Theme.paper.shadow(color: Theme.shadowBase.opacity(0.12), radius: 8, x: 0, y: -4))
    }

    // MARK: Aktionen

    private func applySuggestion(_ i: DraftIssue) {
        guard let s = i.suggestion else { dismissIssue(i); return }
        for ui in course.units.indices {
            if let ci = course.units[ui].cards.firstIndex(where: { $0.id == i.cardID }) {
                var c = s
                c.id = i.cardID
                course.units[ui].cards[ci] = c
            }
        }
        dismissIssue(i)
    }

    private func dismissIssue(_ i: DraftIssue) {
        issues.removeAll { $0.id == i.id }
    }

    private func runCheck() {
        checking = true
        let snapshot = course
        Task {
            let result = await services.builder.review(snapshot)
            issues = result
            checking = false
            if result.isEmpty { router.toast("Piks findet nichts mehr zu bemängeln.") }
        }
    }

    private func loadRaw() {
        loadingRaw = true
        let photos = inputs.photos
        Task {
            let t = await services.builder.recognizeText(in: photos)
            rawText = t
            loadingRaw = false
        }
    }

    private func save() {
        var c = course
        c.title = c.title.bvTrimmed.isEmpty ? "Mein Kurs" : c.title.bvTrimmed
        for i in c.units.indices {
            c.units[i].cards.removeAll { $0.a.bvTrimmed.isEmpty || $0.b.bvTrimmed.isEmpty }
        }
        c.units.removeAll { $0.cards.isEmpty }
        if c.units.isEmpty {
            error = "Es gibt noch keine vollständige Karte. Jede Karte braucht Begriff und Erklärung."
            return
        }
        store.addCourse(c, makeCurrent: true)
        services.feedback.play(.win)
        if firstCourse {
            let stored = store.course(id: c.id) ?? c
            if let u = stored.units.first {
                let session = store.lessonForNode(unit: u, node: 0)
                router.present(.lesson(LessonLaunch(session: session, title: u.title, courseID: stored.id, unitID: u.id, node: 0)))
                return
            }
        }
        router.dismissCover()
        router.toast("Kurs gespeichert: \(c.title)")
    }
}
