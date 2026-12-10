#!/bin/bash
# Echter Lauf der Logik unter Linux (Serie, Winterschlaf, Pilze, Lichtstrahl, alter Spielstand, Erinnerungen; v3: Foto-Analyse, Info-Tabelle, Lektionsplan).
# Baut die Attrappen als Bibliotheken in einen Temp-Ordner, kompiliert Core + Domain + NotificationService + logic/main.swift und startet es.
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"; ROOT="$HERE/../.."; export PATH=/opt/swift/usr/bin:$PATH
S="$ROOT/BetterVok/Sources"; W=$(mktemp -d); B=$(mktemp -d)
cp -r "$HERE/stubs" "$W/stubs"; (cd "$W/stubs"; rm -f *.swiftmodule *.swiftdoc *.swiftsourceinfo
  for m in Combine CoreGraphics AVFoundation Speech UserNotifications UIKit NaturalLanguage Vision ImageIO Security WidgetKit; do
    swiftc -parse-as-library -emit-module -emit-library -module-name $m $m.swift -I . -o lib$m.so -swift-version 5 2>&1 | grep error || true
  done)
for d in Core Domain; do mkdir -p "$B/$d"; cp "$S/$d/"*.swift "$B/$d/"; done
mkdir -p "$B/Shared"; cp "$S/../Shared/"*.swift "$B/Shared/" 2>/dev/null   # gemeinsam mit den Widgets (ab Version 2.1)
cp "$S/Services/NotificationService.swift" "$B/"; cp "$HERE/compat.swift" "$B/"; cp "$HERE/logic/main.swift" "$B/main.swift"
# v3: Foto-Analyse, Info-Tabelle, Lektionsplan (reine Logik)
mkdir -p "$B/Svc"; for f in OCRConsensus PageAnalysis InfoTableBuilder OCRLayout CourseJSON PairParser LessonPlanner TaskCatalog ZipArchive; do [ -f "$S/Services/$f.swift" ] && cp "$S/Services/$f.swift" "$B/Svc/"; done
cp "$S/Features/Course/CourseZip.swift" "$S/Features/Course/CoursePack.swift" "$B/Svc/"
(echo "import Foundation"; awk '/^struct ThinkTagFilter/{f=1} f{print} f&&/^}/{exit}' "$S/AI/ByokEngine.swift") > "$B/Svc/ThinkTagFilter.swift"
swiftc -swift-version 5 -I "$W/stubs" -L "$W/stubs" -lCombine -lCoreGraphics -lAVFoundation -lSpeech -lUserNotifications -lUIKit -lNaturalLanguage -lVision -lImageIO -lSecurity -lWidgetKit \
  -Xlinker -rpath -Xlinker "$W/stubs" "$B/main.swift" "$B/compat.swift" "$B/NotificationService.swift" "$B/Core/"*.swift "$B/Domain/"*.swift "$B/Shared/"*.swift "$B/Svc/"*.swift -o "$B/logic_test"
python3 "$HERE/logic/make_zips.py" "$B/zips" >/dev/null; (cd "$B/zips" && python3 "$ROOT/skills/kursbauer/scripts/pack_course.py" "$ROOT/skills/kursbauer/beispiel/latein12" --out "$B/zips/latein12" >/dev/null); mkdir -p "$B/out"; export BV_ZIPS="$B/zips" BV_OUT="$B/out"
"$B/logic_test"; R=$?
[ $R -eq 0 ] && python3 "$HERE/logic/verify_zip.py" "$B/out/aus-swift.zip" || R=1
rm -rf "$W" "$B"; exit $R
