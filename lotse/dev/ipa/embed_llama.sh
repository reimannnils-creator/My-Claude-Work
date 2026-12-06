#!/bin/bash
# embed_llama.sh – legt llama.framework in ein App-Paket und prüft, dass jede @rpath-Abhängigkeit dort liegt.
# Hintergrund: Bei einer .swiftpm-App bettet der Build das dynamische Framework aus dem XCFramework nicht selbst ein.
# Ohne diesen Schritt fehlt in der App der Ordner Frameworks, dyld bricht beim Start ab (weißer Bildschirm, Absturz nach ~1 s).
#
# Aufruf: embed_llama.sh <Lotse.app> <Scheibe: ios-arm64 | ios-arm64_x86_64-simulator> [Schlüsselbund] [Signatur-Identität]
# Mit Schlüsselbund und Identität wird das Framework zusätzlich signiert (Geräte-IPA).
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
# Suchpfad: kommt normalerweise aus Package.swift (linkerSettings); sonst hier nachtragen
if ! otool -l "$APP/$EXE" | grep -q "@executable_path/Frameworks"; then
  echo "Suchpfad @executable_path/Frameworks fehlt im Programm – wird nachgetragen"
  install_name_tool -add_rpath "@executable_path/Frameworks" "$APP/$EXE"
fi
if [ -n "$KC" ] && [ -n "$ID" ]; then
  /usr/bin/codesign --force --keychain "$KC" --sign "$ID" "$APP/Frameworks/llama.framework"
fi
echo "--- Prüfung der dyld-Abhängigkeiten"
bad=0
for dep in $(otool -L "$APP/$EXE" | tail -n +2 | awk '{print $1}' | grep '^@rpath/'); do
  rel=${dep#@rpath/}
  if [ -e "$APP/Frameworks/$rel" ]; then echo "ok    $dep"; else echo "FEHLT $dep"; bad=1; fi
done
otool -l "$APP/$EXE" | grep -A2 LC_RPATH | grep path
[ "$bad" = 0 ] || { echo "FEHLER: Abhängigkeiten fehlen im Paket"; exit 1; }
echo "llama.framework eingebettet ($SLICE)"
