#!/bin/bash
# Baut die iOS-/iPadOS-Apps als unsignierte IPAs (ab iOS 17.5). Voraussetzung: Mac mit Xcode und XcodeGen.
# Zum Installieren mit eigener Apple-ID signieren (Xcode, Sideloadly, AltStore) oder über das eigene Entwicklerkonto verteilen.
set -euo pipefail
S="$(cd "$(dirname "$0")/../.." && pwd)"; V="$(cat "$S/VERSION")"; OUT="$S/release/ios"; B="$S/native/apple/build"
python3 "$S/native/apple/project.py"; cd "$B"; xcodegen generate --quiet; mkdir -p "$OUT"
xcodebuild -project OpenSuite.xcodeproj -scheme Alle -configuration Release -sdk iphoneos -destination 'generic/platform=iOS' -derivedDataPath "$B/dd" CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO build 2>&1 | tee "$B/ios.log" | grep -E "error:|warning: .*Shell.swift|BUILD (SUCCEEDED|FAILED)" | sort -u | head -40
for APP in "$B"/dd/Build/Products/Release-iphoneos/*.app; do N="$(basename "$APP" .app)"; T="$(mktemp -d)"; mkdir "$T/Payload"; cp -R "$APP" "$T/Payload/"; (cd "$T" && zip -qry -9 neu.ipa Payload && mv -f neu.ipa "$OUT/$N-$V.ipa"); done
ls -la "$OUT"
