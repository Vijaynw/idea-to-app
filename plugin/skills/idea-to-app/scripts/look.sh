#!/bin/bash
# Makes the phone screens of an ios app openable in the Browser pane, from a throwaway copy. The app's own folder is only read.
# Usage: look.sh <app folder> <empty or new scratch folder>   Then serve <scratch folder>/dist, as the last line says.
# It shows layout, words, colours, light and dark. It can't show glass, haptics, native controls, safe areas or widgets.
set -euo pipefail
app=${1:?app folder}; to=${2:?scratch folder}
[ -f "$app/app.config.js" ] || { echo "Not an Expo app: $app" >&2; exit 1; }
[ -z "$(ls -A "$to" 2>/dev/null)" ] || [ -f "$to/.look" ] || { echo "$to has other files in it. Give an empty folder." >&2; exit 1; }
mkdir -p "$to"; touch "$to/.look"
# Without the .web files Expo builds the phone screens. Keys stay behind, so nothing reaches a real server.
rsync -a --delete --exclude .look --exclude /node_modules --exclude /.git --exclude /.expo --exclude /dist --exclude /ios --exclude /android --exclude '.env*' --exclude '*.web.*' --exclude /docs --exclude /art "$app/" "$to/"
[ -d "$to/node_modules" ] || cp -cR "$app/node_modules" "$to/node_modules"
cd "$to"
# The website is drawn ahead of time, which phone screens can't be. The copy draws in the browser instead.
mv app.config.js app.base.js
echo "const c = require('./app.base.js'); module.exports = { ...c, web: { ...c.web, output: 'single' } }" > app.config.js
export EXPO_NO_TELEMETRY=1 CI=1
npx expo export --platform web --output-dir dist > look.log 2>&1 || { tail -30 look.log >&2; exit 1; }
echo "Ready: python3 -m http.server <free port> --bind 127.0.0.1 --directory $to/dist"
# One page for each screen, so each opens by its own address
find app -name '*.tsx' ! -name '_*' ! -name '+*' ! -name '*\[*' | sed -e 's|^app/||' -e 's|\.tsx$||' -e 's|([^/]*)/||g' -e 's|index$||' | sort -u | while read -r route; do
  [ -z "$route" ] || { mkdir -p "dist/$route"; cp dist/index.html "dist/$route/index.html"; }
  echo "/$route"
done
