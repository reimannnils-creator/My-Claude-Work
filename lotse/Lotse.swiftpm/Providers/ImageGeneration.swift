// ImageGeneration.swift – Bilderzeugung: Image Playground (auf dem Gerät) und Cloud-Bildmodelle.

import Foundation
#if canImport(UIKit)
import UIKit
#endif
#if canImport(ImagePlayground)
import ImagePlayground
#endif

enum ImageAspect: String, Codable, CaseIterable, Sendable {
    case square, portrait, landscape
    var label: String {
        switch self {
        case .square: return "Quadrat"
        case .portrait: return "Hochformat"
        case .landscape: return "Querformat"
        }
    }
    var symbol: String {
        switch self {
        case .square: return "square"
        case .portrait: return "rectangle.portrait"
        case .landscape: return "rectangle"
        }
    }
    var widthOverHeight: CGFloat {
        switch self {
        case .square: return 1
        case .portrait: return 2.0 / 3.0
        case .landscape: return 3.0 / 2.0
        }
    }
    var openAISize: String {
        switch self {
        case .square: return "1024x1024"
        case .portrait: return "1024x1536"
        case .landscape: return "1536x1024"
        }
    }
    var ratio: String {
        switch self {
        case .square: return "1:1"
        case .portrait: return "2:3"
        case .landscape: return "3:2"
        }
    }
}

struct ImageRequest: Sendable {
    var prompt: String
    var style: String? = nil
    var aspect: ImageAspect = .square
    /// Optionales Ausgangsbild zum Bearbeiten (nur Cloud).
    var sourceImage: Data? = nil
}

struct ImageResult: Sendable {
    var data: Data
    var mime: String
    var revisedPrompt: String? = nil
    /// Hinweis, z. B. wenn ein Ausweich-Modell verwendet wurde.
    var note: String? = nil
}

enum AppleImageStyles {
    static let all: [(id: String, label: String)] = [("illustration", "Illustration"), ("animation", "Animation"), ("sketch", "Skizze")]
}

/// Stile für Stable Diffusion im Bild-Studio (werden in ImagePrompting zu Prompt-Begriffen).
enum LocalImageStyles {
    static let all: [(id: String, label: String)] = [("photo", "Foto"), ("illustration", "Illustration"), ("painting", "Gemälde"),
                                                     ("watercolor", "Aquarell"), ("3d", "3D"), ("anime", "Anime"), ("pixel", "Pixel-Art")]
}

enum ImageGenerator {
    static func generate(_ r: ImageRequest, engine: ImageEngine, provider: ProviderConfig?, apiKey: String?, model: String) async throws -> ImageResult {
        switch engine {
        case .apple: return try await apple(r)
        case .local: return try await LocalImageEngine.generate(modelID: model, prompt: r.prompt, style: r.style)
        case .openai:
            let base = provider?.baseURL ?? ProviderKind.openai.defaultBaseURL
            return try await withModelFallback(model, engine: engine) { try await openAI(r, base: base, key: apiKey, model: $0) }
        case .gemini:
            let base = provider?.baseURL ?? ProviderKind.gemini.defaultBaseURL
            return try await withModelFallback(model, engine: engine) { try await gemini(r, base: base, key: apiKey, model: $0) }
        case .xai:
            let base = provider?.baseURL ?? ProviderKind.xai.defaultBaseURL
            return try await withModelFallback(model, engine: engine) { try await xai(r, base: base, key: apiKey, model: $0) }
        case .openrouter:
            let base = provider?.baseURL ?? ProviderKind.openrouter.defaultBaseURL
            return try await withModelFallback(model, engine: engine) { try await openRouter(r, base: base, key: apiKey, model: $0) }
        }
    }

