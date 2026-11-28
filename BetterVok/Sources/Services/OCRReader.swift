import Foundation
import Vision
import CoreGraphics
#if canImport(CoreImage)
import CoreImage
#endif

// ============================================================================
// Texterkennung mit Apples Vision-Framework (VNRecognizeTextRequest, .accurate).
// Liefert nur Zeilen mit Positionen; aus dem Roh-Text macht OCRLayout Tabellen/Listen/Überschriften.
// Der Roh-Text wird dem Nutzer nirgends gezeigt.
// ============================================================================

enum OCRReader {

    /// Gewünschte Erkennungssprachen (Vision nimmt davon, was es unterstützt; „en-GB“ wird zu „en-US“ o. Ä.).
    static let defaultLanguages = ["de-DE", "en-GB", "fr-FR", "es-ES", "it-IT"]

    struct PageResult {
        var layout: PageLayout
        var observationCount: Int
    }

    /// Liest ein Foto. nil, wenn das Bild nicht lesbar ist oder Vision einen Fehler meldet.
    /// Läuft auf einer Hintergrund-Warteschlange (Vision rechnet synchron und lange).
    /// enhanced = zweite Lesung (v3): Bild in Graustufen, mehr Kontrast, geschärft, kleine Schrift vergrößert; auch sehr kleine Zeilen.
    static func read(photo: Data, languages: [String] = defaultLanguages, languageCorrection: Bool = true, enhanced: Bool = false) async -> PageResult? {
        return await withCheckedContinuation { (cont: CheckedContinuation<PageResult?, Never>) in
            DispatchQueue.global(qos: .userInitiated).async {
                cont.resume(returning: readSync(photo: photo, languages: languages, languageCorrection: languageCorrection, enhanced: enhanced))
            }
        }
    }

    /// Bild für die zweite Lesung aufbereiten (nur auf Apple-Geräten; sonst unverändert).
    static func enhance(_ image: CGImage) -> CGImage {
        #if canImport(CoreImage)
        var ci = CIImage(cgImage: image)
        if let f = CIFilter(name: "CIColorControls") {
            f.setValue(ci, forKey: kCIInputImageKey)
            f.setValue(0.0, forKey: kCIInputSaturationKey)
            f.setValue(1.35, forKey: kCIInputContrastKey)
            f.setValue(0.02, forKey: kCIInputBrightnessKey)
            if let o = f.outputImage { ci = o }
        }
        if let f = CIFilter(name: "CISharpenLuminance") {
            f.setValue(ci, forKey: kCIInputImageKey)
            f.setValue(0.7, forKey: kCIInputSharpnessKey)
            if let o = f.outputImage { ci = o }
        }
        let short = min(image.width, image.height)
        if short < 1800, let f = CIFilter(name: "CILanczosScaleTransform") {
            f.setValue(ci, forKey: kCIInputImageKey)
            f.setValue(min(2.0, 1800.0 / Double(max(1, short))), forKey: kCIInputScaleKey)
            f.setValue(1.0, forKey: kCIInputAspectRatioKey)
            if let o = f.outputImage { ci = o }
        }
        let ctx = CIContext(options: nil)
        if let out = ctx.createCGImage(ci, from: ci.extent) { return out }
        #endif
        return image
    }

    private static func readSync(photo: Data, languages: [String], languageCorrection: Bool, enhanced: Bool) -> PageResult? {
        // Aufrecht gedrehtes Bild in hoher Auflösung (EXIF-Ausrichtung ist eingerechnet).
        guard let upright = PhotoPrep.uprightImage(photo, maxSide: 4096), upright.width > 0, upright.height > 0 else { return nil }
        let image = enhanced ? enhance(upright) : upright
        let aspect = Double(image.width) / Double(image.height)

        let request = VNRecognizeTextRequest()
        request.recognitionLevel = .accurate
        request.usesLanguageCorrection = languageCorrection
        if enhanced { request.minimumTextHeight = 0.006 }
        let langs = supportedLanguages(request, wanted: languages)
        if !langs.isEmpty { request.recognitionLanguages = langs }
        request.automaticallyDetectsLanguage = true

        let handler = VNImageRequestHandler(cgImage: image, orientation: .up, options: [:])
        do {
            try handler.perform([request])
        } catch {
            return nil
        }
        let results = (request.results as? [VNRecognizedTextObservation]) ?? []
        var observations: [OCRObservation] = []
        for r in results {
            if let o = observation(from: r, aspect: aspect) { observations.append(o) }
        }
        return PageResult(layout: OCRLayout.analyze(observations), observationCount: observations.count)
    }

