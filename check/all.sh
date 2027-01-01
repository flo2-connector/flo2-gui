#!/bin/bash
# The page's own checks: check/all.sh [chromium] [firefox] [webkit], all three when none is named. In each browser the independent
# parts run side by side, as many as there are processors; the timing runs last and alone, so the others do not slow it. Needs node, python 3 and
# Playwright's browsers, which the image of check/Dockerfile holds:
#   docker build -q -t flo2-gui-check - < check/Dockerfile
#   docker run --rm --init --ipc=host --user $(id -u):$(id -g) -e HOME=/tmp -v "$PWD:/w" -w /w flo2-gui-check check/all.sh
cd "$(dirname "$0")"
[ -d node_modules/playwright ] || npm ci --no-audit --no-fund --silent || exit 1
[ $# -gt 0 ] || set -- chromium firefox webkit
bad=0
node story-changes.mjs || bad=1
for BROWSER; do
  export BROWSER; parts="files standing word records entering deciding allocating amounts shapes numbers making needs story theirs changing changed hub own draw about save open edit clash lost out first fields typing change kept"; [ $BROWSER = firefox ] || parts+=" phone"
  printf '%s\n' $parts | xargs -P "$(nproc)" -I{} ./one.sh {} || bad=1
done
[[ " $* " != *" chromium "* ]] || BROWSER=chromium node check.mjs size || bad=1
exit $bad
