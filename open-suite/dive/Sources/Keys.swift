import AppKit
import Carbon.HIToolbox

/// Übersetzt Tastennamen wie „cmd+shift+t“ in Tastencodes. Zeichen werden über
/// die eingestellte Tastaturbelegung gesucht, damit cmd+z auch auf einer
/// deutschen Tastatur wirklich Z ist.
struct Chord: Equatable {
    var code: CGKeyCode
    var flags: CGEventFlags
    var media: Int32? = nil
}

enum Keys {
    nonisolated(unsafe) private static var layout: [String: (CGKeyCode, CGEventFlags)] = [:]

    /// Muss im Hauptthread laufen, das verlangt macOS für die Tastaturbelegung.
    @MainActor static func loadLayout() {
        guard let src = TISCopyCurrentKeyboardLayoutInputSource()?.takeRetainedValue(),
              let raw = TISGetInputSourceProperty(src, kTISPropertyUnicodeKeyLayoutData) else { return }
        let data = Unmanaged<CFData>.fromOpaque(raw).takeUnretainedValue() as Data
        var map: [String: (CGKeyCode, CGEventFlags)] = [:]
        data.withUnsafeBytes { buf in
            guard let table = buf.bindMemory(to: UCKeyboardLayout.self).baseAddress else { return }
            let layers: [(UInt32, CGEventFlags)] = [(0, []), (2, .maskShift), (8, .maskAlternate), (10, [.maskShift, .maskAlternate])]
            for (state, flags) in layers {
                for code in 0..<UInt16(51) where ![36, 48, 49].contains(code) {
                    var dead: UInt32 = 0, len = 0
                    var chars = [UniChar](repeating: 0, count: 4)
                    let ok = UCKeyTranslate(table, code, UInt16(kUCKeyActionDown), state, UInt32(LMGetKbdType()),
                                            OptionBits(kUCKeyTranslateNoDeadKeysMask), &dead, 4, &len, &chars)
                    guard ok == noErr, len > 0 else { continue }
                    let s = String(utf16CodeUnits: chars, count: len)
                    if map[s] == nil { map[s] = (CGKeyCode(code), flags) }
                }
            }
        }
        layout = map
    }

    private static let named: [String: Int] = [
        "return": 36, "enter": 36, "kp_enter": 76, "tab": 48, "space": 49, "escape": 53, "esc": 53,
        "backspace": 51, "delete": 117, "del": 117, "forward_delete": 117,
        "left": 123, "right": 124, "down": 125, "up": 126,
        "arrowleft": 123, "arrowright": 124, "arrowdown": 125, "arrowup": 126,
        "home": 115, "end": 119, "page_up": 116, "pageup": 116, "prior": 116,
        "page_down": 121, "pagedown": 121, "next": 121, "caps_lock": 57,
        "f1": 122, "f2": 120, "f3": 99, "f4": 118, "f5": 96, "f6": 97, "f7": 98, "f8": 100,
        "f9": 101, "f10": 109, "f11": 103, "f12": 111, "f13": 105, "f14": 107, "f15": 113,
    ]
    private static let spelled: [String: String] = [
        "plus": "+", "minus": "-", "equal": "=", "comma": ",", "period": ".", "slash": "/",
        "backslash": "\\", "semicolon": ";", "apostrophe": "'", "grave": "`", "underscore": "_",
        "question": "?", "colon": ":", "less": "<", "greater": ">", "bracketleft": "[", "bracketright": "]",
        "numbersign": "#", "at": "@", "asterisk": "*",
    ]
    private static let mods: [String: CGEventFlags] = [
        "cmd": .maskCommand, "command": .maskCommand, "super": .maskCommand, "meta": .maskCommand, "win": .maskCommand,
        "super_l": .maskCommand, "ctrl": .maskControl, "control": .maskControl, "alt": .maskAlternate,
        "option": .maskAlternate, "opt": .maskAlternate, "shift": .maskShift, "fn": .maskSecondaryFn,
    ]
    private static let media: [String: Int32] = [
        "volume_up": 0, "xf86audioraisevolume": 0, "volume_down": 1, "xf86audiolowervolume": 1,
        "brightness_up": 2, "xf86monbrightnessup": 2, "brightness_down": 3, "xf86monbrightnessdown": 3,
        "mute": 7, "xf86audiomute": 7, "play_pause": 16, "xf86audioplay": 16,
        "next_track": 17, "xf86audionext": 17, "previous_track": 18, "xf86audioprev": 18,
    ]

    static func flags(_ text: String) throws -> CGEventFlags {
        var out: CGEventFlags = []
        for part in text.lowercased().split(separator: "+") {
            guard let f = mods[String(part)] else { throw HandError.failed("Unbekannte Zusatztaste: \(part)") }
            out.insert(f)
        }
        return out
    }

    static func parse(_ text: String) throws -> Chord {
        let trimmed = text.trimmingCharacters(in: .whitespaces)
        var parts = trimmed.split(separator: "+", omittingEmptySubsequences: true).map(String.init)
        if trimmed == "+" || trimmed.hasSuffix("++") { parts.append("plus") }
        guard let last = parts.last else { throw HandError.failed("Keine Taste angegeben") }
        var flags = try Self.flags(parts.dropLast().joined(separator: "+"))
        let key = last.lowercased()
        if let m = media[key] { return Chord(code: 0, flags: flags, media: m) }
        // „cmd+delete“ meint auf dem Mac die Rücktaste.
        if key == "delete", flags.contains(.maskCommand) { return Chord(code: 51, flags: flags) }
        if let code = named[key] {
            if (123...126).contains(code) { flags.insert([.maskSecondaryFn, .maskNumericPad]) }
            return Chord(code: CGKeyCode(code), flags: flags)
        }
        if parts.count == 1, let f = mods[key] {
            let codes: [String: CGKeyCode] = ["shift": 56, "ctrl": 59, "control": 59, "alt": 58, "option": 58, "opt": 58, "fn": 63]
            return Chord(code: codes[key] ?? 55, flags: f)
        }
        let char = spelled[key] ?? (last.count == 1 ? (flags.isEmpty ? last : key) : key)
        guard let (code, extra) = layout[char] ?? layout[char.lowercased()] else {
            throw HandError.failed("Unbekannte Taste: \(last)")
        }
        flags.insert(extra)
        if char != char.lowercased() { flags.insert(.maskShift) }
        return Chord(code: code, flags: flags)
    }
}
