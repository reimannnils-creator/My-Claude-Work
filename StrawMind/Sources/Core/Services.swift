import Foundation
import AVFoundation
import Speech
import UserNotifications
import CoreImage
import CoreImage.CIFilterBuiltins
import UIKit

// MARK: - Diktieren (auf dem Gerät, ohne Server)

@MainActor
@Observable
final class Dictation {
    var isRecording = false
    var transcript = ""
    var error: String?

    private let engine = AVAudioEngine()
    private var request: SFSpeechAudioBufferRecognitionRequest?
    private var task: SFSpeechRecognitionTask?
    private let recognizer = SFSpeechRecognizer(locale: Locale(identifier: "de-DE"))

    func toggle() async {
        if isRecording { stop() } else { await start() }
    }

    func start() async {
        error = nil
        let speech = await withCheckedContinuation { (c: CheckedContinuation<SFSpeechRecognizerAuthorizationStatus, Never>) in
            SFSpeechRecognizer.requestAuthorization { c.resume(returning: $0) }
        }
        guard speech == .authorized else { error = "Bitte erlaube die Spracherkennung in den Einstellungen."; return }
        let mic = await AVAudioApplication.requestRecordPermission()
        guard mic else { error = "Bitte erlaube den Zugriff aufs Mikrofon."; return }
        guard let recognizer, recognizer.isAvailable else { error = "Spracherkennung ist gerade nicht verfügbar."; return }

        do {
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.record, mode: .measurement, options: .duckOthers)
            try session.setActive(true, options: .notifyOthersOnDeactivation)
            let req = SFSpeechAudioBufferRecognitionRequest()
            req.shouldReportPartialResults = true
            if recognizer.supportsOnDeviceRecognition { req.requiresOnDeviceRecognition = true }
            request = req
            transcript = ""
            let input = engine.inputNode
            let format = input.outputFormat(forBus: 0)
            input.removeTap(onBus: 0)
            input.installTap(onBus: 0, bufferSize: 1024, format: format) { buffer, _ in
                req.append(buffer)
            }
            engine.prepare()
            try engine.start()
            isRecording = true
            task = recognizer.recognitionTask(with: req) { [weak self] result, err in
                let text = result?.bestTranscription.formattedString
                let final = result?.isFinal ?? false
                Task { @MainActor in
                    guard let self else { return }
                    if let text { self.transcript = text }
                    if err != nil || final { self.stop() }
                }
            }
        } catch {
            self.error = "Aufnahme konnte nicht starten: \(error.localizedDescription)"
            stop()
        }
    }

    func stop() {
        guard isRecording || task != nil else { return }
        engine.stop()
        engine.inputNode.removeTap(onBus: 0)
        request?.endAudio()
        task?.finish()
        task = nil
        request = nil
        isRecording = false
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    }
}

// MARK: - Vorlesen und Abspielen

@MainActor
@Observable
final class Speaker: NSObject, AVSpeechSynthesizerDelegate {
    static let shared = Speaker()
    var speakingId: String?
    private let synth = AVSpeechSynthesizer()
    private var player: AVPlayer?
    var playingURL: String?

    override init() {
        super.init()
        synth.delegate = self
    }

    func speak(_ text: String, id: String) {
        if speakingId == id { stop(); return }
        stop()
        let clean = text.replacingOccurrences(of: #"[*_`#>|]"#, with: "", options: .regularExpression)
        let u = AVSpeechUtterance(string: clean)
        u.voice = AVSpeechSynthesisVoice(language: "de-DE")
        u.rate = AVSpeechUtteranceDefaultSpeechRate * 1.02
        try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .spokenAudio)
        synth.speak(u)
        speakingId = id
    }

    func play(url: String) {
        if playingURL == url { stop(); return }
        stop()
        MusicPlayer.shared.stop()
        guard let u = URL(string: url) else { return }
        try? AVAudioSession.sharedInstance().setCategory(.playback)
        player = AVPlayer(url: u)
        player?.play()
        playingURL = url
    }

    func stop() {
        synth.stopSpeaking(at: .immediate)
        player?.pause()
        player = nil
        speakingId = nil
        playingURL = nil
    }

    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
        Task { @MainActor in self.speakingId = nil }
    }
}

// MARK: - Timer und Mitteilungen

enum Notifier {
    static func requestPermission() async -> Bool {
        (try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge])) ?? false
    }

    static func schedule(id: String, title: String, body: String, after seconds: TimeInterval) async {
        // Im Demo-Modus (Bildschirmfotos) keine Berechtigungsabfrage auslösen.
        if ProcessInfo.processInfo.arguments.contains("-SMDemo") { return }
        guard await requestPermission() else { return }
        let content = UNMutableNotificationContent()
        content.title = title
        content.body = body
        content.sound = .default
        let trigger = UNTimeIntervalNotificationTrigger(timeInterval: max(1, seconds), repeats: false)
        try? await UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: id, content: content, trigger: trigger))
    }

    static func cancel(id: String) {
        UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: [id])
    }
}

// MARK: - QR-Codes

