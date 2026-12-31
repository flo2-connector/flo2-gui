#!/bin/bash
# One part, in the browser BROWSER names: check/one.sh PART. Firefox draws shapes only on a screen, so there it is given one that nobody sees.
cd "$(dirname "$0")"
case "$BROWSER:$1" in firefox:shapes|firefox:numbers|firefox:making) export ON_A_SCREEN=1; exec xvfb-run -a -s "-screen 0 1400x1000x24" node check.mjs "$1";; esac
exec node check.mjs "$1"
