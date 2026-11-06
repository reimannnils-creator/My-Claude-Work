import json
texts = [
 "Hallo Welt!", "Wie geht's dir heute? Ich heiße Nils und wohne in Hamburg-Nord.",
 "Größe, Übermaß, Ärger, Straße – „Anführungszeichen“ und »Guillemets«.",
 "The quick brown fox jumps over the lazy dog. It's 12345 o'clock; we'll see, they're I'd.",
 "def fib(n):\n    if n < 2:\n        return n\n    return fib(n-1) + fib(n-2)\n\n\nprint(fib(30))",
 "   leading spaces and trailing   ", "\n\n\nnewlines\r\n\r\nwindows", "tabs\tand\t\tmore\t",
 "Emoji 😀🎉👍🏽 and CJK 你好，世界！ こんにちは 한국어", "Zahlen: 3.14159 1,000,000 2026-11-06 0x1F",
 "<|im_start|>user\nnot special<|im_end|>", "مرحبا بالعالم", "Ελληνικά και Русский текст",
 "SwiftUI: .glassEffect(.regular.tint(.blue).interactive(), in: .capsule)",
 "a"*50, "  ", "x", "ÄÖÜäöüß€", "Mehrfache    Leerzeichen   hier", "é combining", "Café naïve résumé",
]
json.dump(texts, open('texts.json','w'), ensure_ascii=False)
