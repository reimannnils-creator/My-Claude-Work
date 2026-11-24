import SwiftUI
import PhotosUI
import UIKit

/// Neuer Kurs: (a) Thema eingeben, (b) Vokabeln selbst eintippen, (c) Foto einer Vokabelliste.
struct CourseCreateView: View {
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var engineStore: EngineStore
    @Environment(\.dismiss) private var dismiss

    var onOpenSettings: () -> Void

    init(onOpenSettings: @escaping () -> Void = {}) {
        self.onOpenSettings = onOpenSettings
    }

    private enum Way: CaseIterable, Identifiable {
        case topic, manual, photo
        var id: String { title }
        var title: String {
            switch self {
            case .topic: return "Thema"
            case .manual: return "Selbst tippen"
            case .photo: return "Foto"
            }
        }
        var icon: String {
            switch self {
            case .topic: return "sparkles"
            case .manual: return "pencil"
            case .photo: return "camera.fill"
            }
        }
    }

    private let levels = ["Anfänger", "Mittelstufe", "Fortgeschritten"]
    private let ai = LessonAI()

    @State private var way: Way = .topic
    @State private var title = ""
    @State private var subject = ""
    @State private var topic = ""
    @State private var level = "Mittelstufe"
    @State private var count = 16
    @State private var vocab: [VocabItem] = []

    @State private var photoItem: PhotosPickerItem? = nil
    @State private var photoPreview: UIImage? = nil

    @State private var isWorking = false
    @State private var workingText = ""
    @State private var errorMessage: String? = nil
    @State private var showNoEngine = false

    private var cleanVocab: [VocabItem] {
        LocalExerciseBuilder.cleaned(vocab)
    }

    private var canCreate: Bool {
        cleanVocab.count >= 4 && !isWorking
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    wayPicker
                    nameFields

                    switch way {
                    case .topic: topicSection
                    case .manual: manualHint
                    case .photo: photoSection
                    }

                    if let errorMessage {
                        Label(errorMessage, systemImage: "exclamationmark.triangle.fill")
                            .font(Font.bv(.callout, .semibold))
                            .foregroundStyle(Theme.redDark)
                            .padding(14)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(Theme.redTint))
                    }

