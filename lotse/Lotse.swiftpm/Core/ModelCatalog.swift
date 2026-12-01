// ModelCatalog.swift – empfohlene lokale Modelle (geprüfte Dateinamen und Größen von Hugging Face)
// sowie Anzeigenamen und Favoriten für Cloud-Modelle.

import Foundation

struct CatalogModel: Identifiable, Equatable {
    var id: String
    var name: String
    var publisher: String
    var params: String
    var quant: String
    var repo: String
    var filename: String
    var sizeBytes: Int
    var license: String
    var summary: String
    var tags: [String]
    var recommended = false
    /// 1.4: „llama“ = nur über llama.cpp lauffähig (neue Architektur/Quantisierung)
    var engine: String? = nil

    var url: URL { URL(string: "https://huggingface.co/\(repo)/resolve/main/\(filename)")! }
}

enum ModelCatalog {
    static let local: [CatalogModel] = [
        // 1.4: geprüft auf Hugging Face am 01.12.2026 – prism-ml/Ternary-Bonsai-2.5-27B-GGUF, Apache 2.0,
        // Datei Ternary-Bonsai-2.5-27B-PTQ1_0.gguf mit 5.993.834.848 Byte (ternär, 1,76 Bit je Gewicht, Basis Qwen3.8-27B).
        CatalogModel(id: "bonsai-2.5-27b-ptq1", name: "Ternary Bonsai 2.5 27B", publisher: "PrismML", params: "27 Mrd.", quant: "PTQ1_0 (ternär)",
                     repo: "prism-ml/Ternary-Bonsai-2.5-27B-GGUF", filename: "Ternary-Bonsai-2.5-27B-PTQ1_0.gguf", sizeBytes: 5_993_834_848,
                     license: "Apache 2.0", summary: "Ein 27-Milliarden-Modell in nur 6 GB: ternäre Gewichte (−1, 0, +1), gebaut für Agenten und Werkzeuge, denkt vor der Antwort. Läuft über llama.cpp und braucht ein Gerät mit viel Arbeitsspeicher (ab etwa 12 GB); auf kleineren Geräten wird es abgelehnt oder sehr langsam.",
                     tags: ["Denken", "Werkzeuge"], engine: "llama"),
        CatalogModel(id: "qwen3-1.7b-q4km", name: "Qwen3 1.7B", publisher: "Alibaba Qwen", params: "1,7 Mrd.", quant: "Q4_K_M",
                     repo: "unsloth/Qwen3-1.7B-GGUF", filename: "Qwen3-1.7B-Q4_K_M.gguf", sizeBytes: 1_107_409_472,
                     license: "Apache 2.0", summary: "Bester Allrounder für das iPad: gutes Deutsch, kann denken und Werkzeuge aufrufen (Bilder, Rechner).",
                     tags: ["Denken", "Werkzeuge"], recommended: true),
        CatalogModel(id: "qwen3-0.6b-q8", name: "Qwen3 0.6B", publisher: "Alibaba Qwen", params: "0,6 Mrd.", quant: "Q8_0",
                     repo: "Qwen/Qwen3-0.6B-GGUF", filename: "Qwen3-0.6B-Q8_0.gguf", sizeBytes: 639_446_688,
                     license: "Apache 2.0", summary: "Winzig und sehr schnell. Für einfache Fragen, Umformulieren und Tests.",
                     tags: ["Denken", "Schnell"]),
        CatalogModel(id: "qwen3-4b-2507-q4km", name: "Qwen3 4B Instruct 2507", publisher: "Alibaba Qwen", params: "4 Mrd.", quant: "Q4_K_M",
                     repo: "unsloth/Qwen3-4B-Instruct-2507-GGUF", filename: "Qwen3-4B-Instruct-2507-Q4_K_M.gguf", sizeBytes: 2_497_281_120,
                     license: "Apache 2.0", summary: "Deutlich klüger, langsamer. Gute Wahl für längere Texte, wenn genug Speicher frei ist.",
                     tags: ["Werkzeuge", "Stark"]),
        CatalogModel(id: "llama-3.2-1b-q4km", name: "Llama 3.2 1B Instruct", publisher: "Meta", params: "1,2 Mrd.", quant: "Q4_K_M",
                     repo: "bartowski/Llama-3.2-1B-Instruct-GGUF", filename: "Llama-3.2-1B-Instruct-Q4_K_M.gguf", sizeBytes: 807_694_464,
                     license: "Llama 3.2 Community", summary: "Schnell und freundlich, solide für Alltagsfragen.",
                     tags: ["Schnell"]),
        CatalogModel(id: "llama-3.2-3b-q4km", name: "Llama 3.2 3B Instruct", publisher: "Meta", params: "3,2 Mrd.", quant: "Q4_K_M",
                     repo: "bartowski/Llama-3.2-3B-Instruct-GGUF", filename: "Llama-3.2-3B-Instruct-Q4_K_M.gguf", sizeBytes: 2_019_377_696,
                     license: "Llama 3.2 Community", summary: "Ausgewogen, gutes Textverständnis.",
                     tags: ["Ausgewogen"]),
        CatalogModel(id: "gemma-3-1b-q4km", name: "Gemma 3 1B", publisher: "Google", params: "1 Mrd.", quant: "Q4_K_M",
                     repo: "unsloth/gemma-3-1b-it-GGUF", filename: "gemma-3-1b-it-Q4_K_M.gguf", sizeBytes: 806_058_272,
                     license: "Gemma Terms", summary: "Kompakt, mehrsprachig, angenehmer Schreibstil.",
                     tags: ["Mehrsprachig"]),
        CatalogModel(id: "gemma-3-4b-q4km", name: "Gemma 3 4B", publisher: "Google", params: "4 Mrd.", quant: "Q4_K_M",
                     repo: "unsloth/gemma-3-4b-it-GGUF", filename: "gemma-3-4b-it-Q4_K_M.gguf", sizeBytes: 2_489_894_016,
                     license: "Gemma Terms", summary: "Sehr gutes Deutsch und Schreiben, braucht viel Speicher.",
                     tags: ["Mehrsprachig", "Stark"]),
        CatalogModel(id: "qwen2.5-1.5b-q4km", name: "Qwen2.5 1.5B Instruct", publisher: "Alibaba Qwen", params: "1,5 Mrd.", quant: "Q4_K_M",
                     repo: "Qwen/Qwen2.5-1.5B-Instruct-GGUF", filename: "qwen2.5-1.5b-instruct-q4_k_m.gguf", sizeBytes: 1_117_320_736,
                     license: "Apache 2.0", summary: "Bewährt und zuverlässig, ohne Denkmodus.",
                     tags: ["Werkzeuge"]),
        CatalogModel(id: "smollm2-1.7b-q4km", name: "SmolLM2 1.7B Instruct", publisher: "Hugging Face", params: "1,7 Mrd.", quant: "Q4_K_M",
                     repo: "bartowski/SmolLM2-1.7B-Instruct-GGUF", filename: "SmolLM2-1.7B-Instruct-Q4_K_M.gguf", sizeBytes: 1_055_609_824,
                     license: "Apache 2.0", summary: "Offen trainiert, stark auf Englisch.",
                     tags: ["Englisch"]),
        CatalogModel(id: "smollm3-3b-q4km", name: "SmolLM3 3B", publisher: "Hugging Face", params: "3 Mrd.", quant: "Q4_K_M",
                     repo: "unsloth/SmolLM3-3B-GGUF", filename: "SmolLM3-3B-Q4_K_M.gguf", sizeBytes: 1_915_306_528,
                     license: "Apache 2.0", summary: "Mehrsprachig (inkl. Deutsch) mit Denkmodus.",
                     tags: ["Mehrsprachig"]),

        // Neu in 1.1 – kleine Helfer
        CatalogModel(id: "gemma-3-270m-q8", name: "Gemma 3 270M", publisher: "Google", params: "0,27 Mrd.", quant: "Q8_0",
                     repo: "unsloth/gemma-3-270m-it-GGUF", filename: "gemma-3-270m-it-Q8_0.gguf", sizeBytes: 291_546_144,
                     license: "Gemma Terms", summary: "Winzig und blitzschnell. Für kurze Antworten, Umformulieren und Tests – nicht für schwierige Aufgaben.",
                     tags: ["Schnell"]),
        CatalogModel(id: "smollm2-360m-q8", name: "SmolLM2 360M Instruct", publisher: "Hugging Face", params: "0,36 Mrd.", quant: "Q8_0",
                     repo: "bartowski/SmolLM2-360M-Instruct-GGUF", filename: "SmolLM2-360M-Instruct-Q8_0.gguf", sizeBytes: 386_405_280,
                     license: "Apache 2.0", summary: "Sehr klein, offen trainiert, vor allem für Englisch. Läuft auch auf älteren Geräten.",
                     tags: ["Schnell", "Englisch"]),

        // Neu in 1.1 – stark für unterwegs
        CatalogModel(id: "qwen3-4b-thinking-2507-q4km", name: "Qwen3 4B Thinking 2507", publisher: "Alibaba Qwen", params: "4 Mrd.", quant: "Q4_K_M",
                     repo: "unsloth/Qwen3-4B-Thinking-2507-GGUF", filename: "Qwen3-4B-Thinking-2507-Q4_K_M.gguf", sizeBytes: 2_497_281_152,
                     license: "Apache 2.0", summary: "Denkt immer erst nach, bevor es antwortet. Gut für Logik, Mathe und knifflige Aufgaben; die Antwort dauert dafür länger.",
                     tags: ["Denken", "Stark"]),
        CatalogModel(id: "qwen2.5-coder-7b-q4km", name: "Qwen2.5 Coder 7B Instruct", publisher: "Alibaba Qwen", params: "7,6 Mrd.", quant: "Q4_K_M",
                     repo: "bartowski/Qwen2.5-Coder-7B-Instruct-GGUF", filename: "Qwen2.5-Coder-7B-Instruct-Q4_K_M.gguf", sizeBytes: 4_683_074_336,
                     license: "Apache 2.0", summary: "Spezialist fürs Programmieren: schreibt, erklärt und repariert Code in vielen Sprachen. Groß – braucht viel freien Speicher.",
                     tags: ["Code", "Groß"]),
        CatalogModel(id: "mistral-7b-v0.3-q4km", name: "Mistral 7B Instruct v0.3", publisher: "Mistral AI", params: "7,2 Mrd.", quant: "Q4_K_M",
                     repo: "bartowski/Mistral-7B-Instruct-v0.3-GGUF", filename: "Mistral-7B-Instruct-v0.3-Q4_K_M.gguf", sizeBytes: 4_372_812_000,
                     license: "Apache 2.0", summary: "Der europäische Klassiker, gute Texte und solides Deutsch. Groß – langsamer als kleine Modelle.",
                     tags: ["Mehrsprachig", "Groß"]),

        // Neu in 1.1 – groß und langsam, dafür besonders klug
        CatalogModel(id: "qwen3-8b-q4km", name: "Qwen3 8B", publisher: "Alibaba Qwen", params: "8,2 Mrd.", quant: "Q4_K_M",
                     repo: "unsloth/Qwen3-8B-GGUF", filename: "Qwen3-8B-Q4_K_M.gguf", sizeBytes: 5_027_784_512,
                     license: "Apache 2.0", summary: "Sehr gutes Deutsch, Denkmodus und Werkzeuge. Deutlich klüger als die kleinen Modelle, braucht aber ca. 5 GB und rechnet merklich langsamer.",
                     tags: ["Denken", "Groß"]),
        CatalogModel(id: "qwen2.5-7b-q4km", name: "Qwen2.5 7B Instruct", publisher: "Alibaba Qwen", params: "7,6 Mrd.", quant: "Q4_K_M",
                     repo: "bartowski/Qwen2.5-7B-Instruct-GGUF", filename: "Qwen2.5-7B-Instruct-Q4_K_M.gguf", sizeBytes: 4_683_074_240,
                     license: "Apache 2.0", summary: "Zuverlässiger Allrounder ohne Denkmodus, stark bei Texten und Werkzeugen. Groß und langsamer.",
                     tags: ["Werkzeuge", "Groß"]),
        CatalogModel(id: "llama-3.1-8b-q4km", name: "Llama 3.1 8B Instruct", publisher: "Meta", params: "8 Mrd.", quant: "Q4_K_M",
                     repo: "bartowski/Meta-Llama-3.1-8B-Instruct-GGUF", filename: "Meta-Llama-3.1-8B-Instruct-Q4_K_M.gguf", sizeBytes: 4_920_739_232,
                     license: "Llama 3.1 Community", summary: "Metas bewährtes Modell: ausgewogen, gute Allgemeinbildung, lange Texte. Groß und langsamer.",
                     tags: ["Ausgewogen", "Groß"]),
        CatalogModel(id: "hermes-3-llama-3.1-8b-q4km", name: "Hermes 3 (Llama 3.1 8B)", publisher: "Nous Research", params: "8 Mrd.", quant: "Q4_K_M",
                     repo: "NousResearch/Hermes-3-Llama-3.1-8B-GGUF", filename: "Hermes-3-Llama-3.1-8B.Q4_K_M.gguf", sizeBytes: 4_920_733_824,
                     license: "Llama 3.1 Community", summary: "Auf Anweisungen, Rollenspiel und Werkzeugaufrufe trainiert. Groß und langsamer.",
                     tags: ["Werkzeuge", "Groß"]),
        CatalogModel(id: "gemma-3-12b-q4km", name: "Gemma 3 12B", publisher: "Google", params: "12 Mrd.", quant: "Q4_K_M",
                     repo: "unsloth/gemma-3-12b-it-GGUF", filename: "gemma-3-12b-it-Q4_K_M.gguf", sizeBytes: 7_300_778_336,
                     license: "Gemma Terms", summary: "Googles starkes Mittelklasse-Modell mit hervorragendem Deutsch. Sehr groß (7,3 GB): läuft nur mit viel freiem Speicher und braucht Geduld.",
                     tags: ["Mehrsprachig", "Sehr groß"]),
        CatalogModel(id: "qwen2.5-14b-q4km", name: "Qwen2.5 14B Instruct", publisher: "Alibaba Qwen", params: "14,7 Mrd.", quant: "Q4_K_M",
                     repo: "bartowski/Qwen2.5-14B-Instruct-GGUF", filename: "Qwen2.5-14B-Instruct-Q4_K_M.gguf", sizeBytes: 8_988_110_976,
                     license: "Apache 2.0", summary: "Sehr starke Antworten, auch bei langen Aufgaben. Mit 9 GB für die meisten Geräte an der Grenze – rechnet sehr langsam.",
                     tags: ["Stark", "Sehr groß"]),
        CatalogModel(id: "qwen3-14b-q4km", name: "Qwen3 14B", publisher: "Alibaba Qwen", params: "14,8 Mrd.", quant: "Q4_K_M",
                     repo: "unsloth/Qwen3-14B-GGUF", filename: "Qwen3-14B-Q4_K_M.gguf", sizeBytes: 9_001_753_984,
                     license: "Apache 2.0", summary: "Das klügste Modell im Katalog: Denkmodus, Werkzeuge, sehr gutes Deutsch. Mit 9 GB nur für Geräte mit viel Speicher; Antworten dauern lange.",
                     tags: ["Denken", "Sehr groß"]),

        // Neu in 1.3 – Programmieren (gut für den Agent-Modus)
        CatalogModel(id: "qwen2.5-coder-1.5b-q4km", name: "Qwen2.5 Coder 1.5B Instruct", publisher: "Alibaba Qwen", params: "1,5 Mrd.", quant: "Q4_K_M",
                     repo: "Qwen/Qwen2.5-Coder-1.5B-Instruct-GGUF", filename: "qwen2.5-coder-1.5b-instruct-q4_k_m.gguf", sizeBytes: 1_117_320_768,
                     license: "Apache 2.0", summary: "Kleiner Programmier-Helfer: schnell, gut für kurze Skripte, Formeln und Code-Erklärungen.",
                     tags: ["Code", "Schnell"]),
        CatalogModel(id: "qwen2.5-coder-3b-q4km", name: "Qwen2.5 Coder 3B Instruct", publisher: "Alibaba Qwen", params: "3,1 Mrd.", quant: "Q4_K_M",
                     repo: "Qwen/Qwen2.5-Coder-3B-Instruct-GGUF", filename: "qwen2.5-coder-3b-instruct-q4_k_m.gguf", sizeBytes: 2_104_932_800,
                     license: "Qwen Research", summary: "Solider Programmierer für unterwegs. Guter Kompromiss für lange Agent-Läufe auf dem iPad.",
                     tags: ["Code", "Werkzeuge"]),
        CatalogModel(id: "qwen2.5-coder-14b-q4km", name: "Qwen2.5 Coder 14B Instruct", publisher: "Alibaba Qwen", params: "14,7 Mrd.", quant: "Q4_K_M",
                     repo: "bartowski/Qwen2.5-Coder-14B-Instruct-GGUF", filename: "Qwen2.5-Coder-14B-Instruct-Q4_K_M.gguf", sizeBytes: 8_988_111_072,
                     license: "Apache 2.0", summary: "Der stärkste Programmierer im Katalog. 9 GB, sehr langsam – ideal für stundenlange Agent-Läufe über Nacht.",
                     tags: ["Code", "Sehr groß"]),

        // Neu in 1.3 – Denkmodelle (R1-Destillate, OpenThinker)
        CatalogModel(id: "deepseek-r1-qwen-1.5b-q4km", name: "DeepSeek R1 Distill Qwen 1.5B", publisher: "DeepSeek", params: "1,8 Mrd.", quant: "Q4_K_M",
                     repo: "bartowski/DeepSeek-R1-Distill-Qwen-1.5B-GGUF", filename: "DeepSeek-R1-Distill-Qwen-1.5B-Q4_K_M.gguf", sizeBytes: 1_117_320_800,
                     license: "MIT", summary: "Kleines Denkmodell: rechnet und knobelt Schritt für Schritt, vor allem auf Englisch.",
                     tags: ["Denken", "Schnell"]),
        CatalogModel(id: "deepseek-r1-qwen-7b-q4km", name: "DeepSeek R1 Distill Qwen 7B", publisher: "DeepSeek", params: "7,6 Mrd.", quant: "Q4_K_M",
                     repo: "bartowski/DeepSeek-R1-Distill-Qwen-7B-GGUF", filename: "DeepSeek-R1-Distill-Qwen-7B-Q4_K_M.gguf", sizeBytes: 4_683_073_504,
                     license: "MIT", summary: "Starkes Denkmodell für Mathe und Logik. Denkt lange nach, bevor es antwortet. Groß und langsamer.",
                     tags: ["Denken", "Groß"]),
        CatalogModel(id: "deepseek-r1-llama-8b-q4km", name: "DeepSeek R1 Distill Llama 8B", publisher: "DeepSeek", params: "8 Mrd.", quant: "Q4_K_M",
                     repo: "bartowski/DeepSeek-R1-Distill-Llama-8B-GGUF", filename: "DeepSeek-R1-Distill-Llama-8B-Q4_K_M.gguf", sizeBytes: 4_920_736_608,
                     license: "MIT / Llama 3.1", summary: "Denkmodell auf Llama-Basis mit guter Allgemeinbildung. Groß und langsamer.",
                     tags: ["Denken", "Groß"]),
        CatalogModel(id: "deepseek-r1-qwen-14b-q4km", name: "DeepSeek R1 Distill Qwen 14B", publisher: "DeepSeek", params: "14,8 Mrd.", quant: "Q4_K_M",
                     repo: "bartowski/DeepSeek-R1-Distill-Qwen-14B-GGUF", filename: "DeepSeek-R1-Distill-Qwen-14B-Q4_K_M.gguf", sizeBytes: 8_988_110_240,
                     license: "MIT", summary: "Sehr starkes Denkmodell (9 GB). Nur mit viel freiem Speicher; braucht für Antworten viel Zeit.",
                     tags: ["Denken", "Sehr groß"]),
        CatalogModel(id: "openthinker3-7b-q4km", name: "OpenThinker3 7B", publisher: "Open Thoughts", params: "7,6 Mrd.", quant: "Q4_K_M",
                     repo: "bartowski/open-thoughts_OpenThinker3-7B-GGUF", filename: "open-thoughts_OpenThinker3-7B-Q4_K_M.gguf", sizeBytes: 4_683_074_336,
                     license: "Apache 2.0", summary: "Offen trainiertes Denkmodell für Mathe, Naturwissenschaft und Code. Groß und langsamer.",
                     tags: ["Denken", "Groß"]),

        // Neu in 1.3 – Allrounder in weiteren Größen
        CatalogModel(id: "qwen3-4b-q4km", name: "Qwen3 4B", publisher: "Alibaba Qwen", params: "4 Mrd.", quant: "Q4_K_M",
                     repo: "unsloth/Qwen3-4B-GGUF", filename: "Qwen3-4B-Q4_K_M.gguf", sizeBytes: 2_497_281_312,
                     license: "Apache 2.0", summary: "Kann wahlweise nachdenken oder direkt antworten, mit Werkzeugen. Sehr guter Agent für das iPad.",
                     tags: ["Denken", "Werkzeuge"]),
        CatalogModel(id: "qwen3-1.7b-q8", name: "Qwen3 1.7B (hohe Qualität)", publisher: "Alibaba Qwen", params: "1,7 Mrd.", quant: "Q8_0",
                     repo: "unsloth/Qwen3-1.7B-GGUF", filename: "Qwen3-1.7B-Q8_0.gguf", sizeBytes: 1_834_426_944,
                     license: "Apache 2.0", summary: "Wie Qwen3 1.7B, aber weniger stark komprimiert – etwas genauer, etwas größer.",
                     tags: ["Denken", "Werkzeuge"]),
        CatalogModel(id: "qwen2.5-3b-q4km", name: "Qwen2.5 3B Instruct", publisher: "Alibaba Qwen", params: "3,1 Mrd.", quant: "Q4_K_M",
                     repo: "Qwen/Qwen2.5-3B-Instruct-GGUF", filename: "qwen2.5-3b-instruct-q4_k_m.gguf", sizeBytes: 2_104_932_768,
                     license: "Qwen Research", summary: "Zuverlässig bei Werkzeugen und JSON, ohne Denkmodus. Gut für Agenten mit festen Abläufen.",
                     tags: ["Werkzeuge", "Ausgewogen"]),
        CatalogModel(id: "qwen2.5-0.5b-q8", name: "Qwen2.5 0.5B Instruct", publisher: "Alibaba Qwen", params: "0,5 Mrd.", quant: "Q8_0",
                     repo: "Qwen/Qwen2.5-0.5B-Instruct-GGUF", filename: "qwen2.5-0.5b-instruct-q8_0.gguf", sizeBytes: 675_710_816,
                     license: "Apache 2.0", summary: "Sehr klein. Für Tests, Umformulieren und als schneller Planer beim „Erst planen“.",
                     tags: ["Schnell"]),
        CatalogModel(id: "llama-3.2-3b-q8", name: "Llama 3.2 3B Instruct (hohe Qualität)", publisher: "Meta", params: "3,2 Mrd.", quant: "Q8_0",
                     repo: "bartowski/Llama-3.2-3B-Instruct-GGUF", filename: "Llama-3.2-3B-Instruct-Q8_0.gguf", sizeBytes: 3_421_899_296,
                     license: "Llama 3.2 Community", summary: "Llama 3.2 3B mit wenig Kompression – genauer, braucht 3,4 GB.",
                     tags: ["Ausgewogen"]),
        CatalogModel(id: "dolphin3-llama3.2-3b-q4km", name: "Dolphin 3.0 (Llama 3.2 3B)", publisher: "Cognitive Computations", params: "3,2 Mrd.", quant: "Q4_K_M",
                     repo: "bartowski/Dolphin3.0-Llama3.2-3B-GGUF", filename: "Dolphin3.0-Llama3.2-3B-Q4_K_M.gguf", sizeBytes: 2_019_382_400,
                     license: "Llama 3.2 Community", summary: "Folgt Anweisungen und System-Prompts besonders genau, gut für Rollen und Agenten.",
                     tags: ["Werkzeuge"]),
        CatalogModel(id: "mistral-nemo-12b-q4km", name: "Mistral Nemo 12B Instruct", publisher: "Mistral AI & NVIDIA", params: "12,2 Mrd.", quant: "Q4_K_M",
                     repo: "bartowski/Mistral-Nemo-Instruct-2407-GGUF", filename: "Mistral-Nemo-Instruct-2407-Q4_K_M.gguf", sizeBytes: 7_477_208_192,
                     license: "Apache 2.0", summary: "Großes europäisches Modell mit sehr gutem Deutsch und langem Kontext. 7,5 GB – nur mit viel Speicher.",
                     tags: ["Mehrsprachig", "Sehr groß"])
    ]

