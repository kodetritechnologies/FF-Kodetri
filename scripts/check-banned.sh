#!/usr/bin/env bash
# Fails when a banned word appears anywhere in the project (file contents or file names).
# The word list is kept outside the project: it comes from $BANNED_WORDS (comma separated)
# or from the file $BANNED_WORDS_FILE (one word per line), which defaults to
# ~/.config/standalone/banned-words.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

words=()
if [ -n "${BANNED_WORDS:-}" ]; then
  IFS=',' read -ra words <<<"$BANNED_WORDS"
else
  list="${BANNED_WORDS_FILE:-$HOME/.config/standalone/banned-words}"
  if [ -f "$list" ]; then
    while IFS= read -r line; do
      [ -n "$line" ] && words+=("$line")
    done <"$list"
  fi
fi

if [ "${#words[@]}" -eq 0 ]; then
  echo "check-banned: no word list found (set BANNED_WORDS or create ~/.config/standalone/banned-words)" >&2
  exit 2
fi

pattern="$(IFS='|'; echo "${words[*]}")"
excludes=(--exclude-dir=node_modules --exclude-dir=.next --exclude-dir=.git --exclude-dir=logs --exclude-dir=uploads)

status=0
if grep -rIilE "${excludes[@]}" -e "$pattern" . ; then
  echo "check-banned: banned word found in the files listed above" >&2
  status=1
fi
if find . \( -name node_modules -o -name .next -o -name .git \) -prune -o -print | grep -iE "$pattern"; then
  echo "check-banned: banned word found in the file names listed above" >&2
  status=1
fi

[ "$status" -eq 0 ] && echo "check-banned: clean"
exit "$status"
