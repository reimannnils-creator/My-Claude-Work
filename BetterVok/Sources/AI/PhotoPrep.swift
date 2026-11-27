import Foundation
import ImageIO

// ============================================================================
// Foto-Vorbereitung ohne UIKit (ImageIO): aufrecht gedrehtes Bild für die Texterkennung und
// verkleinertes JPEG für Cloud-Modelle. Funktioniert mit JPEG, HEIC, PNG.
// ============================================================================

enum PhotoPrep {

    /// Größte Kante in Pixeln, ohne Hochskalieren. Liefert nil bei unlesbaren Daten.
    static func pixelSize(_ data: Data) -> (width: Int, height: Int)? {
        guard let src = CGImageSourceCreateWithData(data as CFData, nil) else { return nil }
        return pixelSize(src)
    }

    private static func pixelSize(_ src: CGImageSource) -> (width: Int, height: Int)? {
        guard let props = CGImageSourceCopyPropertiesAtIndex(src, 0, nil) as? [CFString: Any] else { return nil }
        let w = (props[kCGImagePropertyPixelWidth] as? NSNumber)?.intValue ?? 0
        let h = (props[kCGImagePropertyPixelHeight] as? NSNumber)?.intValue ?? 0
        if w <= 0 || h <= 0 { return nil }
        return (w, h)
    }

    /// Aufrecht gedrehtes Bild (EXIF-Ausrichtung ist schon eingerechnet), höchstens `maxSide` Pixel an der längsten Kante.
    static func uprightImage(_ data: Data, maxSide: Int = 4096) -> CGImage? {
        guard let src = CGImageSourceCreateWithData(data as CFData, nil) else { return nil }
        let original = pixelSize(src)
        let longest = max(original?.width ?? 0, original?.height ?? 0)
        let limit = longest > 0 ? min(longest, max(256, maxSide)) : max(256, maxSide)
        let options: [CFString: Any] = [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceCreateThumbnailWithTransform: true,
            kCGImageSourceShouldCacheImmediately: true,
            kCGImageSourceThumbnailMaxPixelSize: limit
        ]
        return CGImageSourceCreateThumbnailAtIndex(src, 0, options as CFDictionary)
    }

    /// JPEG-Daten, höchstens `maxSide` Pixel, aufrecht gedreht. Für Cloud-Anfragen (Größe und Tokens sparen).
    static func jpeg(_ data: Data, maxSide: Int = 1600, quality: Double = 0.8) -> Data? {
        guard let image = uprightImage(data, maxSide: maxSide) else { return nil }
        let out = NSMutableData()
        guard let dest = CGImageDestinationCreateWithData(out, "public.jpeg" as CFString, 1, nil) else { return nil }
        let props: [CFString: Any] = [kCGImageDestinationLossyCompressionQuality: max(0.3, min(1.0, quality))]
        CGImageDestinationAddImage(dest, image, props as CFDictionary)
        if !CGImageDestinationFinalize(dest) { return nil }
        return out as Data
    }
}
