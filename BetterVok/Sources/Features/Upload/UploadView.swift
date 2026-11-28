import SwiftUI
import PhotosUI
import UniformTypeIdentifiers

// ============================================================================
// Upload-first: Fotos (Scanner, Mediathek), Text (einfügen, tippen, diktieren), Dateien (.txt/.csv/.json) → „Kurs bauen“.
// ============================================================================

struct UploadPage: Identifiable {
    let id = UUID()
    var data: Data
    var thumb: UIImage?
}

struct UploadFile: Identifiable {
    let id = UUID()
    var name: String
    var text: String
}

@MainActor struct UploadView: View {
    var firstCourse: Bool

    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var services: AppServices
    @EnvironmentObject private var router: AppRouter

    @State private var pages: [UploadPage] = []
    @State private var files: [UploadFile] = []
    @State private var text = ""
    @State private var pickerItems: [PhotosPickerItem] = []
    @State private var showScanner = false
    @State private var showFiles = false
    @State private var showDictation = false
    @State private var subjectHint: String? = nil
    @State private var title = ""
    @State private var note: String? = nil
    @State private var loading = false
    @State private var dictLang = "de-DE"

    private let languages: [(id: String, name: String)] = [
        ("de-DE", "Deutsch"), ("en-GB", "Englisch"), ("fr-FR", "Französisch"), ("es-ES", "Spanisch"), ("it-IT", "Italienisch")
    ]

    private var hasInput: Bool {
        return !pages.isEmpty || !files.isEmpty || !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
    }