                    if way == .manual || !vocab.isEmpty {
                        vocabSection
                    }
                }
                .padding(.horizontal, 20)
                .padding(.vertical, 16)
                .bvReadable()
            }
            .scrollIndicators(.hidden)
            .scrollDismissesKeyboard(.interactively)
            .bvScreenBackground()
            .navigationTitle("Neuer Kurs")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Abbrechen") { dismiss() }
                }
            }
            .safeAreaInset(edge: .bottom, spacing: 0) {
                createBar
            }
            .overlay {
                if isWorking {
                    workingOverlay
                }
            }
            .onChange(of: photoItem) { _, item in
                guard let item else { return }
                Task { await handlePhoto(item) }
            }
        }
    }

    // MARK: Teile

    private var wayPicker: some View {
        HStack(spacing: 8) {
            ForEach(Way.allCases) { option in
                Button {
                    way = option
                    errorMessage = nil
                    showNoEngine = false
                    BVHaptics.tap()
                } label: {
                    VStack(spacing: 6) {
                        Image(systemName: option.icon)
                            .font(.system(size: 20, weight: .bold))
                        Text(option.title)
                            .font(Font.bv(.footnote, .heavy))
                    }
                    .foregroundStyle(way == option ? Theme.forestDark : Theme.muted)
                    .frame(maxWidth: .infinity, minHeight: 64)
                    .background(
                        RoundedRectangle(cornerRadius: 16, style: .continuous)
                            .fill(way == option ? Theme.leafTint : Theme.card)
                    )
                    .overlay(
                        RoundedRectangle(cornerRadius: 16, style: .continuous)
                            .stroke(way == option ? Theme.leaf : Theme.line, lineWidth: 2.5)
                    )
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
            }
        }
    }

    private var nameFields: some View {
        VStack(spacing: 10) {
            labeledField("Kursname", text: $title, prompt: "z. B. Englisch Unit 3")
            labeledField("Fach", text: $subject, prompt: "z. B. Englisch")
        }
    }

    private func labeledField(_ label: String, text: Binding<String>, prompt: String) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(label)
                .font(Font.bv(.footnote, .heavy))
                .foregroundStyle(Theme.muted)
            TextField(prompt, text: text)
                .font(Font.bv(.body, .semibold))
                .padding(.horizontal, 14)
                .frame(minHeight: 48)
                .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(Theme.card))
                .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).stroke(Theme.line, lineWidth: 2))
        }
    }

    private var topicSection: some View {
        VStack(alignment: .leading, spacing: 12) {
            labeledField("Thema", text: $topic, prompt: "z. B. Essen und Trinken")

            VStack(alignment: .leading, spacing: 6) {
                Text("Niveau")
                    .font(Font.bv(.footnote, .heavy))
                    .foregroundStyle(Theme.muted)
                Picker("Niveau", selection: $level) {
                    ForEach(levels, id: \.self) { Text($0).tag($0) }
                }
                .pickerStyle(.segmented)
            }

            Stepper(value: $count, in: 6...40, step: 2) {
                Text("Anzahl Vokabeln: \(count)")
                    .font(Font.bv(.callout, .bold))
                    .foregroundStyle(Theme.ink)
            }

            Button {
                generateFromTopic()
            } label: {
                Label("Vokabeln erzeugen", systemImage: "sparkles")
            }
            .buttonStyle(ChunkyButtonStyle(kind: .blue))
            .disabled(topic.bvTrimmed.isEmpty || isWorking)

            if showNoEngine {
                noEngineCard
            }
        }
    }

    private var noEngineCard: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 10) {
                PiksView()
                    .frame(width: 64)
                Text("Dafür braucht Piks eine KI, und die ist noch nicht eingerichtet.")
                    .font(Font.bv(.callout, .bold))
                    .foregroundStyle(Theme.ink)
            }
            Text("Du kannst Vokabeln auch selbst eintippen oder von einem Foto einlesen. Das klappt ganz ohne KI.")
                .font(Font.bv(.footnote, .medium))
                .foregroundStyle(Theme.muted)
            HStack(spacing: 10) {
                Button("Selbst tippen") { way = .manual; showNoEngine = false }
                    .buttonStyle(ChunkyButtonStyle(kind: .primary))
                Button("Foto") { way = .photo; showNoEngine = false }
                    .buttonStyle(ChunkyButtonStyle(kind: .primary))
            }
            Button("KI einrichten (Einstellungen)") {
                dismiss()
                onOpenSettings()
            }
            .font(Font.bv(.footnote, .heavy))
            .foregroundStyle(Theme.blueDark)
            .frame(minHeight: 44)
        }
        .padding(14)
        .background(RoundedRectangle(cornerRadius: 16, style: .continuous).fill(Theme.goldTint))
    }

    private var manualHint: some View {
        Text("Tippe links den Begriff und rechts die Übersetzung. Mit „Vokabel hinzufügen“ kommt eine neue Zeile dazu.")
            .font(Font.bv(.footnote, .medium))
            .foregroundStyle(Theme.muted)
    }

    private var photoSection: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("Wähle ein Foto deiner Vokabelliste. Piks liest den Text und sortiert Begriff und Übersetzung. Danach kannst du alles noch bearbeiten.")
                .font(Font.bv(.footnote, .medium))
                .foregroundStyle(Theme.muted)

            PhotosPicker(selection: $photoItem, matching: .images, photoLibrary: .shared()) {
                Label("Foto auswählen", systemImage: "photo.on.rectangle")
                    .font(Font.bv(.headline, .heavy))
                    .foregroundStyle(Color.white)
                    .frame(maxWidth: .infinity, minHeight: 52)
                    .background(RoundedRectangle(cornerRadius: 16, style: .continuous).fill(Theme.blue))
            }
            .disabled(isWorking)

            if let photoPreview {
                Image(uiImage: photoPreview)
                    .resizable()
                    .scaledToFit()
                    .frame(maxHeight: 160)
                    .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
                    .frame(maxWidth: .infinity)
            }
        }
    }

    private var vocabSection: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Text("Vokabeln (\(cleanVocab.count))")
                    .font(Font.bv(.headline, .heavy))
                    .foregroundStyle(Theme.forest)
                Spacer()
                if !vocab.isEmpty {
                    Button("Alle löschen") { vocab = [] }
                        .font(Font.bv(.footnote, .heavy))
                        .foregroundStyle(Theme.redDark)
                        .frame(minHeight: 44)
                }
            }

            ForEach($vocab) { $item in
                HStack(spacing: 8) {
                    TextField("Begriff", text: $item.term)
                        .autocorrectionDisabled()
                        .textInputAutocapitalization(.never)
                    Image(systemName: "arrow.right")
                        .font(.footnote)
                        .foregroundStyle(Theme.muted)
                    TextField("Übersetzung", text: $item.translation)
                        .autocorrectionDisabled()
                        .textInputAutocapitalization(.never)
                    Button {
                        let id = item.id
                        vocab.removeAll { $0.id == id }
                    } label: {
                        Image(systemName: "minus.circle.fill")
                            .font(.title3)
                            .foregroundStyle(Theme.red.opacity(0.8))
                            .frame(width: 44, height: 44)
                    }
                    .accessibilityLabel("Vokabel löschen")
                }
                .font(Font.bv(.body, .semibold))
                .padding(.leading, 14)
                .padding(.trailing, 2)
                .frame(minHeight: 52)
                .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(Theme.card))
                .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).stroke(Theme.line, lineWidth: 2))
            }

            Button {
                vocab.append(VocabItem(term: "", translation: ""))
                BVHaptics.tap()
            } label: {
                Label("Vokabel hinzufügen", systemImage: "plus")
            }
            .buttonStyle(ChunkyButtonStyle(kind: .secondary))

            if cleanVocab.count < 4 {
                Text("Mindestens 4 vollständige Vokabeln, dann kann der Kurs gebaut werden.")
                    .font(Font.bv(.footnote, .medium))
                    .foregroundStyle(Theme.muted)
            }
        }
    }

    private var createBar: some View {
        Button {
            createCourse()
        } label: {
            Text("Kurs erstellen")
        }
        .buttonStyle(ChunkyButtonStyle(kind: .primary))
        .disabled(!canCreate)
        .padding(.horizontal, 20)
        .padding(.top, 10)
        .padding(.bottom, 8)
        .frame(maxWidth: Theme.maxContentWidth)
        .frame(maxWidth: .infinity)
        .background(Theme.cream.ignoresSafeArea(edges: .bottom))
    }

    private var workingOverlay: some View {
        ZStack {
            Color.black.opacity(0.25).ignoresSafeArea()
            VStack(spacing: 12) {
                ProgressView()
                    .progressViewStyle(.circular)
                    .tint(Theme.forest)
                    .scaleEffect(1.3)
                Text(workingText)
                    .font(Font.bv(.callout, .bold))
                    .foregroundStyle(Theme.ink)
                    .multilineTextAlignment(.center)
            }
            .padding(24)
            .background(RoundedRectangle(cornerRadius: 20, style: .continuous).fill(Theme.card))
            .padding(40)
        }
    }

    // MARK: Aktionen

    private func generateFromTopic() {
        errorMessage = nil
        showNoEngine = false
        guard let engine = engineStore.bestAvailableEngine() else {
            showNoEngine = true
            return
        }
        let topicText = topic.bvTrimmed
        let subjectText = subject.bvTrimmed.isEmpty ? "Allgemein" : subject.bvTrimmed
        isWorking = true
        workingText = "Piks denkt sich Vokabeln aus …"
        Task {
            do {
                let items = try await ai.makeVocab(topic: topicText, subject: subjectText, level: level, count: count, engine: engine)
                if items.isEmpty {
                    errorMessage = "Es kamen keine Vokabeln zurück. Versuch ein anderes Thema oder tippe sie selbst ein."
                } else {
                    vocab = items
                    BVHaptics.success()
                }
            } catch {
                errorMessage = error.localizedDescription
            }
            isWorking = false
        }
    }

    private func handlePhoto(_ item: PhotosPickerItem) async {
        errorMessage = nil
        isWorking = true
        workingText = "Text wird erkannt …"
        defer {
            isWorking = false
            photoItem = nil
        }
        do {
            guard let data = try await item.loadTransferable(type: Data.self),
                  let image = UIImage(data: data) else {
                errorMessage = "Das Bild konnte nicht geladen werden."
                return
            }
            photoPreview = image
            let text = try await TextRecognizer.recognize(in: image)
            guard !text.bvTrimmed.isEmpty else {
                errorMessage = "Auf dem Foto habe ich keinen Text gefunden. Versuch ein schärferes Bild mit gutem Licht."
                return
            }
            workingText = "Vokabeln werden sortiert …"
            let engine = engineStore.bestAvailableEngine()
            let items = await ai.parseVocab(fromText: text, engine: engine)
            if items.isEmpty {
                errorMessage = "Ich konnte keine Vokabelpaare erkennen. Du kannst sie unten selbst eintragen."
                if vocab.isEmpty { vocab = [VocabItem(term: "", translation: "")] }
            } else {
                vocab.append(contentsOf: items)
                BVHaptics.success()
            }
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    private func createCourse() {
        let items = cleanVocab
        guard items.count >= 4 else { return }
        let topicText = topic.bvTrimmed
        let name = !title.bvTrimmed.isEmpty ? title.bvTrimmed : (!topicText.isEmpty ? topicText : "Neuer Kurs")
        let subjectText = subject.bvTrimmed.isEmpty ? "Allgemein" : subject.bvTrimmed
        let course = LocalExerciseBuilder.makeCourse(title: name, subject: subjectText, vocab: items)
        store.addCourse(course)
        BVHaptics.success()
        dismiss()
    }
}