    /// Lesbarer Name aus einer Modell-ID ("claude-sonnet-4-5-20250929" → "Claude Sonnet 4.5").
    static func prettyName(_ id: String) -> String {
        var s = id
        if let slash = s.lastIndex(of: "/") { s = String(s[s.index(after: slash)...]) }
        if s.hasPrefix("models/") { s = String(s.dropFirst(7)) }
        // Datumsanhänge entfernen
        s = s.replacingOccurrences(of: "-\\d{8}$", with: "", options: .regularExpression)
        s = s.replacingOccurrences(of: "-\\d{4}-\\d{2}-\\d{2}$", with: "", options: .regularExpression)
        s = s.replacingOccurrences(of: ":latest", with: "")
        let parts = s.split(whereSeparator: { $0 == "-" || $0 == "_" || $0 == ":" }).map(String.init)
        var words: [String] = []
        for p in parts {
            let lower = p.lowercased()
            if let last = words.last, Int(p) != nil, p.count <= 2, let lastNum = Int(last.split(separator: ".").last ?? ""), last.allSatisfy({ $0.isNumber || $0 == "." }), lastNum < 100 {
                words[words.count - 1] = last + "." + p
                continue
            }
            switch lower {
            case "gpt": words.append("GPT")
            case "o1", "o3", "o4": words.append(lower)
            case "mini", "nano", "pro", "flash", "lite", "turbo", "preview", "latest", "instruct", "chat", "max", "plus", "fast", "reasoning", "thinking", "beta", "large", "medium", "small", "tiny", "vision":
                words.append(lower.prefix(1).uppercased() + lower.dropFirst())
            default:
                if lower.hasPrefix("gpt") { words.append(lower.uppercased()); continue }
                if p.first?.isNumber == true { words.append(p) } else { words.append(p.prefix(1).uppercased() + p.dropFirst()) }
            }
        }
        var out = words.joined(separator: " ")
        out = out.replacingOccurrences(of: "GPT ", with: "GPT-")
        return out.isEmpty ? id : out
    }

