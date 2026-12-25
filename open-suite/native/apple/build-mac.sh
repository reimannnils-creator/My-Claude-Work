#!/bin/bash
# Baut die zwölf macOS-Apps (Universal: Apple Silicon und Intel, ab macOS 14.5), signiert sie ad hoc und packt ein DMG.
# Aufruf auf einem Mac mit Xcode: native/apple/build-mac.sh
set -euo pipefail
S="$(cd "$(dirname "$0")/../.." && pwd)"; V="$(cat "$S/VERSION")"; OUT="$S/release/macos"; T="$(mktemp -d)"
mkdir -p "$OUT/apps" "$T/stage"; SDK="$(xcrun --sdk macosx --show-sdk-path)"
for A in arm64 x86_64; do xcrun swiftc -O -parse-as-library -sdk "$SDK" -target "$A-apple-macos14.5" -framework WebKit -framework AppKit "$S/native/apple/Shell.swift" -o "$T/shell-$A"; done
lipo -create "$T/shell-arm64" "$T/shell-x86_64" -output "$T/shell"; strip -x "$T/shell"
python3 - "$S/tools/apps.json" > "$T/list" <<'PY'
import json,sys
for a in json.load(open(sys.argv[1])): print(a["id"],a["name"])
PY
while read -r ID NAME; do
  APP="$T/stage/$NAME.app"; mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
  cp "$T/shell" "$APP/Contents/MacOS/$NAME"; cp "$S/release/html/$NAME/index.html" "$APP/Contents/Resources/app.html"; cp "$S/native/shared/selftest.js" "$APP/Contents/Resources/"
  printf '{"id":"%s","name":"%s"}' "$ID" "$NAME" > "$APP/Contents/Resources/app.json"
  I="$T/$ID.iconset"; mkdir -p "$I"; for N in 16 32 128 256 512; do sips -z $N $N "$S/native/icons/$ID/mac-1024.png" --out "$I/icon_${N}x$N.png" >/dev/null; sips -z $((N*2)) $((N*2)) "$S/native/icons/$ID/mac-1024.png" --out "$I/icon_${N}x$N@2x.png" >/dev/null; done
  iconutil -c icns "$I" -o "$APP/Contents/Resources/icon.icns"
  cat > "$APP/Contents/Info.plist" <<PL
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>com.nilsreimann.$ID</string>
<key>CFBundleName</key><string>$NAME</string><key>CFBundleDisplayName</key><string>$NAME</string>
<key>CFBundleExecutable</key><string>$NAME</string><key>CFBundleIconFile</key><string>icon</string>
<key>CFBundlePackageType</key><string>APPL</string><key>CFBundleShortVersionString</key><string>$V</string><key>CFBundleVersion</key><string>$V</string>
<key>CFBundleDevelopmentRegion</key><string>de</string><key>CFBundleLocalizations</key><array><string>de</string></array>
<key>LSMinimumSystemVersion</key><string>14.5</string><key>LSApplicationCategoryType</key><string>public.app-category.productivity</string>
<key>NSHighResolutionCapable</key><true/><key>NSPrincipalClass</key><string>NSApplication</string>
<key>NSMicrophoneUsageDescription</key><string>$NAME nimmt nur auf, wenn du die Aufnahme startest.</string>
</dict></plist>
PL
  codesign --force --sign - --timestamp=none "$APP"; codesign --verify --strict "$APP"; ditto "$APP" "$OUT/apps/$NAME.app"
done < "$T/list"
ln -s /Applications "$T/stage/Programme"
hdiutil create -volname "Open Suite" -srcfolder "$T/stage" -format ULMO -ov "$OUT/OpenSuite-$V-macOS.dmg" >/dev/null
ls -la "$OUT"
