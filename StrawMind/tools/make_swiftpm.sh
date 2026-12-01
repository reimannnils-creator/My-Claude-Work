#!/bin/sh
# Baut StrawMind.swiftpm (für Swift Playgrounds) aus Sources/ und Playgrounds/Package.swift.
# Aufruf aus dem Ordner StrawMind:  sh tools/make_swiftpm.sh [Zielordner]
set -e
OUT="${1:-build}"
PKG="$OUT/StrawMind.swiftpm"
rm -rf "$PKG"
mkdir -p "$PKG"
cp Playgrounds/Package.swift "$PKG/Package.swift"
cp -R Sources "$PKG/Sources"
( cd "$OUT" && rm -f StrawMind.swiftpm.zip && zip -qr StrawMind.swiftpm.zip StrawMind.swiftpm )
echo "Fertig: $PKG und $OUT/StrawMind.swiftpm.zip"
