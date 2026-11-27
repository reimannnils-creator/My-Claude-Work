#!/bin/bash
# Parst alle SVGs aus Resources/Art mit dem ECHTEN App-Parser (unter Linux, mit kleiner SwiftUI-Attrappe),
# schreibt sie neu und vergleicht Original gegen Neuausgabe pixelweise in Chromium (Playwright).
set -e; HERE="$(cd "$(dirname "$0")" && pwd)"; ROOT="$HERE/../.."; export PATH=/opt/swift/usr/bin:$PATH
W=$(mktemp -d); mkdir -p $W/stubs $W/src $W/out
cp "$HERE/svg/SwiftUI_stub.swift" $W/stubs/SwiftUI.swift
swiftc -emit-library -emit-module -module-name SwiftUI -swift-version 5 $W/stubs/SwiftUI.swift -o $W/stubs/libSwiftUI.so -emit-module-path $W/stubs/SwiftUI.swiftmodule
cp "$ROOT/BetterVok/Sources/Art/SVGParser.swift" "$ROOT/BetterVok/Sources/Art/SVGDocumentParser.swift" "$HERE/svg/main.swift" $W/src/
sed -i '0,/^import Foundation/s//import Foundation\nimport FoundationXML/' $W/src/SVGDocumentParser.swift
swiftc -swift-version 5 -I $W/stubs -L $W/stubs -lSwiftUI $W/src/*.swift -o $W/svgdump -Xlinker -rpath -Xlinker $W/stubs
$W/svgdump "$ROOT/BetterVok/Resources/Art" $W/out
sed "s#/home/claude/my-claude-work/BetterVok/Resources/Art#$ROOT/BetterVok/Resources/Art#; s#/home/claude/svgtest/out#$W/out#; s#/home/claude/svgtest/diff_#$W/diff_#" "$HERE/svg/compare.py" > $W/compare.py
python3 -I $W/compare.py
