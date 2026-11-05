#!/usr/bin/env bash
# Is the portal serving what it should, right now?
#
#   tools/healthcheck.sh                 → checks http://127.0.0.1:3002
#   tools/healthcheck.sh http://host:port
#
# Nine seconds. It answers the question worth asking before a demo: is anything
# broken, and if so which part.
BASE="${1:-http://127.0.0.1:3002}"
ok=0; bad=0
say() { printf '  %-34s %s\n' "$1" "$2"; }
hit() { curl -sS -o /dev/null -w '%{http_code}' --max-time 6 "$BASE$1" 2>/dev/null || echo "000"; }

[ "$(hit /health)" = "200" ] && { say "/health" "200"; ok=$((ok+1)); } || { say "/health" "DOWN"; bad=$((bad+1)); }
[ "$(hit /welcome)" = "200" ] && { say "/welcome (the cover)" "200"; ok=$((ok+1)); } || { say "/welcome (the cover)" "BROKEN"; bad=$((bad+1)); }

code=$(hit /)
case "$code" in
  200) say "/" "200 — signed out gate is OFF"; ok=$((ok+1));;
  302) say "/" "302 — redirects to the cover"; ok=$((ok+1));;
  *)   say "/" "BROKEN ($code)"; bad=$((bad+1));;
esac

loc=$(curl -sS -o /dev/null -D - --max-time 8 "$BASE/auth/login" 2>/dev/null | grep -i '^location' | head -1)
case "$loc" in
  *login.microsoftonline.com*) say "/auth/login" "302 to Microsoft"; ok=$((ok+1));;
  *) say "/auth/login" "NOT REDIRECTING"; bad=$((bad+1));;
esac

who=$(curl -sS --max-time 6 "$BASE/whoami" 2>/dev/null)
case "$who" in
  *'"require_auth"'*) say "/whoami" "$(echo "$who" | sed 's/.*"actor":\([^,]*\).*/actor=\1/')"; ok=$((ok+1));;
  *) say "/whoami" "NO ANSWER"; bad=$((bad+1));;
esac

echo
if [ "$bad" -eq 0 ]; then echo "  healthy ($ok checks)"; else echo "  $bad failing, $ok passing"; fi
[ "$bad" -eq 0 ]