    /// Bekannte Bildmodelle je Anbieter, neuestes zuerst (Stand November 2026).
    /// Kennt der Anbieter das eingestellte Modell nicht (mehr), probiert Lotse diese der Reihe nach.
    static func knownModels(_ engine: ImageEngine) -> [String] {
        switch engine {
        case .apple, .local: return []
        case .openai: return ["gpt-image-2", "gpt-image-1.5", "gpt-image-1"]
        case .gemini: return ["gemini-3.1-flash-image", "gemini-3.1-flash-image-preview", "gemini-3-pro-image", "gemini-2.5-flash-image"]
        case .xai: return ["grok-imagine-image", "grok-imagine-image-quality", "grok-2-image"]
        case .openrouter: return ["google/gemini-3.1-flash-image-preview", "google/gemini-3-pro-image-preview", "google/gemini-2.5-flash-image"]
        }
    }

    static func withModelFallback(_ model: String, engine: ImageEngine, _ run: (String) async throws -> ImageResult) async throws -> ImageResult {
        let chosen = model.trimmingCharacters(in: .whitespaces)
        let models = (chosen.isEmpty ? [] : [chosen]) + knownModels(engine).filter { $0 != chosen }
        for (i, m) in models.enumerated() {
            do {
                var res = try await run(m)
                if m != chosen, !chosen.isEmpty { res.note = "„\(chosen)“ war nicht verfügbar – erstellt mit \(m)." }
                return res
            } catch ProviderError.http(let code, let msg) where i < models.count - 1 && Self.looksLikeUnknownModel(code: code, message: msg) {
                AppLog.shared.add("Bildmodell \(m) nicht verfügbar (\(code)) – versuche \(models[i + 1])")
            }
        }
        throw ProviderError.unavailable("Kein Bildmodell verfügbar.")
    }

    static func looksLikeUnknownModel(code: Int, message: String) -> Bool {
        if code == 404 { return true }
        let m = message.lowercased()
        guard code == 400 || code == 403 || code == 422 else { return false }
        return m.contains("model") && (m.contains("not found") || m.contains("does not exist") || m.contains("not exist") || m.contains("invalid") || m.contains("not supported") || m.contains("unknown") || m.contains("access"))
    }

    // MARK: Apple Image Playground

    static var appleAvailable: Bool {
        #if canImport(ImagePlayground)
        if #available(iOS 18.4, *) { return ImageCreatorSupport.supported }
        #endif
        return false
    }

