#!/bin/bash
# Checks an app's fastlane/Fastfile without contacting Apple. Usage: bash test.sh <app folder>
export LC_ALL=en_US.UTF-8 FASTLANE_OPT_OUT_USAGE=1 FASTLANE_SKIP_UPDATE_CHECK=1
export GEM_PATH="$(brew --prefix fastlane)/libexec"
export GEM_HOME="$GEM_PATH"
output="$("$(brew --prefix ruby)/bin/ruby" "$(dirname "$0")/test_fastfile.rb" "${1:?Give the app folder}" 2>&1)"
status=$?
grep -a '^RESULT' <<<"$output" | cut -d' ' -f2- || true
grep -aq '^RESULT app' <<<"$output" || { echo "The test itself crashed:"; tail -5 <<<"$output"; }
exit $status
