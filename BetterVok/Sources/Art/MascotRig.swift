import CoreGraphics

// ============================================================================
// Drehpunkte der Figuren-Teile (viewBox 240×240). ERZEUGT von tools/art/chars_b2 (Figuren B2) + integrate_chars_v6.py + make_rig_swift.py, nicht von Hand ändern.
// ============================================================================

enum MascotRig {
    static func pivot(_ kind: CharacterKind, _ part: String) -> CGPoint {
        switch kind {
        case .piks:
            switch part {
            case "arm-l": return CGPoint(x: 156.7, y: 180.4)
            case "arm-r": return CGPoint(x: 174.7, y: 181.8)
            case "body": return CGPoint(x: 121.0, y: 192.2)
            case "ear": return CGPoint(x: 131.2, y: 101.9)
            case "feet": return CGPoint(x: 132.2, y: 206.3)
            case "fx": return CGPoint(x: 179.0, y: 68.2)
            case "head": return CGPoint(x: 149.2, y: 169.8)
            case "pupils": return CGPoint(x: 170.4, y: 120.7)
            case "spikes": return CGPoint(x: 119.7, y: 141.8)
            default: return CGPoint(x: 120, y: 120)
            }
        case .flitz:
            switch part {
            case "body": return CGPoint(x: 119.4, y: 192.6)
            case "crest": return CGPoint(x: 107.4, y: 74.7)
            case "feet": return CGPoint(x: 120.5, y: 207.6)
            case "fx": return CGPoint(x: 163.0, y: 61.4)
            case "head": return CGPoint(x: 118.1, y: 173.8)
            case "pupils": return CGPoint(x: 113.5, y: 108.2)
            case "tail": return CGPoint(x: 143.3, y: 183.4)
            case "wing-l": return CGPoint(x: 56.4, y: 153.6)
            case "wing-r": return CGPoint(x: 175.6, y: 134.0)
            default: return CGPoint(x: 120, y: 120)
            }
        case .baer:
            switch part {
            case "arm-l": return CGPoint(x: 66.5, y: 153.5)
            case "arm-r": return CGPoint(x: 192.6, y: 154.5)
            case "body": return CGPoint(x: 128.4, y: 192.6)
            case "ear-l": return CGPoint(x: 68.3, y: 82.1)
            case "ear-r": return CGPoint(x: 199.8, y: 89.0)
            case "feet": return CGPoint(x: 127.7, y: 207.6)
            case "fx": return CGPoint(x: 187.7, y: 67.6)
            case "head": return CGPoint(x: 129.4, y: 173.8)
            case "paper": return CGPoint(x: 34.8, y: 111.5)
            case "pupils": return CGPoint(x: 132.7, y: 111.8)
            default: return CGPoint(x: 120, y: 120)
            }
        case .fuchs:
            switch part {
            case "arm-l": return CGPoint(x: 53.7, y: 156.5)
            case "arm-r": return CGPoint(x: 179.3, y: 148.0)
            case "body": return CGPoint(x: 119.6, y: 192.6)
            case "ear-l": return CGPoint(x: 66.8, y: 84.2)
            case "ear-r": return CGPoint(x: 160.7, y: 79.3)
            case "feet": return CGPoint(x: 120.3, y: 207.6)
            case "fx": return CGPoint(x: 165.4, y: 62.1)
            case "head": return CGPoint(x: 118.6, y: 173.8)
            case "pupils": return CGPoint(x: 115.1, y: 108.1)
            case "tail": return CGPoint(x: 147.2, y: 181.7)
            default: return CGPoint(x: 120, y: 120)
            }
        case .nuss:
            switch part {
            case "arm-l": return CGPoint(x: 59.6, y: 148.7)
            case "arm-r": return CGPoint(x: 185.4, y: 155.6)
            case "body": return CGPoint(x: 120.6, y: 192.6)
            case "ear-l": return CGPoint(x: 81.4, y: 78.6)
            case "ear-r": return CGPoint(x: 175.2, y: 85.2)
            case "feet": return CGPoint(x: 119.5, y: 207.6)
            case "fx": return CGPoint(x: 182.0, y: 68.7)
            case "head": return CGPoint(x: 121.9, y: 173.8)
            case "prop": return CGPoint(x: 27.5, y: 104.6)
            case "pupils": return CGPoint(x: 126.5, y: 108.2)
            case "tail": return CGPoint(x: 149.4, y: 185.2)
            default: return CGPoint(x: 120, y: 120)
            }
        case .bruno:
            switch part {
            case "arm-l": return CGPoint(x: 53.7, y: 156.5)
            case "arm-r": return CGPoint(x: 179.3, y: 148.0)
            case "body": return CGPoint(x: 119.6, y: 192.6)
            case "ear-l": return CGPoint(x: 50.2, y: 90.8)
            case "ear-r": return CGPoint(x: 177.9, y: 84.1)
            case "feet": return CGPoint(x: 120.3, y: 207.6)
            case "fx": return CGPoint(x: 165.4, y: 62.1)
            case "head": return CGPoint(x: 118.6, y: 173.8)
            case "pupils": return CGPoint(x: 115.3, y: 111.8)
            case "tail": return CGPoint(x: 165.3, y: 167.6)
            default: return CGPoint(x: 120, y: 120)
            }
        case .otti:
            switch part {
            case "arm-l": return CGPoint(x: 59.6, y: 148.7)
            case "arm-r": return CGPoint(x: 185.4, y: 155.6)
            case "body": return CGPoint(x: 120.6, y: 192.6)
            case "ear-l": return CGPoint(x: 55.5, y: 99.4)
            case "ear-r": return CGPoint(x: 198.0, y: 109.4)
            case "feet": return CGPoint(x: 119.5, y: 207.6)
            case "fx": return CGPoint(x: 182.0, y: 68.7)
            case "head": return CGPoint(x: 121.9, y: 173.8)
            case "pupils": return CGPoint(x: 126.6, y: 106.3)
            case "tail": return CGPoint(x: 151.3, y: 185.3)
            default: return CGPoint(x: 120, y: 120)
            }
        case .rocco:
            switch part {
            case "arm-l": return CGPoint(x: 52.9, y: 157.6)
            case "arm-r": return CGPoint(x: 178.4, y: 147.0)
            case "body": return CGPoint(x: 119.4, y: 192.6)
            case "ear-l": return CGPoint(x: 61.2, y: 87.3)
            case "ear-r": return CGPoint(x: 162.4, y: 80.2)
            case "feet": return CGPoint(x: 120.5, y: 207.6)
            case "fx": return CGPoint(x: 163.0, y: 61.4)
            case "head": return CGPoint(x: 118.1, y: 173.8)
            case "pupils": return CGPoint(x: 113.5, y: 108.2)
            case "tail": return CGPoint(x: 146.8, y: 179.3)
            default: return CGPoint(x: 120, y: 120)
            }
        case .tilda:
            switch part {
            case "arm-l": return CGPoint(x: 66.2, y: 150.2)
            case "arm-r": return CGPoint(x: 184.6, y: 154.5)
            case "body": return CGPoint(x: 120.4, y: 192.6)
            case "feet": return CGPoint(x: 119.7, y: 207.6)
            case "fx": return CGPoint(x: 179.7, y: 67.6)
            case "head": return CGPoint(x: 121.4, y: 173.8)
            case "pupils": return CGPoint(x: 124.9, y: 108.1)
            default: return CGPoint(x: 120, y: 120)
            }
        case .hoppel:
            switch part {
            case "arm-l": return CGPoint(x: 59.6, y: 148.7)
            case "arm-r": return CGPoint(x: 185.4, y: 155.6)
            case "body": return CGPoint(x: 120.6, y: 192.6)
            case "ear-l": return CGPoint(x: 100.6, y: 100.7)
            case "ear-r": return CGPoint(x: 153.1, y: 104.4)
            case "feet": return CGPoint(x: 119.5, y: 207.6)
            case "fx": return CGPoint(x: 182.0, y: 68.7)
            case "head": return CGPoint(x: 121.9, y: 173.8)
            case "pupils": return CGPoint(x: 126.1, y: 113.8)
            case "tail": return CGPoint(x: 175.8, y: 185.1)
            default: return CGPoint(x: 120, y: 120)
            }
        }
    }
}