    static func apple(_ r: ImageRequest) async throws -> ImageResult {
        #if canImport(ImagePlayground) && canImport(UIKit)
        if #available(iOS 18.4, *) {
            do {
                let creator = try await ImageCreator()
                let wanted: ImagePlaygroundStyle
                switch r.style ?? "illustration" {
                case "animation": wanted = .animation
                case "sketch": wanted = .sketch
                default: wanted = .illustration
                }
                let style = creator.availableStyles.contains(wanted) ? wanted : (creator.availableStyles.first ?? wanted)
                let concept: ImagePlaygroundConcept = r.prompt.count > 140
                    ? .extracted(from: r.prompt, title: nil)
                    : .text(r.prompt)
                for try await created in creator.images(for: [concept], style: style, limit: 1) {
                    let img = UIImage(cgImage: created.cgImage)
                    if let d = img.pngData() { return ImageResult(data: d, mime: "image/png") }
                }
                throw ProviderError.unavailable("Image Playground hat kein Bild geliefert.")
            } catch let e as ProviderError {
                throw e
            } catch {
                let d = String(describing: error)
                if d.contains("notSupported") { throw ProviderError.unavailable("Image Playground wird auf diesem Gerät nicht unterstützt.") }
                if d.contains("unavailable") { throw ProviderError.unavailable("Image Playground ist nicht bereit (Apple Intelligence aktivieren und Modelle laden lassen).") }
                if d.contains("face") || d.contains("Face") { throw ProviderError.unavailable("Image Playground erzeugt keine Bilder echter Personen aus dieser Beschreibung.") }
                if d.contains("Language") || d.contains("language") { throw ProviderError.unavailable("Image Playground versteht diese Sprache nicht – versuche es auf Englisch.") }
                throw ProviderError.unavailable("Image Playground: \(error.localizedDescription)")
            }
        }
        #endif
        throw ProviderError.unavailable("Image Playground benötigt iOS 18.4 und Apple Intelligence.")
    }

    // MARK: Cloud

    /// Bildformat an den ersten Bytes erkennen (Anbieter liefern PNG, JPEG oder WebP).
    static func sniffMime(_ d: Data) -> String {
        let b = [UInt8](d.prefix(12))
        if b.count >= 4, b[0] == 0x89, b[1] == 0x50 { return "image/png" }
        if b.count >= 3, b[0] == 0xFF, b[1] == 0xD8 { return "image/jpeg" }
        if b.count >= 12, b[8] == 0x57, b[9] == 0x45, b[10] == 0x42, b[11] == 0x50 { return "image/webp" }
        return "image/png"
    }

    private static func decodeDataURL(_ s: String) -> (Data, String)? {
        guard s.hasPrefix("data:"), let comma = s.firstIndex(of: ",") else { return nil }
        let header = s[s.index(s.startIndex, offsetBy: 5)..<comma]
        let mime = header.split(separator: ";").first.map(String.init) ?? "image/png"
        guard let d = Data(base64Encoded: String(s[s.index(after: comma)...])) else { return nil }
        return (d, mime)
    }

    static func openAI(_ r: ImageRequest, base: String, key: String?, model: String) async throws -> ImageResult {
        guard let key, !key.isEmpty else { throw ProviderError.missingKey("OpenAI") }
        let b = base.trimmingCharacters(in: CharacterSet(charactersIn: "/"))
        if let src = r.sourceImage {
            // Bearbeiten: multipart/form-data
            let boundary = "lotse-\(UUID().uuidString)"
            var body = Data()
            func field(_ name: String, _ value: String) {
                body.append(Data("--\(boundary)\r\nContent-Disposition: form-data; name=\"\(name)\"\r\n\r\n\(value)\r\n".utf8))
            }
            field("model", model)
            field("prompt", r.prompt)
            field("size", r.aspect.openAISize)
            body.append(Data("--\(boundary)\r\nContent-Disposition: form-data; name=\"image[]\"; filename=\"bild.png\"\r\nContent-Type: image/png\r\n\r\n".utf8))
            body.append(src)
            body.append(Data("\r\n--\(boundary)--\r\n".utf8))
            guard let url = URL(string: b + "/images/edits") else { throw ProviderError.invalidURL(b) }
            var req = URLRequest(url: url)
            req.httpMethod = "POST"
            req.setValue("Bearer \(key)", forHTTPHeaderField: "Authorization")
            req.setValue("multipart/form-data; boundary=\(boundary)", forHTTPHeaderField: "Content-Type")
            req.httpBody = body
            req.timeoutInterval = 300
            let j = try await HTTP.json(req)
            guard let b64 = j["data"]?[0]?["b64_json"]?.string, let d = Data(base64Encoded: b64) else {
                throw ProviderError.decoding("kein Bild in der Antwort")
            }
            return ImageResult(data: d, mime: Self.sniffMime(d))
        }
        var body: [String: JSONValue] = ["model": .string(model), "prompt": .string(r.prompt), "n": 1, "size": .string(r.aspect.openAISize)]
        if model.hasPrefix("dall-e") {
            body["response_format"] = "b64_json"
            if model == "dall-e-3" && r.aspect != .square { body["size"] = r.aspect == .portrait ? "1024x1792" : "1792x1024" }
        }
        var auto = body
        auto["size"] = "auto"
        let reqs = try [JSONValue.object(body), .object(auto)].map { v -> URLRequest in
            var req = try HTTP.request(b + "/images/generations", headers: ["Authorization": "Bearer \(key)"], body: v)
            req.timeoutInterval = 300
            return req
        }
        let j = try await HTTP.json(variants: reqs)
        if let b64 = j["data"]?[0]?["b64_json"]?.string, let d = Data(base64Encoded: b64) {
            return ImageResult(data: d, mime: Self.sniffMime(d), revisedPrompt: j["data"]?[0]?["revised_prompt"]?.string)
        }
        if let u = j["data"]?[0]?["url"]?.string, let url = URL(string: u) {
            let (d, _) = try await HTTP.session.data(from: url)
            return ImageResult(data: d, mime: "image/png")
        }
        throw ProviderError.decoding("kein Bild in der Antwort")
    }

    static func gemini(_ r: ImageRequest, base: String, key: String?, model: String) async throws -> ImageResult {
        guard let key, !key.isEmpty else { throw ProviderError.missingKey("Google Gemini") }
        let b = base.trimmingCharacters(in: CharacterSet(charactersIn: "/"))
        var parts: [JSONValue] = []
        if let src = r.sourceImage { parts.append(["inline_data": ["mime_type": "image/png", "data": .string(src.base64)]]) }
        var hinted = parts
        hinted.append(["text": .string(r.aspect == .square ? r.prompt : r.prompt + " (Seitenverhältnis \(r.aspect.ratio))")])
        parts.append(["text": .string(r.prompt)])
        // 1. Wahl: echtes Seitenverhältnis über imageConfig; Ausweich: Hinweis im Text
        let precise: JSONValue = ["contents": [["parts": .array(parts)]],
                                  "generationConfig": ["responseModalities": ["TEXT", "IMAGE"], "imageConfig": ["aspectRatio": .string(r.aspect.ratio)]]]
        let simple: JSONValue = ["contents": [["parts": .array(hinted)]],
                                 "generationConfig": ["responseModalities": ["TEXT", "IMAGE"]]]
        let reqs = try [precise, simple].map { v -> URLRequest in
            var req = try HTTP.request("\(b)/models/\(model):generateContent", headers: ["x-goog-api-key": key], body: v)
            req.timeoutInterval = 300
            return req
        }
        let j = try await HTTP.json(variants: reqs)
        for p in j["candidates"]?[0]?["content"]?["parts"]?.array ?? [] {
            let inline = p["inlineData"] ?? p["inline_data"]
            if let b64 = inline?["data"]?.string, let d = Data(base64Encoded: b64) {
                return ImageResult(data: d, mime: inline?["mimeType"]?.string ?? inline?["mime_type"]?.string ?? "image/png")
            }
        }
        let reason = j["candidates"]?[0]?["finishReason"]?.string ?? j["promptFeedback"]?["blockReason"]?.string ?? "unbekannt"
        throw ProviderError.unavailable("Gemini hat kein Bild geliefert (\(reason)).")
    }

    static func xai(_ r: ImageRequest, base: String, key: String?, model: String) async throws -> ImageResult {
        guard let key, !key.isEmpty else { throw ProviderError.missingKey("xAI") }
        let b = base.trimmingCharacters(in: CharacterSet(charactersIn: "/"))
        let plain: [String: JSONValue] = ["model": .string(model), "prompt": .string(r.prompt), "n": 1, "response_format": "b64_json"]
        var shaped = plain
        shaped["aspect_ratio"] = .string(r.aspect.ratio)
        let bodies: [JSONValue] = r.aspect == .square ? [.object(plain)] : [.object(shaped), .object(plain)]
        let reqs = try bodies.map { v -> URLRequest in
            var req = try HTTP.request(b + "/images/generations", headers: ["Authorization": "Bearer \(key)"], body: v)
            req.timeoutInterval = 300
            return req
        }
        let j = try await HTTP.json(variants: reqs)
        if let b64 = j["data"]?[0]?["b64_json"]?.string, let d = Data(base64Encoded: b64) {
            return ImageResult(data: d, mime: Self.sniffMime(d), revisedPrompt: j["data"]?[0]?["revised_prompt"]?.string)
        }
        if let u = j["data"]?[0]?["url"]?.string, let url = URL(string: u) {
            let (d, _) = try await HTTP.session.data(from: url)
            return ImageResult(data: d, mime: Self.sniffMime(d))
        }
        throw ProviderError.decoding("kein Bild in der Antwort")
    }

    static func openRouter(_ r: ImageRequest, base: String, key: String?, model: String) async throws -> ImageResult {
        guard let key, !key.isEmpty else { throw ProviderError.missingKey("OpenRouter") }
        let b = base.trimmingCharacters(in: CharacterSet(charactersIn: "/"))
        var content: [JSONValue] = [["type": "text", "text": .string(r.prompt)]]
        if let src = r.sourceImage { content.append(["type": "image_url", "image_url": ["url": .string("data:image/png;base64,\(src.base64)")]]) }
        let plain: [String: JSONValue] = ["model": .string(model), "messages": [["role": "user", "content": .array(content)]], "modalities": ["image", "text"]]
        var shaped = plain
        shaped["image_config"] = ["aspect_ratio": .string(r.aspect.ratio)]
        let bodies: [JSONValue] = r.aspect == .square ? [.object(plain)] : [.object(shaped), .object(plain)]
        let reqs = try bodies.map { v -> URLRequest in
            var req = try HTTP.request(b + "/chat/completions", headers: ["Authorization": "Bearer \(key)", "X-Title": "Lotse"], body: v)
            req.timeoutInterval = 300
            return req
        }
        let j = try await HTTP.json(variants: reqs)
        let msg = j["choices"]?[0]?["message"]
        for img in msg?["images"]?.array ?? [] {
            if let u = img["image_url"]?["url"]?.string, let res = decodeDataURL(u) { return ImageResult(data: res.0, mime: res.1) }
        }
        throw ProviderError.unavailable("Das Modell hat kein Bild geliefert.")
    }
}

