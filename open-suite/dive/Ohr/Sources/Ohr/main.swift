import AVFoundation
import FluidAudio
import Foundation

// Hilfsprogramm von Wirbel. Bekommt Ton über die Standardeingabe, antwortet mit einer Zeile je Anfrage.
// Paket: Nummer (UInt32), Anzahl Werte (UInt32), dann Float32 mit 16 kHz. Nichts wird gespeichert.
// ohr <modellordner> [wörter mit | getrennt]            läuft als Dienst
// ohr <modellordner> <wörter> --dateien a.aiff b.aiff   zum Messen

setvbuf(stdout, nil, _IOLBF, 0)
let args = CommandLine.arguments
guard args.count > 1 else { print("Aufruf: ohr <modellordner> [wörter] [--dateien …]"); exit(2) }
let folder = URL(fileURLWithPath: args[1]), words = args.count > 2 ? args[2].split(separator: "|").map(String.init) : []

func say(_ o: [String: Any]) {
    if let d = try? JSONSerialization.data(withJSONObject: o, options: [.sortedKeys, .withoutEscapingSlashes]) { print(String(decoding: d, as: UTF8.self)) }
}

let begun = Date()
var shown = -1
let models = try await AsrModels.downloadAndLoad(to: folder, version: .ultra) { p in
    let now = Int(p.fractionCompleted * 100)
    if now / 5 != shown / 5 { shown = now; say(["laden": now]) }
}
let asr = AsrManager(config: .default)
try await asr.loadModels(models)
let weight = Float(ProcessInfo.processInfo.environment["OHR_GEWICHT"] ?? "")
if !words.isEmpty { await asr.setCustomVocabulary(words.map { CustomVocabularyTerm(text: $0, weight: weight) }) }
let layers = await asr.decoderLayerCount

func hear(_ samples: [Float]) async -> (String, Double, Int) {
    let t = Date()
    // Unter 1 s hört das Modell schlechter, darum hinten und vorne etwas Stille.
    var s = [Float](repeating: 0, count: 3200) + samples + [Float](repeating: 0, count: 4800)
    if s.count < 24_000 { s += [Float](repeating: 0, count: 24_000 - s.count) }
    var state = TdtDecoderState.make(decoderLayers: layers)
    guard let r = try? await asr.transcribe(s, decoderState: &state, language: .german) else { return ("", 0, 0) }
    return (r.text, Double(r.confidence), Int(Date().timeIntervalSince(t) * 1000))
}
_ = await hear([Float](repeating: 0, count: 16_000)) // einmal warmlaufen
say(["bereit": Int(Date().timeIntervalSince(begun) * 1000)])

if let i = args.firstIndex(of: "--dateien") {
    for path in args[(i + 1)...] {
        let samples = try AudioConverter().resampleAudioFile(URL(fileURLWithPath: path))
        let (text, sure, ms) = await hear(samples)
        say(["datei": (path as NSString).lastPathComponent, "text": text, "sicher": (sure * 100).rounded() / 100, "ms": ms])
    }
    exit(0)
}

let input = FileHandle.standardInput
func read(_ n: Int) -> Data? {
    var d = Data()
    while d.count < n { let part = input.readData(ofLength: n - d.count); if part.isEmpty { return nil }; d.append(part) }
    return d
}
while let head = read(8) {
    let id = head.withUnsafeBytes { $0.loadUnaligned(as: UInt32.self) }, n = Int(head.withUnsafeBytes { $0.loadUnaligned(fromByteOffset: 4, as: UInt32.self) })
    guard n <= 16_000 * 60, let body = read(n * 4) else { break }
    let samples = body.withUnsafeBytes { p in (0..<n).map { p.loadUnaligned(fromByteOffset: $0 * 4, as: Float.self) } }
    let (text, sure, ms) = await hear(samples)
    say(["id": Int(id), "text": text, "sicher": sure, "ms": ms])
}
