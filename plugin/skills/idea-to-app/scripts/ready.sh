#!/bin/bash
# Checks what the pipeline needs before any agent starts. Changes nothing and prints no secrets.
here=$(cd "$(dirname "$0")" && pwd); stop=0
need() { if eval "$2"; then echo "OK    $1"; else echo "$3  $1: $4"; [ "$3" = STOP ] && stop=1; fi; }
codex=$(perl -e 'alarm 45; exec @ARGV' bash "$here/draw.sh" --check 2>&1)
need 'Mac' '[ "$(uname)" = Darwin ]' STOP 'this workflow only runs on a Mac'
need 'Node' 'command -v npm >/dev/null' STOP 'install Node 24 from https://nodejs.org'
need 'Python, for the live screen' 'python3 -c 1 2>/dev/null' STOP 'run "xcode-select --install"'
need 'App template' '[ -f "$here/../starter/brand.json" ]' STOP 'missing. Install the plugin again'
need 'Codex, for the icon and pictures' '[ "$codex" = "Codex is ready." ]' STOP "${codex:-it took longer than 45 seconds}"
need 'fastlane, for the release' 'command -v fastlane >/dev/null' LATER 'run "brew install fastlane"'
need 'Expo, for the release' 'command -v eas >/dev/null' LATER 'run "npm install -g eas-cli", then "eas login"'
need 'App Store Connect key, for the release' '[ "$(grep -cE "^APP_STORE_CONNECT_API_KEY_[A-Z_]+=." ~/.appstoreconnect/fastlane.env 2>/dev/null)" = 3 ]' LATER 'fill in ~/.appstoreconnect/fastlane.env'
exit $stop
