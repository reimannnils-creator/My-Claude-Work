import Foundation

// ============================================================================
// Natürliche Stimmen aus der Cloud (v3). Mit eigenem Schlüssel:
//  - OpenAI   (gpt-4o-mini-tts, Stimme z. B. „coral“; Schlüssel = der OpenAI-Schlüssel der KI-Einstellungen)
//  - Gemini   (gemini-2.5-flash-preview-tts, Stimme z. B. „Kore“; Schlüssel = der Gemini-Schlüssel)
//  - ElevenLabs (eleven_multilingual_v2; eigener Schlüssel, Keychain-Konto „elevenlabs“)
// Jede Antwort wird im Cache-Ordner gespeichert: dasselbe Wort kommt beim zweiten Mal ohne Netz und sofort.
// Bei Fehlern (kein Netz, kein Schlüssel, Limit) spricht SpeechService mit der besten Gerätestimme weiter.
// ============================================================================

enum CloudVoiceProvider: String, CaseIterable, Identifiable, Codable {
    case device, openai, gemini, elevenlabs, max
    var id: String { rawValue }
    var title: String {
        switch self {
        case .device: return "Gerät (offline)"
        case .openai: return "OpenAI"
        case .gemini: return "Google Gemini"
        case .elevenlabs: return "ElevenLabs"
        case .max: return "Max-Stimme (ElevenLabs, im Abo)"
        }
    }
    /// Stimmen zur Auswahl (Name, wie ihn der Anbieter erwartet).
    var voices: [String] {
        switch self {
        case .device: return []
        case .openai: return ["coral", "nova", "shimmer", "sage", "alloy", "ash", "ballad", "echo", "fable", "onyx", "verse"]
        case .gemini: return ["Kore", "Puck", "Aoede", "Leda", "Charon", "Fenrir", "Zephyr", "Orus"]
        case .elevenlabs: return ["21m00Tcm4TlvDq8ikWAM"]
        case .max: return []   // kommen vom Max-Server (MaxCloud.voices)
        }
    }
    var defaultVoice: String { return voices.first ?? "" }
    /// Keychain-Konto des Schlüssels.
    var keyAccount: String {
        switch self {
        case .device: return ""
        case .openai: return BYOKProvider.openai.rawValue
        case .gemini: return BYOKProvider.gemini.rawValue
        case .elevenlabs: return "elevenlabs"
        case .max: return ""
        }
    }
}

struct CloudVoiceSettings: Codable, Equatable {
    var provider: CloudVoiceProvider = .device
    var voice: String = ""
    /// Sprechanweisung (nur OpenAI): Stil der Stimme.
    var style: String = "Sprich freundlich, warm und natürlich wie eine gute Nachhilfelehrerin. Fremdwörter deutlich und in der richtigen Aussprache der Sprache."

    static let storageKey = "bettervok.cloudvoice"
    static func load() -> CloudVoiceSettings {
        guard let d = UserDefaults.standard.data(forKey: storageKey),
              let s = try? JSONDecoder().decode(CloudVoiceSettings.self, from: d) else { return CloudVoiceSettings() }
        return s
    }
    func save() {
        if let d = try? JSONEncoder().encode(self) { UserDefaults.standard.set(d, forKey: Self.storageKey) }
    }
}

enum CloudVoiceError: LocalizedError {
    case noKey, http(Int, String), empty
    var errorDescription: String? {
        switch self {
        case .noKey: return "Für diese Stimme ist kein Schlüssel gespeichert."
        case .http(let c, let s): return "Die Stimme hat nicht geantwortet (\(c)): \(s)"
        case .empty: return "Die Stimme hat keinen Ton geliefert."
        }
    }
}

enum CloudVoice {

    @MainActor static func hasKey(_ p: CloudVoiceProvider) -> Bool {
        if p == .device { return true }
        if p == .max { return MaxCloud.shared.isReady }
        return !(KeychainStore.read(account: p.keyAccount) ?? "").isEmpty
    }

    static func saveElevenLabsKey(_ key: String) {
        let k = key.trimmingCharacters(in: .whitespacesAndNewlines)
        if k.isEmpty { KeychainStore.remove(account: "elevenlabs") } else { KeychainStore.save(k, account: "elevenlabs") }
    }

    // MARK: Cache

