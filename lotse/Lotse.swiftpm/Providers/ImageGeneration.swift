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
}

enum AppleImageStyles {
    static let all: [(id: String, label: String)] = [("illustration", "Illustration"), ("animation", "Animation"), ("sketch", "Skizze")]
}

enum ImageGenerator {
    static func generate(_ r: ImageRequest, engine: ImageEngine, provider: ProviderConfig?, apiKey: String?, model: String) async throws -> ImageResult {
        switch engine {
        case .apple: return try await apple(r)
        case .openai: return try await openAI(r, base: provider?.baseURL ?? ProviderKind.openai.defaultBaseURL, key: apiKey, model: model)
        case .gemini: return try await gemini(r, base: provider?.baseURL ?? ProviderKind.gemini.defaultBaseURL, key: apiKey, model: model)
        case .xai: return try await xai(r, base: provider?.baseURL ?? ProviderKind.xai.defaultBaseURL, key: apiKey, model: model)
        case .openrouter: return try await openRouter(r, base: provider?.baseURL ?? ProviderKind.openrouter.defaultBaseURL, key: apiKey, model: model)
        }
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
            return ImageResult(data: d, mime: "image/png")
        }
        var body: [String: JSONValue] = ["model": .string(model), "prompt": .string(r.prompt), "n": 1, "size": .string(r.aspect.openAISize)]
        if model.hasPrefix("dall-e") {
            body["response_format"] = "b64_json"
            if model == "dall-e-3" && r.aspect != .square { body["size"] = r.aspect == .portrait ? "1024x1792" : "1792x1024" }
        }
        var req = try HTTP.request(b + "/images/generations", headers: ["Authorization": "Bearer \(key)"], body: .object(body))
        req.timeoutInterval = 300
        let j = try await HTTP.json(req)
        if let b64 = j["data"]?[0]?["b64_json"]?.string, let d = Data(base64Encoded: b64) {
            return ImageResult(data: d, mime: "image/png", revisedPrompt: j["data"]?[0]?["revised_prompt"]?.string)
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
        var text = r.prompt
        if r.aspect != .square { text += " (Seitenverhältnis \(r.aspect.ratio))" }
        parts.append(["text": .string(text)])
        let body: JSONValue = ["contents": [["parts": .array(parts)]],
                               "generationConfig": ["responseModalities": ["TEXT", "IMAGE"]]]
        var req = try HTTP.request("\(b)/models/\(model):generateContent", headers: ["x-goog-api-key": key], body: body)
        req.timeoutInterval = 300
        let j = try await HTTP.json(req)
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
        let body: JSONValue = ["model": .string(model), "prompt": .string(r.prompt), "n": 1, "response_format": "b64_json"]
        var req = try HTTP.request(b + "/images/generations", headers: ["Authorization": "Bearer \(key)"], body: body)
        req.timeoutInterval = 300
        let j = try await HTTP.json(req)
        if let b64 = j["data"]?[0]?["b64_json"]?.string, let d = Data(base64Encoded: b64) {
            return ImageResult(data: d, mime: "image/jpeg", revisedPrompt: j["data"]?[0]?["revised_prompt"]?.string)
        }
        if let u = j["data"]?[0]?["url"]?.string, let url = URL(string: u) {
            let (d, _) = try await HTTP.session.data(from: url)
            return ImageResult(data: d, mime: "image/jpeg")
        }
        throw ProviderError.decoding("kein Bild in der Antwort")
    }

    static func openRouter(_ r: ImageRequest, base: String, key: String?, model: String) async throws -> ImageResult {
        guard let key, !key.isEmpty else { throw ProviderError.missingKey("OpenRouter") }
        let b = base.trimmingCharacters(in: CharacterSet(charactersIn: "/"))
        var content: [JSONValue] = [["type": "text", "text": .string(r.prompt)]]
        if let src = r.sourceImage { content.append(["type": "image_url", "image_url": ["url": .string("data:image/png;base64,\(src.base64)")]]) }
        let body: JSONValue = ["model": .string(model), "messages": [["role": "user", "content": .array(content)]], "modalities": ["image", "text"]]
        var req = try HTTP.request(b + "/chat/completions", headers: ["Authorization": "Bearer \(key)", "X-Title": "Lotse"], body: body)
        req.timeoutInterval = 300
        let j = try await HTTP.json(req)
        let msg = j["choices"]?[0]?["message"]
        for img in msg?["images"]?.array ?? [] {
            if let u = img["image_url"]?["url"]?.string, let res = decodeDataURL(u) { return ImageResult(data: res.0, mime: res.1) }
        }
        throw ProviderError.unavailable("Das Modell hat kein Bild geliefert.")
    }
}

#if canImport(ImagePlayground)
@available(iOS 18.4, *)
enum ImageCreatorSupport {
    static var supported: Bool { ImagePlaygroundViewController.isAvailable }
}
#endif
