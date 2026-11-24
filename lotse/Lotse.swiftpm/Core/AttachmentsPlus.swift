// AttachmentsPlus.swift – besseres Anhangverständnis: Office-Dokumente (docx, xlsx, pptx, odt/ods/odp) ohne Fremdcode lesen,
// gescannte PDFs per Texterkennung, Bildanalyse (Motive, QR-Codes) und Tabellenhinweise für CSV.

import Foundation
import Compression
#if canImport(UIKit)
import UIKit
#endif
#if canImport(PDFKit)
import PDFKit
#endif
#if canImport(Vision)
import Vision
#endif

extension Data {
    fileprivate func le16(_ o: Int) -> UInt16 {
        guard o >= 0, o + 2 <= count else { return 0 }
        return UInt16(self[startIndex + o]) | (UInt16(self[startIndex + o + 1]) << 8)
    }
    fileprivate func le32(_ o: Int) -> UInt32 {
        guard o >= 0, o + 4 <= count else { return 0 }
        let b0 = UInt32(self[startIndex + o]), b1 = UInt32(self[startIndex + o + 1])
        let b2 = UInt32(self[startIndex + o + 2]), b3 = UInt32(self[startIndex + o + 3])
        return b0 | (b1 << 8) | (b2 << 16) | (b3 << 24)
    }
}

/// Minimaler ZIP-Leser (gespeichert und Deflate) – reicht für Office-Dateien.
struct ZipArchive {
    struct Entry {
        var method: UInt16
        var compressedSize: Int
        var uncompressedSize: Int
        var offset: Int
    }

    private let data: Data
    private(set) var entries: [String: Entry] = [:]

    init?(data: Data) {
        self.data = data
        guard let eocd = ZipArchive.findEndOfCentralDirectory(data) else { return nil }
        let count = Int(data.le16(eocd + 10))
        var p = Int(data.le32(eocd + 16))
        for _ in 0..<count {
            guard p + 46 <= data.count, data.le32(p) == 0x02014b50 else { break }
            let method = data.le16(p + 10)
            let csize = Int(data.le32(p + 20))
            let usize = Int(data.le32(p + 24))
            let nlen = Int(data.le16(p + 28))
            let elen = Int(data.le16(p + 30))
            let clen = Int(data.le16(p + 32))
            let off = Int(data.le32(p + 42))
            guard p + 46 + nlen <= data.count else { break }
            let nameData = data.subdata(in: (data.startIndex + p + 46)..<(data.startIndex + p + 46 + nlen))
            let name = String(decoding: nameData, as: UTF8.self)
            entries[name] = Entry(method: method, compressedSize: csize, uncompressedSize: usize, offset: off)
            p += 46 + nlen + elen + clen
        }
        if entries.isEmpty { return nil }
    }

    private static func findEndOfCentralDirectory(_ d: Data) -> Int? {
        guard d.count >= 22 else { return nil }
        var i = d.count - 22
        let lowest = max(0, d.count - 65_557)
        while i >= lowest {
            if d.le32(i) == 0x06054b50 { return i }
            i -= 1
        }
        return nil
    }

    func read(_ name: String, limit: Int = 40_000_000) -> Data? {
        guard let e = entries[name], e.uncompressedSize <= limit else { return nil }
        let o = e.offset
        guard data.le32(o) == 0x04034b50 else { return nil }
        let nlen = Int(data.le16(o + 26))
        let elen = Int(data.le16(o + 28))
        let start = o + 30 + nlen + elen
        guard start >= 0, start + e.compressedSize <= data.count else { return nil }
        let comp = data.subdata(in: (data.startIndex + start)..<(data.startIndex + start + e.compressedSize))
        switch e.method {
        case 0: return comp
        case 8: return ZipArchive.inflate(comp, expected: e.uncompressedSize)
        default: return nil
        }
    }

    func text(_ name: String) -> String? {
        read(name).map { String(decoding: $0, as: UTF8.self) }
    }

