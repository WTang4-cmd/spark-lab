#!/usr/bin/env bash
# Install or upgrade Spark Lab on the VM.
#
#   sudo ./install.sh            # install / upgrade in place
#   sudo ./install.sh --check    # change nothing, report what is wrong
#
# Safe to run twice: every step is a check first, then an action. It refuses to
# guess - a missing mount, a missing env file or a placeholder secret stops it
# rather than producing a service that starts and cannot sign anyone in.
set -euo pipefail

APP_DIR=/data/spark-lab/app
DATA_DIR=/data/spark-lab/data
ENV_FILE=/data/spark-lab/sparklab.env
UNIT=/etc/systemd/system/sparklab.service
SERVICE_USER=sparklab
CHECK_ONLY=0
[ "${1:-}" = "--check" ] && CHECK_ONLY=1

say()  { printf '  %s\n' "$*"; }

# util-linux's mountpoint is on RHEL but not everywhere; findmnt and /proc/mounts are.
is_mount() {
  if command -v findmnt >/dev/null 2>&1; then findmnt -n "$1" >/dev/null 2>&1; return $?; fi
  if [ -r /proc/mounts ]; then
    awk -v t="$1" '$2==t {found=1} END{exit found?0:1}' /proc/mounts
    return $?
  fi
  mount | grep -q " on $1 " && return 0
  return 1
}
fail() { printf '  FAIL: %s\n' "$*" >&2; exit 1; }

echo
echo "Spark Lab - install"
echo "--------------------------------------------------------------"

# 1. The data disk must be mounted. Installing on the OS disk is the mistake that
#    loses the records and the audit trail when the VM is rebuilt.
if [ "$CHECK_ONLY" -eq 0 ]; then
  is_mount /data || fail "/data is not a mount point. Mount the data disk first: the records live there and must survive a rebuild."
  say "/data is a separate mount"
else
  is_mount /data && say "/data is a separate mount" || say "WARN /data is not a mount point"
fi

# 2. Node present and new enough (the server uses no syntax older runtimes lack,
#    but 18 is the floor the deployment notes state).
command -v node >/dev/null || fail "node is not installed"
NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
[ "$NODE_MAJOR" -ge 18 ] || fail "node $NODE_MAJOR is too old; 18 or later is required"
say "node $(node -v)"

# 3. Environment file, with a real secret in it.
if [ ! -f "$ENV_FILE" ]; then
  if [ "$CHECK_ONLY" -eq 1 ]; then
    say "WARN $ENV_FILE is missing (copy deploy/sparklab.env.example and fill the secret)"
  else
    fail "$ENV_FILE is missing. Copy deploy/sparklab.env.example to $ENV_FILE, put the client secret in it, then chmod 600."
  fi
else
  say "$ENV_FILE present"
  if grep -q 'PUT_THE_SECRET_VALUE_HERE' "$ENV_FILE"; then
    [ "$CHECK_ONLY" -eq 1 ] && say "WARN the client secret is still the placeholder" \
                            || fail "the client secret in $ENV_FILE is still the placeholder"
  fi
  if grep -q 'SPARKLAB_DEMO_IDENTITY=1' "$ENV_FILE"; then
    [ "$CHECK_ONLY" -eq 1 ] && say "WARN SPARKLAB_DEMO_IDENTITY is on" \
                            || fail "SPARKLAB_DEMO_IDENTITY=1 in $ENV_FILE. Anyone could become anyone; remove it."
  fi
fi

if [ "$CHECK_ONLY" -eq 1 ]; then
  if systemctl list-timers --all 2>/dev/null | grep -q sparklab-retention; then
    say "retention timer is installed"
  else
    say "WARN the retention timer is not installed"
  fi
  echo
  say "check only - nothing changed"
  exit 0
fi

# 4. Service account and directories.
if ! id "$SERVICE_USER" >/dev/null 2>&1; then
  useradd --system --home-dir /data/spark-lab --shell /sbin/nologin "$SERVICE_USER"
  say "created user $SERVICE_USER"
fi
mkdir -p "$DATA_DIR"
chown -R "$SERVICE_USER:$SERVICE_USER" /data/spark-lab
chmod 700 "$DATA_DIR"
chmod 600 "$ENV_FILE"
say "permissions set on /data/spark-lab"

# 5. Code. The installer runs from the unpacked release directory.
command -v rsync >/dev/null || fail "rsync is not installed (dnf install rsync)"
HERE="$(cd "$(dirname "$0")" && pwd)"
SRC="$(dirname "$HERE")"
mkdir -p "$APP_DIR"
# Replace the code, never the data: data lives outside APP_DIR on purpose.
rsync -a --delete --exclude 'data/' "$SRC/" "$APP_DIR/"
chown -R "$SERVICE_USER:$SERVICE_USER" "$APP_DIR"
say "code installed in $APP_DIR"

# 6. Service.
install -m 644 "$APP_DIR/deploy/sparklab.service" "$UNIT"
systemctl daemon-reload
systemctl enable sparklab >/dev/null
systemctl restart sparklab
say "service started"

# 6b. Retention. A policy with no timer is a sentence in a policy document; the DPQP
# remediation task asks for a process that deletes. Installing the timer is part of installing
# the application, not an optional extra.
install -m 644 "$APP_DIR/deploy/sparklab-retention.service" /etc/systemd/system/sparklab-retention.service
install -m 644 "$APP_DIR/deploy/sparklab-retention.timer" /etc/systemd/system/sparklab-retention.timer
systemctl daemon-reload
systemctl enable --now sparklab-retention.timer >/dev/null
say "retention timer enabled (daily 02:30)"

# 7. Ask it whether it works, rather than assuming the request above succeeded.
for _ in $(seq 1 30); do
  if curl -sS --max-time 2 http://127.0.0.1:8080/health 2>/dev/null | grep -q '"status"'; then
    say "health: ok"
    echo
    say "next: install deploy/nginx-sparklab.conf, then open https://chg.portal.wec.slb.com/welcome"
    exit 0
  fi
  sleep 1
done

echo
fail "the service did not answer /health within 30s. Log: journalctl -u sparklab -n 40"