    static func cacheDir() -> URL {
        let base = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first ?? FileManager.default.temporaryDirectory
        let dir = base.appendingPathComponent("tts", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir
    }

    /// FNV-1a 64 Bit: stabiler Dateiname je Text, Stimme, Sprache.
    static func hash(_ s: String) -> String {
        var h: UInt64 = 0xcbf29ce484222325
        for b in s.utf8 { h ^= UInt64(b); h = h &* 0x100000001b3 }
        return String(h, radix: 16)
    }

    static func cacheURL(text: String, lang: String?, settings: CloudVoiceSettings) -> URL {
        let ext = settings.provider == .gemini ? "wav" : "mp3"
        let key = "\(settings.provider.rawValue)|\(settings.voice)|\(lang ?? "")|\(settings.style.count)|\(text)"
        return cacheDir().appendingPathComponent(hash(key) + "." + ext)
    }

    /// Audiodatei für den Text (aus dem Cache oder frisch geladen).
    static func audio(for text: String, lang: String?, settings: CloudVoiceSettings) async throws -> URL {
        let url = cacheURL(text: text, lang: lang, settings: settings)
        if FileManager.default.fileExists(atPath: url.path) { return url }
        if settings.provider == .max {
            // Max-Guthaben: der Server spricht mit ElevenLabs, die App hat keinen Schlüssel.
            let data = try await MaxCloud.shared.speech(text: text, voice: settings.voice, lang: lang)
            if data.count < 200 { throw CloudVoiceError.empty }
            try data.write(to: url, options: .atomic)
            trimCache()
            return url
        }
        guard let key = KeychainStore.read(account: settings.provider.keyAccount), !key.isEmpty else { throw CloudVoiceError.noKey }
        let voice = settings.voice.isEmpty ? settings.provider.defaultVoice : settings.voice
        let data: Data
        switch settings.provider {
        case .device, .max: throw CloudVoiceError.empty
        case .openai: data = try await openAI(text, voice: voice, style: settings.style, key: key)
        case .gemini: data = try await gemini(text, voice: voice, key: key)
        case .elevenlabs: data = try await elevenLabs(text, voice: voice, key: key)
        }
        if data.count < 200 { throw CloudVoiceError.empty }
        try data.write(to: url, options: .atomic)
        trimCache()
        return url
    }

    /// Cache klein halten: höchstens 600 Dateien, älteste zuerst weg.
    static func trimCache() {
        let fm = FileManager.default
        guard let files = try? fm.contentsOfDirectory(at: cacheDir(), includingPropertiesForKeys: [.contentModificationDateKey]) else { return }
        if files.count <= 600 { return }
        let sorted = files.sorted {
            let a = (try? $0.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate) ?? Date.distantPast
            let b = (try? $1.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate) ?? Date.distantPast
            return a < b
        }
        for f in sorted.prefix(files.count - 500) { try? fm.removeItem(at: f) }
    }

    // MARK: Anbieter

    private static func post(_ url: URL, headers: [String: String], body: [String: Any], timeout: Double = 20) async throws -> Data {
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.timeoutInterval = timeout
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        for (k, v) in headers { req.setValue(v, forHTTPHeaderField: k) }
        req.httpBody = try JSONSerialization.data(withJSONObject: body)
        let (data, resp) = try await URLSession.shared.data(for: req)
        let code = (resp as? HTTPURLResponse)?.statusCode ?? 0
        if code < 200 || code >= 300 {
            let msg = String(data: data.prefix(300), encoding: .utf8) ?? ""
            throw CloudVoiceError.http(code, msg)
        }
        return data
    }

    static func openAI(_ text: String, voice: String, style: String, key: String) async throws -> Data {
        var base = UserDefaults.standard.string(forKey: "bettervok.byok.openai.url") ?? "https://api.openai.com/v1"
        if base.isEmpty { base = "https://api.openai.com/v1" }
        guard let url = URL(string: base.trimmingCharacters(in: CharacterSet(charactersIn: "/")) + "/audio/speech") else { throw CloudVoiceError.empty }
        return try await post(url, headers: ["Authorization": "Bearer \(key)"], body: [
            "model": "gpt-4o-mini-tts", "voice": voice, "input": text, "instructions": style, "response_format": "mp3"
        ])
    }

    static func gemini(_ text: String, voice: String, key: String) async throws -> Data {
        guard let url = URL(string: "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent") else { throw CloudVoiceError.empty }
        let body: [String: Any] = [
            "contents": [["parts": [["text": text]]]],
            "generationConfig": [
                "responseModalities": ["AUDIO"],
                "speechConfig": ["voiceConfig": ["prebuiltVoiceConfig": ["voiceName": voice]]]
            ]
        ]
        let data = try await post(url, headers: ["x-goog-api-key": key], body: body, timeout: 30)
        guard let obj = try JSONSerialization.jsonObject(with: data) as? [String: Any],
              let cands = obj["candidates"] as? [[String: Any]],
              let content = cands.first?["content"] as? [String: Any],
              let parts = content["parts"] as? [[String: Any]],
              let inline = parts.first?["inlineData"] as? [String: Any],
              let b64 = inline["data"] as? String,
              let pcm = Data(base64Encoded: b64) else { throw CloudVoiceError.empty }
        var rate = 24_000
        if let mime = inline["mimeType"] as? String, let r = mime.components(separatedBy: "rate=").last.flatMap({ Int($0) }) { rate = r }
        return wav(pcm16: pcm, sampleRate: rate)
    }

    static func elevenLabs(_ text: String, voice: String, key: String) async throws -> Data {
        guard let url = URL(string: "https://api.elevenlabs.io/v1/text-to-speech/\(voice)?output_format=mp3_44100_128") else { throw CloudVoiceError.empty }
        return try await post(url, headers: ["xi-api-key": key, "Accept": "audio/mpeg"], body: [
            "text": text, "model_id": "eleven_multilingual_v2",
            "voice_settings": ["stability": 0.45, "similarity_boost": 0.8, "style": 0.25, "use_speaker_boost": true]
        ])
    }

    /// 16-Bit-PCM (mono) in eine WAV-Datei packen.
    static func wav(pcm16: Data, sampleRate: Int) -> Data {
        var d = Data()
        func u32(_ v: UInt32) { var x = v.littleEndian; d.append(Data(bytes: &x, count: 4)) }
        func u16(_ v: UInt16) { var x = v.littleEndian; d.append(Data(bytes: &x, count: 2)) }
        d.append(contentsOf: Array("RIFF".utf8)); u32(UInt32(36 + pcm16.count)); d.append(contentsOf: Array("WAVE".utf8))
        d.append(contentsOf: Array("fmt ".utf8)); u32(16); u16(1); u16(1); u32(UInt32(sampleRate)); u32(UInt32(sampleRate * 2)); u16(2); u16(16)
        d.append(contentsOf: Array("data".utf8)); u32(UInt32(pcm16.count)); d.append(pcm16)
        return d
    }
}
