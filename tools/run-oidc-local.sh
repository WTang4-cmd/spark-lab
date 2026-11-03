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

if [ -z "${SPARKLAB_OIDC_CLIENT_SECRET:-}" ] && [ -s "$SECRET_FILE" ]; then
  # Preferred hand-off: the person saves the secret to a file once and nothing
  # has to be typed, pasted or recorded anywhere else.
  SECRET="$(tr -d '[:space:]' < "$SECRET_FILE")"
elif [ -z "${SPARKLAB_OIDC_CLIENT_SECRET:-}" ]; then
  printf 'Paste the client secret (input is hidden): '
  read -rs SECRET
  printf '\n'
else
  SECRET="$SPARKLAB_OIDC_CLIENT_SECRET"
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

echo
echo "  Starting with real Entra sign-in."
echo "  After it starts, open:  http://localhost:3002/auth/login"
echo
echo "  What should happen: the Microsoft sign-in page, then back here,"
echo "  and http://localhost:3002/whoami should show your alias."
echo

OIDC_ON=1 \
SPARKLAB_OIDC=1 \
SPARKLAB_OIDC_ISSUER="https://login.microsoftonline.com/$TENANT/v2.0" \
SPARKLAB_OIDC_CLIENT_ID="$CLIENT_ID" \
SPARKLAB_OIDC_CLIENT_SECRET="$SECRET" \
SPARKLAB_OIDC_REDIRECT_URI="$REDIRECT" \
SPARKLAB_OIDC_SCOPES="openid profile" \
PORT=3002 HOST=127.0.0.1 LIVE_PROJECTION=1 \
node server.js
