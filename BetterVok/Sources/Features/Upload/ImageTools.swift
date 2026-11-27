import SwiftUI
import UIKit
import VisionKit

// ============================================================================
// Bild-Helfer und Dokumentenscanner (VisionKit).
// ============================================================================

enum ImageTools {
    /// Verkleinert auf höchstens `maxSide` Pixel (längste Seite) und kodiert als JPEG.
    static func jpegData(from image: UIImage, maxSide: CGFloat = 2200, quality: CGFloat = 0.82) -> Data? {
        let size = image.size
        let longest = max(size.width, size.height)
        var target = image
        if longest > maxSide && longest > 0 {
            let k = maxSide / longest
            let newSize = CGSize(width: floor(size.width * k), height: floor(size.height * k))
            let format = UIGraphicsImageRendererFormat.default()
            format.scale = 1
            let renderer = UIGraphicsImageRenderer(size: newSize, format: format)
            target = renderer.image { _ in image.draw(in: CGRect(origin: .zero, size: newSize)) }
        }
        return target.jpegData(compressionQuality: quality)
    }

    static func jpegData(fromAny data: Data) -> Data? {
        guard let img = UIImage(data: data) else { return nil }
        return jpegData(from: img)
    }

    static func thumbnail(_ data: Data, side: CGFloat = 220) -> UIImage? {
        guard let img = UIImage(data: data) else { return nil }
        let longest = max(img.size.width, img.size.height)
        if longest <= side { return img }
        let k = side / longest
        let newSize = CGSize(width: img.size.width * k, height: img.size.height * k)
        let format = UIGraphicsImageRendererFormat.default()
        format.scale = 1
        return UIGraphicsImageRenderer(size: newSize, format: format).image { _ in img.draw(in: CGRect(origin: .zero, size: newSize)) }
    }
}

/// Dokumentenscanner (Kamera mit Randerkennung, mehrere Seiten).
struct DocumentScanner: UIViewControllerRepresentable {
    var onFinish: ([UIImage]) -> Void
    var onCancel: () -> Void

    static var isSupported: Bool { return VNDocumentCameraViewController.isSupported }

    func makeUIViewController(context: Context) -> VNDocumentCameraViewController {
        let vc = VNDocumentCameraViewController()
        vc.delegate = context.coordinator
        return vc
    }

    func updateUIViewController(_ uiViewController: VNDocumentCameraViewController, context: Context) {}

    func makeCoordinator() -> Coordinator { return Coordinator(onFinish: onFinish, onCancel: onCancel) }

    final class Coordinator: NSObject, VNDocumentCameraViewControllerDelegate {
        let onFinish: ([UIImage]) -> Void
        let onCancel: () -> Void

        init(onFinish: @escaping ([UIImage]) -> Void, onCancel: @escaping () -> Void) {
            self.onFinish = onFinish
            self.onCancel = onCancel
        }

        func documentCameraViewController(_ controller: VNDocumentCameraViewController, didFinishWith scan: VNDocumentCameraScan) {
            var images: [UIImage] = []
            var i = 0
            while i < scan.pageCount {
                images.append(scan.imageOfPage(at: i))
                i += 1
            }
            onFinish(images)
        }

        func documentCameraViewControllerDidCancel(_ controller: VNDocumentCameraViewController) { onCancel() }

        func documentCameraViewController(_ controller: VNDocumentCameraViewController, didFailWithError error: Error) { onCancel() }
    }
}
