import AVFoundation
import ServiceManagement
import SwiftUI

@MainActor
final class Access: ObservableObject {
    @Published var control = false
    @Published var screen = false
    @Published var mic = false
    var ready: Bool { control && screen && mic }

    func refresh() {
        let c = AXIsProcessTrusted(), s = CGPreflightScreenCaptureAccess()
        let m = AVCaptureDevice.authorizationStatus(for: .audio) == .authorized
        if c != control { control = c }
        if s != screen { screen = s }
        if m != mic { mic = m }
    }

    func askControl() {
        AXIsProcessTrustedWithOptions([kAXTrustedCheckOptionPrompt.takeUnretainedValue() as String: true] as CFDictionary)
    }
    func askScreen() {
        if !CGRequestScreenCaptureAccess() { Self.pane("Privacy_ScreenCapture") }
    }
    func askMic() {
        if AVCaptureDevice.authorizationStatus(for: .audio) == .notDetermined {
            AVCaptureDevice.requestAccess(for: .audio) { _ in Task { @MainActor in self.refresh() } }
        } else { Self.pane("Privacy_Microphone") }
    }
    private static func pane(_ name: String) {
        NSWorkspace.shared.open(URL(string: "x-apple.systempreferences:com.apple.preference.security?\(name)")!)
    }
}

@MainActor
final class SettingsForm: ObservableObject {
    @Published var key = ""
    @Published var hasKey = KeyStore.load() != nil
    @Published var keyState = KeyStore.load() == nil ? "Noch keiner gespeichert" : "Im Schlüsselbund gespeichert"
    @Published var checking = false
    @Published var model = Prefs.model
    @Published var resumeBy = Prefs.resumeBy
    @Published var speaks = Prefs.speaks
    @Published var atLogin = SMAppService.mainApp.status == .enabled

    static var startsAtLogin: Bool { SMAppService.mainApp.status == .enabled }
    /// Heißt oder liegt die App jetzt anders, zeigt der Eintrag für die Anmeldung noch auf die alte Stelle.
    static func keepLogin() {
        let d = UserDefaults.standard, path = Bundle.main.bundlePath
        guard path.hasPrefix("/Applications/"), d.string(forKey: "loginPath") != path else { return }
        if startsAtLogin { try? SMAppService.mainApp.unregister(); try? SMAppService.mainApp.register() }
        d.set(path, forKey: "loginPath")
    }
}

struct SettingsView: View {
    @ObservedObject var access: Access
    var checkKey: () async -> String?   // nil: alles gut, sonst der Grund
    var relaunch: () -> Void

    @ObservedObject var form: SettingsForm

    var body: some View {
        Form {
            Section("Freigaben") {
                row("Bedienungshilfen", "Klicken, tippen und 3× Esc erkennen", access.control, access.askControl)
                row("Bildschirmaufnahme", "Sehen, was auf dem Bildschirm ist", access.screen, access.askScreen)
                row("Mikrofon", "Dir zuhören, solange der Kreis offen ist", access.mic, access.askMic)
                if access.control, !access.screen {
                    HStack {
                        Text("Bildschirmaufnahme erlaubt, aber hier steht noch nichts?").foregroundStyle(.secondary)
                        Spacer()
                        Button("Dive neu öffnen", action: relaunch)
                    }
                }
            }
            Section("Anthropic-API-Schlüssel") {
                HStack {
                    SecureField("Schlüssel", text: $form.key, prompt: Text("sk-ant-…")).labelsHidden().onSubmit(save)
                    Button(form.checking ? "Prüfe" : "Speichern", action: save).disabled(form.key.isEmpty || form.checking)
                }
                HStack {
                    Text(form.keyState).foregroundStyle(.secondary)
                    Spacer()
                    if form.hasKey { Button("Entfernen") { KeyStore.delete(); form.hasKey = false; form.keyState = "Entfernt" } }
                }
            }
            Section("Verhalten") {
                Picker("Claude-Modell", selection: $form.model) { ForEach(Model.allCases) { Text($0.label).tag($0) } }
                    .onChange(of: form.model) { _, v in Prefs.model = v }
                Picker("Nach Touchpad-Stopp weiter mit", selection: $form.resumeBy) { ForEach(ResumeBy.allCases) { Text($0.label).tag($0) } }
                    .onChange(of: form.resumeBy) { _, v in Prefs.resumeBy = v }
                Toggle("Antworten vorlesen", isOn: $form.speaks)
                    .onChange(of: form.speaks) { _, on in Prefs.speaks = on }
                Toggle("Beim Anmelden bereithalten", isOn: $form.atLogin)
                    .onChange(of: form.atLogin) { _, on in
                        do { if on { try SMAppService.mainApp.register() } else { try SMAppService.mainApp.unregister() } }
                        catch { form.atLogin = SMAppService.mainApp.status == .enabled }
                    }
            }
            Section {
                Text("3× Esc öffnet und schließt den Kreis. Während Dive arbeitet, gehen Bildschirmfotos an die Claude-API. Deine Stimme bleibt auf diesem Mac, nur der erkannte Text geht mit.\n\nSagst du „Verfolge das Fenster“, behält Dive davon die letzten fünf Minuten im Arbeitsspeicher. Schließt du den Kreis, ist alles gelöscht.\n\nDive \(Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "") ist ein Teil von OpenHarness.")
                    .foregroundStyle(.secondary).fixedSize(horizontal: false, vertical: true)
            }
        }
        .formStyle(.grouped)
        .frame(width: 480)
        .fixedSize(horizontal: false, vertical: true)
    }

    private func row(_ name: String, _ why: String, _ ok: Bool, _ ask: @escaping () -> Void) -> some View {
        HStack {
            VStack(alignment: .leading, spacing: 2) {
                Text(name)
                Text(why).font(.callout).foregroundStyle(.secondary)
            }
            Spacer()
            if ok { Text("Erlaubt").foregroundStyle(.secondary) } else { Button("Erlauben", action: ask) }
        }
    }

    private func save() {
        let k = form.key.trimmingCharacters(in: .whitespacesAndNewlines)
        guard k.hasPrefix("sk-ant-") else { form.keyState = "Das ist kein Anthropic-Schlüssel (beginnt mit sk-ant-)"; return }
        guard KeyStore.save(k) else { form.keyState = "Der Schlüsselbund hat das Speichern abgelehnt"; return }
        form.key = ""; form.hasKey = true; form.checking = true; form.keyState = "Prüfe bei Anthropic"
        Task {
            let problem = await checkKey()
            form.keyState = problem ?? "Gespeichert, Anthropic nimmt ihn an"
            form.checking = false
        }
    }
}
