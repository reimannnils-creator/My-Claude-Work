// GGUF.swift – eigener Leser für GGUF-Modelldateien (Version 2 und 3).
// Die Datei wird per mmap eingeblendet, damit auch mehrere GB große Modelle
// ohne Kopie in den Speicher passen.

import Foundation
#if canImport(Darwin)
import Darwin
#elseif canImport(Glibc)
import Glibc
#endif

enum GGUFError: Error, LocalizedError {
    case cannotOpen(String)
    case notGGUF
    case unsupportedVersion(UInt32)
    case truncated
    case unknownValueType(UInt32)
    case missingKey(String)
    case missingTensor(String)
    case unsupportedTensorType(String, UInt32)
    case unsupportedArchitecture(String)
    case invalid(String)

    var errorDescription: String? {
        switch self {
        case .cannotOpen(let p): return "Datei kann nicht geöffnet werden: \(p)"
        case .notGGUF: return "Keine GGUF-Datei."
        case .unsupportedVersion(let v): return "GGUF-Version \(v) wird nicht unterstützt."
        case .truncated: return "Die Datei ist unvollständig (Download abgebrochen?)."
        case .unknownValueType(let t): return "Unbekannter Metadaten-Typ \(t)."
        case .missingKey(let k): return "Metadaten fehlen: \(k)"
        case .missingTensor(let t): return "Tensor fehlt: \(t)"
        case .unsupportedTensorType(let n, let t): return "Quantisierung von \(n) (Typ \(t)) wird nicht unterstützt. Bitte eine Q4_K_M-, Q5_K_M-, Q6_K- oder Q8_0-Datei verwenden."
        case .unsupportedArchitecture(let a): return "Modell-Architektur „\(a)“ wird noch nicht unterstützt."
        case .invalid(let s): return s
        }
    }
}

/// Metadaten-Wert. Große Arrays (Vokabular, Merges, Scores) werden direkt
/// als typisierte Swift-Arrays gespeichert.
enum GGUFValue {
    case int(Int64)
    case uint(UInt64)
    case float(Double)
    case bool(Bool)
    case string(String)
    case strings([String])
    case ints([Int64])
    case floats([Float])
    case bools([Bool])
    case mixed([GGUFValue])

    var intValue: Int? {
        switch self {
        case .int(let v): return Int(v)
        case .uint(let v): return Int(clamping: v)
        case .float(let v): return Int(v)
        case .bool(let b): return b ? 1 : 0
        default: return nil
        }
    }
    var doubleValue: Double? {
        switch self {
        case .int(let v): return Double(v)
        case .uint(let v): return Double(v)
        case .float(let v): return v
        default: return nil
        }
    }
    var boolValue: Bool? {
        switch self {
        case .bool(let b): return b
        case .int(let v): return v != 0
        case .uint(let v): return v != 0
        default: return nil
        }
    }
    var stringValue: String? {
        if case .string(let s) = self { return s }
        return nil
    }
    var stringArray: [String]? {
        if case .strings(let s) = self { return s }
        return nil
    }
    var intArray: [Int]? {
        switch self {
        case .ints(let a): return a.map { Int($0) }
        case .bools(let a): return a.map { $0 ? 1 : 0 }
        default: return nil
        }
    }
    var floatArray: [Float]? {
        switch self {
        case .floats(let a): return a
        case .ints(let a): return a.map { Float($0) }
        default: return nil
        }
    }
    var boolArray: [Bool]? {
        switch self {
        case .bools(let a): return a
        case .ints(let a): return a.map { $0 != 0 }
        default: return nil
        }
    }
}

struct GGUFTensorInfo {
    let name: String
    /// ne[0] ist die innerste Dimension (Zeilenlänge).
    let dims: [Int]
    let type: GGMLType
    let rawType: UInt32
    /// Absoluter Byte-Offset in der Datei.
    let offset: Int

    var elementCount: Int { dims.reduce(1, *) }
    var rowLength: Int { dims.first ?? 0 }
    var rowCount: Int { elementCount / max(rowLength, 1) }
    var rowBytes: Int { type.rowBytes(rowLength) }
    var byteCount: Int { rowBytes * rowCount }
}

/// Eingeblendete, schreibgeschützte Datei.
final class MappedFile {
    let pointer: UnsafeRawPointer
    let size: Int
    private let mapped: UnsafeMutableRawPointer?
    private let owned: UnsafeMutableRawPointer?

    init(path: String) throws {
        let fd = open(path, O_RDONLY)
        if fd < 0 { throw GGUFError.cannotOpen(path) }
        defer { close(fd) }
        var st = stat()
        if fstat(fd, &st) != 0 { throw GGUFError.cannotOpen(path) }
        let len = Int(st.st_size)
        if len < 32 { throw GGUFError.truncated }
        let p = mmap(nil, len, PROT_READ, MAP_PRIVATE, fd, 0)
        if let p, p != UnsafeMutableRawPointer(bitPattern: -1) {
            mapped = p
            owned = nil
            pointer = UnsafeRawPointer(p)
            size = len
        } else {
            // Fallback ohne mmap: Datei komplett lesen.
            let buf = UnsafeMutableRawPointer.allocate(byteCount: len, alignment: 16384)
            var done = 0
            while done < len {
                let r = read(fd, buf + done, len - done)
                if r <= 0 { buf.deallocate(); throw GGUFError.truncated }
                done += r
            }
            mapped = nil
            owned = buf
            pointer = UnsafeRawPointer(buf)
            size = len
        }
    }

