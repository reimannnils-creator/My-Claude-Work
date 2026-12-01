// Palette.swift – Farbschemata (neu in 1.4): fertige Schemata, eigene Akzentfarbe und Hintergrund-Töne.
// Standard bleibt „Lotse“: Navy #1F3A6B auf Papierweiß. Alle Schemata sind ruhig und entsättigt – keine KI-Optik.

import SwiftUI
import UIKit

/// Gespeicherte Auswahl (in AppSettings).
struct AppearanceSettings: Codable, Equatable, Hashable, Sendable {
    /// ID eines fertigen Schemas oder „custom“
    var scheme = "lotse"
    /// Eigene Akzentfarbe (nur bei „custom“)
    var customAccent: UInt32 = 0x1F3A6B
    /// Hintergrund bei „custom“: paper, white, sand, night
    var background = "paper"
}

/// Hintergrund-Töne: Flächen und Schrift.
struct PaletteBase: Equatable {
    var id: String
    var name: String
    var isDark: Bool
    var canvas: UInt32, grouped: UInt32, surface: UInt32, sunken: UInt32, hairline: UInt32, code: UInt32
    var ink: UInt32, inkSecondary: UInt32, inkTertiary: UInt32, inkQuaternary: UInt32

    static let paper = PaletteBase(id: "paper", name: "Papier", isDark: false,
                                   canvas: 0xFAF9F6, grouped: 0xF3F2EE, surface: 0xFFFFFF, sunken: 0xF0EFEB, hairline: 0xE4E2DD, code: 0xF3F2EE,
                                   ink: 0x15181E, inkSecondary: 0x555B67, inkTertiary: 0x6B7180, inkQuaternary: 0xA3A7AF)
    static let white = PaletteBase(id: "white", name: "Weiß", isDark: false,
                                   canvas: 0xFFFFFF, grouped: 0xF4F5F7, surface: 0xFFFFFF, sunken: 0xF1F2F4, hairline: 0xE3E5E9, code: 0xF4F5F7,
                                   ink: 0x14171C, inkSecondary: 0x535A66, inkTertiary: 0x69707D, inkQuaternary: 0xA2A7B0)
    static let sand = PaletteBase(id: "sand", name: "Sand", isDark: false,
                                  canvas: 0xF6F1E7, grouped: 0xEFE9DC, surface: 0xFFFDF8, sunken: 0xEAE3D4, hairline: 0xDDD4C3, code: 0xEFE9DC,
                                  ink: 0x1D1A15, inkSecondary: 0x5B5447, inkTertiary: 0x70685A, inkQuaternary: 0xA79F90)
    static let night = PaletteBase(id: "night", name: "Nacht", isDark: true,
                                   canvas: 0x121417, grouped: 0x0D0F12, surface: 0x1B1F24, sunken: 0x22272D, hairline: 0x2F353D, code: 0x1F242A,
                                   ink: 0xECEEF2, inkSecondary: 0xB3B9C3, inkTertiary: 0x9198A4, inkQuaternary: 0x5E646E)

    static let all: [PaletteBase] = [.paper, .white, .sand, .night]
    static func find(_ id: String) -> PaletteBase { all.first { $0.id == id } ?? .paper }
}

/// Fertiges Schema: Akzent + Hintergrund.
struct PalettePreset: Identifiable, Equatable {
    var id: String
    var name: String
    var accent: UInt32
    var base: PaletteBase

    static let all: [PalettePreset] = [
        PalettePreset(id: "lotse", name: "Lotse (klassisch)", accent: 0x1F3A6B, base: .paper),
        PalettePreset(id: "nordsee", name: "Nordsee", accent: 0x1D5A63, base: .paper),
        PalettePreset(id: "wald", name: "Wald", accent: 0x2E5A3C, base: .paper),
        PalettePreset(id: "terrakotta", name: "Terrakotta", accent: 0x8E3F22, base: .sand),
        PalettePreset(id: "graphit", name: "Graphit", accent: 0x2F3640, base: .white),
        PalettePreset(id: "nacht", name: "Nacht", accent: 0x6F8FC9, base: .night)
    ]
}

