#!/bin/bash
# Typprüfung von Core, Domain, AI, Services unter Linux (ohne SwiftUI). Ausgabe: nur Fehler. Leer = ok.
HERE="$(cd "$(dirname "$0")" && pwd)"; ROOT="$HERE/../.."
export PATH=/opt/swift/usr/bin:$PATH
S="$ROOT/BetterVok/Sources"; T=$(mktemp -d)
for d in Core Domain AI Services; do mkdir -p $T/$d; cp $S/$d/*.swift $T/$d/; done
cp "$S/Features/Course/CourseZip.swift" "$T/Services/"   # reine Logik, liegt aber bei den Kurs-Ansichten
mkdir -p $T/Shared; cp "$ROOT"/BetterVok/Shared/*.swift $T/Shared/ 2>/dev/null   # gemeinsam mit den Widgets (ab Version 2.1)
for f in $(grep -l "URLSession\|URLRequest\|HTTPURLResponse" $T/*/*.swift); do sed -i '0,/^import Foundation/s//import Foundation\nimport FoundationNetworking/' $f; done
sed -i "/waitsForConnectivity/d" $T/AI/ByokEngine.swift
cp "$HERE/compat.swift" $T/
swiftc -typecheck -swift-version 5 -I "$HERE/stubs" $T/*.swift $T/*/*.swift 2>&1 | grep -E "error:" | sed "s#$T/##" | sort -u
rm -rf $T
