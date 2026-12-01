import SwiftUI
import PhotosUI
import UniformTypeIdentifiers

/// Eingabeleiste aus Liquid Glass: „+“ (Anhänge und Modi), Textfeld, Mikrofon bzw. Senden.
struct Composer: View {
    @Environment(AppModel.self) private var app
    @Environment(\.kit) private var kit
    @Bindable var model: ChatModel
    @State private var expanded = false
    @State private var photoItems: [PhotosPickerItem] = []
    @State private var showFiles = false
    @State private var showCamera = false
    @State private var dictation = Dictation()
    @FocusState private var focused: Bool
    @Namespace private var ns

    var body: some View {
        GlassEffectContainer(spacing: 10) {
            VStack(spacing: 10) {
                if !model.attachments.isEmpty || model.uploading > 0 { attachmentRow }
                if expanded { toolsRow.transition(.move(edge: .bottom).combined(with: .opacity)) }
                HStack(alignment: .bottom, spacing: 10) {
                    plusButton
                    inputField
                    actionButton
                }
            }
        }
        .padding(.horizontal, Space.l)
        .padding(.bottom, Space.s)
        .animation(.bouncy(duration: 0.35), value: expanded)
        .animation(.smooth, value: model.attachments.count)
        .photosPicker(isPresented: $photoPickerShown, selection: $photoItems, maxSelectionCount: 4, matching: .images)
        .fileImporter(isPresented: $showFiles, allowedContentTypes: [.item], allowsMultipleSelection: true) { result in
            guard case .success(let urls) = result else { return }
            for url in urls.prefix(4) { Task { await importFile(url) } }
        }
        .fullScreenCover(isPresented: $showCamera) {
            CameraPicker { image in
                guard let jpeg = image.jpegData(compressionQuality: 0.85) else { return }
                Task { await model.attach(data: jpeg, name: "Kamera-\(Int(Date().timeIntervalSince1970)).jpg", mime: "image/jpeg") }
            }
            .ignoresSafeArea()
        }
        .onChange(of: photoItems) { _, items in
            for item in items { Task { await importPhoto(item) } }
            photoItems = []
        }
        .onChange(of: dictation.transcript) { _, t in if !t.isEmpty { model.input = t } }
        .sensoryFeedback(.impact(weight: .light), trigger: model.messages.count)
    }

    @State private var photoPickerShown = false

    // MARK: Teile

    private var plusButton: some View {
        Button {
            expanded.toggle()
        } label: {
            Image(systemName: expanded ? "xmark" : "plus")
                .font(.system(size: 18, weight: .semibold))
                .frame(width: 44, height: 44)
                .contentTransition(.symbolEffect(.replace))
        }
        .buttonStyle(.plain)
        .strawGlass(in: Circle(), interactive: true)
        .glassEffectID("plus", in: ns)
        .accessibilityLabel(expanded ? "Werkzeuge schließen" : "Anhänge und Modi")
    }

    private var inputField: some View {
        HStack(alignment: .bottom, spacing: 8) {
            if model.mode != "auto" {
                let m = ChatMode.find(model.mode)
                Button { model.mode = "auto" } label: {
                    Label(m.title, systemImage: m.symbol)
                        .font(.caption.weight(.semibold))
                        .padding(.horizontal, 9).padding(.vertical, 6)
                        .foregroundStyle(.white)
                        .background(ModeColor.color(m.id), in: Capsule())
                }
                .buttonStyle(.plain)
                .padding(.bottom, 7)
                .accessibilityHint("Tippen, um den Modus zu entfernen")
            }
            TextField(placeholder, text: $model.input, axis: .vertical)
                .lineLimit(1...6)
                .focused($focused)
                .padding(.vertical, 12)
                .submitLabel(.send)
                .onSubmit { send() }
        }
        .padding(.horizontal, 14)
        .frame(minHeight: 44)
        .strawGlass(in: RoundedRectangle(cornerRadius: 22, style: .continuous))
    }

    private var placeholder: String {
        switch model.mode {
        case "image": return "Beschreibe das Bild …"
        case "agent": return "Beschreibe die Aufgabe für den Agenten …"
        case "research": return "Was soll ich recherchieren?"
        case "app": return "Welche App soll ich bauen?"
        case "math": return "Aufgabe eingeben …"
        default: return app.kidsMode ? "Frag mich etwas …" : "Frag StrawMind …"
        }
    }

    @ViewBuilder
    private var actionButton: some View {
        if model.sending {
            Button { model.stop() } label: {
                Image(systemName: "stop.fill").font(.system(size: 16, weight: .bold)).frame(width: 44, height: 44)
            }
            .buttonStyle(.glassProminent)
            .buttonBorderShape(.circle)
            .tint(kit.accent)
            .glassEffectID("action", in: ns)
            .accessibilityLabel("Antwort stoppen")
        } else if model.canSend {
            Button(action: send) {
                Image(systemName: "arrow.up").font(.system(size: 18, weight: .bold)).frame(width: 44, height: 44)
            }
            .buttonStyle(.glassProminent)
            .buttonBorderShape(.circle)
            .tint(kit.accent)
            .glassEffectID("action", in: ns)
            .contextMenu {
                Button("Standard") { model.style = ""; send() }
                Button("Kurz") { model.style = "short"; send() }
                Button("Ausführlich") { model.style = "long"; send() }
                Button("Ganz einfach") { model.style = "simple"; send() }
            }
            .accessibilityLabel("Senden")
        } else {
            Button { Task { await dictation.toggle() } } label: {
                Image(systemName: dictation.isRecording ? "waveform" : "mic.fill")
                    .font(.system(size: 18, weight: .semibold))
                    .frame(width: 44, height: 44)
                    .symbolEffect(.variableColor.iterative, isActive: dictation.isRecording)
                    .foregroundStyle(dictation.isRecording ? kit.accent : .primary)
            }
            .buttonStyle(.plain)
            .strawGlass(in: Circle(), interactive: true)
            .glassEffectID("action", in: ns)
            .accessibilityLabel(dictation.isRecording ? "Diktat beenden" : "Diktieren")
        }
    }

