import CoreGraphics

// ============================================================================
// Drehpunkte der Figuren-Teile (viewBox 240×240). ERZEUGT von tools/art/chars_v9.py (3D-Modelle, puppet3d.py) + integrate_chars_v9.py + make_rig_swift.py, nicht von Hand ändern.
// ============================================================================

enum MascotRig {
    static func pivot(_ kind: CharacterKind, _ part: String) -> CGPoint {
        switch kind {
        case .piks:
            switch part {
            case "arm-l": return CGPoint(x: 70.8, y: 162.4)
            case "arm-r": return CGPoint(x: 169.2, y: 162.4)
            case "body": return CGPoint(x: 120.0, y: 226.0)
            case "ear-l": return CGPoint(x: 72.0, y: 74.8)
            case "ear-r": return CGPoint(x: 168.0, y: 74.8)
            case "feet": return CGPoint(x: 120.0, y: 226.0)
            case "head": return CGPoint(x: 120.0, y: 158.8)
            case "spikes": return CGPoint(x: 120.0, y: 132.4)
            default: return CGPoint(x: 120, y: 120)
            }
        case .flitz:
            switch part {
            case "body": return CGPoint(x: 120.0, y: 226.0)
            case "crest": return CGPoint(x: 120.0, y: 48.8)
            case "feet": return CGPoint(x: 120.0, y: 226.0)
            case "head": return CGPoint(x: 120.0, y: 154.2)
            case "spikes": return CGPoint(x: 120.0, y: 132.6)
            case "tail": return CGPoint(x: 120.0, y: 202.1)
            case "wing-l": return CGPoint(x: 67.3, y: 154.2)
            case "wing-r": return CGPoint(x: 172.7, y: 154.2)
            default: return CGPoint(x: 120, y: 120)
            }
        case .baer:
            switch part {
            case "arm-l": return CGPoint(x: 70.8, y: 157.6)
            case "arm-r": return CGPoint(x: 169.2, y: 157.6)
            case "body": return CGPoint(x: 120.0, y: 226.0)
            case "ear-l": return CGPoint(x: 73.2, y: 58.0)
            case "ear-r": return CGPoint(x: 166.8, y: 58.0)
            case "feet": return CGPoint(x: 120.0, y: 226.0)
            case "head": return CGPoint(x: 120.0, y: 154.0)
            case "spikes": return CGPoint(x: 120.0, y: 132.4)
            default: return CGPoint(x: 120, y: 120)
            }
        case .fuchs:
            switch part {
            case "arm-l": return CGPoint(x: 59.5, y: 163.1)
            case "arm-r": return CGPoint(x: 153.3, y: 163.1)
            case "body": return CGPoint(x: 106.4, y: 226.0)
            case "ear-l": return CGPoint(x: 65.3, y: 70.6)
            case "ear-r": return CGPoint(x: 147.5, y: 70.6)
            case "feet": return CGPoint(x: 106.4, y: 226.0)
            case "head": return CGPoint(x: 106.4, y: 159.7)
            case "spikes": return CGPoint(x: 106.4, y: 136.8)
            case "tail": return CGPoint(x: 131.5, y: 207.7)
            default: return CGPoint(x: 120, y: 120)
            }
        case .nuss:
            switch part {
            case "arm-l": return CGPoint(x: 63.0, y: 164.3)
            case "arm-r": return CGPoint(x: 158.4, y: 164.3)
            case "body": return CGPoint(x: 110.7, y: 226.0)
            case "ear-l": return CGPoint(x: 70.0, y: 67.7)
            case "ear-r": return CGPoint(x: 151.4, y: 67.7)
            case "feet": return CGPoint(x: 110.7, y: 226.0)
            case "head": return CGPoint(x: 110.7, y: 160.8)
            case "spikes": return CGPoint(x: 110.7, y: 135.2)
            case "tail": return CGPoint(x: 134.0, y: 214.4)
            default: return CGPoint(x: 120, y: 120)
            }
        case .bruno:
            switch part {
            case "arm-l": return CGPoint(x: 70.8, y: 160.0)
            case "arm-r": return CGPoint(x: 169.2, y: 160.0)
            case "body": return CGPoint(x: 120.0, y: 226.0)
            case "ear-l": return CGPoint(x: 69.6, y: 65.2)
            case "ear-r": return CGPoint(x: 170.4, y: 65.2)
            case "feet": return CGPoint(x: 120.0, y: 226.0)
            case "head": return CGPoint(x: 120.0, y: 156.4)
            case "spikes": return CGPoint(x: 120.0, y: 132.4)
            case "tail": return CGPoint(x: 136.8, y: 215.2)
            default: return CGPoint(x: 120, y: 120)
            }
        case .otti:
            switch part {
            case "arm-l": return CGPoint(x: 60.9, y: 157.6)
            case "arm-r": return CGPoint(x: 159.3, y: 157.6)
            case "body": return CGPoint(x: 110.1, y: 226.0)
            case "ear-l": return CGPoint(x: 57.3, y: 67.6)
            case "ear-r": return CGPoint(x: 162.9, y: 67.6)
            case "feet": return CGPoint(x: 110.1, y: 226.0)
            case "head": return CGPoint(x: 110.1, y: 154.0)
            case "spikes": return CGPoint(x: 110.1, y: 132.4)
            case "tail": return CGPoint(x: 129.3, y: 211.6)
            default: return CGPoint(x: 120, y: 120)
            }
        case .rocco:
            switch part {
            case "arm-l": return CGPoint(x: 54.3, y: 165.3)
            case "arm-r": return CGPoint(x: 144.9, y: 165.3)
            case "body": return CGPoint(x: 99.6, y: 226.0)
            case "ear-l": return CGPoint(x: 55.4, y: 78.1)
            case "ear-r": return CGPoint(x: 143.8, y: 78.1)
            case "feet": return CGPoint(x: 99.6, y: 226.0)
            case "head": return CGPoint(x: 99.6, y: 162.0)
            case "spikes": return CGPoint(x: 99.6, y: 139.9)
            case "tail": return CGPoint(x: 126.1, y: 210.5)
            default: return CGPoint(x: 120, y: 120)
            }
        case .tilda:
            switch part {
            case "arm-l": return CGPoint(x: 70.8, y: 162.4)
            case "arm-r": return CGPoint(x: 169.2, y: 162.4)
            case "body": return CGPoint(x: 120.0, y: 226.0)
            case "feet": return CGPoint(x: 120.0, y: 226.0)
            case "head": return CGPoint(x: 120.0, y: 156.4)
            case "spikes": return CGPoint(x: 120.0, y: 132.4)
            default: return CGPoint(x: 120, y: 120)
            }
        case .hoppel:
            switch part {
            case "arm-l": return CGPoint(x: 79.2, y: 173.3)
            case "arm-r": return CGPoint(x: 160.8, y: 173.3)
            case "body": return CGPoint(x: 120.0, y: 226.0)
            case "ear-l": return CGPoint(x: 96.1, y: 86.7)
            case "ear-r": return CGPoint(x: 143.9, y: 86.7)
            case "feet": return CGPoint(x: 120.0, y: 226.0)
            case "head": return CGPoint(x: 120.0, y: 170.3)
            case "spikes": return CGPoint(x: 120.0, y: 148.4)
            case "tail": return CGPoint(x: 120.0, y: 206.1)
            default: return CGPoint(x: 120, y: 120)
            }
        }
    }
}
