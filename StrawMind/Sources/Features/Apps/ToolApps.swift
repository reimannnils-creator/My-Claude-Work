import SwiftUI
import PencilKit
import PhotosUI
import PDFKit
import CoreLocation
import UniformTypeIdentifiers

// MARK: - StrawSun (Wetter)

struct SunAppView: View {
    @Environment(\.kit) private var kit
    @Environment(AppModel.self) private var app
    @State private var advice: String?
    @State private var adviceBusy = false
    @State private var city = UserDefaults.standard.string(forKey: "sun.city") ?? "Hamburg"
    @State private var input = ""
    @State private var weather: WeatherNow?
    @State private var error: String?
    @State private var locator = Locator()

    var body: some View {
        ZStack {
            StyleBackground()
            ScrollView {
                VStack(spacing: Space.l) {
                    HStack(spacing: Space.s) {
                        TextField("Stadt suchen", text: $input).onSubmit { search() }
                            .padding(.horizontal, Space.l).frame(height: 46).strawGlass(in: Capsule())
                        Button { Task { await useLocation() } } label: { Image(systemName: "location.fill").frame(width: 46, height: 46) }
                            .buttonStyle(.plain).strawGlass(in: Circle(), interactive: true)
                            .accessibilityLabel("Aktueller Standort")
                    }
                    if let w = weather {
                        VStack(spacing: Space.s) {
                            Text(w.place).font(.title2.weight(.thin)).fontDesign(kit.titleDesign)
                            Image(systemName: WeatherService.symbol(w.code)).symbolRenderingMode(.multicolor).font(.system(size: 76))
                            Text("\(Int(w.temperature.rounded()))°").font(.system(size: 84, weight: .thin, design: .rounded))
                            Text("\(WeatherService.text(w.code)) · Wind \(Int(w.wind.rounded())) km/h").foregroundStyle(kit.secondaryText)
                        }
                        .padding(.vertical, Space.l)
                        VStack(spacing: 0) {
                            ForEach(w.daily) { d in
                                HStack {
                                    Text(dayName(d.date)).frame(width: 56, alignment: .leading)
                                    Image(systemName: WeatherService.symbol(d.code)).symbolRenderingMode(.multicolor).frame(width: 34)
                                    Spacer()
                                    Text("\(Int(d.min.rounded()))°").foregroundStyle(.secondary).monospacedDigit()
                                    Capsule().fill(kit.gradient).frame(width: 80, height: 5)
                                    Text("\(Int(d.max.rounded()))°").monospacedDigit()
                                }
                                .padding(.vertical, 10)
                                if d.id != w.daily.last?.id { Divider() }
                            }
                        }
                        .strawCard()
                        VStack(alignment: .leading, spacing: Space.s) {
                            HStack {
                                Label("Tipp für heute", systemImage: "sparkles").font(.headline.weight(.thin))
                                Spacer()
                                if adviceBusy { ProgressView() } else {
                                    Button(advice == nil ? "Fragen · 2 E" : "Neu") { Task { await askAdvice(w) } }
                                        .buttonStyle(.glass)
                                }
                            }
                            if let advice { Text(advice).font(.callout).foregroundStyle(Brand.ink2) }
                            else { Text("Die KI sagt dir, was du anziehen solltest und wann es draußen am schönsten ist.").font(.caption).foregroundStyle(Brand.ink3) }
                        }
                        .strawCard()
                    } else if let error {
                        Banner(kind: .error, text: error)
                    } else {
                        ProgressView().padding(.top, 60)
                    }
                    Text("Wetterdaten: Open-Meteo").font(.caption2).foregroundStyle(.tertiary)
                }
                .padding(Space.l)
                .readableWidth(640)
            }
        }
        .task(id: city) { await load() }
    }

    private func search() {
        let c = input.trimmed
        guard !c.isEmpty else { return }
        city = c
        UserDefaults.standard.set(c, forKey: "sun.city")
        input = ""
    }

    private func load() async {
        error = nil
        advice = nil
        do { weather = try await WeatherService.load(city: city) } catch { self.error = error.localizedDescription }
    }

    private func askAdvice(_ w: WeatherNow) async {
        adviceBusy = true
        defer { adviceBusy = false }
        let days = w.daily.prefix(2).map { "\($0.date): \(Int($0.min.rounded()))–\(Int($0.max.rounded())) °C, \(WeatherService.text($0.code))" }.joined(separator: "; ")
        let text = "Ort: \(w.place). Jetzt: \(Int(w.temperature.rounded())) °C, \(WeatherService.text(w.code)), Wind \(Int(w.wind.rounded())) km/h. Vorhersage: \(days)."
        do { advice = try await Assist.run(app: "sun", task: "advice", text: text, demo: app.isDemo)["text"].string }
        catch { self.error = error.localizedDescription }
    }

