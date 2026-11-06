// swift-tools-version: 5.9
import PackageDescription
let package = Package(
    name: "MetalCheck",
    platforms: [.macOS(.v14)],
    targets: [
        .executableTarget(name: "MetalCheck", path: "Sources/MetalCheck",
                          swiftSettings: [.unsafeFlags(["-O"])])
    ]
)
