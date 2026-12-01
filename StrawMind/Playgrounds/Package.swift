// swift-tools-version: 5.9

// StrawMind als App-Playground für Swift Playgrounds (iPad/Mac) und Xcode.
// Wird von tools/make_swiftpm.sh zusammen mit dem Ordner Sources in StrawMind.swiftpm kopiert.

import PackageDescription
import AppleProductTypes

let package = Package(
    name: "StrawMind",
    platforms: [
        .iOS("26.0")
    ],
    products: [
        .iOSApplication(
            name: "StrawMind",
            targets: ["AppModule"],
            bundleIdentifier: "com.nilsreimann.strawmind",
            displayVersion: "2.0",
            bundleVersion: "1",
            appIcon: .asset("AppIcon"),
            accentColor: .asset("AccentColor"),
            supportedDeviceFamilies: [
                .pad,
                .phone
            ],
            supportedInterfaceOrientations: [
                .portrait,
                .landscapeRight,
                .landscapeLeft,
                .portraitUpsideDown(.when(deviceFamilies: [.pad]))
            ],
            capabilities: [
                .microphone(purposeString: "StrawMind nutzt das Mikrofon, wenn du eine Nachricht diktierst oder per Sprache mit der KI sprichst."),
                .speechRecognition(purposeString: "StrawMind wandelt deine Sprache in Text um, damit du Nachrichten diktieren kannst."),
                .camera(purposeString: "StrawMind nutzt die Kamera, wenn du ein Foto für die KI aufnimmst, z. B. von einer Pflanze oder einer Aufgabe."),
                .photoLibraryAdd(purposeString: "StrawMind speichert Bilder, die du erstellt hast, in deiner Fotomediathek."),
                .locationWhenInUse(purposeString: "StrawMind nutzt deinen ungefähren Standort für Wetter und Sonnenzeiten. Der Standort wird nicht gespeichert.")
            ],
            appCategory: .productivity
        )
    ],
    targets: [
        .executableTarget(
            name: "AppModule",
            path: "Sources"
        )
    ],
    swiftLanguageVersions: [.v5]
)