    private func useLocation() async {
        guard let loc = await locator.current() else { error = "Standort nicht verfügbar. Bitte erlaube den Zugriff in den Einstellungen."; return }
        do { weather = try await WeatherService.load(lat: loc.latitude, lon: loc.longitude, place: "Dein Standort") } catch { self.error = error.localizedDescription }
    }

    private func dayName(_ iso: String) -> String {
        let f = DateFormatter()
        f.dateFormat = "yyyy-MM-dd"
        guard let d = f.date(from: iso) else { return iso }
        if Calendar.current.isDateInToday(d) { return "Heute" }
        f.locale = Locale(identifier: "de_DE")
        f.dateFormat = "EEEE"
        return String(f.string(from: d).prefix(2))
    }
}

/// Einmalige Standortabfrage.
@MainActor
final class Locator: NSObject, CLLocationManagerDelegate {
    private let manager = CLLocationManager()
    private var continuation: CheckedContinuation<CLLocationCoordinate2D?, Never>?

    override init() {
        super.init()
        manager.delegate = self
        manager.desiredAccuracy = kCLLocationAccuracyKilometer
    }

    func current() async -> CLLocationCoordinate2D? {
        if manager.authorizationStatus == .notDetermined { manager.requestWhenInUseAuthorization() }
        return await withCheckedContinuation { c in
            continuation = c
            manager.requestLocation()
        }
    }

    nonisolated func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        let coord = locations.last?.coordinate
        Task { @MainActor in self.continuation?.resume(returning: coord); self.continuation = nil }
    }

    nonisolated func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        Task { @MainActor in self.continuation?.resume(returning: nil); self.continuation = nil }
    }
}

// MARK: - StrawQR

struct QRAppView: View {
    @Environment(AppModel.self) private var app
    @Environment(\.kit) private var kit
    @State private var text = "https://"
    @State private var tracked = false
    @State private var links: [QRLink] = []
    @State private var baseURL = ""
    @State private var error: String?
    @State private var busy = false

    var body: some View {
        ZStack {
            StyleBackground()
            ScrollView {
                VStack(alignment: .leading, spacing: Space.l) {
                    VStack(spacing: Space.m) {
                        if let img = QRCode.image(for: text.isEmpty ? " " : text) {
                            Image(uiImage: img).interpolation(.none).resizable().scaledToFit().frame(maxWidth: 240)
                                .padding(14).background(.white, in: RoundedRectangle(cornerRadius: 18))
                            ShareLink(item: Image(uiImage: img), preview: SharePreview("QR-Code", image: Image(uiImage: img))) { Label("QR-Code teilen", systemImage: "square.and.arrow.up") }
                                .buttonStyle(.glass)
                        }
                        TextField("Text oder Link", text: $text).textInputAutocapitalization(.never).autocorrectionDisabled()
                            .padding(.horizontal, Space.l).frame(height: 46).strawGlass(in: Capsule())
                        Toggle("Scans zählen (getrackter Link)", isOn: $tracked).disabled(!text.hasPrefix("http"))
                        if tracked {
                            Button {
                                Task {
                                    busy = true; error = nil
                                    do {
                                        let r = try await API.shared.call("qr/create", ["target_url": text, "label": text])
                                        if let u = r["url"].string { text = u }
                                        tracked = false
                                        await load()
                                    } catch { self.error = error.localizedDescription }
                                    busy = false
                                }
                            } label: { Text("Getrackten Link anlegen") }
                            .buttonStyle(.glassProminent).tint(kit.accent).disabled(busy || app.isDemo)
                        }
                        if let error { Banner(kind: .error, text: error) }
                    }
                    .frame(maxWidth: .infinity)
                    .strawCard()

                    if !links.isEmpty {
                        SectionLabel(text: "Getrackte Codes")
                        ForEach(links) { l in
                            HStack {
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(l.label ?? l.target_url).font(.subheadline.weight(.thin)).lineLimit(1)
                                    Text(l.target_url).font(.caption).foregroundStyle(.secondary).lineLimit(1)
                                }
                                Spacer()
                                Text("\(l.scans ?? 0)").font(.title3.weight(.thin).monospacedDigit())
                                Image(systemName: "eye").foregroundStyle(.secondary)
                            }
                            .strawCard(padding: 12)
                            .contextMenu {
                                Button { text = baseURL + l.code } label: { Label("Code anzeigen", systemImage: "qrcode") }
                                Button(role: .destructive) { Task { _ = try? await API.shared.call("qr/delete", ["id": l.id]); await load() } } label: { Label("Löschen", systemImage: "trash") }
                            }
                        }
                    }
                }
                .padding(Space.l)
                .readableWidth(640)
            }
        }
        .task { await load() }
    }

    private func load() async {
        guard !app.isDemo else { return }
        if let r = try? await API.shared.call("qr/list") {
            links = r["items"].array.compactMap { $0.decode(QRLink.self) }
            baseURL = r["base_url"].string ?? ""
        }
    }
}

