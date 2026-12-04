import SwiftUI
import PhotosUI
import UniformTypeIdentifiers

/// Eingabeleiste aus Liquid Glass, direkt über der Tab-Leiste:
/// darüber drei Mini-Knöpfe mit Text (Chat, Bild, Video), darunter eine Kapsel mit „+“ (Anhänge) innen links,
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
    @State private var showVoice = false
    @FocusState private var focused: Bool

    var body: some View {
        VStack(spacing: 7) {
            if !model.attachments.isEmpty || model.uploading > 0 { attachmentRow }
            HStack(spacing: 6) {
                ModeRow(selected: $model.mode, modes: ChatMode.bar.filter { !app.kidsMode || $0.kidsOK }, locked: isLocked) {
                    app.showPaywall = true
                }
                TierMenu(selected: $model.tier)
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
        .fullScreenCover(isPresented: $showVoice) {
            VoiceModeView(model: model)
                .environment(app)
                .environment(\.kit, kit)
        }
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
            HStack(spacing: 2) {
                Button { Task { await dictation.toggle() } } label: {
                    CapsuleIcon(symbol: dictation.isRecording ? "waveform" : "mic", active: dictation.isRecording)
                        .symbolEffect(.variableColor.iterative, isActive: dictation.isRecording)
                }
                .buttonStyle(.plain)
                .accessibilityLabel(dictation.isRecording ? "Diktat beenden" : "Diktieren")
                if !dictation.isRecording {
                    Button {
                        if dictation.isRecording { dictation.stop() }
                        showVoice = true
                    } label: {
                        CapsuleIcon(symbol: "waveform", filled: true)
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("Sprachmodus")
                    .transition(.scale.combined(with: .opacity))
                }
            }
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
        case "video": return limits.video == false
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
        .frame(minHeight: Pad.s(minHeight))
        .strawGlass(in: RoundedRectangle(cornerRadius: Pad.s(minHeight) / 2, style: .continuous))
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
            .font(.system(size: Pad.s(16), weight: .light))
            .foregroundStyle(filled ? .white : (active ? kit.accent : Brand.ink))
            .frame(width: Pad.s(36), height: Pad.s(36))
            .background(filled ? AnyShapeStyle(kit.action) : AnyShapeStyle(Color.clear), in: Circle())
            .contentShape(Circle())
    }
}

/// Drei Mini-Knöpfe über der Eingabeleiste: Symbol mit Text daneben (Chat, Bild, Video).
/// Der gewählte Modus ist schwarz gefüllt; Chat ist der Standard.
struct ModeRow: View {
    @Binding var selected: String
    var modes: [ChatMode]
    var locked: (ChatMode) -> Bool = { _ in false }
    var onLocked: () -> Void = {}

    var body: some View {
        GlassEffectContainer(spacing: 6) {
            HStack(spacing: 6) {
                ForEach(modes) { m in button(m) }
                Spacer(minLength: 0)
            }
        }
        .sensoryFeedback(.selection, trigger: selected)
    }

    private func button(_ m: ChatMode) -> some View {
        let on = selected == m.id || (m.id == "auto" && !modes.contains { $0.id == selected })
        return Button {
            if locked(m) { onLocked(); return }
            withAnimation(.snappy(duration: 0.2)) { selected = m.id }
        } label: {
            HStack(spacing: 4) {
                Image(systemName: locked(m) ? "lock" : m.symbol)
                    .font(.system(size: Pad.s(10.5), weight: .regular))
                Text(m.title)
                    .font(.system(size: Pad.s(12.5), weight: on ? .regular : .light))
            }
            .foregroundStyle(on ? Color.white : (locked(m) ? Brand.ink3 : Brand.ink))
            .padding(.horizontal, Pad.s(10))
            .frame(height: Pad.s(28))
            .background { if on { Capsule().fill(Brand.ink) } }
            .strawGlass(in: Capsule(), interactive: true)
        }
        .buttonStyle(.plain)
        .accessibilityLabel(locked(m) ? "\(m.title), braucht einen höheren Plan" : m.title)
        .accessibilityAddTraits(on ? .isSelected : [])
    }
}

/// Modellstufe rechts neben den Modi: StrawMind Mini, Go, StrawMind, Pro, Ultra – mit Einheiten pro Nachricht.
struct TierMenu: View {
    @Environment(AppModel.self) private var app
    @Binding var selected: String

    var body: some View {
        let current = app.tier(selected.isEmpty ? nil : selected)
        Menu {
            ForEach(app.tiers) { t in
                Button {
                    if t.isAllowed { selected = t.id } else { app.showPaywall = true }
                } label: {
                    Label {
                        Text(t.label)
                        Text("\(t.desc ?? "") · \(t.cost ?? 0) E pro Nachricht\(t.isAllowed ? "" : " · ab \(t.needs == "pro" ? "Pro" : "Plus")")")
                    } icon: {
                        Image(systemName: t.id == current.id ? "checkmark" : (t.isAllowed ? t.symbol : "lock"))
                    }
                }
            }
            if let day = app.unitsDay, let limit = day.limit {
                Section { Text("Heute \(Int(day.used ?? 0)) von \(Int(limit)) Einheiten genutzt") }
            }
        } label: {
            HStack(spacing: 4) {
                Image(systemName: current.symbol).font(.system(size: Pad.s(10), weight: .regular))
                Text(current.shortLabel).font(.system(size: Pad.s(12.5), weight: .light))
                Image(systemName: "chevron.up.chevron.down").font(.system(size: Pad.s(8), weight: .semibold)).opacity(0.6)
            }
            .foregroundStyle(Brand.ink)
            .padding(.horizontal, Pad.s(10))
            .frame(height: Pad.s(28))
            .strawGlass(in: Capsule(), interactive: true)
        }
        .accessibilityLabel("Modell: \(current.label)")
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