// MARK: - Prompt-Aufbereitung für die Bildmodelle auf dem Gerät

/// Ursache der blassen, farblosen Bilder (neben dem SDXL-Faktor in LocalImageEngine):
/// Stable Diffusion liest Prompts mit CLIP, das nur Englisch versteht und nur etwa 75 Token auswertet.
/// Deutsche Wünsche kamen bisher unverändert an und ergaben graue, verwaschene Motive; Farb- und
/// Qualitätsangaben fehlten ganz. Hier wird übersetzt, gekürzt und um Farbe und Qualität ergänzt.
enum ImagePrompting {
    private static let germanMarkers = ["ä", "ö", "ü", "ß", " der ", " die ", " das ", " und ", " ein ", " eine ", " einen ", " einem ", " einer ",
                                        " mit ", " im ", " auf ", " von ", " zeichne", " male ", " erstelle", " bild ", " bitte", " ich ", " vor "]

    static func isLikelyEnglish(_ s: String) -> Bool {
        let p = " " + s.lowercased().replacingOccurrences(of: "\n", with: " ") + " "
        return !germanMarkers.contains { p.contains($0) }
    }

    private static let monoWords = ["black and white", "monochrome", "grayscale", "greyscale", "pencil", "sketch", "charcoal", "schwarz-weiß", "skizze", "bleistift"]

