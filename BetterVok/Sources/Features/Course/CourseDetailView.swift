import SwiftUI

/// Ein Kurs: Lektionen starten, Vokabeln ansehen, Kurs löschen.
struct CourseDetailView: View {
    let courseID: UUID

    init(courseID: UUID) {
        self.courseID = courseID
    }

    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var engineStore: EngineStore
    @Environment(\.dismiss) private var dismiss

    @State private var play: LessonPlay? = nil
    @State private var showDelete = false
    @State private var vocabExpanded = false

    var body: some View {
        Group {
            if let course = store.course(id: courseID) {
                content(course)
            } else {
                Color.clear
            }
        }
        .bvScreenBackground()
        .navigationBarTitleDisplayMode(.inline)
    }

    private func content(_ course: Course) -> some View {
        let progress = store.progress(for: course)
        return ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                VStack(alignment: .leading, spacing: 8) {
                    Text(course.subject)
                        .font(Font.bv(.footnote, .heavy))
                        .foregroundStyle(Theme.leafDark)
                    Text(course.title)
                        .font(Font.bv(.title, .heavy))
                        .foregroundStyle(Theme.forest)
                    Text("\(course.vocab.count) Vokabeln · \(progress.done) von \(progress.total) Lektionen geschafft")
                        .font(Font.bv(.callout, .medium))
                        .foregroundStyle(Theme.muted)
                    BVProgressBar(value: progress.total == 0 ? 0 : Double(progress.done) / Double(progress.total), height: 14)
                        .padding(.top, 4)
                }

                VStack(spacing: 12) {
                    ForEach(Array(course.lessons.enumerated()), id: \.element.id) { entry in
                        lessonRow(course: course, lesson: entry.element, number: entry.offset + 1)
                    }
                }

                DisclosureGroup(isExpanded: $vocabExpanded) {
                    VStack(spacing: 0) {
                        ForEach(course.vocab) { item in
                            HStack {
                                Text(item.term)
                                    .font(Font.bv(.body, .bold))
                                    .foregroundStyle(Theme.ink)
                                Spacer(minLength: 12)
                                Text(item.translation)
                                    .font(Font.bv(.body, .medium))
                                    .foregroundStyle(Theme.muted)
                                    .multilineTextAlignment(.trailing)
                            }
                            .padding(.vertical, 10)
                            Divider()
                        }
                    }
                    .padding(.top, 8)
                } label: {
                    Text("Vokabeln ansehen")
                        .font(Font.bv(.headline, .heavy))
                        .foregroundStyle(Theme.forest)
                        .frame(minHeight: 44, alignment: .leading)
                }
                .tint(Theme.forest)
                .bvCard()

                Button(role: .destructive) {
                    showDelete = true
                } label: {
                    Label("Kurs löschen", systemImage: "trash")
                        .font(Font.bv(.callout, .heavy))
                        .foregroundStyle(Theme.redDark)
                        .frame(maxWidth: .infinity, minHeight: 48)
                }
            }
            .padding(.horizontal, 20)
            .padding(.vertical, 16)
            .bvReadable()
        }
        .scrollIndicators(.hidden)
        .confirmationDialog("Kurs löschen?", isPresented: $showDelete, titleVisibility: .visible) {
            Button("Kurs löschen", role: .destructive) {
                store.deleteCourse(id: courseID)
                dismiss()
            }
            Button("Abbrechen", role: .cancel) {}
        } message: {
            Text("„\(course.title)“ und der Fortschritt darin werden gelöscht.")
        }
        .fullScreenCover(item: $play) { request in
            LessonView(course: request.course, lesson: request.lesson)
                .environmentObject(store)
                .environmentObject(engineStore)
        }
    }

    private func lessonRow(course: Course, lesson: Lesson, number: Int) -> some View {
        let done = store.isCompleted(lesson)
        return Button {
            BVHaptics.tap()
            play = LessonPlay(course: course, lesson: lesson)
        } label: {
            HStack(spacing: 14) {
                ZStack {
                    Circle().fill(done ? Theme.leaf : Theme.goldTint)
                    if done {
                        Image(systemName: "checkmark")
                            .font(.system(size: 18, weight: .heavy))
                            .foregroundStyle(Color.white)
                    } else {
                        Text("\(number)")
                            .font(Font.bv(.headline, .heavy))
                            .foregroundStyle(Theme.goldDark)
                    }
                }
                .frame(width: 46, height: 46)

                VStack(alignment: .leading, spacing: 2) {
                    Text(lesson.title)
                        .font(Font.bv(.headline, .heavy))
                        .foregroundStyle(Theme.ink)
                    Text("\(lesson.exercises.count) Aufgaben")
                        .font(Font.bv(.footnote, .medium))
                        .foregroundStyle(Theme.muted)
                }
                Spacer()
                Image(systemName: done ? "arrow.counterclockwise" : "play.fill")
                    .font(.system(size: 16, weight: .heavy))
                    .foregroundStyle(done ? Theme.muted : Theme.leafDark)
            }
            .frame(minHeight: 56)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .bvCard(padding: 12)
    }
}
