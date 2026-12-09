#!/bin/bash
# Baut better-vok-swift.zip: Icon, Zusammenfassung, alle Swift-Dateien, Projektdatei, Ressourcen (Grafiken/Inhalte), Werkzeuge, Workflow.
set -e
OUT=${1:-/home/claude/deliver/better-vok-swift.zip}
T=$(mktemp -d); D="$T/better-vok-swift"; mkdir -p "$D"
cp BetterVok/Resources/Assets.xcassets/AppIcon.appiconset/icon-1024.png "$D/app-icon-1024.png"
cp docs/ZUSAMMENFASSUNG.md "$D/ZUSAMMENFASSUNG.md"
cp -r BetterVok "$D/BetterVok"
mkdir -p "$D/docs" "$D/tools" "$D/.github/workflows"
cp docs/SUPERVOK_MAXVOK.md docs/CONTRACT_V2.md docs/AGENT_*_REPORT.md docs/CONTRACT_CHANGES.md docs/REFERENZ_DUOLINGO.md docs/REFERENZ_V6.md docs/DESIGN_V6.md docs/V6_PLAN.md "$D/docs/" 2>/dev/null || true
cp -r docs/v6_bilder "$D/docs/" 2>/dev/null || true
cp tools/*.py tools/*.js tools/*.sh "$D/tools/" 2>/dev/null || true
cp -r tools/linux_checks tools/agent_a_tests tools/art tools/sound tools/preview "$D/tools/" 2>/dev/null || true
cp .github/workflows/bettervok-ipa.yml .github/workflows/bettervok-shots.yml "$D/.github/workflows/" 2>/dev/null || cp .github/workflows/bettervok-ipa.yml "$D/.github/workflows/"
cp -r server skills "$D/" 2>/dev/null || true   # Max-Server und Claude-Skill „Kursbauer“
find "$D" -name "__pycache__" -prune -exec rm -rf {} + 2>/dev/null || true
cp codemagic.yaml "$D/" 2>/dev/null || true
find "$D/tools/linux_checks" \( -name "*.swiftmodule" -o -name "*.swiftdoc" -o -name "*.swiftsourceinfo" \) -delete
rm -f "$OUT"; (cd "$T" && zip -qr "$OUT" better-vok-swift)
unzip -l "$OUT" | tail -1; rm -rf "$T"
