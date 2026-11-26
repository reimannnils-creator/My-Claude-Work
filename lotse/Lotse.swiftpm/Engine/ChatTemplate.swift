// ChatTemplate.swift – Chat-Formate der lokalen Modelle (ChatML, Llama 3, Gemma, Phi, Mistral).
// Rollen-Marker werden als Spezial-Token eingefügt, Nutzertext nie als Steuer-Token
// interpretiert (Schutz vor Prompt-Injection).

import Foundation

struct ChatTurn {
    enum Role: String { case system, user, assistant, tool }
    var role: Role
    var content: String
}

enum ChatFamily: String {
    case chatml, llama3, gemma, phi3, mistral, deepseek

    static func detect(gguf: GGUFFile) -> ChatFamily {
        let tpl = gguf.string("tokenizer.chat_template") ?? ""
        // DeepSeek-R1-Destillate (Qwen- und Llama-Basis) nutzen eigene Rollen-Marker mit Vollbreiten-Strichen.
        if tpl.contains("<｜User｜>") && tpl.contains("<｜Assistant｜>") { return .deepseek }
        if tpl.contains("<|im_start|>") { return .chatml }
        if tpl.contains("<|start_header_id|>") { return .llama3 }
        if tpl.contains("<start_of_turn>") { return .gemma }
        if tpl.contains("<|user|>") && tpl.contains("<|end|>") { return .phi3 }
        if tpl.contains("[INST]") { return .mistral }
        switch gguf.architecture {
        case "gemma3", "gemma2", "gemma": return .gemma
        case "qwen2", "qwen3", "smollm3": return .chatml
        case "phi3": return .phi3
        default:
            if gguf.metadata["tokenizer.ggml.tokens"]?.stringArray?.contains("<|start_header_id|>") == true { return .llama3 }
            return .chatml
        }
    }

    var displayName: String {
        switch self {
        case .chatml: return "ChatML"
        case .llama3: return "Llama 3"
        case .gemma: return "Gemma"
        case .phi3: return "Phi"
        case .mistral: return "Mistral"
        case .deepseek: return "DeepSeek"
        }
    }

    /// Text-Marker, an denen die Ausgabe zusätzlich gestoppt wird.
    var stopStrings: [String] {
        switch self {
        case .chatml: return ["<|im_end|>", "<|im_start|>"]
        case .llama3: return ["<|eot_id|>", "<|start_header_id|>"]
        case .gemma: return ["<end_of_turn>", "<start_of_turn>"]
        case .phi3: return ["<|end|>", "<|user|>"]
        case .mistral: return ["</s>", "[INST]"]
        case .deepseek: return ["<｜end▁of▁sentence｜>", "<｜User｜>"]
        }
    }

    /// Baut den Prompt. `thinking`: nil = Modellstandard, false = Denken abschalten (Qwen3).
    func build(system: String?, turns: [ChatTurn], thinkingSupported: Bool, thinking: Bool?) -> [PromptPiece] {
        var p: [PromptPiece] = []
        switch self {
        case .chatml:
            if let system, !system.isEmpty {
                p += [.special("<|im_start|>"), .text("system\n" + system), .special("<|im_end|>"), .text("\n")]
            }
            for t in turns {
                switch t.role {
                case .tool:
                    p += [.special("<|im_start|>"), .text("user\n<tool_response>\n" + t.content + "\n</tool_response>"), .special("<|im_end|>"), .text("\n")]
                case .system:
                    p += [.special("<|im_start|>"), .text("system\n" + t.content), .special("<|im_end|>"), .text("\n")]
                default:
                    p += [.special("<|im_start|>"), .text(t.role.rawValue + "\n" + t.content), .special("<|im_end|>"), .text("\n")]
                }
            }
            p += [.special("<|im_start|>"), .text("assistant\n")]
            if thinkingSupported && thinking == false {
                p += [.special("<think>"), .text("\n\n"), .special("</think>"), .text("\n\n")]
            }
        case .llama3:
            if let system, !system.isEmpty {
                p += [.special("<|start_header_id|>"), .text("system"), .special("<|end_header_id|>"), .text("\n\n" + system), .special("<|eot_id|>")]
            }
            for t in turns {
                let role = t.role == .tool ? "ipython" : t.role.rawValue
                p += [.special("<|start_header_id|>"), .text(role), .special("<|end_header_id|>"), .text("\n\n" + t.content), .special("<|eot_id|>")]
            }
            p += [.special("<|start_header_id|>"), .text("assistant"), .special("<|end_header_id|>"), .text("\n\n")]
        case .gemma:
            var first = true
            for t in turns {
                let role = t.role == .assistant ? "model" : "user"
                var content = t.content
                if t.role == .tool { content = "Ergebnis des Werkzeugs:\n" + content }
                if first, t.role == .user, let system, !system.isEmpty { content = system + "\n\n" + content }
                first = false
                p += [.special("<start_of_turn>"), .text(role + "\n" + content), .special("<end_of_turn>"), .text("\n")]
            }
            if first, let system, !system.isEmpty {
                p += [.special("<start_of_turn>"), .text("user\n" + system), .special("<end_of_turn>"), .text("\n")]
            }
            p += [.special("<start_of_turn>"), .text("model\n")]
        case .phi3:
            if let system, !system.isEmpty {
                p += [.special("<|system|>"), .text("\n" + system), .special("<|end|>"), .text("\n")]
            }
            for t in turns {
                let tag = t.role == .assistant ? "<|assistant|>" : "<|user|>"
                p += [.special(tag), .text("\n" + t.content), .special("<|end|>"), .text("\n")]
            }
            p += [.special("<|assistant|>"), .text("\n")]
        case .mistral:
            var pendingSystem = system ?? ""
            for t in turns {
                if t.role == .assistant {
                    p += [.text(t.content), .special("</s>")]
                } else {
                    var content = t.content
                    if !pendingSystem.isEmpty { content = pendingSystem + "\n\n" + content; pendingSystem = "" }
                    p += [.special("[INST]"), .text(" " + content + " "), .special("[/INST]")]
                }
            }
        case .deepseek:
            // Format der R1-Destillate: System-Text vorn, dann <｜User｜>…<｜Assistant｜>…<｜end▁of▁sentence｜>
            if let system, !system.isEmpty { p += [.text(system)] }
            for t in turns {
                switch t.role {
                case .assistant:
                    p += [.special("<｜Assistant｜>"), .text(t.content), .special("<｜end▁of▁sentence｜>")]
                case .tool:
                    p += [.special("<｜User｜>"), .text("<tool_response>\n" + t.content + "\n</tool_response>")]
                default:
                    p += [.special("<｜User｜>"), .text(t.content)]
                }
            }
            p += [.special("<｜Assistant｜>")]
        }
        return p
    }
}

