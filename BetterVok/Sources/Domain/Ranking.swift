import Foundation

// ============================================================================
// Rangliste, Rahmen, Codes, Admin-Zugang. Reine Logik ohne Oberfläche, läuft im Linux-Test.
//  - Eine einzige Rangliste, keine Ligen. Drei Ansichten: Gesamt (für immer), Monat, Woche.
//  - Jedes Gerät ist ein Konto (zufällige Geräte-Kennung). Es gibt keine Nachrichten und keinen Feed zwischen Geräten.
//  - Rahmen: Platz 1 Diamant, Platz 2 Saphir, Platz 3 Smaragd, alle weiteren Gold. Die letzten 5 bekommen keinen,
//    aber nur, wenn es mehr als 10 Einträge gibt (bei 10 oder weniger bekommt jeder einen).
//  - Codes: 16 Zeichen a–z und 1–9 (kein 0, keine Umlaute, keine Sonderzeichen), Groß-/Kleinschreibung egal, Striche automatisch.
// ============================================================================

enum RankFrame: String, CaseIterable, Codable, Identifiable {
    case diamond, sapphire, emerald, gold
    var id: String { rawValue }
    var title: String {
        switch self {
        case .diamond: return "Diamant"
        case .sapphire: return "Saphir"
        case .emerald: return "Smaragd"
        case .gold: return "Gold"
        }
    }
    /// Hauptfarbe und hellere Farbe des Rahmens (Hex), für den Farbverlauf des Rings.
    var colors: (main: UInt32, light: UInt32) {
        switch self {
        case .diamond: return (0x1CB0F6, 0xBBF2FF)
        case .sapphire: return (0x2B70C9, 0x84D8FF)
        case .emerald: return (0x2FA84F, 0xA5ED6E)
        case .gold: return (0xE5A200, 0xFFE27A)
        }
    }
}

enum BoardScope: String, CaseIterable, Identifiable, Codable {
    case all, month, week
    var id: String { rawValue }
    var title: String {
        switch self {
        case .all: return "Gesamt"
        case .month: return "Monat"
        case .week: return "Woche"
        }
    }
    var unitText: String { return "XP" }
}

struct RankEntry: Equatable, Identifiable {
    var rank: Int
    var name: String
    var avatar: Int
    var xp: Int
    var frame: RankFrame?
    var me: Bool
    var id: Int { return rank }
}

struct BoardData: Equatable {
    var total: Int = 0
    var entries: [RankEntry] = []
    var me: RankEntry? = nil
}

enum RankingRules {
    static let lastWithoutFrame = 5

    /// Rahmen für einen Platz (1 = bester) bei `count` Einträgen. nil = keiner.
    static func frame(rank: Int, count: Int) -> RankFrame? {
        guard rank >= 1, count >= 1, rank <= count else { return nil }
        if count > 10 && rank > count - lastWithoutFrame { return nil }
        switch rank {
        case 1: return .diamond
        case 2: return .sapphire
        case 3: return .emerald
        default: return .gold
        }
    }

    /// XP eines Zeitraums aus den Tagesstatistiken (Tag → XP).
    static func xp(_ scope: BoardScope, total: Int, days: [String: Int], now: Date) -> Int {
        switch scope {
        case .all: return total
        case .month:
            let prefix = CalendarKeys.monthKey(now: now)
            return days.reduce(0) { $0 + ($1.key.hasPrefix(prefix) ? $1.value : 0) }
        case .week:
            let from = CalendarKeys.mondayKey(now: now)
            let to = CalendarKeys.dayKey(0, now: now)
            return days.reduce(0) { $0 + (($1.key >= from && $1.key <= to) ? $1.value : 0) }
        }
    }

