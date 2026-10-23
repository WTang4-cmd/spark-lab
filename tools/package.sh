#!/usr/bin/env bash
# Build a deployable zip. No dependencies, no build step — this only copies and archives.
#
#   tools/package.sh              # includes data/ as it stands
#   tools/package.sh --clean-data # ships an empty data/ directory instead
#
# The output lands in dist/. Everything a browser needs is inside site/.
set -euo pipefail
cd "$(dirname "$0")/.."

CLEAN_DATA=0
[ "${1:-}" = "--clean-data" ] && CLEAN_DATA=1

VERSION="$(date +%Y%m%d-%H%M)"
[ "$CLEAN_DATA" -eq 1 ] && VERSION="$VERSION-clean"
STAGE="$(mktemp -d)"
trap 'rm -rf "$STAGE"' EXIT

mkdir -p "$STAGE/spark-lab/data"
cp server.js store.js "$STAGE/spark-lab/"
cp -R site "$STAGE/spark-lab/site"

if [ "$CLEAN_DATA" -eq 0 ]; then
  for f in records.json audit.json; do
    [ -f "data/$f" ] && cp "data/$f" "$STAGE/spark-lab/data/"
  done
fi

cp tools/README-DEPLOY.md "$STAGE/spark-lab/README-DEPLOY.md"

mkdir -p dist
( cd "$STAGE" && zip -qr "$OLDPWD/dist/spark-lab-$VERSION.zip" spark-lab )

echo "dist/spark-lab-$VERSION.zip  $(du -h "dist/spark-lab-$VERSION.zip" | cut -f1)  data: $([ "$CLEAN_DATA" -eq 1 ] && echo empty || echo included)"
echo "  $(unzip -l "dist/spark-lab-$VERSION.zip" | tail -1 | awk '{print $2}') files"
