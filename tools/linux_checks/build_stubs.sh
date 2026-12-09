#!/bin/bash
# Baut die Attrappen für Apple-Frameworks (nur für die Linux-Prüfung). Braucht Swift 6.x für Linux im PATH.
set -e; cd "$(dirname "$0")/stubs"
for m in Combine CoreGraphics AVFoundation Speech UserNotifications UIKit NaturalLanguage Vision ImageIO Security MLXLMCommon MLXLLM WidgetKit StoreKit; do
  swiftc -parse-as-library -emit-module -module-name $m $m.swift -I . -o $m.swiftmodule 2>&1 | grep error || true
done; echo "Attrappen gebaut"