    static func wantsMonochrome(_ s: String) -> Bool {
        let low = s.lowercased()
        return monoWords.contains { low.contains($0) }
    }

    /// Stilbegriffe (Werkzeug-Argument „style“) in Stable-Diffusion-Sprache.
    private static let styleTerms: [(key: String, text: String)] = [
        ("foto", "professional photograph, natural vivid colors, sharp focus"),
        ("photo", "professional photograph, natural vivid colors, sharp focus"),
        ("aquarell", "watercolor painting, bright translucent colors"),
        ("watercolor", "watercolor painting, bright translucent colors"),
        ("öl", "oil painting, rich saturated colors, visible brush strokes"),
        ("painting", "oil painting, rich saturated colors, visible brush strokes"),
        ("3d", "3d render, vibrant colors, soft global illumination"),
        ("anime", "anime style, vibrant colors, cel shading"),
        ("pixel", "pixel art, colorful, 16-bit"),
        ("animation", "3d animation film still, vibrant colors, soft lighting"),
        ("comic", "comic illustration, bold outlines, vibrant colors"),
        ("illustration", "colorful digital illustration, vibrant palette, clean shapes"),
        ("sketch", "detailed pencil sketch"),
        ("skizze", "detailed pencil sketch")
    ]

    /// Motiv zuerst, dann Stil, Farbe und Qualität. Lange Prompts werden gekürzt, damit die Zusätze noch gelesen werden.
    static func forStableDiffusion(_ prompt: String, style: String?) -> String {
        var p = prompt.trimmingCharacters(in: .whitespacesAndNewlines)
        let words = p.split(whereSeparator: { $0 == " " || $0 == "\n" })
        if words.count > 45 { p = words.prefix(45).joined(separator: " ") }
        let s = (style ?? "").lowercased()
        var extras: [String] = []
        if !s.isEmpty, let term = styleTerms.first(where: { s.contains($0.key) })?.text { extras.append(term) }
        if !wantsMonochrome(p + " " + s) { extras.append("vibrant colors, rich color palette") }
        extras.append("highly detailed, beautiful lighting, sharp focus, high quality")
        return p + ", " + extras.joined(separator: ", ")
    }

