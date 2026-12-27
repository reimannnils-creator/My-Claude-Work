// swift-tools-version: 6.2
import PackageDescription

// Das genaue Ohr: hört jeden Satz mit einem großen Sprachmodell nach, komplett auf dem Mac.
let package = Package(
    name: "Ohr",
    platforms: [.macOS("26.0")],
    dependencies: [
        // github.com/FluidInference/FluidAudio, Stand 7e73ea3 (20.12.2026), Apache 2.0. Liegt hier fest dabei,
        // damit sich nichts unbemerkt ändert. Ohne Sprachausgabe und Sprechererkennung.
        .package(path: "FluidAudio", traits: []),
    ],
    targets: [.executableTarget(name: "Ohr", dependencies: [.product(name: "FluidAudio", package: "FluidAudio")], swiftSettings: [.swiftLanguageMode(.v5)])]
)
