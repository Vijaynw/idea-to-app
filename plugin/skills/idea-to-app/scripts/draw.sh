#!/bin/bash
# Draws one picture with Codex's built-in image tool, on the user's own ChatGPT plan. No API key.
# bash draw.sh out.png "what to draw" [reference.png ...]
# bash draw.sh --check      asks Codex for one word, to see that it is installed, signed in and online
# Codex runs without the user's config, ChatGPT connectors or plugins, and it can't open the Mac's Keychain.
# It would normally ask the Keychain which websites to trust, so it gets macOS's own certificate file instead.
set -uo pipefail
command -v codex >/dev/null || { echo 'Error: Codex is not installed. Run "npm install -g @openai/codex", then "codex login".'; exit 1; }
[ -s "${CODEX_HOME:=$HOME/.codex}/auth.json" ] || { echo 'Error: Codex is not signed in. Run "codex login".'; exit 1; }
work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
rules="(version 1)(allow default)(deny process-exec (literal \"/usr/bin/security\") (literal \"/usr/bin/codesign\"))(deny file* (subpath \"$HOME/Library/Keychains\") (subpath \"/Library/Keychains\"))(deny mach-lookup (global-name \"com.apple.SecurityServer\") (global-name \"com.apple.securityd.xpc\"))"
run() {
  SSL_CERT_FILE=/etc/ssl/cert.pem /usr/bin/sandbox-exec -p "$rules" codex exec --ignore-user-config --disable apps --disable plugins --skip-git-repo-check -s read-only --effort low --json -C "$work" "$@" - > "$work/log" 2> "$work/errors"
}
why() { grep -hiE 'error|limit|failed|expired|log in' "$work/log" "$work/errors" | tail -1 | cut -c1-300; }

if [ "${1:-}" = --check ]; then
  echo 'Reply with the word ok. Run no commands.' | run --ephemeral
  grep -q '"type":"agent_message"' "$work/log" && echo 'Codex is ready.' && exit 0
  echo "Error: Codex does not answer. $(why)"; exit 1
fi

[ $# -ge 2 ] || { echo 'Error: use draw.sh out.png "what to draw" [reference.png ...]'; exit 1; }
out=$1 prompt=$2; shift 2
[ -e "$out" ] && { echo "Error: $out already exists. Pick a new name."; exit 1; }
for ref in "$@"; do [ -f "$ref" ] || { echo "Error: $ref is missing."; exit 1; }; done
printf 'Call your built-in image_gen tool exactly once, then stop. Run no commands and open no files. Any attached pictures are style references.\n\n%s\n' "$prompt" | run ${1+"${@/#/--image=}"}
thread=$(sed -n 's/.*"thread_id":"\([^"]*\)".*/\1/p' "$work/log" | head -1)
made=$(ls -t "$CODEX_HOME/generated_images/${thread:-none}"/*.png 2>/dev/null | head -1)
[ -n "$made" ] || { echo "Error: Codex made no picture. $(why)"; exit 1; }
mkdir -p "$(dirname "$out")" && cp "$made" "$out" && echo "$out $(sips -g pixelWidth -g pixelHeight -g hasAlpha "$out" | awk '/:/{printf "%s ", $2}')"