    static func negative(for promptAndStyle: String) -> String {
        var parts = ["lowres", "low quality", "worst quality", "blurry", "jpeg artifacts", "deformed", "disfigured", "bad anatomy",
                     "extra limbs", "watermark", "text", "signature", "nsfw"]
        if !wantsMonochrome(promptAndStyle) {
            parts.insert(contentsOf: ["monochrome", "grayscale", "desaturated", "washed out", "dull colors", "low contrast"], at: 0)
        }
        return parts.joined(separator: ", ")
    }

    /// Nicht-englische Wünsche für Stable Diffusion und Image Playground übersetzen
    /// (Apple-Modell bevorzugt, sonst das schnelle Modell; ohne Sprachmodell ein kleines Wörterbuch).
    @MainActor
    static func prepare(_ prompt: String, engine: ImageEngine, current: ModelRef?, store: AppStore) async -> String {
        guard engine == .local || engine == .apple, !isLikelyEnglish(prompt) else { return prompt }
        var model: ModelRef? = AppleIntelligence.isAvailable ? .apple : Backends.resolve(hint: .fast, current: current, store: store)
        // kein lokales Sprachmodell neben Stable Diffusion laden – zusammen sprengt das den Arbeitsspeicher
        if engine == .local, model?.isLocal == true { model = nil }
        if let model {
            let target = engine == .local ? "Stable Diffusion (only English, short and concrete)" : "Apple Image Playground (short, clear, no real people)"
            if let raw = try? await Backends.complete(model: model, system: Prompts.imageEnhancer, user: "Target model: \(target)\nIdea: \(prompt)",
                                                     store: store, maxTokens: 300, temperature: 0.4),
               let p = parsePrompt(raw) {
                return p
            }
        }
        return glossary(prompt)
    }

    static func parsePrompt(_ raw: String) -> String? {
        guard let s = raw.firstIndex(of: "{"), let e = raw.lastIndex(of: "}"), s < e,
              let j = JSONValue.parse(String(raw[s...e])),
              let p = j["prompt"]?.string?.trimmingCharacters(in: .whitespacesAndNewlines), !p.isEmpty else { return nil }
        return p
    }

