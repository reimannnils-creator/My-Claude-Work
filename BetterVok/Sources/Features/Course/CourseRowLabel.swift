import SwiftUI

/// Kurszeile: Fach-Kürzel in Kursfarbe, Titel, Einheiten und Wörter. Wird in Profil und Kursliste benutzt.
@MainActor struct CourseRowLabel: View {
    let course: Course
    var current = false
    @EnvironmentObject private var store: AppStore

    var body: some View {
        let tint = CourseTint.of(course.color)
        HStack(spacing: 12) {
            Text(SubjectFlag.text(course.subj))
                .bvFont(15, .heavy).foregroundStyle(Color.white)
                .frame(minWidth: 46, minHeight: 38)
                .background(RoundedRectangle(cornerRadius: 11, style: .continuous).fill(tint.cd))
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 2) {
                Text(course.title).bvFont(17, .heavy).foregroundStyle(Theme.ink).multilineTextAlignment(.leading).lineLimit(2)
                Text("\(Fmt.plural(course.units.count, "Einheit", "Einheiten")) · \(Fmt.plural(store.wordCount(course), "Wort", "Wörter"))" + (course.sample ? " · Beispiel" : ""))
                    .bvFont(13, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf).multilineTextAlignment(.leading)
            }
            Spacer(minLength: 4)
            if current { ArtIcon.ic("check", 20, tint: Theme.green).accessibilityLabel("Aktueller Kurs") }
        }
    }
}
