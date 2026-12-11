#!/usr/bin/env bash
# Squash-merges a PR, restarts the working branch from main and waits until production serves
# the change. Agent workflow helper (CLAUDE.md, "Shipping a PR"); run only after wait.sh says READY.
# Usage: scripts/pr/merge.sh <pr-number> [production-path] [text-production-must-contain]
set -euo pipefail
PR=$1 PATH_=${2:-/} TEXT=${3:-}
REPO=autioch/pdf-tools
BRANCH=$(gh api "repos/$REPO/pulls/$PR" --jq .head.ref)

gh api -X PUT "repos/$REPO/pulls/$PR/merge" -f merge_method=squash --jq .message >/dev/null
OLD=$(git rev-parse HEAD)
git fetch -q origin main
git checkout -q -B "$BRANCH" origin/main
git push -q --force-with-lease="$BRANCH:$OLD" origin "$BRANCH"

URL="https://pdf.jakub.page$PATH_"
timeout 900 bash -c "until body=\$(curl -fsS '$URL' 2>/dev/null) && { [ -z '$TEXT' ] || grep -qF '$TEXT' <<<\"\$body\"; }; do sleep 15; done"
echo "MERGED $PR: $(git log --oneline -1), production serves $URL"
