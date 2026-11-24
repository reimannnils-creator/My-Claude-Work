import SwiftUI

/// Startseite: Begrüßung, Serie/XP, „Weiter lernen“, Kursliste, „Neuer Kurs“.
struct HomeView: View {
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var engineStore: EngineStore

    var onOpenSettings: () -> Void

    @State private var showCreate = false
    @State private var play: LessonPlay? = nil

    init(onOpenSettings: @escaping () -> Void) {
        self.onOpenSettings = onOpenSettings
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 20) {
                    header
                    if let next = store.nextLesson() {
                        continueCard(next)
                    } else if !store.courses.isEmpty {
                        allDoneCard
                    }
                    coursesSection
                    Button {
                        showCreate = true
                    } label: {
                        Label("Neuer Kurs", systemImage: "plus")
                    }
                    .buttonStyle(ChunkyButtonStyle(kind: .gold))
                }
                .padding(.horizontal, 20)
                .padding(.vertical, 16)
                .bvReadable()
            }
            .scrollIndicators(.hidden)
            .bvScreenBackground()
            .toolbar(.hidden, for: .navigationBar)
            .navigationDestination(for: UUID.self) { id in
                CourseDetailView(courseID: id)
            }
        }
        .sheet(isPresented: $showCreate) {
            CourseCreateView(onOpenSettings: onOpenSettings)
                .environmentObject(store)
                .environmentObject(engineStore)
        }
        .fullScreenCover(item: $play) { request in
            LessonView(course: request.course, lesson: request.lesson)
                .environmentObject(store)
                .environmentObject(engineStore)
        }
    }

    // MARK: Kopf

    private var greeting: String {
        let name = store.profile.firstName.bvTrimmed
        return name.isEmpty ? "Hallo!" : "Hallo, \(name)!"
    }

    private var subline: String {
        if store.practicedToday { return "Heute schon gelernt. Stark!" }
        if store.currentStreak > 0 { return "Lerne heute, damit deine Serie nicht abreißt." }
        return "Bereit für eine Runde?"
    }

    private var header: some View {
        HStack(alignment: .center, spacing: 14) {
            VStack(alignment: .leading, spacing: 6) {
                Text(greeting)
                    .font(Font.bv(.largeTitle, .heavy))
                    .foregroundStyle(Theme.forest)
                    .lineLimit(2)
                    .minimumScaleFactor(0.7)
                Text(subline)
                    .font(Font.bv(.callout, .medium))
                    .foregroundStyle(Theme.muted)
                HStack(spacing: 8) {
                    StatChip(systemImage: "flame.fill", text: "\(store.currentStreak)",
                             tint: Color(bvHex: 0xF28C28), background: Theme.goldTint)
                    StatChip(systemImage: "star.fill", text: "\(store.xp) XP",
                             tint: Theme.goldDark, background: Theme.goldTint)
                }
                .padding(.top, 2)
            }
            Spacer(minLength: 0)
            PiksView()
                .frame(width: 96)
        }
    }

    // MARK: Weiter lernen

    private func continueCard(_ next: NextLesson) -> some View {
        VStack(alignment: .leading, spacing: 14) {
            Text("Weiter lernen")
                .font(Font.bv(.footnote, .heavy))
                .foregroundStyle(Theme.leaf)
                .textCase(.uppercase)
            Text(next.course.title)
                .font(Font.bv(.title2, .heavy))
                .foregroundStyle(Color.white)
            Text("\(next.lesson.title) · \(next.lesson.exercises.count) Aufgaben")
                .font(Font.bv(.callout, .semibold))
                .foregroundStyle(Color.white.opacity(0.85))
            Button {
                BVHaptics.medium()
                play = LessonPlay(course: next.course, lesson: next.lesson)
            } label: {
                Label("Los geht’s", systemImage: "play.fill")
            }
            .buttonStyle(ChunkyButtonStyle(kind: .primary))
            .padding(.top, 4)
        }
        .padding(18)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(
            ZStack {
                RoundedRectangle(cornerRadius: 24, style: .continuous)
                    .fill(Theme.forestDark)
                    .offset(y: 5)
                RoundedRectangle(cornerRadius: 24, style: .continuous)
                    .fill(Theme.forest)
            }
        )
        .padding(.bottom, 5)
    }

    private var allDoneCard: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Alles geschafft!")
                .font(Font.bv(.title3, .heavy))
                .foregroundStyle(Theme.forest)
            Text("Du hast alle Lektionen gespielt. Wähle unten einen Kurs, um zu wiederholen, oder starte einen neuen.")
                .font(Font.bv(.callout, .medium))
                .foregroundStyle(Theme.muted)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .bvCard(padding: 16)
    }

    // MARK: Kurse

    @ViewBuilder
    private var coursesSection: some View {
        if store.courses.isEmpty {
            VStack(spacing: 12) {
                PiksView()
                    .frame(width: 140)
                Text("Noch kein Kurs")
                    .font(Font.bv(.title3, .heavy))
                    .foregroundStyle(Theme.forest)
                Text("Erstelle deinen ersten Kurs aus einem Thema, einem Foto oder deinen eigenen Vokabeln.")
                    .font(Font.bv(.callout, .medium))
                    .foregroundStyle(Theme.muted)
                    .multilineTextAlignment(.center)
            }
            .frame(maxWidth: .infinity)
            .padding(.vertical, 12)
        } else {
            VStack(alignment: .leading, spacing: 12) {
                Text("Deine Kurse")
                    .font(Font.bv(.title3, .heavy))
                    .foregroundStyle(Theme.forest)
                ForEach(store.courses) { course in
                    courseCard(course)
                }
            }
        }
    }

    private func courseCard(_ course: Course) -> some View {
        let progress = store.progress(for: course)
        let fraction = progress.total == 0 ? 0 : Double(progress.done) / Double(progress.total)
        return NavigationLink(value: course.id) {
            VStack(alignment: .leading, spacing: 10) {
                HStack {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(course.subject)
                            .font(Font.bv(.caption, .heavy))
                            .foregroundStyle(Theme.leafDark)
                        Text(course.title)
                            .font(Font.bv(.headline, .heavy))
                            .foregroundStyle(Theme.ink)
                            .multilineTextAlignment(.leading)
                    }
                    Spacer()
                    Image(systemName: "chevron.right")
                        .font(.system(size: 15, weight: .heavy))
                        .foregroundStyle(Theme.muted)
                }
                BVProgressBar(value: fraction, height: 12)
                Text("\(course.vocab.count) Vokabeln · \(progress.done)/\(progress.total) Lektionen")
                    .font(Font.bv(.footnote, .medium))
                    .foregroundStyle(Theme.muted)
            }
            .frame(minHeight: 44)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .bvCard()
    }
}
