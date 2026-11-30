import CoreGraphics

// ============================================================================
// Drehpunkte der Figuren-Teile (viewBox 240×240). ERZEUGT von tools/art/chars_v8.py (Vorlagen Nils) + integrate_chars_v6.py + make_rig_swift.py, nicht von Hand ändern.
// ============================================================================

enum MascotRig {
    static func pivot(_ kind: CharacterKind, _ part: String) -> CGPoint {
        switch kind {
        case .piks:
            switch part {
            case "body": return CGPoint(x: 120, y: 264.2)
            case "feet": return CGPoint(x: 120, y: 197.6)
            case "head": return CGPoint(x: 191.4, y: 210.4)
            case "pupils": return CGPoint(x: 193.2, y: 130.2)
            default: return CGPoint(x: 120, y: 120)
            }
        case .flitz:
            switch part {
            case "body": return CGPoint(x: 120, y: 243.6)
            case "crest": return CGPoint(x: 120.0, y: 50.3)
            case "feet": return CGPoint(x: 120, y: 199.4)
            case "head": return CGPoint(x: 120.0, y: 147.2)
            case "pupils": return CGPoint(x: 120.0, y: 109.7)
            case "tail": return CGPoint(x: 112.8, y: 203.5)
            case "wing-l": return CGPoint(x: 66.3, y: 134.2)
            case "wing-r": return CGPoint(x: 173.7, y: 134.2)
            default: return CGPoint(x: 120, y: 120)
            }
        case .baer:
            switch part {
            case "arm-l": return CGPoint(x: 75.8, y: 149.3)
            case "arm-r": return CGPoint(x: 165.3, y: 147.8)
            case "body": return CGPoint(x: 120, y: 202.8)
            case "ear-l": return CGPoint(x: 66.0, y: 78.8)
            case "ear-r": return CGPoint(x: 174.0, y: 78.8)
            case "feet": return CGPoint(x: 120, y: 208.4)
            case "head": return CGPoint(x: 120.0, y: 136.8)
            case "pupils": return CGPoint(x: 120.0, y: 90.0)
            default: return CGPoint(x: 120, y: 120)
            }
        case .fuchs:
            switch part {
            case "arm-l": return CGPoint(x: 76.7, y: 145.2)
            case "arm-r": return CGPoint(x: 163.5, y: 144.6)
            case "body": return CGPoint(x: 120, y: 201.6)
            case "ear-l": return CGPoint(x: 76.6, y: 77.4)
            case "ear-r": return CGPoint(x: 163.4, y: 77.4)
            case "feet": return CGPoint(x: 120, y: 208.4)
            case "head": return CGPoint(x: 120.0, y: 132.0)
            case "pupils": return CGPoint(x: 120.0, y: 85.2)
            case "tail": return CGPoint(x: 164.4, y: 195.2)
            default: return CGPoint(x: 120, y: 120)
            }
        case .nuss:
            switch part {
            case "body": return CGPoint(x: 120, y: 205.2)
            case "ear-l": return CGPoint(x: 73.7, y: 78.5)
            case "ear-r": return CGPoint(x: 166.3, y: 78.5)
            case "feet": return CGPoint(x: 120, y: 208.4)
            case "head": return CGPoint(x: 120.0, y: 157.2)
            case "pupils": return CGPoint(x: 120.0, y: 114.0)
            case "tail": return CGPoint(x: 153.4, y: 199.8)
            default: return CGPoint(x: 120, y: 120)
            }
        case .bruno:
            switch part {
            case "arm-l": return CGPoint(x: 77.6, y: 148.5)
            case "arm-r": return CGPoint(x: 176.3, y: 158.8)
            case "body": return CGPoint(x: 120, y: 202.8)
            case "ear-l": return CGPoint(x: 64.8, y: 86.0)
            case "ear-r": return CGPoint(x: 175.2, y: 86.0)
            case "feet": return CGPoint(x: 120, y: 208.4)
            case "head": return CGPoint(x: 120.0, y: 138.0)
            case "pupils": return CGPoint(x: 120.0, y: 90.0)
            case "tail": return CGPoint(x: 137.8, y: 207.0)
            default: return CGPoint(x: 120, y: 120)
            }
        case .otti:
            switch part {
            case "arm-l": return CGPoint(x: 77.6, y: 148.5)
            case "arm-r": return CGPoint(x: 162.4, y: 148.5)
            case "body": return CGPoint(x: 120, y: 200.4)
            case "ear-l": return CGPoint(x: 73.2, y: 66.8)
            case "ear-r": return CGPoint(x: 166.8, y: 66.8)
            case "feet": return CGPoint(x: 120, y: 208.4)
            case "head": return CGPoint(x: 120.0, y: 135.6)
            case "pupils": return CGPoint(x: 120.0, y: 86.4)
            case "tail": return CGPoint(x: 151.6, y: 200.2)
            default: return CGPoint(x: 120, y: 120)
            }
        case .rocco:
            switch part {
            case "arm-l": return CGPoint(x: 77.8, y: 147.4)
            case "arm-r": return CGPoint(x: 162.2, y: 147.4)
            case "body": return CGPoint(x: 120, y: 201.6)
            case "ear-l": return CGPoint(x: 75.8, y: 67.0)
            case "ear-r": return CGPoint(x: 164.2, y: 67.0)
            case "feet": return CGPoint(x: 120, y: 208.4)
            case "head": return CGPoint(x: 120.0, y: 136.8)
            case "pupils": return CGPoint(x: 120.0, y: 94.8)
            case "tail": return CGPoint(x: 164.5, y: 197.6)
            default: return CGPoint(x: 120, y: 120)
            }
        case .tilda:
            switch part {
            case "arm-l": return CGPoint(x: 53.7, y: 141.2)
            case "arm-r": return CGPoint(x: 186.3, y: 141.2)
            case "body": return CGPoint(x: 120, y: 199.2)
            case "feet": return CGPoint(x: 120, y: 208.4)
            case "head": return CGPoint(x: 120.0, y: 151.2)
            case "pupils": return CGPoint(x: 120.0, y: 126.0)
            case "shell": return CGPoint(x: 120, y: 190)
            default: return CGPoint(x: 120, y: 120)
            }
        case .hoppel:
            switch part {
            case "arm-l": return CGPoint(x: 43.7, y: 134.2)
            case "arm-r": return CGPoint(x: 196.3, y: 134.2)
            case "body": return CGPoint(x: 120, y: 204.0)
            case "ear-l": return CGPoint(x: 89.4, y: 90.4)
            case "ear-r": return CGPoint(x: 151.8, y: 98.3)
            case "feet": return CGPoint(x: 120, y: 208.4)
            case "head": return CGPoint(x: 120.0, y: 152.4)
            case "pupils": return CGPoint(x: 120.0, y: 112.8)
            default: return CGPoint(x: 120, y: 120)
            }
        }
    }
}
