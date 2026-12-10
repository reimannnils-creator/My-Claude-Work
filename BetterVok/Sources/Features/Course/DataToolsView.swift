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
    @State private var shareFile: ShareFile? = nil
    @State private var exportNote: String? = nil

    @State private var pickFile = false
    @State private var pending: TransferResult? = nil
    @State private var importTitle = ""
    @State private var importSubject = ""
    @State private var importError: String? = nil
    @State private var imported = false
    @State private var pendingZip: CourseZipResult? = nil
    @State private var pendingKind: CoursePack.Kind? = nil

    private var exportCourse: Course? { return store.course(id: exportID) ?? store.courses.first }

    var body: some View {
        PageScaffold(title: "Kurse austauschen") {
            exportGroup
            importGroup
            Text("Alles bleibt auf deinem Gerät. Beim Import bekommen Kurse neue Kennungen, dein Fortschritt in anderen Kursen bleibt unberührt.")
                .bvFont(13, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf)
        }
        .sheet(item: $shareFile) { f in ActivityShareSheet(items: [f.url]).bvSheetStyle([.medium, .large]) }
        .fileImporter(isPresented: $pickFile, allowedContentTypes: [.data, .json, .commaSeparatedText, .tabSeparatedText, .plainText, .text, .zip], allowsMultipleSelection: false) { res in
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
                if let c = exportCourse {
                    Text("\(Fmt.plural(store.wordCount(c), "Karte", "Karten")) in \(Fmt.plural(c.units.count, "Einheit", "Einheiten"))")
                        .bvFont(13, .bold, relativeTo: .caption).foregroundStyle(Theme.hare)
                    Text("Wortschatz: nur das, was man lernt, mit allen Formen. Ganzer Kurs: dazu Aufgaben, Figuren, Antworten und Sprachdateien.")
                        .bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf).fixedSize(horizontal: false, vertical: true)
                    ChunkyButton(tone: .blue, small: true, wide: true, action: { sharePack(c, .content) }) { Text("Wortschatz teilen") }
                    packExport(c)
                }
                if let n = exportNote { NoticeCard(style: .good, text: n) }
            }
        }
    }

    /// Ganzer Kurs mit Aufgaben, Figuren und Sprachdateien (Maxvok).
    @ViewBuilder private func packExport(_ c: Course) -> some View {
        if store.plan == .maxVok {
            ChunkyButton(tone: .white, small: true, wide: true, action: { sharePack(c, .lesson) }) { Text("Ganzen Kurs teilen") }
        } else {
            HStack(spacing: 8) {
                PlanBadge(plan: .maxVok, size: 11)
                Text("Der ganze Kurs mit Aufgaben und Sprachdateien gehört zu Maxvok.").bvFont(13, .bold, relativeTo: .caption).foregroundStyle(Theme.wolf)
            }
        }
    }

    private func sharePack(_ c: Course, _ kind: CoursePack.Kind) {
        exportNote = nil
        let bytes = CoursePack.write(c, kind: kind, audio: kind == .lesson ? CourseAudio.collect(c) : [:])
        let url = FileManager.default.temporaryDirectory.appendingPathComponent(CoursePack.fileName(title: c.title, kind: kind))
        do {
            try Data(bytes).write(to: url, options: .atomic)
            shareFile = ShareFile(url: url)
        } catch {
            router.toast("Die Datei konnte nicht angelegt werden.")
        }
    }

    // MARK: Import

    private var importGroup: some View {
        SettingsGroup(title: "Importieren") {
            Text("Lies einen Kurs aus einer Datei ein: einen Wortschatz, eine Vokabelliste oder eine Tabelle. Mit Maxvok auch ganze Kurse mit Sprachdateien und fertigen Aufgaben.")
                .bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf).fixedSize(horizontal: false, vertical: true)
            HStack(spacing: 10) {
                ChunkyButton(tone: .blue, small: true, wide: true, action: { imported = false; pickFile = true }) { Text("Datei wählen") }
                ChunkyButton(tone: .white, small: true, wide: true, action: { fromClipboard() }) { Text("Aus Zwischenablage") }
            }
            if let e = importError { NoticeCard(style: .error, text: e) }
            if imported { NoticeCard(style: .good, text: "Kurs angelegt. Du findest ihn unter Meine Kurse.") }
            if let p = pending { pendingCard(p) }
            if let z = pendingZip { zipCard(z) }
            skillCard
        }
    }

    /// Der Claude-Skill „Kursbauer“ liegt in der App und kann von Maxvok-Nutzern an Claude weitergegeben werden.
    @ViewBuilder private var skillCard: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 8) {
                PlanBadge(plan: .maxVok, size: 11)
                Text("Claude-Skill „Kursbauer“").bvFont(14, .heavy, relativeTo: .footnote).foregroundStyle(Theme.ink)
            }
            Text("Damit baut Claude große Kurse: mit Sprachdateien von ElevenLabs, Aufgaben, die ihre Wörter markieren, und der passenden Figur je Aufgabe.")
                .bvFont(13, .bold, relativeTo: .caption).foregroundStyle(Theme.wolf).fixedSize(horizontal: false, vertical: true)
            if store.plan == .maxVok {
                ChunkyButton(tone: .white, small: true, wide: true, action: { shareSkill() }) { Text("Skill an Claude geben") }
                Text("Die Datei in Claude unter Einstellungen → Fähigkeiten hinzufügen, sofern deine Organisation das erlaubt. Dann: „/kursbauer baue mir einen Kurs für …“, und die fertige Kurs-Datei hier einlesen.")
                    .bvFont(12, .bold, relativeTo: .caption).foregroundStyle(Theme.hare).fixedSize(horizontal: false, vertical: true)
            } else {
                Text("Der Skill gehört zu Maxvok.").bvFont(13, .bold, relativeTo: .caption).foregroundStyle(Theme.wolf)
            }
        }
        .padding(12)
        .background(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).fill(Theme.polar))
    }

    private func shareSkill() {
        guard let src = Bundle.main.url(forResource: "Kursbauer", withExtension: "skill") else {
            router.toast("Der Skill steckt nicht in dieser Version.")
            return
        }
        let dst = FileManager.default.temporaryDirectory.appendingPathComponent("Kursbauer.skill")
        do {
            try? FileManager.default.removeItem(at: dst)
            try FileManager.default.copyItem(at: src, to: dst)
            shareFile = ShareFile(url: dst)
        } catch {
            router.toast("Die Datei konnte nicht angelegt werden.")
        }
    }

    private func zipCard(_ z: CourseZipResult) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 8) {
                if pendingKind != .content { PlanBadge(plan: .maxVok, size: 11) }
                Text(pendingKind == .content ? "Gefunden: Wortschatz" : "Gefunden: ganzer Kurs").bvFont(13, .heavy, relativeTo: .footnote).foregroundStyle(Theme.wolf)
            }
            Text("\(Fmt.plural(z.cardCount, "Karte", "Karten")) in \(Fmt.plural(z.course.units.count, "Einheit", "Einheiten"))")
                .bvFont(17, .heavy).foregroundStyle(Theme.ink)
            Text("\(Fmt.plural(z.taskCount, "Aufgabe", "Aufgaben")) · \(Fmt.plural(z.audio.count, "Sprachdatei", "Sprachdateien"))")
                .bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf)
            if z.skippedTasks > 0 {
                NoticeCard(style: .warn, text: z.skippedTasks == 1 ? "1 Aufgabe habe ich übersprungen." : "\(z.skippedTasks) Aufgaben habe ich übersprungen.",
                           detail: z.warnings.prefix(4).joined(separator: "\n"))
            } else if !z.warnings.isEmpty {
                NoticeCard(style: .info, text: "Hinweise", detail: z.warnings.prefix(4).joined(separator: "\n"))
            }
            Text("Name des Kurses").bvFont(12, .heavy, relativeTo: .caption).foregroundStyle(Theme.wolf)
            BVField(placeholder: "Name", text: $importTitle)
            Text("Fach").bvFont(12, .heavy, relativeTo: .caption).foregroundStyle(Theme.wolf)
            Picker("Fach", selection: $importSubject) {
                ForEach(store.allSubjects, id: \.id) { s in Text(s.name).tag(s.id) }
            }
            .pickerStyle(.menu)
            .frame(minHeight: 44, alignment: .leading)
            ChunkyButton("Als Kurs anlegen", wide: true, action: { createZipCourse(z) })
                .disabled(importTitle.bvTrimmed.isEmpty)
        }
        .padding(12)
        .background(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).fill(Theme.polar))
    }

    private func createZipCourse(_ z: CourseZipResult) {
        var c = z.course
        c.title = importTitle.bvTrimmed
        let sb = store.subject(id: importSubject)
        c.subj = sb.id
        c.createdAt = Date()
        if !z.audio.isEmpty {
            do { try CourseAudio.save(z.audio, courseID: c.id); c.hasAudio = true }
            catch { importError = "Die Sprachdateien konnten nicht gespeichert werden."; return }
        }
        store.addCourse(c, makeCurrent: true)
        CourseAudio.shared.rebuild(store.courses)
        pendingZip = nil
        imported = true
        router.toast("Kurs angelegt.")
    }

    private func pendingCard(_ p: TransferResult) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("Gefunden: Kurs").bvFont(13, .heavy, relativeTo: .footnote).foregroundStyle(Theme.wolf)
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
        pendingZip = nil
        pendingKind = nil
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
            let packKind = CoursePack.packKind(ofFileName: url.lastPathComponent)
            if packKind != nil || url.pathExtension.lowercased() == "zip" || data.starts(with: [0x50, 0x4B, 0x03, 0x04]) {
                if data.count > 150_000_000 { importError = "Die Datei ist zu groß (über 150 MB)."; return }
                // neues Kursformat zuerst, sonst das ältere Kurspaket
                let rp = CoursePack.read(Array(data), fileName: url.lastPathComponent)
                var result = rp.result
                var kind: CoursePack.Kind? = rp.kind
                if result == nil {
                    if packKind != nil { importError = rp.error ?? "Die Datei habe ich nicht erkannt."; return }
                    let r = CourseZip.read(Array(data))
                    if let e = r.error { importError = e; return }
                    result = r.result
                    kind = .lesson
                }
                guard let z = result else { importError = "Die Datei habe ich nicht erkannt."; return }
                if kind == .lesson && store.plan != .maxVok {
                    importError = "Ganze Kurse mit Sprachdateien und Aufgaben gehören zu Maxvok."
                    router.present(.upgrade(.maxVok))
                    return
                }
                pendingZip = z
                pendingKind = kind
                importTitle = z.course.title
                importSubject = store.allSubjects.contains(where: { $0.id == z.course.subj }) ? z.course.subj : (store.currentCourse?.subj ?? store.allSubjects.first?.id ?? "en")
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
