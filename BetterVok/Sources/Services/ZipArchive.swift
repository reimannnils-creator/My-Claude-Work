import Foundation

// ============================================================================
// ZIP lesen und schreiben, nur mit Foundation (läuft auch im Linux-Test).
//  - Lesen: gespeichert (0) und Deflate (8), über das Zentralverzeichnis. Kein ZIP64, keine Verschlüsselung.
//  - Schutz vor Zip-Bomben: Obergrenzen für Dateien, Gesamtgröße und Verhältnis; Pfade mit „..“ werden abgelehnt.
//  - Schreiben: gespeichert (ohne Kompression), mit CRC32. Reicht für JSON und MP3 und ist von jedem Programm lesbar.
// ============================================================================

enum ZipError: LocalizedError {
    case notZip
    case unsupported(String)
    case corrupt(String)
    case tooBig(String)
    case unsafePath(String)

    var errorDescription: String? {
        switch self {
        case .notZip: return "Das ist keine ZIP-Datei."
        case .unsupported(let s): return "Diese ZIP-Datei nutzt etwas, das die App nicht kann: \(s)."
        case .corrupt(let s): return "Die ZIP-Datei ist beschädigt (\(s))."
        case .tooBig(let s): return "Die ZIP-Datei ist zu groß: \(s)."
        case .unsafePath(let s): return "Die ZIP-Datei enthält einen unsicheren Pfad („\(s)“)."
        }
    }
}

struct ZipEntry: Equatable {
    var name: String
    var data: [UInt8]
}

enum Crc32 {
    static let table: [UInt32] = {
        (0..<256).map { i -> UInt32 in
            var c = UInt32(i)
            for _ in 0..<8 { c = (c & 1) != 0 ? (0xEDB88320 ^ (c >> 1)) : (c >> 1) }
            return c
        }
    }()
    static func of(_ bytes: [UInt8]) -> UInt32 {
        var c: UInt32 = 0xFFFFFFFF
        for b in bytes { c = table[Int((c ^ UInt32(b)) & 0xFF)] ^ (c >> 8) }
        return c ^ 0xFFFFFFFF
    }
}

// MARK: - Deflate (RFC 1951)

enum Inflate {
    private struct Huffman {
        var count = [Int](repeating: 0, count: 16)
        var symbol: [Int] = []
    }

    private static func build(_ lengths: [Int]) -> Huffman {
        var h = Huffman()
        h.symbol = [Int](repeating: 0, count: lengths.count)
        for l in lengths { h.count[l] += 1 }
        var offs = [Int](repeating: 0, count: 16)
        for i in 1..<15 { offs[i + 1] = offs[i] + h.count[i] }
        for (s, l) in lengths.enumerated() where l != 0 {
            h.symbol[offs[l]] = s
            offs[l] += 1
        }
        return h
    }