    /// Antwort des Servers lesen. Unbekannte Rahmen-Namen werden zu nil, kaputte Zeilen übersprungen.
    static func parseBoard(_ o: [String: Any]) -> BoardData? {
        guard (o["ok"] as? Bool) ?? true else { return nil }
        func entry(_ d: [String: Any]) -> RankEntry? {
            guard let rank = (d["rank"] as? NSNumber)?.intValue, rank >= 1 else { return nil }
            let name = (d["name"] as? String).map { String($0.prefix(24)) } ?? ""
            return RankEntry(rank: rank, name: name.isEmpty ? "Spieler" : name,
                             avatar: max(0, (d["avatar"] as? NSNumber)?.intValue ?? Int((d["avatar"] as? String) ?? "") ?? 0),
                             xp: max(0, (d["xp"] as? NSNumber)?.intValue ?? 0),
                             frame: (d["frame"] as? String).flatMap { RankFrame(rawValue: $0) },
                             me: (d["me"] as? Bool) ?? false)
        }
        var list = (o["entries"] as? [[String: Any]] ?? []).compactMap(entry)
        var me = (o["me"] as? [String: Any]).flatMap(entry) ?? list.first(where: { $0.me })
        // Der Server sagt nur Platz, XP und Rahmen von „me“: Name und Bild kommen aus der Liste, die Zeile wird markiert.
        if var m = me {
            m.me = true
            if let i = list.firstIndex(where: { $0.rank == m.rank }) {
                list[i].me = true
                m.name = list[i].name; m.avatar = list[i].avatar
            }
            me = m
        }
        return BoardData(total: (o["total"] as? NSNumber)?.intValue ?? list.count, entries: list, me: me)
    }

    /// Monats- und Wochenschlüssel für den Server: Europe/Berlin, Woche nach ISO (z. B. "2026-W50").
    static func serverMonthKey(now: Date) -> String {
        var c = Calendar(identifier: .gregorian); c.timeZone = TimeZone(identifier: "Europe/Berlin") ?? .current
        let x = c.dateComponents([.year, .month], from: now)
        return String(format: "%04d-%02d", x.year ?? 1970, x.month ?? 1)
    }

    static func serverWeekKey(now: Date) -> String {
        var c = Calendar(identifier: .iso8601); c.timeZone = TimeZone(identifier: "Europe/Berlin") ?? .current
        let x = c.dateComponents([.yearForWeekOfYear, .weekOfYear], from: now)
        return String(format: "%04d-W%02d", x.yearForWeekOfYear ?? 1970, x.weekOfYear ?? 1)
    }
}

// MARK: - Codes

enum RedeemCode {
    static let alphabet = Array("abcdefghijklmnopqrstuvwxyz123456789")
    static let length = 16

    /// Eingabe → bis zu 16 erlaubte Zeichen (klein), alles andere fällt weg.
    static func clean(_ input: String) -> String {
        let ok = Set(alphabet)
        var out = ""
        for ch in input.lowercased() where ok.contains(ch) {
            out.append(ch)
            if out.count == length { break }
        }
        return out
    }

    /// Mit Strichen: xxxx-xxxx-xxxx-xxxx (Striche kommen von selbst).
    static func format(_ input: String) -> String {
        let c = Array(clean(input))
        var out = ""
        for (i, ch) in c.enumerated() {
            if i > 0 && i % 4 == 0 { out.append("-") }
            out.append(ch)
        }
        return out
    }

    static func isComplete(_ input: String) -> Bool { return clean(input).count == length }
}

/// Belohnung eines eingelösten Codes (vom Server).
struct RedeemReward: Equatable {
    var gems = 0
    var pilze = 0
    var iconID: String? = nil
    var plan: String? = nil          // "super" oder "max"
    var planDays = 0                 // 0 = für immer (nur zusammen mit plan)
    var isEmpty: Bool { return gems == 0 && pilze == 0 && iconID == nil && plan == nil }

    /// Namen der Symbole beim Server → Namen in der App (eigene Namen gehen auch).
    static let iconMap: [String: String] = ["super": "superVok", "max": "maxVok", "streak30": "glut", "streak100": "rotglut",
                                            "streak200": "magie", "streak365": "jahr"]

    static func parse(_ o: [String: Any]) -> RedeemReward? {
        guard (o["ok"] as? Bool) == true, let r = o["reward"] as? [String: Any] else { return nil }
        func n(_ k: String) -> Int { return max(0, min(1_000_000, (r[k] as? NSNumber)?.intValue ?? 0)) }
        var x = RedeemReward(gems: n("gems"), pilze: n("pilze"))
        if let i = r["iconId"] as? String, !i.isEmpty { x.iconID = iconMap[i] ?? i }
        if let p = r["plan"] as? String, p == "super" || p == "max" { x.plan = p; x.planDays = n("planDays") }
        return x
    }