    private static func inflate(_ src: Data, expected: Int) -> Data? {
        let cap = max(expected, 1)
        var dst = Data(count: cap)
        let n: Int = dst.withUnsafeMutableBytes { (d: UnsafeMutableRawBufferPointer) -> Int in
            src.withUnsafeBytes { (s: UnsafeRawBufferPointer) -> Int in
                guard let dp = d.bindMemory(to: UInt8.self).baseAddress, let sp = s.bindMemory(to: UInt8.self).baseAddress else { return 0 }
                return compression_decode_buffer(dp, cap, sp, src.count, nil, COMPRESSION_ZLIB)
            }
        }
        guard n > 0 else { return nil }
        if n < cap { dst.removeSubrange(n..<cap) }
        return dst
    }
}

enum OfficeText {
    static let extensions: Set<String> = ["docx", "pptx", "xlsx", "odt", "ods", "odp"]

    /// Reintext aus einem Office-Dokument oder nil.
    static func extract(_ data: Data, ext: String) -> String? {
        guard let zip = ZipArchive(data: data) else { return nil }
        let out: String?
        switch ext {
        case "docx": out = docx(zip)
        case "pptx": out = pptx(zip)
        case "xlsx": out = xlsx(zip)
        case "odt", "ods", "odp": out = odf(zip)
        default: out = nil
        }
        guard let out, !out.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { return nil }
        return out
    }

    // MARK: Hilfen

    static func matches(_ pattern: String, in s: String) -> [[String]] {
        guard let re = try? NSRegularExpression(pattern: pattern, options: []) else { return [] }
        let ns = s as NSString
        var result: [[String]] = []
        for m in re.matches(in: s, range: NSRange(location: 0, length: ns.length)) {
            var groups: [String] = []
            for i in 0..<m.numberOfRanges {
                let r = m.range(at: i)
                groups.append(r.location == NSNotFound ? "" : ns.substring(with: r))
            }
            result.append(groups)
        }
        return result
    }

    static func decodeEntities(_ s: String) -> String {
        var t = s
        for (k, v) in ["&lt;": "<", "&gt;": ">", "&quot;": "\"", "&apos;": "'", "&nbsp;": " "] { t = t.replacingOccurrences(of: k, with: v) }
        for m in matches("&#(x?[0-9A-Fa-f]+);", in: t) {
            let raw = m[1]
            let code = raw.hasPrefix("x") || raw.hasPrefix("X") ? UInt32(raw.dropFirst(), radix: 16) : UInt32(raw)
            if let code, let u = Unicode.Scalar(code) { t = t.replacingOccurrences(of: m[0], with: String(Character(u))) }
        }
        return t.replacingOccurrences(of: "&amp;", with: "&")
    }

