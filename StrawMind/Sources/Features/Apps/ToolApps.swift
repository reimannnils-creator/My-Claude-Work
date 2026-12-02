import SwiftUI
import PencilKit
import PhotosUI
import PDFKit
import CoreLocation
import UniformTypeIdentifiers

// MARK: - StrawSun (Wetter)

struct SunAppView: View {
    @Environment(\.kit) private var kit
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
                            Text(w.place).font(.title2.weight(.ultraLight)).fontDesign(kit.titleDesign)
                            Image(systemName: WeatherService.symbol(w.code)).symbolRenderingMode(.multicolor).font(.system(size: 76))
                            Text("\(Int(w.temperature.rounded()))°").font(.system(size: 84, weight: .ultraLight, design: .rounded))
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
        do { weather = try await WeatherService.load(city: city) } catch { self.error = error.localizedDescription }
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
                                    Text(l.label ?? l.target_url).font(.subheadline.weight(.ultraLight)).lineLimit(1)
                                    Text(l.target_url).font(.caption).foregroundStyle(.secondary).lineLimit(1)
                                }
                                Spacer()
                                Text("\(l.scans ?? 0)").font(.title3.weight(.ultraLight).monospacedDigit())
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
    @State private var items: [PhotosPickerItem] = []
    @State private var images: [UIImage] = []
    @State private var format = "pdf"
    @State private var output: URL?
    @State private var pdfImport = false
    @State private var error: String?

    var body: some View {
        ZStack {
            StyleBackground()
            ScrollView {
                VStack(alignment: .leading, spacing: Space.l) {
                    VStack(alignment: .leading, spacing: Space.m) {
                        Label("Bilder umwandeln", systemImage: "photo.on.rectangle.angled").font(.headline.weight(.ultraLight))
                        PhotosPicker(selection: $items, maxSelectionCount: 30, matching: .images) {
                            Label(images.isEmpty ? "Bilder auswählen" : "\(images.count) Bilder ausgewählt", systemImage: "plus")
                        }
                        .buttonStyle(.glass)
                        Picker("Ziel", selection: $format) {
                            Text("PDF").tag("pdf"); Text("JPEG").tag("jpg"); Text("PNG").tag("png"); Text("HEIC").tag("heic")
                        }
                        .pickerStyle(.segmented)
                        Button("Umwandeln") { convert() }.buttonStyle(.glassProminent).tint(kit.accent).disabled(images.isEmpty)
                    }
                    .strawCard()

                    VStack(alignment: .leading, spacing: Space.m) {
                        Label("PDF in Bilder zerlegen", systemImage: "doc.on.doc").font(.headline.weight(.ultraLight))
                        Button("PDF wählen") { pdfImport = true }.buttonStyle(.glass)
                    }
                    .strawCard()

                    if let error { Banner(kind: .error, text: error) }
                    if let output {
                        HStack {
                            Image(systemName: "checkmark.circle.fill").foregroundStyle(Brand.hotPink)
                            Text(output.lastPathComponent).lineLimit(1)
                            Spacer()
                            ShareLink(item: output) { Label("Teilen", systemImage: "square.and.arrow.up") }
                        }
                        .strawCard(padding: 12)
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
    }

    private func convert() {
        error = nil
        let dir = FileManager.default.temporaryDirectory
        if format == "pdf" {
            let doc = PDFDocument()
            for (i, img) in images.enumerated() { if let p = PDFPage(image: img) { doc.insert(p, at: i) } }
            let url = dir.appendingPathComponent("StrawMind-\(Int(Date().timeIntervalSince1970)).pdf")
            output = doc.write(to: url) ? url : nil
            if output == nil { error = "PDF konnte nicht erstellt werden." }
            return
        }
        // Mehrere Bilder: erstes Bild teilen, alle als ZIP wäre die Erweiterung
        guard let img = images.first else { return }
        let url = dir.appendingPathComponent("Bild-\(Int(Date().timeIntervalSince1970)).\(format)")
        let data: Data?
        switch format {
        case "png": data = img.pngData()
        case "heic": data = img.heicData()
        default: data = img.jpegData(compressionQuality: 0.9)
        }
        if let data, (try? data.write(to: url)) != nil { output = url } else { error = "Umwandeln fehlgeschlagen." }
    }

    private func splitPDF(_ url: URL) {
        let ok = url.startAccessingSecurityScopedResource()
        defer { if ok { url.stopAccessingSecurityScopedResource() } }
        guard let doc = PDFDocument(url: url), doc.pageCount > 0, let page = doc.page(at: 0) else { error = "PDF konnte nicht gelesen werden."; return }
        let img = page.thumbnail(of: CGSize(width: 1600, height: 2200), for: .mediaBox)
        let out = FileManager.default.temporaryDirectory.appendingPathComponent("Seite-1.png")
        if let d = img.pngData(), (try? d.write(to: out)) != nil { output = out }
    }
}