    /// Notlösung ohne Sprachmodell: häufige Bildwörter Wort für Wort übersetzen, Füllwörter weglassen.
    static func glossary(_ prompt: String) -> String {
        let drop: Set<String> = ["bitte", "zeichne", "zeichnen", "male", "malen", "erstelle", "erstellen", "erzeuge", "erzeugen", "mach", "mache",
                                 "mir", "ein", "eine", "einen", "einem", "einer", "der", "die", "das", "den", "dem", "des", "bild", "foto", "von", "vom", "zum", "zur"]
        let words: [String: String] = [
            "und": "and", "mit": "with", "im": "in the", "in": "in", "auf": "on", "unter": "under", "über": "above", "vor": "in front of", "hinter": "behind",
            "neben": "next to", "am": "at the", "bei": "at", "aus": "made of", "ohne": "without",
            "hund": "dog", "katze": "cat", "pferd": "horse", "vogel": "bird", "fisch": "fish", "fuchs": "fox", "bär": "bear", "löwe": "lion", "drache": "dragon",
            "einhorn": "unicorn", "qualle": "jellyfish", "wal": "whale", "eule": "owl", "schmetterling": "butterfly", "hase": "rabbit",
            "mann": "man", "frau": "woman", "kind": "child", "kinder": "children", "mädchen": "girl", "junge": "boy", "roboter": "robot", "ritter": "knight",
            "haus": "house", "häuser": "houses", "stadt": "city", "dorf": "village", "burg": "castle", "schloss": "castle", "turm": "tower", "leuchtturm": "lighthouse",
            "brücke": "bridge", "straße": "street", "auto": "car", "zug": "train", "schiff": "ship", "boot": "boat", "flugzeug": "airplane", "rakete": "rocket",
            "wald": "forest", "baum": "tree", "bäume": "trees", "blume": "flower", "blumen": "flowers", "wiese": "meadow", "garten": "garden", "berg": "mountain",
            "berge": "mountains", "see": "lake", "meer": "sea", "ozean": "ocean", "strand": "beach", "insel": "island", "fluss": "river", "wüste": "desert",
            "himmel": "sky", "wolken": "clouds", "sonne": "sun", "mond": "moon", "sterne": "stars", "weltall": "outer space", "planet": "planet",
            "regen": "rain", "schnee": "snow", "nebel": "fog", "gewitter": "thunderstorm", "winter": "winter", "sommer": "summer", "herbst": "autumn", "frühling": "spring",
            "sonnenuntergang": "sunset", "sonnenaufgang": "sunrise", "abendlicht": "evening light", "nacht": "night", "morgen": "morning", "abend": "evening",
            "rot": "red", "rote": "red", "roter": "red", "rotes": "red", "blau": "blue", "blaue": "blue", "blauer": "blue", "blaues": "blue", "grün": "green", "grüne": "green",
            "gelb": "yellow", "gelbe": "yellow", "orange": "orange", "lila": "purple", "rosa": "pink", "bunt": "colorful", "bunte": "colorful", "bunter": "colorful",
            "golden": "golden", "goldene": "golden", "schwarz": "black", "weiß": "white", "klein": "small", "kleine": "small", "kleiner": "small", "groß": "big",
            "große": "big", "großer": "big", "alt": "old", "alte": "old", "alter": "old", "schön": "beautiful", "schöne": "beautiful", "süß": "cute", "süße": "cute",
            "fröhlich": "happy", "dunkel": "dark", "hell": "bright", "magisch": "magical", "futuristisch": "futuristic", "gemütlich": "cozy", "fliegend": "flying",
            "fliegt": "flying", "schwimmt": "swimming", "läuft": "running", "sitzt": "sitting", "spielt": "playing", "liest": "reading", "lächelt": "smiling",
            "aquarell": "watercolor", "ölgemälde": "oil painting", "zeichnung": "drawing", "comic": "comic", "realistisch": "photorealistic", "logo": "logo"
        ]
        var out: [String] = []
        for raw in prompt.split(whereSeparator: { $0 == " " || $0 == "\n" || $0 == "," }) {
            let w = raw.lowercased().trimmingCharacters(in: .punctuationCharacters)
            if w.isEmpty || drop.contains(w) { continue }
            out.append(words[w] ?? w)
        }
        let joined = out.joined(separator: " ")
        return joined.isEmpty ? prompt : joined
    }
}

#if canImport(ImagePlayground)
@available(iOS 18.4, *)
enum ImageCreatorSupport {
    static var supported: Bool { ImagePlaygroundViewController.isAvailable }
}
#endif