    static func strip(_ xml: String) -> String {
        var s = xml.replacingOccurrences(of: "<[^>]+>", with: "", options: .regularExpression)
        s = decodeEntities(s)
        s = s.replacingOccurrences(of: "[ \\t]+\\n", with: "\n", options: .regularExpression)
        s = s.replacingOccurrences(of: "\\n{3,}", with: "\n\n", options: .regularExpression)
        return s.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    private static func numberOf(_ name: String) -> Int {
        Int(name.filter(\.isNumber)) ?? 0
    }

    // MARK: Formate

    private static func docx(_ zip: ZipArchive) -> String? {
        guard var xml = zip.text("word/document.xml") else { return nil }
        xml = xml.replacingOccurrences(of: "</w:p>", with: "\n")
        xml = xml.replacingOccurrences(of: "<w:tab/>", with: "\t")
        xml = xml.replacingOccurrences(of: "<w:br/>", with: "\n")
        xml = xml.replacingOccurrences(of: "</w:tc>", with: "\t")
        xml = xml.replacingOccurrences(of: "</w:tr>", with: "\n")
        return strip(xml)
    }

    private static func pptx(_ zip: ZipArchive) -> String? {
        let slides = zip.entries.keys.filter { $0.hasPrefix("ppt/slides/slide") && $0.hasSuffix(".xml") }.sorted { numberOf($0) < numberOf($1) }
        var parts: [String] = []
        for (i, name) in slides.enumerated() {
            guard var xml = zip.text(name) else { continue }
            xml = xml.replacingOccurrences(of: "</a:p>", with: "\n")
            let t = strip(xml)
            if !t.isEmpty { parts.append("--- Folie \(i + 1) ---\n" + t) }
        }
        return parts.isEmpty ? nil : parts.joined(separator: "\n\n")
    }

    private static func xlsx(_ zip: ZipArchive) -> String? {
        var shared: [String] = []
        if let ss = zip.text("xl/sharedStrings.xml") {
            for si in matches("<si>([\\s\\S]*?)</si>", in: ss) {
                let parts = matches("<t[^>]*>([\\s\\S]*?)</t>", in: si[1]).map { $0[1] }
                shared.append(decodeEntities(parts.joined()))
            }
        }
        var sheetNames: [String] = []
        if let wb = zip.text("xl/workbook.xml") {
            sheetNames = matches("<sheet [^>]*name=\"([^\"]*)\"", in: wb).map { decodeEntities($0[1]) }
        }
        let sheets = zip.entries.keys.filter { $0.hasPrefix("xl/worksheets/sheet") && $0.hasSuffix(".xml") }.sorted { numberOf($0) < numberOf($1) }
        var out: [String] = []
        for (idx, name) in sheets.enumerated() {
            guard let xml = zip.text(name) else { continue }
            var lines: [String] = []
            for row in matches("<row\\b[^>]*>([\\s\\S]*?)</row>", in: xml).prefix(3000) {
                var cells: [Int: String] = [:]
                var maxCol = -1
                for c in matches("<c\\b([^>]*?)(?:/>|>([\\s\\S]*?)</c>)", in: row[1]) {
                    let attrs = c[1]
                    let body = c[2]
                    guard let ref = matches("r=\"([A-Z]+)[0-9]+\"", in: attrs).first?[1] else { continue }
                    var col = 0
                    for u in ref.unicodeScalars { col = col * 26 + Int(u.value) - 64 }
                    col -= 1
                    guard col >= 0, col < 60 else { continue }
                    let type = matches("t=\"([a-zA-Z]+)\"", in: attrs).first?[1] ?? ""
                    var value = ""
                    if type == "inlineStr" {
                        value = decodeEntities(matches("<t[^>]*>([\\s\\S]*?)</t>", in: body).map { $0[1] }.joined())
                    } else if let v = matches("<v>([\\s\\S]*?)</v>", in: body).first?[1] {
                        if type == "s", let n = Int(v), n >= 0, n < shared.count { value = shared[n] } else { value = decodeEntities(v) }
                    }
                    if !value.isEmpty { cells[col] = value.replacingOccurrences(of: "\n", with: " ") }
                    maxCol = max(maxCol, col)
                }
                if maxCol >= 0 { lines.append((0...maxCol).map { cells[$0] ?? "" }.joined(separator: " | ")) }
            }
            if !lines.isEmpty {
                let title = idx < sheetNames.count ? sheetNames[idx] : "Tabelle \(idx + 1)"
                out.append("--- \(title) ---\n" + lines.joined(separator: "\n"))
            }
        }
        return out.isEmpty ? nil : out.joined(separator: "\n\n")
    }

    private static func odf(_ zip: ZipArchive) -> String? {
        guard var xml = zip.text("content.xml") else { return nil }
        for (k, v) in ["</text:p>": "\n", "</text:h>": "\n", "<text:tab/>": "\t", "<text:line-break/>": "\n",
                       "</table:table-row>": "\n", "</table:table-cell>": "\t", "</draw:page>": "\n\n"] {
            xml = xml.replacingOccurrences(of: k, with: v)
        }
        return strip(xml)
    }
}

enum AttachmentAnalysis {
    /// Kurzbeschreibung für Tabellen (CSV/TSV): Zeilen und Spaltennamen.
    static func tableHint(_ text: String, ext: String) -> String? {
        guard ext == "csv" || ext == "tsv" else { return nil }
        let lines = text.split(whereSeparator: \.isNewline)
        guard let head = lines.first else { return nil }
        let sep: Character = ext == "tsv" ? "\t" : (head.contains(";") && !head.contains(",") ? ";" : ",")
        let cols = head.split(separator: sep, omittingEmptySubsequences: false).map { $0.trimmingCharacters(in: .whitespaces) }
        return "[Tabelle: \(max(0, lines.count - 1)) Datenzeilen, \(cols.count) Spalten: \(cols.prefix(30).joined(separator: ", "))]"
    }

