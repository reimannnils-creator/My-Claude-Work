import SwiftUI

// ============================================================================
// Kurs bearbeiten: Name, Farbe, Einheiten (öffnen, verschieben, löschen), Wörter einfügen, Export, Kurs löschen.
// Die Karten selbst bearbeitest du in der Einheit (UnitEditorView).
// ============================================================================

@MainActor struct CourseEditorView: View {
    let courseID: String

    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var router: AppRouter
    @Environment(\.dismiss) private var dismiss

    @State private var title = ""
    @State private var confirmDelete = false
    @State private var unitToDelete: CourseUnit? = nil
    @State private var deletedCourse = false

    private var course: Course? { return store.course(id: courseID) }

    @State private var showTable = false

    var body: some View {
        PageScaffold(title: "Kurs bearbeiten") {
            if let c = course {
                content(c)
            } else {
                EmptyStateView(kind: .piks, mood: .think, title: "Kurs nicht gefunden", message: "Dieser Kurs existiert nicht mehr.")
            }
        }
        .onAppear { title = course?.title ?? "" }
        .onDisappear { if !deletedCourse { commitTitle() } }
        .alert("Kurs löschen?", isPresented: $confirmDelete) {
            Button("Behalten", role: .cancel) {}
            Button("Löschen", role: .destructive) {
                deletedCourse = true
                store.deleteCourse(id: courseID)
                dismiss()
            }
        } message: {
            if let c = course {
                Text("„\(c.title)“ mit \(Fmt.plural(c.units.count, "Einheit", "Einheiten")) und \(Fmt.plural(store.wordCount(c), "Wort", "Wörtern")) und dein Fortschritt darin gehen verloren.")
            }
        }
        .alert("Einheit löschen?", isPresented: Binding(get: { unitToDelete != nil }, set: { if !$0 { unitToDelete = nil } }), presenting: unitToDelete) { u in
            Button("Behalten", role: .cancel) {}
            Button("Löschen", role: .destructive) { removeUnit(u) }
        } message: { u in
            Text("„\(u.title)“ mit \(Fmt.plural(u.cards.count, "Karte", "Karten")) und dein Fortschritt darin gehen verloren.")
        }
    }