enum QRCode {
    static func image(for text: String, scale: CGFloat = 12) -> UIImage? {
        let filter = CIFilter.qrCodeGenerator()
        filter.message = Data(text.utf8)
        filter.correctionLevel = "M"
        guard let output = filter.outputImage?.transformed(by: CGAffineTransform(scaleX: scale, y: scale)) else { return nil }
        let context = CIContext()
        guard let cg = context.createCGImage(output, from: output.extent) else { return nil }
        return UIImage(cgImage: cg)
    }
}

// MARK: - Wetter (Open-Meteo, ohne Schlüssel)

struct WeatherNow: Sendable, Hashable {
    var place: String
    var temperature: Double
    var code: Int
    var wind: Double
    var daily: [WeatherDay]
}

struct WeatherDay: Sendable, Hashable, Identifiable {
    var id: String { date }
    var date: String
    var max: Double
    var min: Double
    var code: Int
}

enum WeatherService {
    static func load(city: String) async throws -> WeatherNow {
        var g = URLComponents(string: "https://geocoding-api.open-meteo.com/v1/search")!
        g.queryItems = [URLQueryItem(name: "name", value: city), URLQueryItem(name: "count", value: "1"), URLQueryItem(name: "language", value: "de")]
        let (gd, _) = try await URLSession.shared.data(from: g.url!)
        let geo = try JSONDecoder().decode(JSONValue.self, from: gd)
        let hit = geo["results"][0]
        guard let lat = hit["latitude"].double, let lon = hit["longitude"].double else {
            throw APIError(status: 404, message: "Ort „\(city)“ nicht gefunden.", code: "geo")
        }
        return try await load(lat: lat, lon: lon, place: hit["name"].string ?? city)
    }

    static func load(lat: Double, lon: Double, place: String) async throws -> WeatherNow {
        var f = URLComponents(string: "https://api.open-meteo.com/v1/forecast")!
        f.queryItems = [
            URLQueryItem(name: "latitude", value: String(lat)), URLQueryItem(name: "longitude", value: String(lon)),
            URLQueryItem(name: "current", value: "temperature_2m,weather_code,wind_speed_10m"),
            URLQueryItem(name: "daily", value: "temperature_2m_max,temperature_2m_min,weather_code"),
            URLQueryItem(name: "timezone", value: "auto"), URLQueryItem(name: "forecast_days", value: "7"),
        ]
        let (fd, _) = try await URLSession.shared.data(from: f.url!)
        let w = try JSONDecoder().decode(JSONValue.self, from: fd)
        let d = w["daily"]
        let days = d["time"].array.enumerated().map { i, t in
            WeatherDay(date: t.string ?? "", max: d["temperature_2m_max"][i].double ?? 0, min: d["temperature_2m_min"][i].double ?? 0, code: d["weather_code"][i].int ?? 0)
        }
        return WeatherNow(place: place, temperature: w["current"]["temperature_2m"].double ?? 0, code: w["current"]["weather_code"].int ?? 0, wind: w["current"]["wind_speed_10m"].double ?? 0, daily: days)
    }

    static func symbol(_ code: Int) -> String {
        switch code {
        case 0: return "sun.max.fill"
        case 1, 2: return "cloud.sun.fill"
        case 3: return "cloud.fill"
        case 45, 48: return "cloud.fog.fill"
        case 51...57: return "cloud.drizzle.fill"
        case 61...67, 80...82: return "cloud.rain.fill"
        case 71...77, 85, 86: return "cloud.snow.fill"
        case 95...99: return "cloud.bolt.rain.fill"
        default: return "cloud.fill"
        }
    }

    static func text(_ code: Int) -> String {
        switch code {
        case 0: return "Klar"
        case 1: return "Überwiegend klar"
        case 2: return "Teils bewölkt"
        case 3: return "Bedeckt"
        case 45, 48: return "Nebel"
        case 51...57: return "Nieselregen"
        case 61...67: return "Regen"
        case 71...77: return "Schnee"
        case 80...82: return "Schauer"
        case 85, 86: return "Schneeschauer"
        case 95...99: return "Gewitter"
        default: return "Wechselhaft"
        }
    }
}

// MARK: - Dateien laden (für Vorschau und Teilen)

enum FileLoader {
    /// Holt eine Datei aus StrawCloud (signierter Link) und legt sie lokal ab.
    static func download(fileId: String? = nil, fileUri: String? = nil, url: String? = nil, name: String) async throws -> URL {
        var remote = url
        if remote == nil {
            var body: [String: Any] = [:]
            if let fileId { body["file_id"] = fileId }
            if let fileUri { body["file_uri"] = fileUri }
            remote = try await API.shared.call("files/sign", body)["url"].string
        }
        guard let remote, let u = URL(string: remote) else { throw APIError(status: 404, message: "Datei nicht gefunden.", code: "file") }
        let (data, _) = try await URLSession.shared.data(from: u)
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent("StrawMind", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        let local = dir.appendingPathComponent(name.isEmpty ? "datei" : name)
        try data.write(to: local, options: .atomic)
        return local
    }

    static func writeTemp(_ text: String, name: String) -> URL? {
        let local = FileManager.default.temporaryDirectory.appendingPathComponent(name)
        do { try text.write(to: local, atomically: true, encoding: .utf8); return local } catch { return nil }
    }
}
