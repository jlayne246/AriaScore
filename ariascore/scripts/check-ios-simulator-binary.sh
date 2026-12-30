#!/usr/bin/env bash
set -euo pipefail

if [[ "${EAS_BUILD_PROFILE:-}" != "ios-simulator" ]]; then
  exit 0
fi

app="ios/build/Build/Products/Release-iphonesimulator/AriaScorePreview.app"
if [[ ! -d "$app" ]]; then
  echo "Expected Release simulator application was not found: $app" >&2
  exit 1
fi
executable=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleExecutable' "$app/Info.plist")
xcrun lipo -info "$app/$executable"
xcrun lipo -verify_arch arm64 "$app/$executable"
echo "Verified ARM64 simulator application binary"