/// Aufgelöste Farben, die Theme liefert.
struct ResolvedPalette: Equatable {
    var isDark: Bool
    var accent: Color, accentPressed: Color, accentMid: Color, accentSoft: Color, accentFaint: Color, accentLine: Color, accentTile: Color
    var ink: Color, inkSecondary: Color, inkTertiary: Color, inkQuaternary: Color
    var canvas: Color, grouped: Color, surface: Color, sunken: Color, hairline: Color, code: Color

    /// Mischt zwei Farben (t = Anteil von b).
    static func mix(_ a: UInt32, _ b: UInt32, _ t: Double) -> Color {
        func ch(_ v: UInt32, _ s: UInt32) -> Double { Double((v >> s) & 0xFF) / 255 }
        let r = ch(a, 16) * (1 - t) + ch(b, 16) * t
        let g = ch(a, 8) * (1 - t) + ch(b, 8) * t
        let bl = ch(a, 0) * (1 - t) + ch(b, 0) * t
        return Color(.sRGB, red: r, green: g, blue: bl, opacity: 1)
    }

    static func make(accent a: UInt32, base: PaletteBase) -> ResolvedPalette {
        let bg = base.isDark ? base.surface : 0xFFFFFF
        return ResolvedPalette(
            isDark: base.isDark,
            accent: Color(hex: a),
            accentPressed: mix(a, 0x000000, 0.22),
            accentMid: base.isDark ? mix(a, 0xFFFFFF, 0.2) : mix(a, 0xFFFFFF, 0.22),
            accentSoft: mix(a, bg, base.isDark ? 0.72 : 0.91),
            accentFaint: mix(a, bg, base.isDark ? 0.84 : 0.95),
            accentLine: mix(a, bg, base.isDark ? 0.55 : 0.78),
            accentTile: mix(a, bg, base.isDark ? 0.68 : 0.88),
            ink: Color(hex: base.ink), inkSecondary: Color(hex: base.inkSecondary),
            inkTertiary: Color(hex: base.inkTertiary), inkQuaternary: Color(hex: base.inkQuaternary),
            canvas: Color(hex: base.canvas), grouped: Color(hex: base.grouped), surface: Color(hex: base.surface),
            sunken: Color(hex: base.sunken), hairline: Color(hex: base.hairline), code: Color(hex: base.code))
    }

    static func resolve(_ s: AppearanceSettings) -> ResolvedPalette {
        if s.scheme == "custom" { return make(accent: s.customAccent, base: PaletteBase.find(s.background)) }
        let p = PalettePreset.all.first { $0.id == s.scheme } ?? PalettePreset.all[0]
        return make(accent: p.accent, base: p.base)
    }

    static let standard = resolve(AppearanceSettings())
}

extension Color {
    /// Farbe als 0xRRGGBB (für die eigene Akzentfarbe aus dem ColorPicker).
    var hexValue: UInt32 {
        var r: CGFloat = 0, g: CGFloat = 0, b: CGFloat = 0, a: CGFloat = 0
        UIColor(self).getRed(&r, green: &g, blue: &b, alpha: &a)
        func c(_ v: CGFloat) -> UInt32 { UInt32(max(0, min(255, (v * 255).rounded()))) }
        return (c(r) << 16) | (c(g) << 8) | c(b)
    }
}

extension Theme {
    /// Aktives Schema setzen (aus LotseApp bei jeder Änderung der Einstellung).
    @MainActor
    static func apply(_ s: AppearanceSettings) {
        let resolved = ResolvedPalette.resolve(s)
        guard resolved != palette else { return }
        palette = resolved
        let ink = UIColor(resolved.ink)
        let bar = UINavigationBar.appearance()
        var large = bar.largeTitleTextAttributes ?? [:]
        large[.foregroundColor] = ink
        bar.largeTitleTextAttributes = large
        var small = bar.titleTextAttributes ?? [:]
        small[.foregroundColor] = ink
        bar.titleTextAttributes = small
    }

    /// Kontrast der Akzentfarbe gegen Weiß (für die Warnung bei eigenen Farben).
    static func contrastOnWhite(_ hex: UInt32) -> Double {
        func lin(_ v: UInt32) -> Double {
            let c = Double(v) / 255
            return c <= 0.03928 ? c / 12.92 : pow((c + 0.055) / 1.055, 2.4)
        }
        let l = 0.2126 * lin((hex >> 16) & 0xFF) + 0.7152 * lin((hex >> 8) & 0xFF) + 0.0722 * lin(hex & 0xFF)
        return 1.05 / (l + 0.05)
    }
}