    /// Hinweis an das System, welche Bereiche bald gebraucht werden.
    func adviseWillNeed() {
        #if canImport(Darwin)
        if let mapped { _ = madvise(mapped, size, MADV_WILLNEED) }
        #endif
    }

    deinit {
        if let mapped { munmap(mapped, size) }
        if let owned { owned.deallocate() }
    }
}

/// Byte-Leser mit Grenzprüfung.
private struct ByteReader {
    let base: UnsafeRawPointer
    let size: Int
    var pos: Int = 0

    mutating func need(_ n: Int) throws {
        if n < 0 || pos + n > size { throw GGUFError.truncated }
    }
    mutating func u8() throws -> UInt8 { try need(1); let v = base.load(fromByteOffset: pos, as: UInt8.self); pos += 1; return v }
    mutating func u16() throws -> UInt16 { try need(2); let v = base.loadUnaligned(fromByteOffset: pos, as: UInt16.self); pos += 2; return UInt16(littleEndian: v) }
    mutating func u32() throws -> UInt32 { try need(4); let v = base.loadUnaligned(fromByteOffset: pos, as: UInt32.self); pos += 4; return UInt32(littleEndian: v) }
    mutating func u64() throws -> UInt64 { try need(8); let v = base.loadUnaligned(fromByteOffset: pos, as: UInt64.self); pos += 8; return UInt64(littleEndian: v) }
    mutating func f32() throws -> Float { Float(bitPattern: try u32()) }
    mutating func f64() throws -> Double { Double(bitPattern: try u64()) }
    mutating func string() throws -> String {
        let n = Int(clamping: try u64())
        try need(n)
        let s = String(decoding: UnsafeRawBufferPointer(start: base + pos, count: n), as: UTF8.self)
        pos += n
        return s
    }
    mutating func skipString() throws {
        let n = Int(clamping: try u64())
        try need(n)
        pos += n
    }
}

final class GGUFFile {
    let path: String
    let file: MappedFile
    let version: UInt32
    let metadata: [String: GGUFValue]
    let tensors: [String: GGUFTensorInfo]
    let tensorNames: [String]
    let alignment: Int
    let dataOffset: Int

    var base: UnsafeRawPointer { file.pointer }

    init(path: String) throws {
        self.path = path
        file = try MappedFile(path: path)
        var r = ByteReader(base: file.pointer, size: file.size)
        let magic = try r.u32()
        if magic != 0x4655_4747 { throw GGUFError.notGGUF } // "GGUF" little endian
        version = try r.u32()
        if version < 2 || version > 3 { throw GGUFError.unsupportedVersion(version) }
        let tensorCount = Int(clamping: try r.u64())
        let kvCount = Int(clamping: try r.u64())
        if tensorCount > 100_000 || kvCount > 100_000 { throw GGUFError.invalid("Ungültiger GGUF-Header.") }

        var meta: [String: GGUFValue] = [:]
        meta.reserveCapacity(kvCount)
        for _ in 0..<kvCount {
            let key = try r.string()
            let type = try r.u32()
            meta[key] = try GGUFFile.readValue(&r, type: type)
        }
        metadata = meta

        var infos: [String: GGUFTensorInfo] = [:]
        var names: [String] = []
        var rawOffsets: [(String, [Int], UInt32, Int)] = []
        for _ in 0..<tensorCount {
            let name = try r.string()
            let nd = Int(try r.u32())
            if nd > 8 { throw GGUFError.invalid("Tensor \(name) hat zu viele Dimensionen.") }
            var dims: [Int] = []
            for _ in 0..<nd { dims.append(Int(clamping: try r.u64())) }
            let t = try r.u32()
            let off = Int(clamping: try r.u64())
            rawOffsets.append((name, dims, t, off))
        }
        let align = meta["general.alignment"]?.intValue ?? 32
        alignment = max(align, 1)
        var dataStart = r.pos
        if dataStart % alignment != 0 { dataStart += alignment - dataStart % alignment }
        dataOffset = dataStart

        for (name, dims, t, off) in rawOffsets {
            let type = GGMLType(rawValue: t) ?? .unsupported
            let info = GGUFTensorInfo(name: name, dims: dims, type: type, rawType: t, offset: dataStart + off)
            if type != .unsupported {
                if info.rowLength % type.blockSize != 0 {
                    throw GGUFError.invalid("Tensor \(name): Zeilenlänge passt nicht zur Blockgröße.")
                }
                if info.offset + info.byteCount > file.size { throw GGUFError.truncated }
            }
            infos[name] = info
            names.append(name)
        }
        tensors = infos
        tensorNames = names
    }