// MARK: - StrawDraw (PencilKit)

struct DrawAppView: View {
    @Environment(AppModel.self) private var app
    @State private var canvas = PKCanvasView()
    @State private var saved = false
    @State private var error: String?

    var body: some View {
        CanvasRepresentable(canvas: canvas)
            .ignoresSafeArea(edges: .bottom)
            .toolbar {
                ToolbarItemGroup(placement: .topBarTrailing) {
                    Button { canvas.undoManager?.undo() } label: { Image(systemName: "arrow.uturn.backward") }
                    Button { canvas.drawing = PKDrawing() } label: { Image(systemName: "trash") }
                    Button { Task { await save() } } label: { Image(systemName: saved ? "checkmark.icloud" : "icloud.and.arrow.up") }
                        .accessibilityLabel("In StrawCloud sichern")
                    ShareLink(item: Image(uiImage: renderImage()), preview: SharePreview("Zeichnung", image: Image(uiImage: renderImage()))) { Image(systemName: "square.and.arrow.up") }
                }
            }
            .overlay(alignment: .bottom) { if let error { Banner(kind: .error, text: error).padding() } }
    }

    private func renderImage() -> UIImage {
        let rect = canvas.drawing.bounds.isEmpty ? CGRect(x: 0, y: 0, width: 400, height: 400) : canvas.drawing.bounds.insetBy(dx: -20, dy: -20)
        return canvas.drawing.image(from: rect, scale: 2)
    }

    private func save() async {
        guard !app.isDemo, let data = renderImage().pngData() else { return }
        do {
            _ = try await API.shared.upload(data, name: "Zeichnung-\(Int(Date().timeIntervalSince1970)).png", mime: "image/png", save: true, folder: "Zeichnungen")
            saved = true
        } catch { self.error = error.localizedDescription }
    }
}

struct CanvasRepresentable: UIViewRepresentable {
    var canvas: PKCanvasView
    func makeUIView(context: Context) -> PKCanvasView {
        canvas.drawingPolicy = .anyInput
        canvas.backgroundColor = .systemBackground
        canvas.tool = PKInkingTool(.pen, color: .label, width: 4)
        context.coordinator.picker.setVisible(true, forFirstResponder: canvas)
        context.coordinator.picker.addObserver(canvas)
        canvas.becomeFirstResponder()
        return canvas
    }
    func updateUIView(_ view: PKCanvasView, context: Context) {}
    func makeCoordinator() -> Coordinator { Coordinator() }
    final class Coordinator { let picker = PKToolPicker() }
}

// MARK: - Converter (Bilder, PDF)

struct ConverterAppView: View {
    @Environment(\.kit) private var kit
    @Environment(AppModel.self) private var app
    @State private var items: [PhotosPickerItem] = []
    @State private var images: [UIImage] = []
    @State private var format = "pdf"
    @State private var maxSide = 0
    @State private var quality = 0.85
    @State private var outputs: [URL] = []
    @State private var pdfImport = false
    @State private var mergeImport = false
    @State private var pdfScale = 2.0
    @State private var busy = false
    @State private var error: String?
    @State private var info: String?

    private let sizes: [(Int, String)] = [(0, "Original"), (3000, "3000 px"), (2048, "2048 px"), (1024, "1024 px"), (512, "512 px")]