    /// Sinnvolle Vorauswahl der Favoriten (die neuesten Haupt-Modelle des Anbieters).
    static func suggestedFavorites(kind: ProviderKind, available: [String]) -> [String] {
        let prefs: [String]
        switch kind {
        // Stand November 2026; Präfixe greifen auch für neuere Varianten (z. B. „gpt-5.6“ → „gpt-5.6-sol“).
        case .openai: prefs = ["gpt-6", "gpt-5.6-sol", "gpt-5.6-terra", "gpt-5.6-luna", "gpt-5.6", "gpt-5.5", "gpt-5.4-mini", "gpt-5"]
        case .anthropic: prefs = ["claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5", "claude-fable-5-1", "claude-opus-5", "claude-sonnet-5", "claude-sonnet-4-6", "claude-haiku-4-5"]
        case .gemini: prefs = ["gemini-4", "gemini-3.8-flash", "gemini-3.7-flash", "gemini-3.5-flash", "gemini-3.1-pro", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-2.5-pro", "gemini-2.5-flash"]
        case .xai: prefs = ["grok-5", "grok-4.3", "grok-4.2", "grok-4-1-fast", "grok-4", "grok-3-mini"]
        case .mistral: prefs = ["mistral-large-latest", "mistral-medium-latest", "mistral-small-latest", "magistral-medium-latest"]
        case .openrouter: prefs = ["anthropic/claude-sonnet-5", "openai/gpt-5.6", "google/gemini-3", "x-ai/grok-4", "deepseek/deepseek"]
        case .groq: prefs = ["openai/gpt-oss-120b", "moonshotai/kimi-k2", "qwen/qwen3", "llama-3.3-70b"]
        case .deepseek: prefs = ["deepseek-chat", "deepseek-reasoner"]
        case .cerebras: prefs = ["gpt-oss-120b", "qwen-3-235b", "llama-4-maverick", "qwen-3-coder", "llama3.3-70b"]
        case .together: prefs = ["moonshotai/Kimi-K2", "deepseek-ai/DeepSeek-V3", "Qwen/Qwen3-Coder", "meta-llama/Llama-4-Maverick", "openai/gpt-oss-120b"]
        case .fireworks: prefs = ["accounts/fireworks/models/kimi-k2", "accounts/fireworks/models/deepseek-v3", "accounts/fireworks/models/qwen3-coder", "accounts/fireworks/models/gpt-oss-120b"]
        case .perplexity: prefs = ["sonar-pro", "sonar-reasoning-pro", "sonar", "sonar-deep-research"]
        case .moonshot: prefs = ["kimi-k2.5", "kimi-k2-thinking", "kimi-k2", "kimi-latest"]
        case .qwen: prefs = ["qwen3-max", "qwen-plus", "qwen3-coder-plus", "qwen-flash", "qwen-turbo"]
        case .zai: prefs = ["glm-5", "glm-4.6", "glm-4.5", "glm-4.5-air"]
        case .huggingface: prefs = ["openai/gpt-oss-120b", "moonshotai/Kimi-K2", "Qwen/Qwen3-Coder", "deepseek-ai/DeepSeek-V3", "meta-llama/Llama-3.3-70B-Instruct"]
        case .nvidia: prefs = ["nvidia/llama-3.3-nemotron-super", "deepseek-ai/deepseek-v3", "qwen/qwen3-coder", "meta/llama-4-maverick", "openai/gpt-oss-120b"]
        case .ollama, .lmstudio, .custom: return Array(available.prefix(4))
        }
        var out: [String] = []
        for p in prefs {
            // exakter Treffer, sonst die kürzeste Chat-Variante mit diesem Präfix (meist der Alias ohne Datum)
            let chatOnly = available.filter { id in
                let l = id.lowercased()
                return !["audio", "realtime", "tts", "transcribe", "image", "embed", "search", "moderation", "whisper", "dall-e", "-live", "preview-tts", "computer-use"].contains { l.contains($0) }
            }
            if let m = chatOnly.first(where: { $0 == p }) ?? chatOnly.filter({ $0.hasPrefix(p) }).sorted(by: { ($0.count, $0) < ($1.count, $1) }).first, !out.contains(m) {
                out.append(m)
            }
            if out.count >= 4 { break }
        }
        if out.isEmpty { out = Array(available.prefix(3)) }
        return out
    }
}
