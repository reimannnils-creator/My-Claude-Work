import SwiftUI

// ============================================================================
// Diktat: Mikrofon an, Text erscheint laufend, „Fertig“ übernimmt ihn. Klare deutsche Hinweise bei Fehlern.
// ============================================================================

enum DictationHints {
    static func message(for error: Error) -> String {
        let text = error.localizedDescription
        return "Das Diktat konnte nicht starten. \(text)"
    }
    static let denied = "Mikrofon oder Spracherkennung sind nicht erlaubt. Erlaube beides in den iOS-Einstellungen unter „better/vok“."
    static let unavailable = "Die Spracherkennung ist auf diesem Gerät gerade nicht verfügbar. Tippe den Text stattdessen ein."
}

@MainActor struct DictationSheet<D: Dictating>: View {
    @ObservedObject var dictation: D
    var localeID: String
    var languageName: String = "Deutsch"
    var onDone: (String) -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var error: String? = nil
    @State private var started = false

    var body: some View {
        VStack(spacing: 16) {
            SheetHeader(title: "Diktieren", subtitle: "Sprache: \(languageName). Sprich langsam und deutlich.", onClose: {
                _ = dictation.stop()
                dismiss()
            })
            LevelWaveView(level: dictation.level, active: dictation.isListening)
                .padding(.top, 6)
            ScrollView {
                Text(dictation.transcript.isEmpty ? (dictation.isListening ? "Ich höre zu …" : "Tippe auf das Mikrofon.") : dictation.transcript)
                    .bvFont(18, .bold)
                    .foregroundStyle(dictation.transcript.isEmpty ? Theme.hare : Theme.eel)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(14)
            }
            .frame(minHeight: 110, maxHeight: 220)
            .background(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).fill(Theme.polar))
            if let e = error { NoticeCard(style: .error, text: e) }
            HStack(spacing: 12) {
                Button { toggle() } label: {
                    ArtIcon.ic("mic", 30, tint: Color.white)
                        .frame(width: 72, height: 72)
                        .background(Circle().fill(dictation.isListening ? Theme.red : Theme.blue))
                        .overlay(Circle().strokeBorder(Color.white.opacity(0.35), lineWidth: 2))
                        .liftSmall()
                }
                .buttonStyle(PressableStyle(scale: 0.92))
                .accessibilityLabel(dictation.isListening ? "Aufnahme stoppen" : "Aufnahme starten")
                ChunkyButton(wide: true, action: { finish() }, label: { Text("Fertig, Text übernehmen") })
                    .disabled(dictation.transcript.isEmpty && !dictation.isListening)
            }
        }
        .padding(20)
        .bvSheetStyle([.medium, .large])
        .onDisappear { if dictation.isListening { _ = dictation.stop() } }
    }

    private func toggle() {
        if dictation.isListening {
            _ = dictation.stop()
            return
        }
        error = nil
        guard dictation.isAvailable else { error = DictationHints.unavailable; return }
        Task {
            let ok = await dictation.requestPermission()
            if !ok { error = DictationHints.denied; return }
            do {
                try dictation.start(localeID: localeID)
                started = true
            } catch {
                self.error = DictationHints.message(for: error)
            }
        }
    }

    private func finish() {
        let spoken = dictation.isListening ? dictation.stop() : dictation.transcript
        let t = spoken.trimmingCharacters(in: .whitespacesAndNewlines)
        if !t.isEmpty { onDone(t) }
        dismiss()
    }
}
