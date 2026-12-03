import SwiftUI
import PhotosUI
import UniformTypeIdentifiers

/// Eingabeleiste aus Liquid Glass, direkt über der Tab-Leiste:
/// darüber eine Reihe kleiner runder Modus-Knöpfe, darunter eine Kapsel mit „+“ (Anhänge) innen links,
/// Textfeld und Mikrofon bzw. Senden innen rechts.
struct Composer: View {
    @Environment(AppModel.self) private var app
    @Environment(\.kit) private var kit
    @Bindable var model: ChatModel
    @State private var photoItems: [PhotosPickerItem] = []
    @State private var photoPickerShown = false
    @State private var showFiles = false
    @State private var showCamera = false
    @State private var dictation = Dictation()
    @FocusState private var focused: Bool

    var body: some View {
        VStack(spacing: 7) {
            if !model.attachments.isEmpty || model.uploading > 0 { attachmentRow }
            ModeRow(selected: $model.mode, modes: ChatMode.all.filter { $0.id != "auto" && $0.id != "agent" && (!app.kidsMode || $0.kidsOK) }, locked: isLocked) {
                app.showPaywall = true
            }
            InputCapsule {
                plusMenu
            } field: {
                TextField(placeholder, text: $model.input, axis: .vertical)
                    .lineLimit(1...6)
                    .focused($focused)
                    .submitLabel(.send)
                    .onSubmit { send() }
                    .padding(.vertical, 6)
            } trailing: {
                actionButton
            }
        }
        .padding(.horizontal, Space.bar)
        .padding(.bottom, Space.s)
        .animation(.smooth, value: model.attachments.count)
        .animation(.smooth, value: model.mode)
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

    // MARK: Teile

    private var plusMenu: some View {
        Menu {
            Button { photoPickerShown = true } label: { Label("Fotos", systemImage: "photo.on.rectangle") }
            if CameraPicker.available {
                Button { showCamera = true } label: { Label("Kamera", systemImage: "camera") }
            }
            Button { showFiles = true } label: { Label("Dateien", systemImage: "paperclip") }
        } label: {
            CapsuleIcon(symbol: "plus")
        }
        .accessibilityLabel("Hochladen")
    }

    private var placeholder: String {
        switch model.mode {
        case "image": return "Beschreibe das Bild …"
        case "agent": return "Beschreibe die Aufgabe …"
        case "research": return "Was soll ich recherchieren?"
        case "app": return "Welche App soll ich bauen?"
        case "math": return "Aufgabe eingeben …"
        default: return app.kidsMode ? "Frag mich etwas …" : "Frag StrawMind"
        }
    }

    @ViewBuilder
    private var actionButton: some View {
        if model.sending {
            Button { model.stop() } label: { CapsuleIcon(symbol: "stop.fill", filled: true) }
                .buttonStyle(.plain)
                .accessibilityLabel("Antwort stoppen")
        } else if model.canSend {
            Button(action: send) { CapsuleIcon(symbol: "arrow.up", filled: true) }
                .buttonStyle(.plain)
                .contextMenu {
                    Button("Standard") { model.style = ""; send() }
                    Button("Kurz") { model.style = "short"; send() }
                    Button("Ausführlich") { model.style = "long"; send() }
                    Button("Ganz einfach") { model.style = "simple"; send() }
                }
                .accessibilityLabel("Senden")
        } else {
            Button { Task { await dictation.toggle() } } label: {
                CapsuleIcon(symbol: dictation.isRecording ? "waveform" : "mic", active: dictation.isRecording)
                    .symbolEffect(.variableColor.iterative, isActive: dictation.isRecording)
            }
            .buttonStyle(.plain)
            .accessibilityLabel(dictation.isRecording ? "Diktat beenden" : "Diktieren")
        }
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
                    ProgressView().padding(.horizontal, 12).frame(height: 36).strawGlass(in: Capsule())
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

/// Gemeinsame Hülle der Eingabeleisten (Chat und Agent): eine Glas-Kapsel, die bei mehreren Zeilen mitwächst.
struct InputCapsule<Leading: View, Field: View, Trailing: View>: View {
    var minHeight: CGFloat = 46
    @ViewBuilder var leading: Leading
    @ViewBuilder var field: Field
    @ViewBuilder var trailing: Trailing

    var body: some View {
        HStack(alignment: .bottom, spacing: 4) {
            leading
            field.frame(maxWidth: .infinity, alignment: .leading)
            trailing
        }
        .padding(5)
        .frame(minHeight: minHeight)
        .strawGlass(in: RoundedRectangle(cornerRadius: minHeight / 2, style: .continuous))
    }
}

/// Runder Knopf in der Eingabeleiste (36 pt): Umriss-Symbol oder schwarz gefüllter Senden-Knopf.
struct CapsuleIcon: View {
    @Environment(\.kit) private var kit
    var symbol: String
    var filled = false
    var active = false

    var body: some View {
        Image(systemName: symbol)
            .font(.system(size: 16, weight: .light))
            .foregroundStyle(filled ? .white : (active ? kit.accent : Brand.ink))
            .frame(width: 36, height: 36)
            .background(filled ? AnyShapeStyle(kit.action) : AnyShapeStyle(Color.clear), in: Circle())
            .contentShape(Circle())
    }
}

/// Reihe kleiner runder Modus-Knöpfe über der Eingabeleiste.
/// Der gewählte Modus wird zur Kapsel mit Namen; erneutes Tippen schaltet zurück auf „Auto“.
struct ModeRow: View {
    @Binding var selected: String
    var modes: [ChatMode]
    var locked: (ChatMode) -> Bool = { _ in false }
    var onLocked: () -> Void = {}
    @Namespace private var ns

    var body: some View {
        ScrollViewReader { proxy in
            ScrollView(.horizontal, showsIndicators: false) {
                GlassEffectContainer(spacing: 6) {
                    HStack(spacing: 6) {
                        ForEach(modes) { m in
                            button(m).id(m.id)
                        }
                    }
                    .padding(.horizontal, 2)
                    .padding(.vertical, 2)
                }
            }
            .scrollClipDisabled()
            .onChange(of: selected) { _, id in withAnimation(.smooth) { proxy.scrollTo(id, anchor: .center) } }
        }
        .sensoryFeedback(.selection, trigger: selected)
    }

    private func button(_ m: ChatMode) -> some View {
        let on = selected == m.id
        return Button {
            if locked(m) { onLocked(); return }
            withAnimation(.snappy(duration: 0.25)) { selected = on ? "auto" : m.id }
        } label: {
            HStack(spacing: 4) {
                Image(systemName: m.symbol)
                    .font(.system(size: 12.5, weight: .regular))
                    .frame(width: 16)
                if on {
                    Text(m.title).font(.system(size: 12, weight: .light)).fixedSize()
                    Image(systemName: "xmark").font(.system(size: 8, weight: .semibold)).opacity(0.7)
                }
            }
            .foregroundStyle(on ? Brand.berry : (locked(m) ? Brand.ink3 : Brand.ink))
            .padding(.horizontal, on ? 10 : 0)
            .frame(minWidth: 30, minHeight: 30)
            .background { if on { Capsule().fill(Brand.blush.opacity(0.55)) } }
            .strawGlass(in: Capsule(), interactive: true)
        }
        .buttonStyle(.plain)
        .accessibilityLabel(locked(m) ? "\(m.title), braucht einen höheren Plan" : m.title)
        .accessibilityAddTraits(on ? .isSelected : [])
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
