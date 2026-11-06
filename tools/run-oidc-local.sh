#!/usr/bin/env bash
# Start the portal with the real Entra sign-in wired up, for a local test.
#
#   tools/run-oidc-local.sh
#
# It asks for the client secret with the input hidden, so the value never lands
# in shell history and never appears on screen. Everything else is fixed.
set -euo pipefail

cd "$(dirname "$0")/.."

TENANT=41ff26dc-250f-4b13-8981-739be8610c21
CLIENT_ID=4c3cadaf-5c7a-4fc9-8a06-500f86c7bcf2
REDIRECT=http://localhost:3002/auth/callback

SECRET_FILE="data/.oidc-secret"

SOURCE=''
SECRET=''
if [ -n "${SPARKLAB_OIDC_CLIENT_SECRET:-}" ]; then
  SECRET="$SPARKLAB_OIDC_CLIENT_SECRET"
  SOURCE='SPARKLAB_OIDC_CLIENT_SECRET'
elif [ -s "$SECRET_FILE" ]; then
  # Preferred hand-off: the person saves the secret to a file once and nothing
  # has to be typed, pasted or recorded anywhere else.
  SECRET="$(tr -d '[:space:]' < "$SECRET_FILE")"
  SOURCE="the file $SECRET_FILE"
else
  printf 'Paste the client secret (input is hidden): '
  read -rs SECRET
  printf '\n'
  SOURCE='the prompt (not saved)'
fi

if [ -z "$SECRET" ]; then
  echo "No secret given. Nothing started." >&2
  exit 1
fi

# A stable session key, so signing in survives a restart of this process.
if [ ! -f data/session-secret ]; then
  mkdir -p data
  openssl rand -hex 32 > data/session-secret
  chmod 600 data/session-secret
fi

# A Secret ID is a GUID; a secret Value is not. Saying which one is on hand saves
# the round trip that this check exists to prevent.
case "$SECRET" in
  *-*-*-*-*) echo >&2 "  WARNING: that looks like a Secret ID (a GUID), not a secret Value."
             echo >&2 "           The Value is the other column, and cannot be read again once you leave the page."
             echo >&2 "           If you do not have it, create a new secret and copy the Value immediately." ;;
esac

echo
echo "  Secret      : from $SOURCE"
echo "  Access      : reading and writing both require sign-in;
                   scoring and stage moves also require a panel role"
echo "  Starting with real Entra sign-in."
echo "  After it starts, open:  http://localhost:3002/auth/login"
echo "  (localhost, not 127.0.0.1 - cookies do not cross host names and the"
echo "   callback is registered under localhost)"
echo
echo "  What should happen: the Microsoft sign-in page, then back here,"
echo "  and http://localhost:3002/whoami should show your alias."
echo

OIDC_ON=1 \
SPARKLAB_OIDC=1 \
SPARKLAB_REQUIRE_AUTH=1 \
SPARKLAB_OIDC_ISSUER="https://login.microsoftonline.com/$TENANT/v2.0" \
SPARKLAB_OIDC_CLIENT_ID="$CLIENT_ID" \
SPARKLAB_OIDC_CLIENT_SECRET="$SECRET" \
SPARKLAB_OIDC_REDIRECT_URI="$REDIRECT" \
SPARKLAB_OIDC_SCOPES="openid profile" \
PORT=3002 HOST=127.0.0.1 LIVE_PROJECTION=1 \
node server.js
