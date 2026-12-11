#!/usr/bin/env bash
# Waits for a PR's deploy preview and CI, then prints one short verdict. Agent workflow helper
# (CLAUDE.md, "Shipping a PR"): run it in the background and read its output once.
# Usage: scripts/pr/wait.sh <pr-number> [preview-path] [text-the-preview-must-contain]
set -uo pipefail
PR=$1 PATH_=${2:-/} TEXT=${3:-}
REPO=autioch/pdf-tools
SHA=$(gh api "repos/$REPO/pulls/$PR" --jq .head.sha)
URL="https://deploy-preview-$PR--qb-pdf.netlify.app$PATH_"

# The preview is ready when it serves the page (and the expected text, if given).
until body=$(curl -fsS "$URL" 2>/dev/null) && { [ -z "$TEXT" ] || grep -qF "$TEXT" <<<"$body"; }; do
  sleep 15
done

# CI is done when the jobs for this commit exist and none is still running. "changes" alone
# finishing first must not count, so wait until verify has reported.
checks() { gh api "repos/$REPO/commits/$SHA/check-runs?per_page=100" --jq "$1"; }
until [ "$(checks '[.check_runs[]|select(.name=="verify")]|length')" -gt 0 ] &&
  [ "$(checks '[.check_runs[]|select(.status!="completed")]|length')" -eq 0 ]; do
  sleep 20
done

failed=$(checks '.check_runs[]|select(.conclusion|IN("success","skipped","neutral")|not)|.name')
flaky=0
for id in $(checks '.check_runs[]|select(.name|startswith("e2e"))|.id'); do
  n=$(gh api "repos/$REPO/actions/jobs/$id/logs" 2>/dev/null | grep -ciE '^\S+\s+[0-9]+ flaky')
  flaky=$((flaky + n))
done
state=$(gh api "repos/$REPO/pulls/$PR" --jq .mergeable_state)

if [ -z "$failed" ] && [ "$flaky" -eq 0 ] && [ "$state" = clean ]; then
  echo "READY $PR: preview ok, CI green, 0 flaky, mergeable"
else
  echo "NOT READY $PR: failed=[${failed//$'\n'/, }] flaky=$flaky state=$state"
  exit 1
fi
