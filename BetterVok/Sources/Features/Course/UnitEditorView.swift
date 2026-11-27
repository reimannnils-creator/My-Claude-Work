import SwiftUI

// ============================================================================
// Einheit bearbeiten: Titel und Karten. Gespeichert wird per Knopf und beim Verlassen der Seite.
// Karten ohne Begriff oder ohne Erklärung werden dabei nicht übernommen.
// ============================================================================

@MainActor struct UnitEditorView: View {
    let courseID: String
    let unitID: String

    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var router: AppRouter
    @Environment(\.dismiss) private var dismiss

    @State private var unit = CourseUnit(id: "", title: "", cards: [])
    @State private var original = CourseUnit(id: "", title: "", cards: [])
    @State private var loaded = false
    @State private var removed = false
    @State private var confirmDelete = false
    @State private var error: String? = nil
    @State private var saved = false

    private var course: Course? { return store.course(id: courseID) }

    var body: some View {
        PageScaffold(title: "Einheit") {
            if let c = course, loaded {
                let sb = store.subject(id: c.subj)
                UnitEditBlock(unit: $unit, labelA: sb.labelA, labelB: sb.labelB, startsOpen: true, onDeleteUnit: { confirmDelete = true })
                let dropped = unit.cards.filter { !isComplete($0) }.count
                if dropped > 0 {
                    NoticeCard(style: .info, text: dropped == 1 ? "1 Karte ist noch unvollständig und wird nicht gespeichert." : "\(dropped) Karten sind noch unvollständig und werden nicht gespeichert.",
                               detail: "Eine Karte braucht Begriff und Erklärung.")
                }
                if let e = error { NoticeCard(style: .error, text: e) }
                if saved { NoticeCard(style: .good, text: "Gespeichert.") }
                ChunkyButton("Speichern", wide: true, action: { save(explicit: true) })
            } else if loaded {
                EmptyStateView(kind: .piks, mood: .think, title: "Einheit nicht gefunden", message: "Diese Einheit gibt es nicht mehr.")
            }
        }
        .onAppear { load() }
        .onDisappear { if !removed { save(explicit: false) } }
        .alert("Einheit löschen?", isPresented: $confirmDelete) {
            Button("Behalten", role: .cancel) {}
            Button("Löschen", role: .destructive) { deleteUnit() }
        } message: {
            Text("„\(unit.title)“ mit \(Fmt.plural(unit.cards.count, "Karte", "Karten")) und dein Fortschritt darin gehen verloren.")
        }
    }

    private func isComplete(_ c: Card) -> Bool { return !c.a.bvTrimmed.isEmpty && !c.b.bvTrimmed.isEmpty }

    private func load() {
        if loaded { return }
        loaded = true
        if let c = course, let u = c.units.first(where: { $0.id == unitID }) {
            unit = u
            original = u
        }
    }

    private func cleaned() -> CourseUnit {
        var u = unit
        u.title = u.title.bvTrimmed.isEmpty ? "Einheit" : u.title.bvTrimmed
        u.cards = u.cards.filter { isComplete($0) }.map { c in
            var n = c
            n.a = c.a.bvTrimmed
            n.b = c.b.bvTrimmed
            return n
        }
        return u
    }

    private func save(explicit: Bool) {
        guard var c = course, let idx = c.units.firstIndex(where: { $0.id == unitID }) else { return }
        let u = cleaned()
        if u == original { if explicit { saved = true; error = nil }; return }
        if u.cards.isEmpty {
            if explicit { error = "Eine Einheit braucht mindestens eine Karte mit Begriff und Erklärung."; saved = false }
            return
        }
        c.units[idx] = u
        store.updateCourse(c)
        original = u
        error = nil
        if explicit {
            unit = u
            saved = true
        }
    }

    private func deleteUnit() {
        guard var c = course else { return }
        if c.units.count <= 1 {
            router.toast("Ein Kurs braucht mindestens eine Einheit.")
            return
        }
        removed = true
        c.units.removeAll { $0.id == unitID }
        store.updateCourse(c)
        dismiss()
    }
}
