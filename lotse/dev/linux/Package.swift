// swift-tools-version: 5.9
import PackageDescription
let package = Package(
    name: "EngineTest",
    targets: [
        .target(name: "Emu", path: "Sources/Emu", exclude: ["kernels.inc", "metal_shim.h"],
                cxxSettings: [.unsafeFlags(["-O2", "-Wno-unknown-attributes", "-std=c++17"])]),
        .executableTarget(name: "EngineTest", dependencies: ["Emu"], path: "Sources/EngineTest",
                          swiftSettings: [.unsafeFlags(["-Ounchecked"])])
    ],
    cxxLanguageStandard: .cxx17
)
