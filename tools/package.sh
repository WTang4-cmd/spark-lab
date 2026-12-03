#!/usr/bin/env bash
# Build a deployment package, then start it and ask it whether it works.
#
# The second half matters more than the first. A package is a claim that this can
# run somewhere else, and the only way to know is to run it somewhere else - a
# temporary directory counts. A previous package omitted oidc.js, which meant it
# started, found no such module, and died; nothing caught it because nothing ran
# it.
set -euo pipefail

cd "$(dirname "$0")/.."

CLEAN_DATA=0
VERIFY=1
for arg in "$@"; do
  case "$arg" in
    --clean-data) CLEAN_DATA=1 ;;
    --no-verify) VERIFY=0 ;;
  esac
done

VERSION="$(date +%Y%m%d-%H%M)"
[ "$CLEAN_DATA" -eq 1 ] && VERSION="$VERSION-clean"
STAGE="$(mktemp -d)"
trap 'rm -rf "$STAGE"' EXIT

mkdir -p "$STAGE/spark-lab/data"

# Everything the server needs to start. Missing one of these is a package that
# looks complete and cannot run.
# Every module server.js requires at load time. Two of these were missing once and
# the package still built and reported its size - it just died on start. The verify
# step below is what catches that; this list is what stops it recurring.
cp server.js store.js oidc.js settings.js assignment-matrix.js sharepoint-import.js "$STAGE/spark-lab/"
cp -R site "$STAGE/spark-lab/site"
cp ROLES-EXAMPLE.json "$STAGE/spark-lab/"

# The role list is configuration rather than data: without it nobody holds a
# panel role and every score and stage move is refused. It names people, which is
# why it is not in the repository - but it does belong in a deployment.
[ -f data/roles.json ] && cp data/roles.json "$STAGE/spark-lab/data/"

if [ "$CLEAN_DATA" -eq 0 ]; then
  for f in records.json audit.json; do
    [ -f "data/$f" ] && cp "data/$f" "$STAGE/spark-lab/data/"
  done
  [ -d data/uploads ] && cp -R data/uploads "$STAGE/spark-lab/data/"
fi

[ -f tools/README-DEPLOY.md ] && cp tools/README-DEPLOY.md "$STAGE/spark-lab/README-DEPLOY.md"
# The demonstration route travels with the package: whoever opens the zip for a demo should have
# the words in the same folder as the thing they are demonstrating.
[ -f DEMO.md ] && cp DEMO.md "$STAGE/spark-lab/DEMO.md"
# The unit file, the env template, the nginx server and the runbook travel with the
# package: deploying from a machine that only has the zip should not need this repo.
[ -d deploy ] && cp -R deploy "$STAGE/spark-lab/deploy"
# The retention job runs from the deployment (the timer calls it), so it travels with the
# package rather than staying in the repository.
mkdir -p "$STAGE/spark-lab/tools"
cp tools/retention.js tools/seed-demo.js "$STAGE/spark-lab/tools/"

# A store with the demonstration records in it, and nobody's real submission. Someone who
# unzips this on a laptop for a demo should be able to point at it and see a populated portal:
#   SPARKLAB_DATA_DIR=./demo-data node server.js
[ -d deploy/demo ] && mkdir -p "$STAGE/spark-lab/demo-data" && cp deploy/demo/records.json deploy/demo/roles.json "$STAGE/spark-lab/demo-data/"

mkdir -p dist
( cd "$STAGE" && zip -qr "$OLDPWD/dist/spark-lab-$VERSION.zip" spark-lab )

echo "dist/spark-lab-$VERSION.zip  $(du -h "dist/spark-lab-$VERSION.zip" | cut -f1)"
echo "  data: $([ "$CLEAN_DATA" -eq 1 ] && echo empty || echo 'included (records, photos, roles)')"
echo "  $(unzip -l "dist/spark-lab-$VERSION.zip" | tail -1 | awk '{print $2}') files"

# ---------------------------------------------------------------- verify it runs
if [ "$VERIFY" -eq 1 ]; then
  CHECK="$(mktemp -d)"
  trap 'rm -rf "$STAGE" "$CHECK"' EXIT
  unzip -q "dist/spark-lab-$VERSION.zip" -d "$CHECK"
  PORT_FREE=3959
  ( cd "$CHECK/spark-lab" && PORT=$PORT_FREE HOST=127.0.0.1 LIVE_PROJECTION=0 node server.js >"$CHECK/run.log" 2>&1 & echo $! >"$CHECK/pid" )
  sleep 3
  if curl -sS --max-time 5 "http://127.0.0.1:$PORT_FREE/health" | grep -q '"status"'; then
    echo "  starts: yes   (/health answered)"
    # the endpoints that only exist in the current build; a package missing a
    # file tends to fail exactly here
    curl -sS --max-time 5 "http://127.0.0.1:$PORT_FREE/api/v1/records" >/dev/null \
      && echo "  records API: yes"
    curl -sS --max-time 5 "http://127.0.0.1:$PORT_FREE/api/v1/roles" >/dev/null \
      && echo "  roles API:   yes"
    curl -sS --max-time 5 "http://127.0.0.1:$PORT_FREE/whoami" >/dev/null \
      && echo "  whoami:      yes"
  else
    echo "  STARTS: NO — the package does not run. Log:"
    sed 's/^/    /' "$CHECK/run.log" | head -12
    kill "$(cat "$CHECK/pid")" 2>/dev/null || true
    exit 1
  fi
  kill "$(cat "$CHECK/pid")" 2>/dev/null || true
fi
