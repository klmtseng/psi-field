#!/usr/bin/env bash
# Measure the game balance at two commits, using each commit's own engine and content.
# Usage: tools/compare-balance/compare.sh [before] [after]
set -euo pipefail

repo="$(cd "$(dirname "$0")/../.." && pwd)"
before="${1:-9334a5c}"
after="${2:-a961a0b}"
measure="$repo/tools/compare-balance/measure.ts"
work="$(mktemp -d)"

cleanup() {
  for name in before after; do
    git -C "$repo" worktree remove --force "$work/$name" 2>/dev/null || true
  done
  rm -rf "$work"
}
trap cleanup EXIT

cd "$repo"
[ -d node_modules ] || { echo "run 'npm ci' first" >&2; exit 1; }
git worktree add -q --detach "$work/before" "$before"
git worktree add -q --detach "$work/after" "$after"

echo "== before: $(git log -1 --format='%h %s' "$before")"
node --import tsx/esm "$measure" "$work/before"
echo "== after: $(git log -1 --format='%h %s' "$after")"
node --import tsx/esm "$measure" "$work/after"
echo "== after, with PF-E10 back in rounds 7-20"
node --import tsx/esm "$measure" "$work/after" --e10-range 7,20
