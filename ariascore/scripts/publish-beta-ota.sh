#!/usr/bin/env bash
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
[[ "$(git branch --show-current)" == "release/2.0.0-beta" ]] || { echo 'Not on beta branch' >&2; exit 1; }
[[ -z "$(git status --porcelain)" ]] || { echo 'Working tree must be clean' >&2; exit 1; }
sha="${1:-}"
[[ "$sha" =~ ^[0-9a-fA-F]{40}$ ]] || { echo 'Supply the full SHA of the tested beta build' >&2; exit 1; }
git cat-file -e "$sha^{commit}"
git merge-base --is-ancestor "$sha" HEAD
git diff --exit-code "$sha" HEAD -- ariascore/android ariascore/ios ariascore/modules ariascore/native ariascore/plugins ariascore/package.json ariascore/package-lock.json ariascore/app.json ariascore/app.config.js ariascore/eas.json ariascore/metro.config.js ariascore/babel.config.js ariascore/react-native.config.js ':(glob)ariascore/**/*.kt' ':(glob)ariascore/**/*.java' ':(glob)ariascore/**/*.swift' ':(glob)ariascore/**/*.m' ':(glob)ariascore/**/*.mm' ':(glob)ariascore/**/*.podspec'
cd ariascore
export APP_VARIANT=production APP_VERSION=2.0.0 USE_DEV_CLIENT=false EXPO_PUBLIC_BUILD_MODE=production
python3 scripts/check-ota-config.py
runtime=$(npx --no-install expo config --type public --json | node -e 'const c = JSON.parse(require("fs").readFileSync(0,"utf8")); process.stdout.write(c.runtimeVersion)')
builds=$(npx eas-cli build:list --platform android --build-profile beta --channel beta --runtime-version "$runtime" --status finished --limit 1 --json --non-interactive)
printf '%s' "$builds" | node -e 'const b=JSON.parse(require("fs").readFileSync(0,"utf8"))[0]; if(!b || b.gitCommitHash!==process.argv[1]) throw Error("Latest completed compatible beta build does not match supplied SHA")' "$sha"
npx eas-cli channel:view beta
read -r -p "Confirm beta channel is exclusively mapped to the beta branch; type PUBLISH-BETA to continue: " confirm
[[ "$confirm" == "PUBLISH-BETA" ]] || exit 1
npx eas-cli update --channel beta --environment production --platform android --message "Beta $(git rev-parse --short HEAD)"