    var body: some View {
        ZStack {
            StyleBackground()
            ScrollView {
                VStack(alignment: .leading, spacing: Space.l) {
                    VStack(alignment: .leading, spacing: Space.m) {
                        Label("Bilder umwandeln", systemImage: "photo.on.rectangle.angled").font(.headline.weight(.thin))
                        PhotosPicker(selection: $items, maxSelectionCount: 50, matching: .images) {
                            Label(images.isEmpty ? "Bilder auswählen" : "\(images.count) Bilder ausgewählt", systemImage: "plus")
                        }
                        .buttonStyle(.glass)
                        if !images.isEmpty {
                            ScrollView(.horizontal, showsIndicators: false) {
                                HStack(spacing: 6) {
                                    ForEach(Array(images.enumerated()), id: \.offset) { _, img in
                                        Image(uiImage: img).resizable().scaledToFill().frame(width: 54, height: 54)
                                            .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
                                    }
                                }
                            }
                        }
                        Picker("Ziel", selection: $format) {
                            Text("PDF").tag("pdf"); Text("JPEG").tag("jpg"); Text("PNG").tag("png"); Text("HEIC").tag("heic")
                        }
                        .pickerStyle(.segmented)
                        Picker("Größe (lange Seite)", selection: $maxSide) {
                            ForEach(sizes, id: \.0) { Text($0.1).tag($0.0) }
                        }
                        if format == "jpg" || format == "heic" || format == "pdf" {
                            VStack(alignment: .leading, spacing: 2) {
                                HStack { Text("Qualität"); Spacer(); Text("\(Int(quality * 100)) %").monospacedDigit().foregroundStyle(Brand.ink2) }.font(.subheadline)
                                Slider(value: $quality, in: 0.3...1, step: 0.05).tint(kit.accent)
                            }
                        }
                        Button { Task { await convert() } } label: {
                            HStack {
                                if busy { ProgressView().tint(kit.onAccent) }
                                Text(format == "pdf" ? "Als ein PDF speichern" : "Alle \(images.count) umwandeln")
                            }
                                .frame(maxWidth: .infinity)
                        }
                        .buttonStyle(.glassProminent).tint(kit.accent).disabled(images.isEmpty || busy)
                    }
                    .strawCard()

                    VStack(alignment: .leading, spacing: Space.m) {
                        Label("PDF-Werkzeuge", systemImage: "doc.on.doc").font(.headline.weight(.thin))
                        HStack {
                            Text("Bildschärfe").font(.subheadline)
                            Picker("Bildschärfe", selection: $pdfScale) { Text("1×").tag(1.0); Text("2×").tag(2.0); Text("3×").tag(3.0) }.pickerStyle(.segmented)
                        }
                        HStack(spacing: Space.m) {
                            Button { pdfImport = true } label: { Label("Seiten als Bilder", systemImage: "rectangle.split.3x1") }.buttonStyle(.glass)
                            Button { mergeImport = true } label: { Label("PDFs zusammenfügen", systemImage: "doc.on.doc.fill") }.buttonStyle(.glass)
                        }
                    }
                    .strawCard()

                    if let error { Banner(kind: .error, text: error) }
                    if let info { Banner(kind: .success, text: info) }
                    if !outputs.isEmpty {
                        VStack(alignment: .leading, spacing: Space.s) {
                            HStack {
                                SectionLabel(text: "Ergebnis · \(outputs.count) \(outputs.count == 1 ? "Datei" : "Dateien")")
                                Spacer()
                                ShareLink(items: outputs) { Label("Alle teilen", systemImage: "square.and.arrow.up") }
                                Button { Task { await saveToCloud() } } label: { Image(systemName: "icloud.and.arrow.up") }
                                    .accessibilityLabel("In StrawCloud sichern")
                                    .disabled(busy)
                            }
                            ForEach(outputs, id: \.self) { u in
                                HStack {
                                    Image(systemName: FileKind.symbol(for: u.lastPathComponent)).foregroundStyle(kit.accent)
                                    Text(u.lastPathComponent).lineLimit(1)
                                    Spacer()
                                    Text(FileKind.size(Self.size(u))).font(.caption).foregroundStyle(Brand.ink3)
                                    ShareLink(item: u) { Image(systemName: "square.and.arrow.up") }
                                }
                                .strawCard(padding: 12)
                            }
                        }
                    }
                }
                .padding(Space.l)
                .readableWidth(640)
            }
        }
        .onChange(of: items) { _, new in
            Task {
                var out: [UIImage] = []
                for i in new { if let d = try? await i.loadTransferable(type: Data.self), let img = UIImage(data: d) { out.append(img) } }
                images = out
            }
        }
        .fileImporter(isPresented: $pdfImport, allowedContentTypes: [.pdf]) { r in
            if case .success(let url) = r { splitPDF(url) }
        }
        .fileImporter(isPresented: $mergeImport, allowedContentTypes: [.pdf], allowsMultipleSelection: true) { r in
            if case .success(let urls) = r { mergePDFs(urls) }
        }
    }

    private static func size(_ u: URL) -> Int? { (try? u.resourceValues(forKeys: [.fileSizeKey]))?.fileSize }