    private static let lenBase: [Int] = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258]
    private static let lenExtra: [Int] = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0]
    private static let distBase: [Int] = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577]
    private static let distExtra: [Int] = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13]
    private static let clOrder: [Int] = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15]

    private static let fixedLit: Huffman = {
        var l = [Int](repeating: 8, count: 288)
        for i in 144..<256 { l[i] = 9 }
        for i in 256..<280 { l[i] = 7 }
        return build(l)
    }()
    private static let fixedDist: Huffman = build([Int](repeating: 5, count: 30))

    /// Entpackt einen rohen Deflate-Strom. maxOutput schützt vor Zip-Bomben.
    static func decode(_ input: [UInt8], maxOutput: Int) throws -> [UInt8] {
        var out: [UInt8] = []
        out.reserveCapacity(min(maxOutput, input.count * 3))
        var pos = 0
        var bitBuf = 0
        var bitCnt = 0

        func bits(_ need: Int) throws -> Int {
            var val = bitBuf
            while bitCnt < need {
                guard pos < input.count else { throw ZipError.corrupt("Deflate-Strom zu kurz") }
                val |= Int(input[pos]) << bitCnt
                pos += 1
                bitCnt += 8
            }
            bitBuf = val >> need
            bitCnt -= need
            return val & ((1 << need) - 1)
        }

        func decodeSym(_ h: Huffman) throws -> Int {
            var code = 0, first = 0, index = 0
            for len in 1...15 {
                code |= try bits(1)
                let count = h.count[len]
                if code - count < first { return h.symbol[index + (code - first)] }
                index += count
                first += count
                first <<= 1
                code <<= 1
            }
            throw ZipError.corrupt("ungültiger Huffman-Code")
        }

        func codes(_ lit: Huffman, _ dist: Huffman) throws {
            while true {
                let sym = try decodeSym(lit)
                if sym < 256 {
                    out.append(UInt8(sym))
                    if out.count > maxOutput { throw ZipError.tooBig("entpackt über \(maxOutput / 1_000_000) MB") }
                } else if sym == 256 {
                    return
                } else {
                    let s = sym - 257
                    guard s < 29 else { throw ZipError.corrupt("ungültige Länge") }
                    let len = lenBase[s] + (try bits(lenExtra[s]))
                    let ds = try decodeSym(dist)
                    guard ds < 30 else { throw ZipError.corrupt("ungültiger Abstand") }
                    let d = distBase[ds] + (try bits(distExtra[ds]))
                    guard d <= out.count else { throw ZipError.corrupt("Abstand zu groß") }
                    if out.count + len > maxOutput { throw ZipError.tooBig("entpackt über \(maxOutput / 1_000_000) MB") }
                    let start = out.count - d
                    for k in 0..<len { out.append(out[start + k]) }
                }
            }
        }

        var last = false
        while !last {
            last = try bits(1) == 1
            let type = try bits(2)
            switch type {
            case 0:
                bitBuf = 0
                bitCnt = 0
                guard pos + 4 <= input.count else { throw ZipError.corrupt("gespeicherter Block zu kurz") }
                let len = Int(input[pos]) | Int(input[pos + 1]) << 8
                let nlen = Int(input[pos + 2]) | Int(input[pos + 3]) << 8
                pos += 4
                guard len == (~nlen & 0xFFFF) else { throw ZipError.corrupt("Blocklänge stimmt nicht") }
                guard pos + len <= input.count else { throw ZipError.corrupt("gespeicherter Block zu kurz") }
                if out.count + len > maxOutput { throw ZipError.tooBig("entpackt über \(maxOutput / 1_000_000) MB") }
                out.append(contentsOf: input[pos..<(pos + len)])
                pos += len
            case 1:
                try codes(fixedLit, fixedDist)
            case 2:
                let nlen = try bits(5) + 257
                let ndist = try bits(5) + 1
                let ncode = try bits(4) + 4
                guard nlen <= 286, ndist <= 30 else { throw ZipError.corrupt("zu viele Codes") }
                var lengths = [Int](repeating: 0, count: 19)
                for i in 0..<ncode { lengths[clOrder[i]] = try bits(3) }
                let cl = build(lengths)
                var ll = [Int](repeating: 0, count: nlen + ndist)
                var idx = 0
                while idx < nlen + ndist {
                    let sym = try decodeSym(cl)
                    if sym < 16 {
                        ll[idx] = sym
                        idx += 1
                    } else {
                        var prev = 0
                        var rep = 0
                        if sym == 16 {
                            guard idx > 0 else { throw ZipError.corrupt("Wiederholung ohne Vorgänger") }
                            prev = ll[idx - 1]
                            rep = 3 + (try bits(2))
                        } else if sym == 17 {
                            rep = 3 + (try bits(3))
                        } else {
                            rep = 11 + (try bits(7))
                        }
                        guard idx + rep <= nlen + ndist else { throw ZipError.corrupt("zu viele Längen") }
                        for _ in 0..<rep { ll[idx] = prev; idx += 1 }
                    }
                }
                guard ll[256] != 0 else { throw ZipError.corrupt("Endmarke fehlt") }
                try codes(build(Array(ll[0..<nlen])), build(Array(ll[nlen...])))
            default:
                throw ZipError.corrupt("unbekannter Blocktyp")
            }
        }
        return out
    }
}

// MARK: - Lesen

enum ZipReader {
    static let maxEntries = 4000
    static let maxFileBytes = 40_000_000
    static let maxTotalBytes = 400_000_000

    private static func u16(_ d: [UInt8], _ o: Int) -> Int { return Int(d[o]) | Int(d[o + 1]) << 8 }
    private static func u32(_ d: [UInt8], _ o: Int) -> Int { return Int(d[o]) | Int(d[o + 1]) << 8 | Int(d[o + 2]) << 16 | Int(d[o + 3]) << 24 }

