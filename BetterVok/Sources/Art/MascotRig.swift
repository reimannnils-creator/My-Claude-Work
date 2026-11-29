import CoreGraphics

// ============================================================================
// Drehpunkte der Figuren-Teile (viewBox 240×240). ERZEUGT von tools/art/characters_v5.py + make_rig_swift.py, nicht von Hand ändern.
// ============================================================================

enum MascotRig {
    static func pivot(_ kind: CharacterKind, _ part: String) -> CGPoint {
        switch kind {
        case .piks:
            switch part {
            case "arm-l": return CGPoint(x: 154, y: 176)
            case "arm-r": return CGPoint(x: 174, y: 188)
            case "body": return CGPoint(x: 128, y: 216)
            case "ear": return CGPoint(x: 152, y: 110)
            case "feet": return CGPoint(x: 132, y: 216)
            case "head": return CGPoint(x: 160, y: 176)
            case "pupils": return CGPoint(x: 178, y: 123)
            case "spikes": return CGPoint(x: 118, y: 196)
            default: return CGPoint(x: 120, y: 120)
            }
        case .flitz:
            switch part {
            case "body": return CGPoint(x: 120, y: 214)
            case "crest": return CGPoint(x: 120, y: 60)
            case "head": return CGPoint(x: 120, y: 150)
            case "pupils": return CGPoint(x: 120, y: 106)
            case "tail": return CGPoint(x: 148, y: 200)
            case "wing-l": return CGPoint(x: 66, y: 128)
            case "wing-r": return CGPoint(x: 174, y: 128)
            default: return CGPoint(x: 120, y: 120)
            }
        case .baer:
            switch part {
            case "arm-l": return CGPoint(x: 76, y: 148)
            case "arm-r": return CGPoint(x: 164, y: 148)
            case "body": return CGPoint(x: 120, y: 214)
            case "ear-l": return CGPoint(x: 90, y: 59)
            case "ear-r": return CGPoint(x: 150, y: 59)
            case "head": return CGPoint(x: 120, y: 144.0)
            case "paper": return CGPoint(x: 120, y: 190)
            case "pupils": return CGPoint(x: 120, y: 92)
            default: return CGPoint(x: 120, y: 120)
            }
        case .fuchs:
            switch part {
            case "arm-l": return CGPoint(x: 81, y: 148)
            case "arm-r": return CGPoint(x: 159, y: 148)
            case "body": return CGPoint(x: 120, y: 214)
            case "ear-l": return CGPoint(x: 91, y: 57)
            case "ear-r": return CGPoint(x: 149, y: 57)
            case "glasses": return CGPoint(x: 120, y: 96)
            case "head": return CGPoint(x: 120, y: 144.2)
            case "pupils": return CGPoint(x: 120, y: 96)
            case "tail": return CGPoint(x: 152, y: 204)
            default: return CGPoint(x: 120, y: 120)
            }
        case .nuss:
            switch part {
            case "arm-l": return CGPoint(x: 84, y: 148)
            case "arm-r": return CGPoint(x: 156, y: 148)
            case "body": return CGPoint(x: 120, y: 214)
            case "ear-l": return CGPoint(x: 96, y: 58)
            case "ear-r": return CGPoint(x: 144, y: 58)
            case "head": return CGPoint(x: 120, y: 144.4)
            case "prop": return CGPoint(x: 120, y: 168)
            case "pupils": return CGPoint(x: 120, y: 96)
            case "tail": return CGPoint(x: 150, y: 206)
            default: return CGPoint(x: 120, y: 120)
            }
        case .bruno:
            switch part {
            case "arm-l": return CGPoint(x: 78, y: 148)
            case "arm-r": return CGPoint(x: 162, y: 148)
            case "body": return CGPoint(x: 120, y: 214)
            case "ear-l": return CGPoint(x: 85, y: 70)
            case "ear-r": return CGPoint(x: 155, y: 70)
            case "head": return CGPoint(x: 120, y: 144.2)
            case "pupils": return CGPoint(x: 120, y: 94)
            case "tail": return CGPoint(x: 146, y: 200)
            default: return CGPoint(x: 120, y: 120)
            }
        case .otti:
            switch part {
            case "arm-l": return CGPoint(x: 83, y: 146)
            case "arm-r": return CGPoint(x: 157, y: 146)
            case "body": return CGPoint(x: 120, y: 214)
            case "ear-l": return CGPoint(x: 83, y: 78)
            case "ear-r": return CGPoint(x: 157, y: 78)
            case "head": return CGPoint(x: 120, y: 144.4)
            case "prop": return CGPoint(x: 120, y: 170)
            case "pupils": return CGPoint(x: 120, y: 98)
            case "tail": return CGPoint(x: 146, y: 210)
            default: return CGPoint(x: 120, y: 120)
            }
        case .rocco:
            switch part {
            case "arm-l": return CGPoint(x: 81, y: 148)
            case "arm-r": return CGPoint(x: 159, y: 148)
            case "body": return CGPoint(x: 120, y: 214)
            case "ear-l": return CGPoint(x: 89, y: 59)
            case "ear-r": return CGPoint(x: 151, y: 59)
            case "head": return CGPoint(x: 120, y: 144.2)
            case "pupils": return CGPoint(x: 120, y: 98)
            case "tail": return CGPoint(x: 148, y: 210)
            default: return CGPoint(x: 120, y: 120)
            }
        case .tilda:
            switch part {
            case "arm-l": return CGPoint(x: 84, y: 150)
            case "arm-r": return CGPoint(x: 156, y: 150)
            case "body": return CGPoint(x: 120, y: 214)
            case "head": return CGPoint(x: 120, y: 136.6)
            case "pupils": return CGPoint(x: 120, y: 90)
            case "tail": return CGPoint(x: 120, y: 210)
            default: return CGPoint(x: 120, y: 120)
            }
        case .hoppel:
            switch part {
            case "arm-l": return CGPoint(x: 86, y: 162)
            case "arm-r": return CGPoint(x: 154, y: 162)
            case "body": return CGPoint(x: 120, y: 214)
            case "ear-l": return CGPoint(x: 98, y: 66)
            case "ear-r": return CGPoint(x: 142, y: 66)
            case "head": return CGPoint(x: 120, y: 156.8)
            case "pupils": return CGPoint(x: 120, y: 112)
            default: return CGPoint(x: 120, y: 120)
            }
        }
    }
}