    private func outDir() -> URL {
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent("Converter-\(Int(Date().timeIntervalSince1970))", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir
    }

    /// Verkleinert auf die lange Seite (0 = Original) und rendert neu (entfernt dabei auch die Drehung aus EXIF).
    private func resized(_ img: UIImage) -> UIImage {
        let side = max(img.size.width, img.size.height)
        let target = maxSide > 0 && side > CGFloat(maxSide) ? CGFloat(maxSide) / side : 1
        let size = CGSize(width: (img.size.width * target).rounded(), height: (img.size.height * target).rounded())
        let f = UIGraphicsImageRendererFormat.default()
        f.scale = 1
        f.opaque = format == "jpg" || format == "pdf"
        return UIGraphicsImageRenderer(size: size, format: f).image { _ in img.draw(in: CGRect(origin: .zero, size: size)) }
    }

    private func convert() async {
        error = nil; info = nil; busy = true
        defer { busy = false }
        let dir = outDir()
        let stamp = Int(Date().timeIntervalSince1970)
        if format == "pdf" {
            let doc = PDFDocument()
            for (i, img) in images.enumerated() {
                let small = resized(img)
                guard let jpg = small.jpegData(compressionQuality: quality), let compact = UIImage(data: jpg), let p = PDFPage(image: compact) else { continue }
                doc.insert(p, at: i)
            }
            let url = dir.appendingPathComponent("StrawMind-\(stamp).pdf")
            if doc.write(to: url) { outputs = [url]; info = "PDF mit \(doc.pageCount) Seiten erstellt." } else { error = "PDF konnte nicht erstellt werden." }
            return
        }
        var out: [URL] = []
        for (i, img) in images.enumerated() {
            let small = resized(img)
            let data: Data?
            switch format {
            case "png": data = small.pngData()
            case "heic": data = small.heicData()
            default: data = small.jpegData(compressionQuality: quality)
            }
            let url = dir.appendingPathComponent(String(format: "Bild-%02d.%@", i + 1, format))
            if let data, (try? data.write(to: url)) != nil { out.append(url) }
            await Task.yield()
        }
        outputs = out
        if out.count == images.count { info = "\(out.count) Bilder umgewandelt." } else { error = "\(images.count - out.count) Bilder konnten nicht umgewandelt werden." }
    }

    private func splitPDF(_ url: URL) {
        error = nil; info = nil
        let ok = url.startAccessingSecurityScopedResource()
        defer { if ok { url.stopAccessingSecurityScopedResource() } }
        guard let doc = PDFDocument(url: url), doc.pageCount > 0 else { error = "PDF konnte nicht gelesen werden."; return }
        let dir = outDir()
        var out: [URL] = []
        for i in 0..<min(doc.pageCount, 200) {
            guard let page = doc.page(at: i) else { continue }
            let box = page.bounds(for: .mediaBox)
            let img = page.thumbnail(of: CGSize(width: box.width * pdfScale, height: box.height * pdfScale), for: .mediaBox)
            let file = dir.appendingPathComponent(String(format: "Seite-%03d.png", i + 1))
            if let d = img.pngData(), (try? d.write(to: file)) != nil { out.append(file) }
        }
        outputs = out
        info = "\(out.count) von \(doc.pageCount) Seiten als Bilder gespeichert."
    }

    private func mergePDFs(_ urls: [URL]) {
        error = nil; info = nil
        let merged = PDFDocument()
        for u in urls {
            let ok = u.startAccessingSecurityScopedResource()
            defer { if ok { u.stopAccessingSecurityScopedResource() } }
            guard let doc = PDFDocument(url: u) else { continue }
            for i in 0..<doc.pageCount { if let p = doc.page(at: i) { merged.insert(p, at: merged.pageCount) } }
        }
        guard merged.pageCount > 0 else { error = "Keine lesbaren PDFs gewählt."; return }
        let out = outDir().appendingPathComponent("Zusammengefügt.pdf")
        if merged.write(to: out) { outputs = [out]; info = "\(urls.count) PDFs mit zusammen \(merged.pageCount) Seiten zusammengefügt." } else { error = "PDF konnte nicht gespeichert werden." }
    }

    private func saveToCloud() async {
        guard !app.isDemo else { info = "Demo: In StrawCloud gesichert."; return }
        busy = true
        defer { busy = false }
        var saved = 0
        for u in outputs {
            guard let d = try? Data(contentsOf: u) else { continue }
            let mime = UTType(filenameExtension: u.pathExtension)?.preferredMIMEType ?? "application/octet-stream"
            do { _ = try await API.shared.upload(d, name: u.lastPathComponent, mime: mime, save: true, folder: "Converter"); saved += 1 }
            catch { self.error = error.localizedDescription; break }
        }
        if saved > 0 { info = "\(saved) \(saved == 1 ? "Datei" : "Dateien") in StrawCloud (Ordner Converter) gesichert." }
    }
}