    private var toolsRow: some View {
        VStack(spacing: 10) {
            HStack(spacing: 10) {
                toolButton("Foto", "photo.on.rectangle") { photoPickerShown = true }
                if CameraPicker.available { toolButton("Kamera", "camera") { showCamera = true } }
                toolButton("Datei", "paperclip") { showFiles = true }
                toolButton("Neu", "square.and.pencil") { model.reset() }
                Spacer(minLength: 0)
            }
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    ForEach(ChatMode.all.filter { !app.kidsMode || $0.kidsOK }) { m in modePill(m) }
                }
                .padding(.horizontal, 2)
            }
            .scrollClipDisabled()
        }
        .glassEffectID("tools", in: ns)
    }

    private func toolButton(_ title: String, _ symbol: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Label(title, systemImage: symbol).font(.subheadline.weight(.medium)).padding(.horizontal, 14).frame(height: 40)
        }
        .buttonStyle(.plain)
        .strawGlass(in: Capsule(), interactive: true)
    }

    private func modePill(_ m: ChatMode) -> some View {
        let locked = isLocked(m)
        let active = model.mode == m.id
        return Button {
            if locked { app.showPaywall = true; return }
            model.mode = m.id
            expanded = false
            focused = true
        } label: {
            HStack(spacing: 5) {
                Image(systemName: m.symbol)
                Text(m.title)
                if locked { Image(systemName: "lock.fill").font(.caption2) }
            }
            .font(.subheadline.weight(.semibold))
            .padding(.horizontal, 12)
            .frame(height: 34)
            .foregroundStyle(active ? .white : .primary)
        }
        .buttonStyle(.plain)
        .strawGlass(in: Capsule(), tint: active ? ModeColor.color(m.id) : ModeColor.color(m.id).opacity(0.18), interactive: true)
    }

    private var attachmentRow: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                ForEach(model.attachments) { a in
                    HStack(spacing: 6) {
                        if a.kind == "image", let url = a.url {
                            RemoteImage(url: url).frame(width: 28, height: 28).clipShape(RoundedRectangle(cornerRadius: 6, style: .continuous))
                        } else {
                            Image(systemName: FileKind.symbol(for: a.name))
                        }
                        Text(a.name).font(.caption).lineLimit(1).frame(maxWidth: 140)
                        Button { model.attachments.removeAll { $0.id == a.id } } label: { Image(systemName: "xmark.circle.fill").foregroundStyle(.secondary) }
                            .buttonStyle(.plain)
                    }
                    .padding(.horizontal, 10).padding(.vertical, 6)
                    .strawGlass(in: Capsule())
                }
                if model.uploading > 0 {
                    ProgressView().padding(.horizontal, 12).frame(height: 40).strawGlass(in: Capsule())
                }
            }
        }
    }

    // MARK: Logik

    private func isLocked(_ m: ChatMode) -> Bool {
        guard let flag = m.planFlag, let limits = app.account?.limits, app.account?.unlimited != true else { return false }
        switch flag {
        case "speech": return limits.speech != true
        case "music": return limits.music != true
        case "pro_model": return limits.pro_model != true
        default: return false
        }
    }

    private func send() {
        if dictation.isRecording { dictation.stop() }
        expanded = false
        model.send(app: app)
    }

    private func importPhoto(_ item: PhotosPickerItem) async {
        guard let data = try? await item.loadTransferable(type: Data.self) else { return }
        let image = UIImage(data: data)
        let jpeg = image?.jpegData(compressionQuality: 0.85) ?? data
        await model.attach(data: jpeg, name: "Foto-\(Int(Date().timeIntervalSince1970)).jpg", mime: "image/jpeg")
    }

    private func importFile(_ url: URL) async {
        let ok = url.startAccessingSecurityScopedResource()
        defer { if ok { url.stopAccessingSecurityScopedResource() } }
        guard let data = try? Data(contentsOf: url) else { return }
        let type = UTType(filenameExtension: url.pathExtension)
        await model.attach(data: data, name: url.lastPathComponent, mime: type?.preferredMIMEType ?? "application/octet-stream")
    }
}

/// Kamera (UIImagePickerController), z. B. für Pflanzen-Erkennung oder Fotos von Aufgaben.
struct CameraPicker: UIViewControllerRepresentable {
    static var available: Bool { UIImagePickerController.isSourceTypeAvailable(.camera) }
    var onImage: (UIImage) -> Void
    @Environment(\.dismiss) private var dismiss

    func makeUIViewController(context: Context) -> UIImagePickerController {
        let c = UIImagePickerController()
        c.sourceType = .camera
        c.delegate = context.coordinator
        return c
    }

    func updateUIViewController(_ vc: UIImagePickerController, context: Context) {}

    func makeCoordinator() -> Coordinator { Coordinator(self) }

    final class Coordinator: NSObject, UIImagePickerControllerDelegate, UINavigationControllerDelegate {
        let parent: CameraPicker
        init(_ parent: CameraPicker) { self.parent = parent }

        func imagePickerController(_ picker: UIImagePickerController, didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]) {
            if let image = info[.originalImage] as? UIImage { parent.onImage(image) }
            parent.dismiss()
        }

        func imagePickerControllerDidCancel(_ picker: UIImagePickerController) { parent.dismiss() }
    }
}