    private static func readValue(_ r: inout ByteReader, type: UInt32) throws -> GGUFValue {
        switch type {
        case 0: return .uint(UInt64(try r.u8()))
        case 1: return .int(Int64(Int8(bitPattern: try r.u8())))
        case 2: return .uint(UInt64(try r.u16()))
        case 3: return .int(Int64(Int16(bitPattern: try r.u16())))
        case 4: return .uint(UInt64(try r.u32()))
        case 5: return .int(Int64(Int32(bitPattern: try r.u32())))
        case 6: return .float(Double(try r.f32()))
        case 7: return .bool(try r.u8() != 0)
        case 8: return .string(try r.string())
        case 10: return .uint(try r.u64())
        case 11: return .int(Int64(bitPattern: try r.u64()))
        case 12: return .float(try r.f64())
        case 9:
            let et = try r.u32()
            let n = Int(clamping: try r.u64())
            if n > 50_000_000 { throw GGUFError.invalid("Metadaten-Array zu groß.") }
            switch et {
            case 8:
                var a: [String] = []
                a.reserveCapacity(n)
                for _ in 0..<n { a.append(try r.string()) }
                return .strings(a)
            case 0, 2, 4, 10:
                var a = [Int64](repeating: 0, count: n)
                for i in 0..<n {
                    switch et {
                    case 0: a[i] = Int64(try r.u8())
                    case 2: a[i] = Int64(try r.u16())
                    case 4: a[i] = Int64(try r.u32())
                    default: a[i] = Int64(clamping: try r.u64())
                    }
                }
                return .ints(a)
            case 1, 3, 5, 11:
                var a = [Int64](repeating: 0, count: n)
                for i in 0..<n {
                    switch et {
                    case 1: a[i] = Int64(Int8(bitPattern: try r.u8()))
                    case 3: a[i] = Int64(Int16(bitPattern: try r.u16()))
                    case 5: a[i] = Int64(Int32(bitPattern: try r.u32()))
                    default: a[i] = Int64(bitPattern: try r.u64())
                    }
                }
                return .ints(a)
            case 6:
                try r.need(n * 4)
                var a = [Float](repeating: 0, count: n)
                a.withUnsafeMutableBytes { dst in
                    dst.copyMemory(from: UnsafeRawBufferPointer(start: r.base + r.pos, count: n * 4))
                }
                r.pos += n * 4
                return .floats(a)
            case 12:
                var a = [Float](repeating: 0, count: n)
                for i in 0..<n { a[i] = Float(try r.f64()) }
                return .floats(a)
            case 7:
                var a = [Bool](repeating: false, count: n)
                for i in 0..<n { a[i] = try r.u8() != 0 }
                return .bools(a)
            case 9:
                var a: [GGUFValue] = []
                for _ in 0..<n {
                    a.append(try readValue(&r, type: 9))
                }
                return .mixed(a)
            default:
                throw GGUFError.unknownValueType(et)
            }
        default:
            throw GGUFError.unknownValueType(type)
        }
    }

    // MARK: Bequeme Zugriffe

    var architecture: String { metadata["general.architecture"]?.stringValue ?? "unknown" }
    var modelName: String { metadata["general.name"]?.stringValue ?? URL(fileURLWithPath: path).deletingPathExtension().lastPathComponent }

    func int(_ key: String) -> Int? { metadata[key]?.intValue }
    func double(_ key: String) -> Double? { metadata[key]?.doubleValue }
    func string(_ key: String) -> String? { metadata[key]?.stringValue }
    func archInt(_ suffix: String) -> Int? { metadata["\(architecture).\(suffix)"]?.intValue }
    func archDouble(_ suffix: String) -> Double? { metadata["\(architecture).\(suffix)"]?.doubleValue }
    func archValue(_ suffix: String) -> GGUFValue? { metadata["\(architecture).\(suffix)"] }

    func tensor(_ name: String) throws -> GGUFTensorInfo {
        guard let t = tensors[name] else { throw GGUFError.missingTensor(name) }
        if t.type == .unsupported { throw GGUFError.unsupportedTensorType(name, t.rawType) }
        return t
    }
    func optionalTensor(_ name: String) throws -> GGUFTensorInfo? {
        guard let t = tensors[name] else { return nil }
        if t.type == .unsupported { throw GGUFError.unsupportedTensorType(name, t.rawType) }
        return t
    }
    func pointer(_ t: GGUFTensorInfo) -> UnsafeRawPointer { base + t.offset }

    /// Häufigster Quantisierungstyp der Gewichte (für die Anzeige).
    var dominantQuantization: String {
        var counts: [GGMLType: Int] = [:]
        for t in tensors.values where t.dims.count >= 2 { counts[t.type, default: 0] += t.byteCount }
        return counts.max { $0.value < $1.value }?.key.name ?? "?"
    }
}
