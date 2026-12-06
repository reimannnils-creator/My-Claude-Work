#!/bin/bash
# embed_llama.sh – legt llama.framework in ein App-Paket und prüft, dass jede @rpath-Abhängigkeit dort liegt.
# Hintergrund: Bei einer .swiftpm-App bettet der Build das dynamische Framework aus dem XCFramework nicht selbst ein.
# Ohne diesen Schritt fehlt in der App der Ordner Frameworks, dyld bricht beim Start ab (weißer Bildschirm, Absturz nach ~1 s).
# (Absturzbericht: "Library not loaded: @rpath/llama.framework/llama", beendet beim Start.)
#
# Aufruf: embed_llama.sh <Lotse.app> <Scheibe: ios-arm64 | ios-arm64_x86_64-simulator> [Schlüsselbund] [Signatur-Identität]
# Mit Schlüsselbund und Identität wird das Framework zusätzlich signiert (Geräte-IPA).
# Geprüft werden das Hauptprogramm und alle *.dylib im App-Ordner (Debug-Builds legen den Code in Lotse.debug.dylib).
set -euo pipefail
APP="$1"; SLICE="$2"; KC="${3:-}"; ID="${4:-}"
URL="https://github.com/PrismML-Eng/llama.cpp/releases/download/prism-b12220-41c86f7/llama-prism-b12220-41c86f7-xcframework.zip"
SUM="0147185d53333abd984fe6a1a28ab86cf78a28bb1e9c1126e58add80a7c8132b"   # wie in Package.swift
W="${RUNNER_TEMP:-/tmp}/llamafw"; mkdir -p "$W"
if [ ! -d "$W/build-apple/llama.xcframework" ]; then
  curl -fsSL --retry 3 -o "$W/fw.zip" "$URL"
  echo "$SUM  $W/fw.zip" | shasum -a 256 -c -
  unzip -q -o "$W/fw.zip" -d "$W"
fi
FW="$W/build-apple/llama.xcframework/$SLICE/llama.framework"
[ -d "$FW" ] || { echo "FEHLER: $FW fehlt"; ls "$W/build-apple/llama.xcframework"; exit 1; }
mkdir -p "$APP/Frameworks"
rm -rf "$APP/Frameworks/llama.framework"
cp -R "$FW" "$APP/Frameworks/"
EXE=$(/usr/libexec/PlistBuddy -c "Print :CFBundleExecutable" "$APP/Info.plist")

bad=0
for B in "$APP/$EXE" "$APP"/*.dylib; do
  [ -f "$B" ] || continue
  deps=$(otool -L "$B" | tail -n +2 | awk '{print $1}' | grep '^@rpath/' || true)
  [ -n "$deps" ] || { echo "- $(basename "$B"): keine @rpath-Abhängigkeiten"; continue; }
  # Suchpfad: kommt normalerweise aus Package.swift (linkerSettings); sonst hier nachtragen
  if ! otool -l "$B" | grep -q "path @executable_path/Frameworks "; then
    echo "- $(basename "$B"): Suchpfad @executable_path/Frameworks fehlt – wird nachgetragen"
    install_name_tool -add_rpath "@executable_path/Frameworks" "$B" || echo "  WARNUNG: Nachtragen nicht möglich"
  fi
  for dep in $deps; do
    rel=${dep#@rpath/}
    if [ -e "$APP/Frameworks/$rel" ] || [ -e "$APP/$rel" ]; then echo "ok    $(basename "$B"): $dep"; else echo "FEHLT $(basename "$B"): $dep"; bad=1; fi
  done
  if ! otool -l "$B" | grep -q "path @executable_path/Frameworks "; then echo "FEHLT Suchpfad in $(basename "$B")"; bad=1; fi
  otool -l "$B" | grep -A2 LC_RPATH | grep "path " | sed 's/^ */    rpath: /'
done
if [ -n "$KC" ] && [ -n "$ID" ]; then
  /usr/bin/codesign --force --keychain "$KC" --sign "$ID" "$APP/Frameworks/llama.framework"
fi
[ "$bad" = 0 ] || { echo "FEHLER: Abhängigkeiten oder Suchpfade fehlen im Paket"; exit 1; }
echo "llama.framework eingebettet ($SLICE)"
