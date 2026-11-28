import CoreGraphics

// ============================================================================
// Drehpunkte der Figuren-Teile (viewBox 240×240). ERZEUGT von tools/art/characters_v3.py (rig.json), nicht von Hand ändern.
// ============================================================================

enum MascotRig {
    static func pivot(_ kind: CharacterKind, _ part: String) -> CGPoint {
        switch kind {
        case .piks:
            switch part {
            case "arm-l": return CGPoint(x: 96, y: 172)
            case "arm-r": return CGPoint(x: 178, y: 168)
            case "head": return CGPoint(x: 160, y: 172)
            case "ear": return CGPoint(x: 148, y: 92)
            case "spikes": return CGPoint(x: 112, y: 190)
            case "body": return CGPoint(x: 120, y: 220)
            case "pupils": return CGPoint(x: 167, y: 119)
            case "tail": return CGPoint(x: 0, y: 0)
            case "feet": return CGPoint(x: 124, y: 214)
            default: return CGPoint(x: 120, y: 120)
            }
        case .flitz:
            switch part {
            case "wing-l": return CGPoint(x: 50, y: 138)
            case "wing-r": return CGPoint(x: 190, y: 138)
            case "crest": return CGPoint(x: 120, y: 74)
            case "tail": return CGPoint(x: 150, y: 196)
            case "head": return CGPoint(x: 120, y: 150)
            case "body": return CGPoint(x: 120, y: 218)
            case "pupils": return CGPoint(x: 120, y: 110)
            case "arm-l": return CGPoint(x: 50, y: 138)
            case "arm-r": return CGPoint(x: 190, y: 138)
            case "feet": return CGPoint(x: 120, y: 214)
            case "ear": return CGPoint(x: 120, y: 74)
            default: return CGPoint(x: 120, y: 120)
            }
        case .baer:
            switch part {
            case "head": return CGPoint(x: 120, y: 140)
            case "ear-l": return CGPoint(x: 78, y: 60)
            case "ear-r": return CGPoint(x: 162, y: 60)
            case "paper": return CGPoint(x: 120, y: 206)
            case "arm-l": return CGPoint(x: 64, y: 176)
            case "arm-r": return CGPoint(x: 176, y: 176)
            case "body": return CGPoint(x: 120, y: 222)
            case "pupils": return CGPoint(x: 120, y: 86)
            case "feet": return CGPoint(x: 120, y: 214)
            case "tail": return CGPoint(x: 0, y: 0)
            case "ear": return CGPoint(x: 78, y: 60)
            default: return CGPoint(x: 120, y: 120)
            }
        case .fuchs:
            switch part {
            case "head": return CGPoint(x: 120, y: 140)
            case "ear-l": return CGPoint(x: 90, y: 64)
            case "ear-r": return CGPoint(x: 150, y: 64)
            case "tail": return CGPoint(x: 150, y: 200)
            case "arm-l": return CGPoint(x: 92, y: 156)
            case "arm-r": return CGPoint(x: 148, y: 156)
            case "body": return CGPoint(x: 120, y: 222)
            case "pupils": return CGPoint(x: 120, y: 94)
            case "feet": return CGPoint(x: 118, y: 216)
            case "glasses": return CGPoint(x: 120, y: 94)
            case "ear": return CGPoint(x: 90, y: 64)
            default: return CGPoint(x: 120, y: 120)
            }
        }
    }
}
