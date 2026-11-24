// Attachments.swift – Uploads verarbeiten: Bilder verkleinern + Texterkennung, PDFs auslesen, Textdateien.

import Foundation
import UniformTypeIdentifiers
#if canImport(UIKit)
import UIKit
#endif
#if canImport(PDFKit)
import PDFKit
#endif
#if canImport(Vision)
import Vision
#endif

enum AttachmentProcessor {
    static let maxImageSide: CGFloat = 2048

    /// Bilddaten (Foto, Datei, Kamera) in einen Anhang umwandeln.
    static func image(_ data: Data, filename: String) async -> Attachment? {
        #if canImport(UIKit)
        guard let ui = UIImage(data: data) else { return nil }
        let scaled = downscale(ui, maxSide: maxImageSide)
        guard let jpeg = scaled.jpegData(compressionQuality: 0.86) else { return nil }
        let stored = "\(UUID().uuidString).jpg"
        do { try jpeg.write(to: AppPaths.attachments.appendingPathComponent(stored), options: .atomic) } catch { return nil }
        let name = filename.lowercased().hasSuffix(".jpg") || filename.lowercased().hasSuffix(".jpeg") ? filename : ((filename as NSString).deletingPathExtension + ".jpg")
        var a = Attachment(kind: .image, filename: name, mime: "image/jpeg", storedName: stored, byteSize: jpeg.count)
        if let cg = scaled.cgImage {
            a.extractedText = await recognizeText(cg)
            a.imageInfo = await AttachmentAnalysis.analyzeImage(cg)
        }
        return a
        #else
        return nil
        #endif
    }

    /// Datei aus dem Dateien-Dialog übernehmen.
    static func file(_ url: URL) async -> Attachment? {
        let scoped = url.startAccessingSecurityScopedResource()
        defer { if scoped { url.stopAccessingSecurityScopedResource() } }
        guard let data = try? Data(contentsOf: url) else { return nil }
        let filename = url.lastPathComponent
        let type = UTType(filenameExtension: url.pathExtension) ?? .data
        if type.conforms(to: .image) {
            return await image(data, filename: filename)
        }
        let ext = url.pathExtension.isEmpty ? "bin" : url.pathExtension.lowercased()
        let stored = "\(UUID().uuidString).\(ext)"
        do { try data.write(to: AppPaths.attachments.appendingPathComponent(stored), options: .atomic) } catch { return nil }
        if type.conforms(to: .pdf) {
            var a = Attachment(kind: .pdf, filename: filename, mime: "application/pdf", storedName: stored, byteSize: data.count)
            let (text, pages) = await AttachmentAnalysis.pdfText(data)
            a.extractedText = text
            a.pageCount = pages
            return a
        }
        if OfficeText.extensions.contains(ext), let text = OfficeText.extract(data, ext: ext) {
            return Attachment(kind: .text, filename: filename, mime: type.preferredMIMEType ?? "application/octet-stream", storedName: stored, byteSize: data.count, extractedText: text)
        }
        if ext == "rtf", let text = AttachmentAnalysis.rtfText(data) {
            return Attachment(kind: .text, filename: filename, mime: "application/rtf", storedName: stored, byteSize: data.count, extractedText: text)
        }
        if ext == "html" || ext == "htm", let raw = decodeText(data) {
            return Attachment(kind: .text, filename: filename, mime: "text/html", storedName: stored, byteSize: data.count, extractedText: HTMLText.extract(raw))
        }
        if var text = decodeText(data) {
            if let hint = AttachmentAnalysis.tableHint(text, ext: ext) { text = hint + "\n" + text }
            return Attachment(kind: .text, filename: filename, mime: type.preferredMIMEType ?? "text/plain", storedName: stored, byteSize: data.count, extractedText: text)
        }
        return Attachment(kind: .file, filename: filename, mime: type.preferredMIMEType ?? "application/octet-stream", storedName: stored, byteSize: data.count)
    }

    static func decodeText(_ data: Data) -> String? {
        if data.isEmpty { return "" }
        // Binärdateien erkennen (Nullbytes am Anfang)
        if data.prefix(4096).contains(0) { return nil }
        if let s = String(data: data, encoding: .utf8) { return s }
        if let s = String(data: data, encoding: .isoLatin1) { return s }
        return nil
    }

    static func pdfText(_ data: Data) -> (String, Int) {
        #if canImport(PDFKit)
        guard let doc = PDFDocument(data: data) else { return ("", 0) }
        var parts: [String] = []
        let n = doc.pageCount
        for i in 0..<min(n, 400) {
            if let s = doc.page(at: i)?.string, !s.isEmpty { parts.append("--- Seite \(i + 1) ---\n" + s) }
        }
        return (parts.joined(separator: "\n\n"), n)
        #else
        return ("", 0)
        #endif
    }

    #if canImport(UIKit)
    static func downscale(_ img: UIImage, maxSide: CGFloat) -> UIImage {
        let size = img.size
        let longest = max(size.width, size.height)
        guard longest > maxSide else { return img }
        let scale = maxSide / longest
        let target = CGSize(width: (size.width * scale).rounded(), height: (size.height * scale).rounded())
        let fmt = UIGraphicsImageRendererFormat()
        fmt.scale = 1
        return UIGraphicsImageRenderer(size: target, format: fmt).image { _ in img.draw(in: CGRect(origin: .zero, size: target)) }
    }
    #endif

    /// Texterkennung (Deutsch/Englisch) – liefert nil, wenn kein Text gefunden wurde.
    static func recognizeText(_ image: CGImage) async -> String? {
        #if canImport(Vision)
        return await withCheckedContinuation { (cont: CheckedContinuation<String?, Never>) in
            DispatchQueue.global(qos: .userInitiated).async {
                let req = VNRecognizeTextRequest()
                req.recognitionLevel = .accurate
                req.usesLanguageCorrection = true
                req.recognitionLanguages = ["de-DE", "en-US"]
                let handler = VNImageRequestHandler(cgImage: image, options: [:])
                do {
                    try handler.perform([req])
                    let lines = (req.results ?? []).compactMap { $0.topCandidates(1).first?.string }
                    cont.resume(returning: lines.isEmpty ? nil : lines.joined(separator: "\n"))
                } catch {
                    cont.resume(returning: nil)
                }
            }
        }
        #else
        return nil
        #endif
    }

    static func url(_ a: Attachment) -> URL { AppPaths.attachments.appendingPathComponent(a.storedName) }

    static func byteString(_ n: Int) -> String {
        ByteCountFormatter.string(fromByteCount: Int64(n), countStyle: .file)
    }
}