    /// Motive und QR-/Barcodes eines Bildes (auf dem Gerät, ohne Netzwerk).
    static func analyzeImage(_ cg: CGImage) async -> String? {
        #if canImport(Vision)
        return await withCheckedContinuation { (cont: CheckedContinuation<String?, Never>) in
            DispatchQueue.global(qos: .userInitiated).async {
                var parts: [String] = []
                let handler = VNImageRequestHandler(cgImage: cg, options: [:])
                let classify = VNClassifyImageRequest()
                if (try? handler.perform([classify])) != nil {
                    let labels = (classify.results ?? []).filter { $0.confidence >= 0.4 }.prefix(5).map { $0.identifier.replacingOccurrences(of: "_", with: " ") }
                    if !labels.isEmpty { parts.append(labels.joined(separator: ", ")) }
                }
                let codes = VNDetectBarcodesRequest()
                if (try? handler.perform([codes])) != nil {
                    let payloads = (codes.results ?? []).compactMap { $0.payloadStringValue }
                    if !payloads.isEmpty { parts.append("Code: " + payloads.prefix(3).joined(separator: " | ")) }
                }
                cont.resume(returning: parts.isEmpty ? nil : parts.joined(separator: "; "))
            }
        }
        #else
        return nil
        #endif
    }

    /// PDF-Text; Seiten ohne Text (Scans) werden per Texterkennung gelesen (bis zu 25 Seiten).
    static func pdfText(_ data: Data) async -> (String, Int) {
        #if canImport(PDFKit) && canImport(UIKit)
        guard let doc = PDFDocument(data: data) else { return ("", 0) }
        var parts: [String] = []
        let n = doc.pageCount
        var ocrBudget = 25
        for i in 0..<min(n, 400) {
            guard let page = doc.page(at: i) else { continue }
            if let s = page.string?.trimmingCharacters(in: .whitespacesAndNewlines), !s.isEmpty {
                parts.append("--- Seite \(i + 1) ---\n" + s)
            } else if ocrBudget > 0 {
                ocrBudget -= 1
                let bounds = page.bounds(for: .mediaBox)
                let longest = max(bounds.width, bounds.height, 1)
                let scale = min(2.5, 1800 / longest)
                let size = CGSize(width: bounds.width * scale, height: bounds.height * scale)
                let img = page.thumbnail(of: size, for: .mediaBox)
                if let cg = img.cgImage, let t = await AttachmentProcessor.recognizeText(cg) {
                    parts.append("--- Seite \(i + 1) (Texterkennung) ---\n" + t)
                }
            }
        }
        return (parts.joined(separator: "\n\n"), n)
        #else
        return ("", 0)
        #endif
    }

    /// RTF in Reintext.
    static func rtfText(_ data: Data) -> String? {
        #if canImport(UIKit)
        let opts: [NSAttributedString.DocumentReadingOptionKey: Any] = [.documentType: NSAttributedString.DocumentType.rtf]
        guard let a = try? NSAttributedString(data: data, options: opts, documentAttributes: nil) else { return nil }
        let s = a.string.trimmingCharacters(in: .whitespacesAndNewlines)
        return s.isEmpty ? nil : s
        #else
        return nil
        #endif
    }
}