    /// Nur Sprachen, die Vision wirklich kennt (sonst bricht die Anfrage ab). Gleiche Sprachfamilie als Ersatz.
    static func supportedLanguages(_ request: VNRecognizeTextRequest, wanted: [String]) -> [String] {
        guard let supported = try? request.supportedRecognitionLanguages(), !supported.isEmpty else { return [] }
        var out: [String] = []
        for tag in wanted {
            var pick: String? = nil
            if supported.contains(tag) {
                pick = tag
            } else {
                let prefix = String(tag.split(separator: "-").first ?? Substring(tag))
                pick = supported.first(where: { $0 == prefix || $0.hasPrefix(prefix + "-") })
            }
            if let p = pick, !out.contains(p) { out.append(p) }
        }
        return out
    }

    private static func observation(from r: VNRecognizedTextObservation, aspect: Double) -> OCRObservation? {
        guard let candidate = r.topCandidates(1).first else { return nil }
        let text = candidate.string
        if PairParser.trimmed(text).isEmpty { return nil }
        let box = lineBox(r.boundingBox, aspect: aspect)

        var words: [OCRWordBox] = []
        var i = text.startIndex
        while i < text.endIndex {
            while i < text.endIndex, text[i].isWhitespace { i = text.index(after: i) }
            if i >= text.endIndex { break }
            let start = i
            while i < text.endIndex, !text[i].isWhitespace { i = text.index(after: i) }
            let range = start..<i
            var wordBox: OCRBox? = nil
            if let rect = try? candidate.boundingBox(for: range) {
                wordBox = lineBox(rect.boundingBox, aspect: aspect)
            }
            if wordBox == nil { wordBox = proportionalBox(of: box, text: text, range: range) }
            if let wb = wordBox { words.append(OCRWordBox(text: String(text[range]), box: wb)) }
        }

        // Neigung der Grundlinie aus den Eckpunkten (Vision-Koordinaten: y nach oben).
        var slope: Double? = nil
        let dx = Double(r.topRight.x - r.topLeft.x) * aspect
        if dx > 0.02 {
            let dyTop = -Double(r.topRight.y - r.topLeft.y)
            let dyBottom = -Double(r.bottomRight.y - r.bottomLeft.y)
            slope = ((dyTop + dyBottom) / 2) / dx
        }
        return OCRObservation(text: text, box: box, confidence: Double(candidate.confidence), words: words, slope: slope)
    }

    /// Vision-Rechteck (normiert, y nach oben) → Box mit y nach unten, Einheit Bildhöhe.
    private static func lineBox(_ rect: CGRect, aspect: Double) -> OCRBox {
        return OCRBox(x0: Double(rect.minX) * aspect, y0: 1 - Double(rect.maxY), x1: Double(rect.maxX) * aspect, y1: 1 - Double(rect.minY))
    }

    /// Ersatz, wenn Vision keine Wortbox liefert: Zeilenbreite nach Zeichenposition aufteilen.
    private static func proportionalBox(of line: OCRBox, text: String, range: Range<String.Index>) -> OCRBox? {
        let total = text.count
        if total == 0 { return nil }
        let from = text.distance(from: text.startIndex, to: range.lowerBound)
        let to = text.distance(from: text.startIndex, to: range.upperBound)
        let w = line.width
        return OCRBox(x0: line.x0 + w * Double(from) / Double(total), y0: line.y0, x1: line.x0 + w * Double(to) / Double(total), y1: line.y1)
    }
}