    @ViewBuilder
    private func content(_ c: Course) -> some View {
        SettingsGroup(title: "Kurs") {
            Text("Name").bvFont(12, .heavy, relativeTo: .caption).foregroundStyle(Theme.wolf)
            BVField(placeholder: "Name des Kurses", text: $title, submit: { commitTitle() })
            HStack(spacing: 8) {
                Pill(text: store.subject(id: c.subj).name, fg: CourseTint.of(c.color).cd, bg: CourseTint.of(c.color).cl)
                Text("\(Fmt.plural(c.units.count, "Einheit", "Einheiten")) · \(Fmt.plural(store.wordCount(c), "Wort", "Wörter"))")
                    .bvFont(13, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf)
            }
            Text("Farbe").bvFont(12, .heavy, relativeTo: .caption).foregroundStyle(Theme.wolf)
            ColorChips(selection: Binding(get: { c.color }, set: { setColor($0) }))
            if c.id != store.currentCourseID {
                ChunkyButton(tone: .blue, small: true, wide: true, action: { store.currentCourseID = c.id }) { Text("Zum aktuellen Kurs machen") }
            }
            ChunkyButton(tone: .white, small: true, wide: true, action: { showTable = true }) {
                Text(c.info == nil ? "Info-Tabelle erstellen" : "Info-Tabelle ansehen")
            }
        }
        .sheet(isPresented: $showTable) {
            InfoTableView(table: c.info ?? InfoTableBuilder.fromCourse(c, subjectName: store.subject(id: c.subj).name,
                                                                        analysis: ["Aus den Karten erstellt (ohne Fotos, ohne KI)."]),
                          title: c.title)
        }

        VStack(alignment: .leading, spacing: 8) {
            SectionLabel(text: "Einheiten").padding(.leading, 4)
            if c.secs != nil && !(c.secs ?? []).isEmpty {
                Text("Dieser Kurs hat Abschnitte. Die Reihenfolge der Einheiten bleibt deshalb fest.")
                    .bvFont(13, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf)
            }
            VStack(spacing: 0) {
                ForEach(c.units.indices, id: \.self) { i in
                    unitRow(c, index: i)
                    if i < c.units.count - 1 { SoftDivider() }
                }
            }
            .bvCard()
            ChunkyButton(tone: .white, small: true, wide: true, action: { addUnit(c) }) { Text("Einheit hinzufügen") }
        }

        SettingsGroup(title: "Wörter") {
            NavRow(icon: "book", title: "Mehrere Wörter einfügen", detail: "Liste aus Text oder Zwischenablage") { router.push(.bulkPaste(c.id)) }
            NavRow(icon: "star", title: "Exportieren", detail: "Wortschatz und ganze Kurse") { router.push(.dataTools) }
        }

        Button { confirmDelete = true } label: {
            Text("Kurs löschen").bvFont(17, .heavy).foregroundStyle(Theme.redInk).frame(maxWidth: .infinity, minHeight: 52)
                .background(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).fill(Theme.redL))
        }
        .buttonStyle(PressableStyle(scale: 0.98))
    }

    private func unitRow(_ c: Course, index i: Int) -> some View {
        let u = c.units[i]
        let canMove = (c.secs ?? []).isEmpty
        return HStack(spacing: 0) {
            Button { router.push(.unitEditor(c.id, u.id)) } label: {
                VStack(alignment: .leading, spacing: 2) {
                    Text(u.title.isEmpty ? "Einheit ohne Titel" : u.title).bvFont(17, .heavy).foregroundStyle(Theme.ink).multilineTextAlignment(.leading).lineLimit(2)
                    Text(Fmt.plural(u.cards.count, "Karte", "Karten")).bvFont(13, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf)
                }
                .padding(.leading, 14).padding(.vertical, 8)
                .frame(maxWidth: .infinity, minHeight: 60, alignment: .leading)
                .contentShape(Rectangle())
            }
            .buttonStyle(PressableStyle(scale: 0.99))
            .accessibilityLabel("\(u.title), \(u.cards.count) Karten, bearbeiten")
            Menu {
                if canMove && i > 0 { Button("Nach oben") { move(c, from: i, to: i - 1) } }
                if canMove && i < c.units.count - 1 { Button("Nach unten") { move(c, from: i, to: i + 1) } }
                Button("Löschen", role: .destructive) { unitToDelete = u }
            } label: {
                ArtIcon.ic("list", 20, tint: Theme.wolf).frame(width: 48, height: 52).contentShape(Rectangle())
            }
            .accessibilityLabel("Mehr zu \(u.title)")
        }
    }

    // MARK: Aktionen

    private func commitTitle() {
        guard var c = course else { return }
        let t = title.bvTrimmed
        if t.isEmpty || t == c.title { return }
        c.title = t
        store.updateCourse(c)
    }

    private func setColor(_ id: String) {
        guard var c = course, c.color != id else { return }
        c.color = id
        store.updateCourse(c)
    }

    private func move(_ c: Course, from: Int, to: Int) {
        var n = c
        let u = n.units.remove(at: from)
        n.units.insert(u, at: to)
        store.updateCourse(n)
    }

    private func addUnit(_ c: Course) {
        var n = c
        let u = CardFactory.blankUnit(title: "Einheit \(c.units.count + 1)")
        n.units.append(u)
        store.updateCourse(n)
        router.push(.unitEditor(c.id, u.id))
    }

    private func removeUnit(_ u: CourseUnit) {
        guard var c = course else { return }
        if c.units.count <= 1 {
            router.toast("Ein Kurs braucht mindestens eine Einheit.")
            return
        }
        c.units.removeAll { $0.id == u.id }
        store.updateCourse(c)
    }
}
