import Foundation
@_exported import CoreGraphics
public final class CGImageSource {}
public final class CGImageDestination {}
public func CGImageSourceCreateWithData(_ d: CFData, _ o: CFDictionary?) -> CGImageSource? { nil }
public func CGImageSourceCopyPropertiesAtIndex(_ s: CGImageSource, _ i: Int, _ o: CFDictionary?) -> CFDictionary? { nil }
public func CGImageSourceCreateThumbnailAtIndex(_ s: CGImageSource, _ i: Int, _ o: CFDictionary?) -> CGImage? { nil }
public func CGImageDestinationCreateWithData(_ d: NSMutableData, _ t: CFString, _ c: Int, _ o: CFDictionary?) -> CGImageDestination? { nil }
public func CGImageDestinationAddImage(_ d: CGImageDestination, _ i: CGImage, _ p: CFDictionary?) {}
public func CGImageDestinationFinalize(_ d: CGImageDestination) -> Bool { true }
public let kCGImagePropertyPixelWidth: CFString = "w"; public let kCGImagePropertyPixelHeight: CFString = "h"
public let kCGImageSourceCreateThumbnailFromImageAlways: CFString = "a"; public let kCGImageSourceCreateThumbnailWithTransform: CFString = "b"
public let kCGImageSourceShouldCacheImmediately: CFString = "c"; public let kCGImageSourceThumbnailMaxPixelSize: CFString = "d"
public let kCGImageDestinationLossyCompressionQuality: CFString = "q"
