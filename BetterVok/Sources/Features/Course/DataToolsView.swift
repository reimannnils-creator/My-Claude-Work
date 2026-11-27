import SwiftUI
import UIKit
import UniformTypeIdentifiers

// ============================================================================
// Export und Import: JSON, CSV, Anki-Text. Alles lokal, nichts wird gesendet.
// ============================================================================

struct ShareFile: Identifiable {
    let id = UUID()
    let url: URL
}

/// Teilen-Blatt des Systems für Dateien (Dateien-App, AirDrop, Mail).
struct ActivityShareSheet: UIViewControllerRepresentable {
    let items: [Any]
    func makeUIViewController(context: Context) -> UIActivityViewController {
        return UIActivityViewController(activityItems: items, applicationActivities: nil)
    }
    func updateUIViewController(_ vc: UIActivityViewController, context: Context) {}
}

@MainActor struct DataToolsView: View {
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var router: AppRouter

    @State private var exportID = ""
    @State private var format: TransferFormat = .json
    @State private var shareFile: ShareFile? = nil
    @State private var exportNote: String? = nil

    @State private var pickFile = false
    @State private var pending: TransferResult? = nil
    @State private var importTitle = ""
    @State private var importSubject = ""
    @State private var importError: String? = nil
    @State private var imported = false

    private var exportCourse: Course? { return store.course(id: exportID) ?? store.courses.first }

    var body: some View {
        PageScaffold(title: "Kurse austauschen") {
            exportGroup
            importGroup
            Text("Alles bleibt auf deinem Gerät. Beim Import bekommen Kurse neue Kennungen, dein Fortschritt in anderen Kursen bleibt unberührt.")
                .bvFont(13, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf)
        }
        .sheet(item: $shareFile) { f in ActivityShareSheet(items: [f.url]).bvSheetStyle([.medium, .large]) }
        .fileImporter(isPresented: $pickFile, allowedContentTypes: [.json, .commaSeparatedText, .tabSeparatedText, .plainText, .text], allowsMultipleSelection: false) { res in
            handlePicked(res)
        }
        .onAppear {
            if exportID.isEmpty { exportID = store.currentCourseID }
        }
    }

    // MARK: Export

