#!/bin/bash
# The independent parts side by side, then the timing alone so the others do not slow it.
cd "$(dirname "$0")"
pids=(); for p in draw save first fields typing change kept phone; do node check.mjs $p & pids+=($!); done
bad=0; for p in "${pids[@]}"; do wait "$p" || bad=1; done
node check.mjs size || bad=1
exit $bad
