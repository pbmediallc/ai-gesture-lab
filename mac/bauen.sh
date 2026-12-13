#!/bin/bash
# AI GESTURE LAB · mac/bauen.sh — baut die Mac-App, signiert und notarisiert sie.
#
#   ./mac/bauen.sh              bauen, mit Developer ID signieren, notarisieren, DMG schreiben
#   ./mac/bauen.sh --lokal      nur bauen (ohne Zertifikat, läuft nur auf diesem Mac)
#
# Signieren braucht ein Zertifikat „Developer ID Application“ im Schlüsselbund (Apple Developer Program).
#   SIGN_IDENTITY="Developer ID Application: Name (TEAMID)"   sonst wird das erste gefundene genommen
# Notarisieren braucht einen App-Store-Connect-Schlüssel, einer der beiden Wege:
#   NOTARY_PROFILE=<name>                         ein mit `xcrun notarytool store-credentials` gemerktes Profil
#   ASC_KEY_ID=<id>  ASC_ISSUER_ID=<uuid>         Schlüsseldatei ~/.appstoreconnect/private_keys/AuthKey_<id>.p8
# Fehlt das, wird signiert, aber nicht notarisiert, und das Skript sagt es.
set -euo pipefail
cd "$(dirname "$0")"
NAME="AI Gesture Lab"
AUS="build.noindex"   # .noindex: Spotlight und Launchpad zeigen die Bau-Kopien nicht
APP="$AUS/$NAME.app"
DMG="$AUS/AI-Gesture-Lab.dmg"
LOKAL=0; [ "${1:-}" = "--lokal" ] && LOKAL=1

echo "▸ Hand-Erkennung für den Betrieb ohne Netz"
../werkzeug/hole-mediapipe.sh

command -v xcodegen >/dev/null && xcodegen generate --quiet

IDENT="${SIGN_IDENTITY:-}"
if [ $LOKAL -eq 0 ] && [ -z "$IDENT" ]; then
  IDENT="$(security find-identity -v -p codesigning | sed -n 's/.*"\(Developer ID Application: [^"]*\)".*/\1/p' | head -1)"
fi
if [ $LOKAL -eq 1 ] || [ -z "$IDENT" ]; then
  [ $LOKAL -eq 0 ] && echo "⚠ Kein Zertifikat „Developer ID Application“ gefunden. Es wird nur lokal gebaut."
  IDENT="-"; TEAM=""
else
  TEAM="$(echo "$IDENT" | sed -n 's/.*(\([A-Z0-9]*\))$/\1/p')"
fi

echo "▸ Bauen (Signatur: $IDENT)"
rm -rf "$APP"
xcodebuild -project GestureLab.xcodeproj -scheme GestureLab -configuration Release -derivedDataPath "$AUS/dd" \
  CODE_SIGN_IDENTITY="$IDENT" DEVELOPMENT_TEAM="$TEAM" CODE_SIGN_INJECT_BASE_ENTITLEMENTS=NO \
  OTHER_CODE_SIGN_FLAGS="$([ "$IDENT" = "-" ] || echo --timestamp)" build 2>&1 | grep -E "error:|\*\* BUILD" || true
ditto "$AUS/dd/Build/Products/Release/$NAME.app" "$APP"
# Die Zwischenkopie von Xcode gleich wieder weg: es soll genau eine App geben.
rm -rf "$AUS/dd/Build/Products/Release/$NAME.app"
# Zum Schluss noch einmal über das ganze Paket signieren: die Lab-Dateien im Ordner web gehören zur Signatur.
if [ "$IDENT" = "-" ]; then
  codesign --force --sign - --entitlements GestureLab/GestureLab.entitlements "$APP"
else
  codesign --force --options runtime --timestamp --entitlements GestureLab/GestureLab.entitlements --sign "$IDENT" "$APP"
fi
codesign --verify --deep --strict "$APP"
echo "  $(du -sh "$APP" | cut -f1)  $APP"
if [ "$IDENT" = "-" ]; then echo "✓ Lokal gebaut (nicht signiert, nicht notarisiert)."; exit 0; fi

# Zugang für die Notarisierung
NOTAR=()
if [ -n "${NOTARY_PROFILE:-}" ]; then
  NOTAR=(--keychain-profile "$NOTARY_PROFILE")
else
  KEYDIR="$HOME/.appstoreconnect/private_keys"
  ISSUER="${ASC_ISSUER_ID:-}"
  [ -z "$ISSUER" ] && [ -f "${ASC_ISSUER_FILE:-/dev/null}" ] && ISSUER="$(tr -d '[:space:]' < "$ASC_ISSUER_FILE")"
  if [ -n "$ISSUER" ]; then
    for p8 in ${ASC_KEY_ID:+"$KEYDIR/AuthKey_$ASC_KEY_ID.p8"} "$KEYDIR"/AuthKey_*.p8; do
      [ -f "$p8" ] || continue
      id="$(basename "$p8" .p8)"; id="${id#AuthKey_}"
      if xcrun notarytool history --key "$p8" --key-id "$id" --issuer "$ISSUER" >/dev/null 2>&1; then NOTAR=(--key "$p8" --key-id "$id" --issuer "$ISSUER"); break; fi
    done
  fi
fi
if [ ${#NOTAR[@]} -eq 0 ]; then
  echo "⚠ Signiert, aber NICHT notarisiert: kein Zugang gefunden (NOTARY_PROFILE oder ASC_KEY_ID + ASC_ISSUER_ID setzen)."
  exit 2
fi

echo "▸ App notarisieren"
ditto -c -k --keepParent "$APP" "$AUS/app.zip"
xcrun notarytool submit "$AUS/app.zip" "${NOTAR[@]}" --wait | tee "$AUS/notar-app.log" | grep -E "id:|status:" | tail -2
grep -q "status: Accepted" "$AUS/notar-app.log"
xcrun stapler staple -q "$APP"
rm -f "$AUS/app.zip"

echo "▸ DMG bauen, signieren, notarisieren"
STUFE="$AUS/dmg"; rm -rf "$STUFE" "$DMG"; mkdir -p "$STUFE"
ditto "$APP" "$STUFE/$NAME.app"
ln -s /Applications "$STUFE/Programme"
hdiutil create -quiet -volname "$NAME" -srcfolder "$STUFE" -fs HFS+ -format UDZO -imagekey zlib-level=9 "$DMG"
rm -rf "$STUFE"
codesign --sign "$IDENT" --timestamp "$DMG"
xcrun notarytool submit "$DMG" "${NOTAR[@]}" --wait | tee "$AUS/notar-dmg.log" | grep -E "id:|status:" | tail -2
grep -q "status: Accepted" "$AUS/notar-dmg.log"
xcrun stapler staple -q "$DMG"

echo "▸ Prüfen"
spctl -a -vv "$APP" 2>&1 | sed 's/^/  /'
spctl -a -vv -t open --context context:primary-signature "$DMG" 2>&1 | sed 's/^/  /'
xcrun stapler validate -q "$APP" && xcrun stapler validate -q "$DMG" && echo "  Notarisierung haftet an App und DMG"
# Die fertige App steckt im DMG. Die lose Kopie wird gelöscht, damit es auf dem Mac nie zwei gibt.
rm -rf "$APP"
echo "✓ Fertig: $DMG ($(du -sh "$DMG" | cut -f1), SHA-256 $(shasum -a 256 "$DMG" | cut -c1-16)…)"