    private var exportGroup: some View {
        SettingsGroup(title: "Exportieren") {
            if store.courses.isEmpty {
                Text("Noch kein Kurs zum Exportieren.").bvFont(16, .bold).foregroundStyle(Theme.wolf)
            } else {
                Text("Kurs").bvFont(14, .heavy, relativeTo: .footnote).foregroundStyle(Theme.wolf)
                FlowLayout(spacing: 8, lineSpacing: 8) {
                    ForEach(store.courses) { c in
                        BVChip(title: c.title, selected: c.id == exportCourse?.id) { exportID = c.id }
                    }
                }
                Text("Format").bvFont(14, .heavy, relativeTo: .footnote).foregroundStyle(Theme.wolf)
                BVSegmented(options: TransferFormat.allCases.map { (value: $0, title: $0.title) }, selection: $format)
                Text(format.hint).bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf).fixedSize(horizontal: false, vertical: true)
                if let c = exportCourse {
                    preview(c)
                    HStack(spacing: 10) {
                        ChunkyButton(tone: .blue, small: true, wide: true, action: { share(c) }) { Text("Als Datei teilen") }
                        ChunkyButton(tone: .white, small: true, wide: true, action: { copy(c) }) { Text("Kopieren") }
                    }
                }
                if let n = exportNote { NoticeCard(style: .good, text: n) }
            }
        }
    }

    private func preview(_ c: Course) -> some View {
        let text = CourseTransfer.export(c, as: format)
        let lines = text.components(separatedBy: CharacterSet.newlines).filter { !$0.isEmpty }
        let shown = lines.prefix(6).map { $0.replacingOccurrences(of: "\u{FEFF}", with: "") }.joined(separator: "\n")
        return VStack(alignment: .leading, spacing: 4) {
            Text("Vorschau").bvFont(12, .heavy, relativeTo: .caption).foregroundStyle(Theme.wolf)
            Text(shown).font(.system(size: 12, design: .monospaced)).foregroundStyle(Theme.eel)
                .lineLimit(8).frame(maxWidth: .infinity, alignment: .leading)
            Text("\(Fmt.plural(store.wordCount(c), "Karte", "Karten")) in \(Fmt.plural(c.units.count, "Einheit", "Einheiten"))")
                .bvFont(12, .bold, relativeTo: .caption).foregroundStyle(Theme.hare)
        }
        .padding(12)
        .background(RoundedRectangle(cornerRadius: 12, style: .continuous).fill(Theme.polar))
        .accessibilityElement(children: .combine)
    }

    private func share(_ c: Course) {
        exportNote = nil
        let text = CourseTransfer.export(c, as: format)
        let url = FileManager.default.temporaryDirectory.appendingPathComponent(CourseTransfer.fileName(c, as: format))
        do {
            try text.write(to: url, atomically: true, encoding: .utf8)
            shareFile = ShareFile(url: url)
        } catch {
            exportNote = nil
            router.toast("Die Datei konnte nicht angelegt werden.")
        }
    }

    private func copy(_ c: Course) {
        UIPasteboard.general.string = CourseTransfer.export(c, as: format).replacingOccurrences(of: "\u{FEFF}", with: "")
        exportNote = "In die Zwischenablage kopiert."
    }

    // MARK: Import

    private var importGroup: some View {
        SettingsGroup(title: "Importieren") {
            Text("Lies einen Kurs aus einer Datei ein: JSON aus BetterVok, CSV oder Anki-Text.")
                .bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf).fixedSize(horizontal: false, vertical: true)
            HStack(spacing: 10) {
                ChunkyButton(tone: .blue, small: true, wide: true, action: { imported = false; pickFile = true }) { Text("Datei wählen") }
                ChunkyButton(tone: .white, small: true, wide: true, action: { fromClipboard() }) { Text("Aus Zwischenablage") }
            }
            if let e = importError { NoticeCard(style: .error, text: e) }
            if imported { NoticeCard(style: .good, text: "Kurs angelegt. Du findest ihn unter Meine Kurse.") }
            if let p = pending { pendingCard(p) }
        }
    }

    private func pendingCard(_ p: TransferResult) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("Gefunden: \(p.format.title)").bvFont(13, .heavy, relativeTo: .footnote).foregroundStyle(Theme.wolf)
            Text("\(Fmt.plural(p.cardCount, "Karte", "Karten")) in \(Fmt.plural(p.units.count, "Einheit", "Einheiten"))").bvFont(17, .heavy).foregroundStyle(Theme.ink)
            if p.skipped > 0 {
                NoticeCard(style: .warn, text: p.skipped == 1 ? "1 Zeile habe ich übersprungen (Begriff oder Erklärung fehlte)." : "\(p.skipped) Zeilen habe ich übersprungen (Begriff oder Erklärung fehlte).")
            }
            Text("Name des Kurses").bvFont(12, .heavy, relativeTo: .caption).foregroundStyle(Theme.wolf)
            BVField(placeholder: "Name", text: $importTitle)
            Text("Fach").bvFont(12, .heavy, relativeTo: .caption).foregroundStyle(Theme.wolf)
            Picker("Fach", selection: $importSubject) {
                ForEach(store.allSubjects, id: \.id) { s in Text(s.name).tag(s.id) }
            }
            .pickerStyle(.menu)
            .frame(minHeight: 44, alignment: .leading)
            ChunkyButton("Als Kurs anlegen", wide: true, action: { createCourse(p) })
                .disabled(importTitle.bvTrimmed.isEmpty)
        }
        .padding(12)
        .background(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).fill(Theme.polar))
    }

    private func handlePicked(_ res: Result<[URL], Error>) {
        importError = nil
        pending = nil
        switch res {
        case .failure:
            importError = "Die Datei konnte nicht geöffnet werden."
        case .success(let urls):
            guard let url = urls.first else { return }
            let scoped = url.startAccessingSecurityScopedResource()
            defer { if scoped { url.stopAccessingSecurityScopedResource() } }
            guard let data = try? Data(contentsOf: url) else {
                importError = "Die Datei konnte nicht gelesen werden."
                return
            }
            if data.count > 20_000_000 { importError = "Die Datei ist zu groß."; return }
            let text = String(data: data, encoding: .utf8) ?? String(data: data, encoding: .isoLatin1) ?? ""
            evaluate(text, fileName: url.lastPathComponent)
        }
    }

    private func fromClipboard() {
        importError = nil
        imported = false
        pending = nil
        guard let t = UIPasteboard.general.string, !t.bvTrimmed.isEmpty else {
            importError = "In der Zwischenablage liegt kein Text."
            return
        }
        evaluate(t, fileName: nil)
    }

    private func evaluate(_ text: String, fileName: String?) {
        let r = CourseTransfer.parse(text, fileName: fileName)
        if let e = r.error { importError = e; return }
        guard let res = r.result else { importError = "Das Format habe ich nicht erkannt."; return }
        pending = res
        importTitle = res.title
        if let s = res.subj, store.allSubjects.contains(where: { $0.id == s }) {
            importSubject = s
        } else {
            importSubject = store.currentCourse?.subj ?? store.allSubjects.first?.id ?? "en"
        }
    }

    private func createCourse(_ p: TransferResult) {
        let sb = store.subject(id: importSubject)
        let color = p.color ?? CourseTint.all[store.courses.count % CourseTint.all.count].id
        var c = Course(id: "c" + String(UUID().uuidString.lowercased().replacingOccurrences(of: "-", with: "").prefix(12)),
                       title: importTitle.bvTrimmed, subj: sb.id, kind: p.kind ?? sb.kind, color: color, units: p.units)
        c.createdAt = Date()
        store.addCourse(c, makeCurrent: true)
        pending = nil
        imported = true
        router.toast("Kurs angelegt.")
    }
}
