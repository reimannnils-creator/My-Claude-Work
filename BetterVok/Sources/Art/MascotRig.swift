import CoreGraphics

// ============================================================================
// Drehpunkte der Figuren-Teile (viewBox 240×240). ERZEUGT von tools/art/chars_v7.py + integrate_chars_v6.py + make_rig_swift.py, nicht von Hand ändern.
// ============================================================================

enum MascotRig {
    static func pivot(_ kind: CharacterKind, _ part: String) -> CGPoint {
        switch kind {
        case .piks:
            switch part {
            case "arm-l": return CGPoint(x: 140, y: 168)
            case "arm-r": return CGPoint(x: 150, y: 160)
            case "body": return CGPoint(x: 130, y: 206)
            case "ear": return CGPoint(x: 150, y: 106)
            case "feet": return CGPoint(x: 120, y: 208)
            case "fx": return CGPoint(x: 200, y: 70)
            case "head": return CGPoint(x: 150, y: 168)
            case "pupils": return CGPoint(x: 178, y: 118)
            case "spikes": return CGPoint(x: 116, y: 140)
            default: return CGPoint(x: 120, y: 120)
            }
        case .flitz:
            switch part {
            case "body": return CGPoint(x: 120, y: 204)
            case "crest": return CGPoint(x: 120, y: 50)
            case "feet": return CGPoint(x: 120, y: 208)
            case "fx": return CGPoint(x: 190, y: 60)
            case "head": return CGPoint(x: 120, y: 150)
            case "pupils": return CGPoint(x: 120, y: 96)
            case "tail": return CGPoint(x: 166, y: 188)
            case "wing-l": return CGPoint(x: 74, y: 132)
            case "wing-r": return CGPoint(x: 166, y: 132)
            default: return CGPoint(x: 120, y: 120)
            }
        case .baer:
            switch part {
            case "arm-l": return CGPoint(x: 70.0, y: 142)
            case "arm-r": return CGPoint(x: 170.0, y: 142)
            case "body": return CGPoint(x: 120, y: 204)
            case "ear-l": return CGPoint(x: 74, y: 52)
            case "ear-r": return CGPoint(x: 166, y: 52)
            case "feet": return CGPoint(x: 120, y: 208)
            case "fx": return CGPoint(x: 190, y: 60)
            case "head": return CGPoint(x: 120, y: 150)
            case "pupils": return CGPoint(x: 120, y: 94)
            default: return CGPoint(x: 120, y: 120)
            }
        case .fuchs:
            switch part {
            case "arm-l": return CGPoint(x: 70.0, y: 142)
            case "arm-r": return CGPoint(x: 170.0, y: 142)
            case "body": return CGPoint(x: 120, y: 204)
            case "ear-l": return CGPoint(x: 74, y: 52)
            case "ear-r": return CGPoint(x: 166, y: 52)
            case "feet": return CGPoint(x: 120, y: 208)
            case "fx": return CGPoint(x: 190, y: 60)
            case "head": return CGPoint(x: 120, y: 150)
            case "pupils": return CGPoint(x: 120, y: 94)
            case "tail": return CGPoint(x: 182, y: 186)
            default: return CGPoint(x: 120, y: 120)
            }
        case .nuss:
            switch part {
            case "arm-l": return CGPoint(x: 70.0, y: 142)
            case "arm-r": return CGPoint(x: 170.0, y: 142)
            case "body": return CGPoint(x: 120, y: 204)
            case "ear-l": return CGPoint(x: 74, y: 52)
            case "ear-r": return CGPoint(x: 166, y: 52)
            case "feet": return CGPoint(x: 120, y: 208)
            case "fx": return CGPoint(x: 190, y: 60)
            case "head": return CGPoint(x: 120, y: 150)
            case "pupils": return CGPoint(x: 120, y: 94)
            case "tail": return CGPoint(x: 176, y: 180)
            default: return CGPoint(x: 120, y: 120)
            }
        case .bruno:
            switch part {
            case "arm-l": return CGPoint(x: 70.0, y: 142)
            case "arm-r": return CGPoint(x: 170.0, y: 142)
            case "body": return CGPoint(x: 120, y: 204)
            case "ear-l": return CGPoint(x: 74, y: 52)
            case "ear-r": return CGPoint(x: 166, y: 52)
            case "feet": return CGPoint(x: 120, y: 208)
            case "fx": return CGPoint(x: 190, y: 60)
            case "head": return CGPoint(x: 120, y: 150)
            case "pupils": return CGPoint(x: 120, y: 94)
            case "tail": return CGPoint(x: 178, y: 176)
            default: return CGPoint(x: 120, y: 120)
            }
        case .otti:
            switch part {
            case "arm-l": return CGPoint(x: 70.0, y: 142)
            case "arm-r": return CGPoint(x: 170.0, y: 142)
            case "body": return CGPoint(x: 120, y: 204)
            case "ear-l": return CGPoint(x: 74, y: 52)
            case "ear-r": return CGPoint(x: 166, y: 52)
            case "feet": return CGPoint(x: 120, y: 208)
            case "fx": return CGPoint(x: 190, y: 60)
            case "head": return CGPoint(x: 120, y: 150)
            case "pupils": return CGPoint(x: 120, y: 94)
            case "tail": return CGPoint(x: 170, y: 192)
            default: return CGPoint(x: 120, y: 120)
            }
        case .rocco:
            switch part {
            case "arm-l": return CGPoint(x: 70.0, y: 142)
            case "arm-r": return CGPoint(x: 170.0, y: 142)
            case "body": return CGPoint(x: 120, y: 204)
            case "ear-l": return CGPoint(x: 74, y: 52)
            case "ear-r": return CGPoint(x: 166, y: 52)
            case "feet": return CGPoint(x: 120, y: 208)
            case "fx": return CGPoint(x: 190, y: 60)
            case "head": return CGPoint(x: 120, y: 150)
            case "pupils": return CGPoint(x: 120, y: 94)
            case "tail": return CGPoint(x: 172, y: 186)
            default: return CGPoint(x: 120, y: 120)
            }
        case .tilda:
            switch part {
            case "arm-l": return CGPoint(x: 78.0, y: 142)
            case "arm-r": return CGPoint(x: 162.0, y: 142)
            case "body": return CGPoint(x: 120, y: 204)
            case "feet": return CGPoint(x: 120, y: 208)
            case "fx": return CGPoint(x: 190, y: 60)
            case "head": return CGPoint(x: 120, y: 150)
            case "pupils": return CGPoint(x: 120, y: 94)
            case "shell": return CGPoint(x: 120, y: 196)
            default: return CGPoint(x: 120, y: 120)
            }
        case .hoppel:
            switch part {
            case "arm-l": return CGPoint(x: 70.0, y: 142)
            case "arm-r": return CGPoint(x: 170.0, y: 142)
            case "body": return CGPoint(x: 120, y: 204)
            case "ear-l": return CGPoint(x: 90, y: 56)
            case "ear-r": return CGPoint(x: 150, y: 56)
            case "feet": return CGPoint(x: 120, y: 208)
            case "fx": return CGPoint(x: 190, y: 60)
            case "head": return CGPoint(x: 120, y: 150)
            case "pupils": return CGPoint(x: 120, y: 94)
            default: return CGPoint(x: 120, y: 120)
            }
        }
    }
}
