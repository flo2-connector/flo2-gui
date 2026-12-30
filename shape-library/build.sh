#!/bin/bash
# Make page/vendor/three-<version>.js and page/vendor/manifold-<version>.js and .wasm.
# The first is the part of three.js that shows shapes, in one file, since the page itself has no build step and
# three.js's own files find one another by names a browser cannot follow without an inline list, which flo2.io's page policy refuses.
# Run only to take another version: change it in package.json, run this, put the new name in page/shape.js and take the old file away.
# --check: the file that is there is what this makes.
set -euo pipefail
cd "$(dirname "$0")"
[ -d node_modules/three ] || npm ci --no-audit --no-fund --silent
V=$(node -p 'JSON.parse(require("fs").readFileSync("node_modules/three/package.json")).version')
to=../page/vendor/three-$V.js
[ "${1:-}" != --check ] || to=$(mktemp)
npx esbuild used.js --bundle --minify --format=esm --target=es2022 --legal-comments=none --log-level=warning \
  --banner:js="/* three.js $V, MIT, see three.LICENSE.txt. Made by shape-library/build.sh; do not edit. */" --outfile="$to" --allow-overwrite
if [ "${1:-}" = --check ]; then cmp "$to" "../page/vendor/three-$V.js"; rm "$to"; echo "PASS  the library is what shape-library/build.sh makes"; fi
# The library that joins and cuts, Manifold, as its makers publish it (Apache 2.0, page/vendor/manifold.LICENSE.txt): two files, not bundled, since the one loads the other.
M=$(node -p 'JSON.parse(require("fs").readFileSync("node_modules/manifold-3d/package.json")).version')
for end in js wasm; do
  if [ "${1:-}" = --check ]; then cmp node_modules/manifold-3d/manifold.$end ../page/vendor/manifold-$M.$end; else cp node_modules/manifold-3d/manifold.$end ../page/vendor/manifold-$M.$end; fi
done
if [ "${1:-}" = --check ]; then echo "PASS  Manifold is what its makers publish"; fi
ls -l ../page/vendor
