import SwiftUI

// ============================================================================
// Kurse verwalten: öffnen, bearbeiten, löschen, neu anlegen, Beispielkurse, Austausch.
// ============================================================================

@MainActor struct CourseListView: View {
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var router: AppRouter
    @State private var deleting: Course? = nil
    @State private var showSamples = false

    var body: some View {
        PageScaffold(title: "Kurse") {
            if store.courses.isEmpty {
                EmptyStateView(kind: .piks, mood: .idle, title: "Noch kein Kurs", message: "Lade Fotos oder Text hoch, oder nimm einen Beispielkurs zum Ausprobieren.")
            } else {
                VStack(spacing: 10) {
                    ForEach(store.courses) { c in
                        row(c)
                    }
                }
            }
            ChunkyButton("Neuer Kurs", wide: true, action: { router.push(.newCourse) })
            ChunkyButton(tone: .white, small: true, wide: true, action: { showSamples = true }) { Text("Beispielkurs hinzufügen") }
            SettingsGroup {
                NavRow(icon: "book", title: "Kurse austauschen", detail: "Exportieren und importieren") { router.push(.dataTools) }
            }
        }
        .sheet(isPresented: $showSamples) {
            SampleCoursesSheet(onAdded: {})
        }
        .alert("Kurs löschen?", isPresented: Binding(get: { deleting != nil }, set: { if !$0 { deleting = nil } }), presenting: deleting) { c in
            Button("Behalten", role: .cancel) {}
            Button("Löschen", role: .destructive) { store.deleteCourse(id: c.id) }
        } message: { c in
            Text("„\(c.title)“ mit \(Fmt.plural(c.units.count, "Einheit", "Einheiten")) und \(Fmt.plural(store.wordCount(c), "Wort", "Wörtern")) und dein Fortschritt darin gehen verloren.")
        }
    }

    private func row(_ c: Course) -> some View {
        let current = c.id == store.currentCourseID
        return HStack(spacing: 0) {
            Button {
                store.currentCourseID = c.id
                router.popToRoot()
                router.tab = .learn
            } label: {
                CourseRowLabel(course: c, current: current)
                    .padding(.leading, 12).padding(.vertical, 8)
                    .frame(maxWidth: .infinity, minHeight: 64, alignment: .leading)
                    .contentShape(Rectangle())
            }
            .buttonStyle(PressableStyle(scale: 0.99))
            .accessibilityLabel("\(c.title) öffnen")
            Button { router.push(.courseEditor(c.id)) } label: {
                ArtIcon.ic("pencil", 20, tint: Theme.wolf).frame(width: 44, height: 48).contentShape(Rectangle())
            }
            .buttonStyle(PressableStyle(scale: 0.9))
            .accessibilityLabel("\(c.title) bearbeiten")
            Button { deleting = c } label: {
                ArtIcon.ic("trash", 20, tint: Theme.redInk).frame(width: 44, height: 48).contentShape(Rectangle())
            }
            .buttonStyle(PressableStyle(scale: 0.9))
            .accessibilityLabel("\(c.title) löschen")
        }
        .padding(.trailing, 4)
        .background(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).fill(Theme.snow))
        .overlay(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).strokeBorder(current ? Theme.greenB : Color.clear, lineWidth: 2.5))
        .liftSmall()
    }
}

// MARK: - Neuer Kurs

@MainActor struct NewCourseView: View {
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var router: AppRouter

    @State private var title = ""
    @State private var subjectID = "en"
    @State private var color = "green"
    @State private var showSamples = false

    var body: some View {
        PageScaffold(title: "Neuer Kurs") {
            SettingsGroup(title: "Aus Fotos oder Text") {
                Text("Piks liest dein Heft, Buch oder deinen Text und baut daraus Einheiten mit Aufgaben.")
                    .bvFont(15, .bold, relativeTo: .subheadline).foregroundStyle(Theme.wolf).fixedSize(horizontal: false, vertical: true)
                ChunkyButton("Foto oder Text hochladen", wide: true, action: { router.present(.upload(firstCourse: false)) })
            }
            SettingsGroup(title: "Von Hand anlegen") {
                Text("Name").bvFont(12, .heavy, relativeTo: .caption).foregroundStyle(Theme.wolf)
                BVField(placeholder: "z. B. Englisch Unit 3", text: $title)
                Text("Fach").bvFont(12, .heavy, relativeTo: .caption).foregroundStyle(Theme.wolf)
                FlowLayout(spacing: 8, lineSpacing: 8) {
                    ForEach(store.allSubjects) { s in
                        BVChip(title: s.name, selected: s.id == subjectID) { subjectID = s.id }
                    }
                }
                Text("Farbe").bvFont(12, .heavy, relativeTo: .caption).foregroundStyle(Theme.wolf)
                ColorChips(selection: $color)
                ChunkyButton("Anlegen und Karten eintragen", wide: true, action: { create() })
                    .disabled(title.bvTrimmed.isEmpty)
            }
            SettingsGroup(title: "Anderes") {
                NavRow(icon: "star", title: "Beispielkurs", detail: "Fertig gebaut, zum Ausprobieren") { showSamples = true }
                NavRow(icon: "book", title: "Aus Datei importieren", detail: "Wortschatz und ganze Kurse") { router.push(.dataTools) }
            }
        }
        .sheet(isPresented: $showSamples) {
            SampleCoursesSheet(onAdded: {
                router.popToRoot()
                router.tab = .learn
            })
        }
        .onAppear {
            subjectID = store.currentCourse?.subj ?? store.profile.subjects.first ?? store.allSubjects.first?.id ?? "en"
            color = CourseTint.all[store.courses.count % CourseTint.all.count].id
        }
    }

    private func create() {
        let t = title.bvTrimmed
        if t.isEmpty { return }
        let sb = store.subject(id: subjectID)
        let id = "c" + String(UUID().uuidString.lowercased().replacingOccurrences(of: "-", with: "").prefix(12))
        let c = Course(id: id, title: t, subj: sb.id, kind: sb.kind, color: color, units: [CardFactory.blankUnit(title: "Einheit 1")])
        store.addCourse(c, makeCurrent: true)
        // Diese Seite durch den Editor ersetzen
        if router.path.isEmpty { router.push(.courseEditor(id)) } else { router.path[router.path.count - 1] = .courseEditor(id) }
    }
}

/// Auswahl der Kursfarbe.
@MainActor struct ColorChips: View {
    @Binding var selection: String

    var body: some View {
        HStack(spacing: 10) {
            ForEach(CourseTint.all, id: \.id) { item in
                let t = CourseTint.of(item.id)
                Button { selection = item.id } label: {
                    ZStack {
                        Circle().fill(t.c)
                        if selection == item.id { ArtIcon.ic("check", 18, tint: .white) }
                    }
                    .frame(width: 40, height: 40)
                    .overlay(Circle().strokeBorder(selection == item.id ? Theme.ink.opacity(0.35) : Color.clear, lineWidth: 3))
                    .frame(width: 44, height: 44)
                    .contentShape(Rectangle())
                }
                .buttonStyle(PressableStyle(scale: 0.9))
                .accessibilityLabel(item.name + (selection == item.id ? ", gewählt" : ""))
            }
        }
    }
}
