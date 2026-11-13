#!/usr/bin/env bash
# Run every verification suite against a server started from the current working
# tree, on its own port.
#
# Why not just use whatever is running on 3002: that is a server somebody started
# at some point, and it may be older than the code under test. Today that produced
# a red suite which was really a stale process - and the opposite is worse, a green
# suite that proves nothing because it ran yesterday's build.
#
# Each suite takes the base URL as its first argument, so nothing else has to know.
set -uo pipefail
cd "$(dirname "$0")/.."

PORT="${PORT:-3998}"
BASE="http://127.0.0.1:$PORT"
SERVER_LOG="$(mktemp)"
SERVER_PID=""

cleanup() {
  [ -n "$SERVER_PID" ] && kill "$SERVER_PID" 2>/dev/null
  rm -f "$SERVER_LOG"
}
trap cleanup EXIT

echo "  starting a server from the working tree on $BASE"
# The suites create records. Running them against data/ left two hundred fake ideas in the
# real store, which is both noise for whoever opens the app and a reason for suites to fail
# depending on what ran before them. Each run gets its own directory, seeded with the roster
# and nothing else.
TEST_DATA="$(mktemp -d)"
cp data/roles.json "$TEST_DATA/roles.json" 2>/dev/null || true
export TEST_DATA
PORT="$PORT" HOST=127.0.0.1 LIVE_PROJECTION=1 SPARKLAB_DATA_DIR="$TEST_DATA" node server.js >"$SERVER_LOG" 2>&1 &
SERVER_PID=$!

for _ in $(seq 1 60); do
  if curl -sS --max-time 1 "$BASE/health" >/dev/null 2>&1; then break; fi
  sleep 0.2
done
if ! curl -sS --max-time 2 "$BASE/health" >/dev/null 2>&1; then
  echo "  the server did not start. Log:" >&2
  sed 's/^/    /' "$SERVER_LOG" >&2
  exit 1
fi
echo "  server up (pid $SERVER_PID)"
echo

TOTAL=0
FAILED=""
CRASHED=""

# No cleanup between suites on purpose. Each suite creates its own profile
# directory under tools/.browser, so deleting the whole tree served no purpose -
# and the previous suite kills Chrome with SIGKILL, which leaves it exiting for a
# moment afterwards. Deleting the files it still holds is a race, and it was mine.
# That race is what got called 'flaky' for two days.
for suite in tools/*-verify.js; do
  B="$(basename "$suite" .js)"
  OUT="$(mktemp)"
  # A suite that hangs used to hang the whole run. One did, for four and a half hours, with
  # no output until the end, so nothing said which one it was. A timeout turns a hang into a
  # CRASHED line naming the suite, which is what a person needs at that moment.
  SUITE_TIMEOUT="${SUITE_TIMEOUT:-180}"
  if command -v timeout >/dev/null 2>&1; then
    timeout "$SUITE_TIMEOUT" node "$suite" "$BASE" >"$OUT" 2>&1
  elif command -v gtimeout >/dev/null 2>&1; then
    gtimeout "$SUITE_TIMEOUT" node "$suite" "$BASE" >"$OUT" 2>&1
  else
    perl -e 'alarm shift; exec @ARGV' "$SUITE_TIMEOUT" node "$suite" "$BASE" >"$OUT" 2>&1
  fi
  RC=$?
  R="$(grep -E 'checks passed' "$OUT" | tail -1)"

  if [ -n "$R" ]; then
    N="$(echo "$R" | grep -oE '^[0-9]+')"
    TOTAL=$((TOTAL + ${N:-0}))
  fi

  # a suite that ends without a result line did not fail, it stopped - and the two
  # deserve different words, because they send you looking in different places
  if [ -z "$R" ]; then
    printf "%-20s CRASHED — no result line\n" "$B"
    CRASHED="$CRASHED $B"
    tail -3 "$OUT" | sed 's/^/    /'
  elif [ $RC -ne 0 ]; then
    printf "%-20s %s\n" "$B" "$R"
    FAILED="$FAILED $B"
    grep -E '^ F' "$OUT" | head -4 | sed 's/^/    /'
  else
    printf "%-20s %s\n" "$B" "$R"
  fi
  rm -f "$OUT"
done

echo
echo "==== 总计 $TOTAL ===="
[ -n "$CRASHED" ] && echo "崩溃(没跑完):$CRASHED"
[ -n "$FAILED" ] && echo "失败(断言没过):$FAILED"
[ -z "$CRASHED$FAILED" ] && echo "全部通过"
[ -z "$CRASHED$FAILED" ]
rm -rf "$TEST_DATA"