    /// Alle Dateien (keine Ordner) aus den Bytes einer ZIP-Datei.
    static func read(_ bytes: [UInt8]) throws -> [ZipEntry] {
        guard bytes.count >= 22 else { throw ZipError.notZip }
        // Ende des Zentralverzeichnisses suchen (höchstens 65535 Byte Kommentar)
        var eocd = -1
        var i = bytes.count - 22
        let stop = max(0, bytes.count - 22 - 65535)
        while i >= stop {
            if bytes[i] == 0x50, bytes[i + 1] == 0x4B, bytes[i + 2] == 0x05, bytes[i + 3] == 0x06 { eocd = i; break }
            i -= 1
        }
        guard eocd >= 0 else { throw ZipError.notZip }
        let total = u16(bytes, eocd + 10)
        let cdSize = u32(bytes, eocd + 12)
        let cdOff = u32(bytes, eocd + 16)
        if total == 0xFFFF || cdOff == 0xFFFFFFFF || cdSize == 0xFFFFFFFF { throw ZipError.unsupported("ZIP64 (zu große Datei)") }
        guard total <= maxEntries else { throw ZipError.tooBig("mehr als \(maxEntries) Dateien") }
        guard cdOff + cdSize <= bytes.count else { throw ZipError.corrupt("Zentralverzeichnis") }

        var out: [ZipEntry] = []
        var p = cdOff
        var sum = 0
        for _ in 0..<total {
            guard p + 46 <= bytes.count, u32(bytes, p) == 0x02014B50 else { throw ZipError.corrupt("Eintrag") }
            let flags = u16(bytes, p + 8)
            let method = u16(bytes, p + 10)
            let crc = UInt32(truncatingIfNeeded: u32(bytes, p + 16))
            let csize = u32(bytes, p + 20)
            let usize = u32(bytes, p + 24)
            let nlen = u16(bytes, p + 28)
            let elen = u16(bytes, p + 30)
            let clen = u16(bytes, p + 32)
            let lho = u32(bytes, p + 42)
            guard p + 46 + nlen <= bytes.count else { throw ZipError.corrupt("Dateiname") }
            let nameBytes = Array(bytes[(p + 46)..<(p + 46 + nlen)])
            let utf8 = (flags & 0x800) != 0
            let name = String(bytes: nameBytes, encoding: utf8 ? .utf8 : .isoLatin1) ?? String(decoding: nameBytes, as: UTF8.self)
            p += 46 + nlen + elen + clen
            if name.hasSuffix("/") { continue }
            if (flags & 1) != 0 { throw ZipError.unsupported("Passwortschutz") }
            if csize == 0xFFFFFFFF || usize == 0xFFFFFFFF { throw ZipError.unsupported("ZIP64 (zu große Datei)") }
            let parts = name.replacingOccurrences(of: "\\", with: "/").split(separator: "/", omittingEmptySubsequences: false)
            if name.hasPrefix("/") || name.hasPrefix("\\") || parts.contains("..") { throw ZipError.unsafePath(name) }
            if usize > maxFileBytes { throw ZipError.tooBig("„\(name)“ hat über \(maxFileBytes / 1_000_000) MB") }
            sum += usize
            if sum > maxTotalBytes { throw ZipError.tooBig("alles zusammen über \(maxTotalBytes / 1_000_000) MB") }
            guard lho + 30 <= bytes.count, u32(bytes, lho) == 0x04034B50 else { throw ZipError.corrupt("lokaler Kopf von „\(name)“") }
            let lnlen = u16(bytes, lho + 26)
            let lelen = u16(bytes, lho + 28)
            let start = lho + 30 + lnlen + lelen
            guard start + csize <= bytes.count else { throw ZipError.corrupt("Daten von „\(name)“") }
            let raw = Array(bytes[start..<(start + csize)])
            let data: [UInt8]
            switch method {
            case 0: data = raw
            case 8: data = try Inflate.decode(raw, maxOutput: max(usize, 1) + 16)
            default: throw ZipError.unsupported("Kompression \(method)")
            }
            guard data.count == usize else { throw ZipError.corrupt("Größe von „\(name)“ stimmt nicht") }
            if Crc32.of(data) != crc { throw ZipError.corrupt("Prüfsumme von „\(name)“ stimmt nicht") }
            out.append(ZipEntry(name: name.replacingOccurrences(of: "\\", with: "/"), data: data))
        }
        return out
    }
}

// MARK: - Schreiben

enum ZipWriter {
    private static func le16(_ v: Int) -> [UInt8] { return [UInt8(v & 0xFF), UInt8((v >> 8) & 0xFF)] }
    private static func le32(_ v: Int) -> [UInt8] { return [UInt8(v & 0xFF), UInt8((v >> 8) & 0xFF), UInt8((v >> 16) & 0xFF), UInt8((v >> 24) & 0xFF)] }

    /// Packt Dateien ungepackt (Methode 0) in ein ZIP. Namen als UTF-8.
    static func write(_ entries: [ZipEntry]) -> [UInt8] {
        var out: [UInt8] = []
        var central: [UInt8] = []
        for e in entries {
            let name = Array(e.name.utf8)
            let crc = Int(Crc32.of(e.data))
            let offset = out.count
            out += le32(0x04034B50) + le16(20) + le16(0x0800) + le16(0) + le16(0x6000) + le16(0x5821)
            out += le32(crc) + le32(e.data.count) + le32(e.data.count) + le16(name.count) + le16(0)
            out += name
            out += e.data
            central += le32(0x02014B50) + le16(20) + le16(20) + le16(0x0800) + le16(0) + le16(0x6000) + le16(0x5821)
            central += le32(crc) + le32(e.data.count) + le32(e.data.count) + le16(name.count) + le16(0) + le16(0) + le16(0) + le16(0) + le32(0) + le32(offset)
            central += name
        }
        let cdOffset = out.count
        out += central
        out += le32(0x06054B50) + le16(0) + le16(0) + le16(entries.count) + le16(entries.count) + le32(central.count) + le32(cdOffset) + le16(0)
        return out
    }
}