    var body: some View {
        VStack(spacing: 0) {
            header
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    intro
                    sourceTiles
                    if !pages.isEmpty { pagesStrip }
                    textBlock
                    if !files.isEmpty { filesBlock }
                    optionsBlock
                    visionNotice
                    if let n = note { NoticeCard(style: .warn, text: n) }
                }
                .padding(.horizontal, 20)
                .padding(.bottom, 24)
                .frame(maxWidth: 600)
                .frame(maxWidth: .infinity)
            }
            .scrollDismissesKeyboard(.interactively)
            footer
        }
        .bvScreen()
        .onChange(of: pickerItems) { _, items in loadPicked(items) }
        .fullScreenCover(isPresented: $showScanner) {
            DocumentScanner(onFinish: { images in
                showScanner = false
                addImages(images)
            }, onCancel: { showScanner = false })
            .ignoresSafeArea()
        }
        .sheet(isPresented: $showDictation) {
            DictationSheet(dictation: services.dictation, localeID: dictLang, languageName: languages.first(where: { $0.id == dictLang })?.name ?? "Deutsch") { spoken in
                text += (text.isEmpty || text.hasSuffix("\n") ? "" : "\n") + spoken
            }
        }
        .fileImporter(isPresented: $showFiles, allowedContentTypes: [.plainText, .commaSeparatedText, .json, .text], allowsMultipleSelection: true) { result in
            handleFiles(result)
        }
    }

    // MARK: Teile

    private var header: some View {
        HStack {
            Text("Kurs aus Fotos und Text").bvFont(20, .heavy, relativeTo: .title3).foregroundStyle(Theme.ink)
                .accessibilityAddTraits(.isHeader)
            Spacer()
            Button { router.dismissCover() } label: {
                ArtIcon.ic("x", 22, tint: Theme.wolf).frame(width: 44, height: 44).contentShape(Rectangle())
            }
            .buttonStyle(PressableStyle(scale: 0.9))
            .accessibilityLabel("Schließen")
        }
        .padding(.horizontal, 16)
        .frame(minHeight: 56)
    }

    private var intro: some View {
        HStack(alignment: .center, spacing: 10) {
            MascotView(kind: .piks, mood: pages.isEmpty && text.isEmpty ? .idle : .happy, width: 110)
            SpeechBubble(tail: .left) {
                Text(firstCourse ? "Zeig mir deinen Stoff. Ich baue daraus deine erste Lektion." : "Zeig mir den neuen Stoff.")
                    .bvFont(17, .heavy).foregroundStyle(Theme.ink).fixedSize(horizontal: false, vertical: true)
            }
        }
    }

    private var sourceTiles: some View {
        let cols = [GridItem(.flexible(), spacing: 12), GridItem(.flexible(), spacing: 12)]
        return LazyVGrid(columns: cols, spacing: 12) {
            if DocumentScanner.isSupported {
                tile(icon: "camera", title: "Scannen", detail: "Seite mit Randerkennung") { showScanner = true }
            }
            PhotosPicker(selection: $pickerItems, maxSelectionCount: 12, matching: .images) {
                tileBody(icon: "image", title: "Fotos wählen", detail: "Mehrere Seiten möglich")
            }
            .buttonStyle(PressableStyle())
            tile(icon: "clip", title: "Einfügen", detail: "Text aus der Zwischenablage") { pasteFromClipboard() }
            tile(icon: "mic", title: "Diktieren", detail: "Sprechen statt tippen") { showDictation = true }
            tile(icon: "list", title: "Datei", detail: ".txt, .csv oder .json") { showFiles = true }
        }
    }

    private func tile(icon: String, title: String, detail: String, action: @escaping () -> Void) -> some View {
        Button(action: action) { tileBody(icon: icon, title: title, detail: detail) }
            .buttonStyle(PressableStyle())
    }

    private func tileBody(icon: String, title: String, detail: String) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            ArtIcon.ic(icon, 26, tint: Theme.green)
                .frame(width: 44, height: 44)
                .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(Theme.greenL))
            Text(title).bvFont(17, .heavy).foregroundStyle(Theme.ink)
            Text(detail).bvFont(13, .bold, relativeTo: .caption).foregroundStyle(Theme.wolf).multilineTextAlignment(.leading)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(14)
        .frame(minHeight: 120)
        .background(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).fill(Theme.snow))
        .liftSmall()
        .contentShape(Rectangle())
    }

    private var pagesStrip: some View {
        VStack(alignment: .leading, spacing: 8) {
            SectionLabel(text: Fmt.plural(pages.count, "Seite", "Seiten"))
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 10) {
                    ForEach(Array(pages.enumerated()), id: \.element.id) { idx, p in
                        ZStack(alignment: .topTrailing) {
                            if let t = p.thumb {
                                Image(uiImage: t).resizable().scaledToFill()
                                    .frame(width: 92, height: 120).clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
                            } else {
                                RoundedRectangle(cornerRadius: 12, style: .continuous).fill(Theme.swan).frame(width: 92, height: 120)
                            }
                            Button {
                                pages.removeAll { $0.id == p.id }
                            } label: {
                                ArtIcon.ic("x", 14, tint: Color.white)
                                    .frame(width: 26, height: 26)
                                    .background(Circle().fill(Theme.eel.opacity(0.85)))
                                    .frame(width: 44, height: 44)
                                    .contentShape(Rectangle())
                            }
                            .buttonStyle(.plain)
                            .offset(x: 10, y: -10)
                            .accessibilityLabel("Seite \(idx + 1) entfernen")
                        }
                        .overlay(alignment: .bottomLeading) {
                            Text("\(idx + 1)").bvFont(12, .heavy, relativeTo: .caption).foregroundStyle(Color.white)
                                .padding(.horizontal, 7).padding(.vertical, 2)
                                .background(Capsule().fill(Theme.eel.opacity(0.8)))
                                .padding(6)
                        }
                        .accessibilityElement(children: .combine)
                        .accessibilityLabel("Seite \(idx + 1)")
                    }
                }
                .padding(.vertical, 8)
                .padding(.trailing, 14)
            }
        }
    }

    private var textBlock: some View {
        VStack(alignment: .leading, spacing: 8) {
            SectionLabel(text: "Text")
            BVTextArea(placeholder: "Hier Text einfügen oder tippen. Zum Beispiel Vokabelpaare („house – Haus“), Stichpunkte oder Fragen mit Antworten.", text: $text)
            if loading {
                HStack(spacing: 8) { ProgressView(); Text("Fotos werden geladen …").bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf) }
            }
        }
    }

    private var filesBlock: some View {
        VStack(alignment: .leading, spacing: 8) {
            SectionLabel(text: "Dateien")
            ForEach(files) { f in
                HStack(spacing: 10) {
                    ArtIcon.ic("list", 20, tint: Theme.blue)
                    VStack(alignment: .leading, spacing: 1) {
                        Text(f.name).bvFont(15, .heavy, relativeTo: .subheadline).foregroundStyle(Theme.ink).lineLimit(1)
                        Text("\(f.text.count) Zeichen").bvFont(13, .bold, relativeTo: .caption).foregroundStyle(Theme.wolf)
                    }
                    Spacer()
                    Button { files.removeAll { $0.id == f.id } } label: {
                        ArtIcon.ic("x", 18, tint: Theme.wolf).frame(width: 44, height: 44).contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("Datei \(f.name) entfernen")
                }
                .padding(.horizontal, 12)
                .background(RoundedRectangle(cornerRadius: Theme.rS, style: .continuous).fill(Theme.snow))
                .liftSmall()
            }
        }
    }

    private var optionsBlock: some View {
        VStack(alignment: .leading, spacing: 10) {
            SectionLabel(text: "Optional")
            Text("Fach (sonst erkennt Piks es selbst)").bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf)
            FlowLayout(spacing: 8, lineSpacing: 8) {
                BVChip(title: "Automatisch", selected: subjectHint == nil) { subjectHint = nil }
                ForEach(store.allSubjects) { s in
                    BVChip(title: s.name, selected: subjectHint == s.id) { subjectHint = s.id }
                }
            }
            BVField(placeholder: "Kursname (optional)", text: $title, capitalization: .sentences)
            HStack {
                Text("Sprache beim Diktieren").bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf)
                Spacer()
                Menu {
                    ForEach(languages, id: \.id) { l in Button(l.name) { dictLang = l.id } }
                } label: {
                    Text(languages.first(where: { $0.id == dictLang })?.name ?? "Deutsch")
                        .bvFont(15, .heavy, relativeTo: .subheadline).foregroundStyle(Theme.blueInk)
                        .frame(minHeight: 44)
                }
            }
        }
    }

    private var visionNotice: some View {
        Group {
            if pages.isEmpty {
                EmptyView()
            } else if services.ai.visionAvailable {
                NoticeCard(style: .good, text: "Dein KI-Modell versteht Fotos direkt.", detail: "Tabellen, Skizzen und Handschrift werden besser erkannt. Die Bilder gehen dafür an den gewählten Anbieter.")
            } else {
                NoticeCard(style: .info, text: "Fotos werden als Text gelesen.", detail: "Das Gerät erkennt Schrift auf den Seiten (Texterkennung). Skizzen und unsichere Handschrift können Fehler haben. Du siehst alles vor dem Speichern.")
            }
        }
    }

    private var footer: some View {
        VStack(spacing: 6) {
            ChunkyButton(wide: true, action: { build() }, label: { Text("Kurs bauen") })
                .disabled(!hasInput || loading)
            Text(summary).bvFont(13, .bold, relativeTo: .caption).foregroundStyle(Theme.wolf)
        }
        .padding(.horizontal, 20)
        .padding(.top, 8)
        .padding(.bottom, 8)
        .frame(maxWidth: 600)
        .frame(maxWidth: .infinity)
        .background(Theme.paper.shadow(color: Theme.shadowBase.opacity(0.12), radius: 8, x: 0, y: -4))
    }

    private var summary: String {
        var parts: [String] = []
        if !pages.isEmpty { parts.append(Fmt.plural(pages.count, "Seite", "Seiten")) }
        let t = text.trimmingCharacters(in: .whitespacesAndNewlines)
        if !t.isEmpty { parts.append("\(t.count) Zeichen Text") }
        if !files.isEmpty { parts.append(Fmt.plural(files.count, "Datei", "Dateien")) }
        return parts.isEmpty ? "Noch nichts hinzugefügt." : parts.joined(separator: " · ")
    }

    // MARK: Aktionen

    private func addImages(_ images: [UIImage]) {
        var added = 0
        for img in images {
            if let d = ImageTools.jpegData(from: img) {
                pages.append(UploadPage(data: d, thumb: ImageTools.thumbnail(d)))
                added += 1
            }
        }
        if added < images.count { note = "Ein Bild konnte nicht gelesen werden." }
    }

    private func loadPicked(_ items: [PhotosPickerItem]) {
        if items.isEmpty { return }
        loading = true
        note = nil
        Task {
            var failed = 0
            for item in items {
                if let data = try? await item.loadTransferable(type: Data.self), let jpeg = ImageTools.jpegData(fromAny: data) {
                    pages.append(UploadPage(data: jpeg, thumb: ImageTools.thumbnail(jpeg)))
                } else {
                    failed += 1
                }
            }
            pickerItems = []
            loading = false
            if failed > 0 { note = failed == 1 ? "Ein Foto konnte nicht geladen werden." : "\(failed) Fotos konnten nicht geladen werden." }
        }
    }

    private func pasteFromClipboard() {
        if let s = UIPasteboard.general.string, !s.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
            text += (text.isEmpty || text.hasSuffix("\n") ? "" : "\n") + s
            note = nil
        } else {
            note = "In der Zwischenablage liegt kein Text."
        }
    }

    private func handleFiles(_ result: Result<[URL], Error>) {
        switch result {
        case .failure:
            note = "Die Datei konnte nicht geöffnet werden."
        case .success(let urls):
            for url in urls {
                let scoped = url.startAccessingSecurityScopedResource()
                defer { if scoped { url.stopAccessingSecurityScopedResource() } }
                if let data = try? Data(contentsOf: url) {
                    let s = String(data: data, encoding: .utf8) ?? String(data: data, encoding: .isoLatin1) ?? ""
                    if s.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                        note = "Die Datei \(url.lastPathComponent) ist leer oder kein Text."
                    } else {
                        files.append(UploadFile(name: url.lastPathComponent, text: s))
                    }
                } else {
                    note = "Die Datei \(url.lastPathComponent) konnte nicht gelesen werden."
                }
            }
        }
    }

    private func build() {
        var inputs = CourseInputs()
        inputs.photos = pages.map { $0.data }
        inputs.text = text.trimmingCharacters(in: .whitespacesAndNewlines)
        inputs.fileTexts = files.map { $0.text }
        inputs.subjectHint = subjectHint
        let t = title.trimmingCharacters(in: .whitespacesAndNewlines)
        inputs.title = t.isEmpty ? nil : t
        inputs.level = store.profile.level
        router.present(.building(BuildLaunch(inputs: inputs, firstCourse: firstCourse)))
    }
}