    /// Ehrlicher deutscher Satz zum Fehlercode des Servers.
    static func errorText(_ code: String?) -> String {
        switch code {
        case "invalid": return "Diesen Code gibt es nicht. Prüfe die Eingabe."
        case "expired": return "Dieser Code ist abgelaufen."
        case "used": return "Dieser Code wurde schon zu oft eingelöst."
        case "already": return "Diesen Code hast du schon eingelöst."
        case "rate": return "Zu viele Versuche. Warte kurz und probiere es noch einmal."
        default: return "Das hat gerade nicht geklappt. Versuche es später noch einmal."
        }
    }
}

// MARK: - Admin-Zugang

/// Der Admin-Bereich ist mit einem langen Code geschützt. In der App steht nur ein gesalzener SHA-256-Wert, nicht der Code selbst.
enum AdminAccess {
    static let salt = "bettervok.admin.v1:"
    /// SHA-256 (hex) von salt + Code in Kleinbuchstaben ohne Striche und Leerzeichen.
    static let codeHash = "2a410b7bf12c2b228fdcdf226d5bbd41dc70a42c95797d330e18350b24a71308"

    static func normalize(_ input: String) -> String {
        return String(input.lowercased().filter { $0.isLetter || $0.isNumber })
    }

    static func hash(_ code: String) -> String {
        return SHA256Lite.hex(Array((salt + normalize(code)).utf8))
    }

    static func verify(_ input: String, expected: String = codeHash) -> Bool {
        let a = Array(hash(input).utf8), b = Array(expected.lowercased().utf8)
        guard a.count == b.count, normalize(input).count >= 24 else { return false }
        var diff: UInt8 = 0
        for i in 0..<a.count { diff |= a[i] ^ b[i] }
        return diff == 0
    }
}

/// SHA-256 in reinem Swift (keine Abhängigkeit, läuft auch im Linux-Test).
enum SHA256Lite {
    private static let k: [UInt32] = [
        0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
        0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
        0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
        0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
        0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
        0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
        0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
        0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
    ]

    static func hex(_ message: [UInt8]) -> String {
        var h: [UInt32] = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]
        var m = message
        let bitLen = UInt64(message.count) * 8
        m.append(0x80)
        while m.count % 64 != 56 { m.append(0) }
        for i in (0..<8).reversed() { m.append(UInt8((bitLen >> (UInt64(i) * 8)) & 0xff)) }
        func rotr(_ x: UInt32, _ n: UInt32) -> UInt32 { return (x >> n) | (x << (32 - n)) }
        for chunk in stride(from: 0, to: m.count, by: 64) {
            var w = [UInt32](repeating: 0, count: 64)
            for i in 0..<16 {
                let j = chunk + i * 4
                w[i] = UInt32(m[j]) << 24 | UInt32(m[j + 1]) << 16 | UInt32(m[j + 2]) << 8 | UInt32(m[j + 3])
            }
            for i in 16..<64 {
                let s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >> 3)
                let s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >> 10)
                w[i] = w[i - 16] &+ s0 &+ w[i - 7] &+ s1
            }
            var a = h[0], b = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], hh = h[7]
            for i in 0..<64 {
                let s1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)
                let ch = (e & f) ^ (~e & g)
                let t1 = hh &+ s1 &+ ch &+ k[i] &+ w[i]
                let s0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)
                let maj = (a & b) ^ (a & c) ^ (b & c)
                let t2 = s0 &+ maj
                hh = g; g = f; f = e; e = d &+ t1; d = c; c = b; b = a; a = t1 &+ t2
            }
            h[0] = h[0] &+ a; h[1] = h[1] &+ b; h[2] = h[2] &+ c; h[3] = h[3] &+ d
            h[4] = h[4] &+ e; h[5] = h[5] &+ f; h[6] = h[6] &+ g; h[7] = h[7] &+ hh
        }
        return h.map { String(format: "%08x", $0) }.joined()
    }
}
