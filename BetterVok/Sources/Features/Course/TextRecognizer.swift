import Foundation
import UIKit
import Vision
import ImageIO

/// Liest Text aus einem Foto (Vision, Sprache wird automatisch erkannt).
enum TextRecognizer {
    enum RecognizerError: LocalizedError {
        case noImage
        var errorDescription: String? {
            switch self {
            case .noImage: return "Das Bild konnte nicht gelesen werden."
            }
        }
    }

    private struct Piece {
        let text: String
        let box: CGRect   // normalisiert, Ursprung unten links
    }

    /// Erkannter Text; Zellen derselben Zeile werden mit " - " verbunden (Tabellen mit zwei Spalten).
    static func recognize(in image: UIImage) async throws -> String {
        guard let cgImage = image.cgImage else { throw RecognizerError.noImage }
        let orientation = cgOrientation(from: image.imageOrientation)

        return try await Task.detached(priority: .userInitiated) { () throws -> String in
            let request = VNRecognizeTextRequest()
            request.recognitionLevel = .accurate
            request.usesLanguageCorrection = true
            request.automaticallyDetectsLanguage = true

            let handler = VNImageRequestHandler(cgImage: cgImage, orientation: orientation, options: [:])
            try handler.perform([request])

            let observations: [VNRecognizedTextObservation] = request.results ?? []
            var pieces: [Piece] = []
            for observation in observations {
                if let top = observation.topCandidates(1).first {
                    let text = top.string.trimmingCharacters(in: .whitespacesAndNewlines)
                    if !text.isEmpty {
                        pieces.append(Piece(text: text, box: observation.boundingBox))
                    }
                }
            }
            return TextRecognizer.joinRows(pieces)
        }.value
    }

    private static func joinRows(_ pieces: [Piece]) -> String {
        // Von oben nach unten (Vision-Ursprung ist unten links).
        let sorted = pieces.sorted { $0.box.midY > $1.box.midY }
        var rows: [[Piece]] = []
        for piece in sorted {
            if let lastRow = rows.last, let reference = lastRow.first,
               abs(reference.box.midY - piece.box.midY) < max(reference.box.height, piece.box.height) * 0.6 {
                rows[rows.count - 1].append(piece)
            } else {
                rows.append([piece])
            }
        }
        let lines: [String] = rows.map { row in
            let ordered = row.sorted { $0.box.minX < $1.box.minX }
            return ordered.map { $0.text }.joined(separator: " - ")
        }
        return lines.joined(separator: "\n")
    }

    private static func cgOrientation(from ui: UIImage.Orientation) -> CGImagePropertyOrientation {
        switch ui {
        case .up: return .up
        case .upMirrored: return .upMirrored
        case .down: return .down
        case .downMirrored: return .downMirrored
        case .left: return .left
        case .leftMirrored: return .leftMirrored
        case .right: return .right
        case .rightMirrored: return .rightMirrored
        @unknown default: return .up
        }
    }
}
