// Support.swift – Kamera, Teilen-Dialog, Bildbetrachter, Export.

import SwiftUI
#if canImport(UIKit)
import UIKit
import Photos

/// Bild in Fotos sichern und das Ergebnis melden (UIImageWriteToSavedPhotosAlbum meldete nie einen Fehler).
enum PhotoSaver {
    @MainActor
    static func save(_ image: UIImage, done: @escaping @MainActor (Bool) -> Void) {
        PHPhotoLibrary.requestAuthorization(for: .addOnly) { status in
            guard status == .authorized || status == .limited else {
                Task { @MainActor in done(false) }
                return
            }
            PHPhotoLibrary.shared().performChanges({
                PHAssetChangeRequest.creationRequestForAsset(from: image)
            }) { ok, _ in
                Task { @MainActor in done(ok) }
            }
        }
    }
}
#endif

#if canImport(UIKit)
struct CameraPicker: UIViewControllerRepresentable {
    var onImage: (Data) -> Void
    @Environment(\.dismiss) private var dismiss

    static var isAvailable: Bool { UIImagePickerController.isSourceTypeAvailable(.camera) }

    func makeUIViewController(context: Context) -> UIImagePickerController {
        let p = UIImagePickerController()
        p.sourceType = .camera
        p.delegate = context.coordinator
        return p
    }
    func updateUIViewController(_ uiViewController: UIImagePickerController, context: Context) {}
    func makeCoordinator() -> Coordinator { Coordinator(self) }

    final class Coordinator: NSObject, UIImagePickerControllerDelegate, UINavigationControllerDelegate {
        let parent: CameraPicker
        init(_ p: CameraPicker) { parent = p }
        func imagePickerController(_ picker: UIImagePickerController, didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]) {
            if let img = info[.originalImage] as? UIImage, let d = img.jpegData(compressionQuality: 0.9) { parent.onImage(d) }
            parent.dismiss()
        }
        func imagePickerControllerDidCancel(_ picker: UIImagePickerController) { parent.dismiss() }
    }
}

struct ShareSheet: UIViewControllerRepresentable {
    var items: [Any]
    func makeUIViewController(context: Context) -> UIActivityViewController {
        UIActivityViewController(activityItems: items, applicationActivities: nil)
    }
    func updateUIViewController(_ uiViewController: UIActivityViewController, context: Context) {}
}
#endif

struct ImageViewer: View {
    var image: GeneratedImage
    @Environment(\.dismiss) private var dismiss
    @Environment(AppStore.self) private var store
    @State private var scale: CGFloat = 1
    @State private var lastScale: CGFloat = 1
    @State private var offset: CGSize = .zero
    @State private var showInfo = false

    var body: some View {
        ZStack {
            Color.black.ignoresSafeArea()
            StoredImage(name: image.storedName)
                .scaledToFit()
                .scaleEffect(scale)
                .offset(offset)
                .gesture(
                    MagnificationGesture()
                        .onChanged { v in scale = max(1, min(5, lastScale * v)) }
                        .onEnded { _ in lastScale = scale; if scale == 1 { withAnimation(Theme.spring) { offset = .zero } } }
                        .simultaneously(with: DragGesture()
                            .onChanged { v in
                                if scale > 1 { offset = v.translation } else { offset = CGSize(width: 0, height: max(0, v.translation.height)) }
                            }
                            .onEnded { v in
                                if scale == 1 && v.translation.height > 120 { dismiss() } else if scale == 1 { withAnimation(Theme.spring) { offset = .zero } }
                            })
                )
                .onTapGesture(count: 2) {
                    withAnimation(Theme.spring) {
                        scale = scale > 1 ? 1 : 2.5
                        lastScale = scale
                        if scale == 1 { offset = .zero }
                    }
                }
                .ignoresSafeArea()
            VStack {
                HStack {
                    GlassIconButton(symbol: "xmark", tint: .white, label: "Schließen") { dismiss() }
                    Spacer()
                    #if canImport(UIKit)
                    if let ui = ImageCacheStore.shared.image(AppPaths.images.appendingPathComponent(image.storedName)) {
                        ShareLink(item: Image(uiImage: ui), preview: SharePreview("Bild", image: Image(uiImage: ui))) {
                            Image(systemName: "square.and.arrow.up")
                                .font(.system(size: 17, weight: .semibold))
                                .foregroundStyle(.white)
                                .frame(width: 44, height: 44)
                        }
                        .glassEffect(.regular.interactive(), in: .circle)
                        GlassIconButton(symbol: "square.and.arrow.down", tint: .white, label: "In Fotos sichern") {
                            // Bugfix: Erfolg erst melden, wenn Fotos das Bild wirklich gespeichert hat
                            PhotoSaver.save(ui) { ok in
                                store.show(ok ? "In Fotos gesichert" : "Sichern nicht möglich – Lotse braucht Zugriff auf Fotos (Einstellungen → Lotse)",
                                           symbol: ok ? "photo" : "exclamationmark.triangle.fill", error: !ok)
                            }
                        }
                    }
                    #endif
                    GlassIconButton(symbol: "info", tint: .white, label: "Info") { withAnimation(Theme.spring) { showInfo.toggle() } }
                }
                .padding(.horizontal, 16)
                Spacer()
                if showInfo {
                    VStack(alignment: .leading, spacing: 6) {
                        Text(image.prompt).font(Typo.callout).foregroundStyle(.white).textSelection(.enabled)
                        Text("\(image.provider)\(image.style.map { " · \($0)" } ?? "") · \(Fmt.time(image.createdAt))")
                            .font(Typo.caption).foregroundStyle(.white.opacity(0.7))
                        Button { copy(image.prompt); store.show("Prompt kopiert") } label: {
                            Label("Prompt kopieren", systemImage: "doc.on.doc").font(Typo.caption.weight(.semibold))
                        }
                        .foregroundStyle(.white)
                        .padding(.top, 4)
                    }
                    .padding(16)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .glassEffect(.regular.tint(.black.opacity(0.3)), in: .rect(cornerRadius: 20))
                    .padding(16)
                    .transition(.move(edge: .bottom).combined(with: .opacity))
                }
            }
        }
        .preferredColorScheme(.dark)
    }
}

enum ChatExport {
    @MainActor
    static func markdown(_ c: Conversation, store: AppStore) -> String {
        var out = "# \(c.title)\n\n"
        for m in c.messages {
            switch m.role {
            case .user: out += "**Du:**\n\n\(m.text)\n\n"
            case .assistant:
                out += "**\(m.modelLabel ?? store.settings.assistantName):**\n\n\(m.text)\n\n"
                for id in m.imageIDs { if let g = store.image(id) { out += "_[Bild: \(g.prompt)]_\n\n" } }
            default: break
            }
        }
        return out
    }
}
