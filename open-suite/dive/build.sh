#!/bin/zsh
# Baut Dive.app nach build/. Installiert nichts.
# ./build.sh pruefen  baut eine Fassung zum Messen nach build/pruefen/. Sie ist nie die, die installiert wird.
set -e
cd "${0:A:h}"
mkdir -p build/obj
FLAGS=(); APP=build/Dive.app; OUT=build/obj/Dive
if [[ $1 == pruefen ]]; then FLAGS=(-D PRUEFEN); APP=build/pruefen/Dive.app; OUT=build/obj/Dive-pruefen; fi
swiftc -O -wmo -enable-bare-slash-regex $FLAGS -swift-version 5 -target arm64-apple-macos26.0 -parse-as-library Sources/*.swift -o $OUT
mkdir -p $APP/Contents/MacOS $APP/Contents/Resources
cp $OUT $APP/Contents/MacOS/Dive
[[ -x Ohr/.build/release/Ohr ]] || (cd Ohr && swift build -c release)
cp Ohr/.build/release/Ohr $APP/Contents/MacOS/Ohr
cp Info.plist $APP/Contents/Info.plist
if [[ ! -f AppIcon.icns ]]; then
  S=build/obj/AppIcon.iconset; mkdir -p $S
  for n in 128 256 512; do # die kleinen macht macOS daraus
    sips -z $n $n Symbol.png --out $S/icon_${n}x$n.png >/dev/null
    sips -z $((n*2)) $((n*2)) Symbol.png --out $S/icon_${n}x$n@2x.png >/dev/null
  done
  iconutil -c icns $S -o AppIcon.icns
fi
cp AppIcon.icns Training/{klein,spiel}.{bin,json} Training/wege.json $APP/Contents/Resources/
# Eigene Unterschrift, damit die Freigaben von macOS nach jedem Neubau weiter gelten.
D="$HOME/Library/Application Support/Wirbel/signatur"
if [[ -f $D/wirbel.keychain-db ]]; then
  security unlock-keychain -p "$(cat "$D/schluesselbund.txt")" "$D/wirbel.keychain-db"
  codesign --force --options runtime --keychain "$D/wirbel.keychain-db" --sign 70C16F3EC67426199E26CCD5BEE915B7B48FD680 -i com.nilsreimann.wirbel.ohr $APP/Contents/MacOS/Ohr
  codesign --force --keychain "$D/wirbel.keychain-db" --sign 70C16F3EC67426199E26CCD5BEE915B7B48FD680 $APP
else codesign --force --sign - $APP; fi
codesign --verify --strict $APP && echo "Gebaut: $APP"
