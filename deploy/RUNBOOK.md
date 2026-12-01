# Spark Lab — runbook

One Node.js process. No database, no queue, no external service except Microsoft Entra
for sign-in. Everything an operator needs is on this page.

| | |
|---|---|
| Code | `/data/spark-lab/app` |
| State | `/data/spark-lab/data` (on the data disk — **never** the OS disk) |
| Settings | `/data/spark-lab/sparklab.env` |
| Listens on | `127.0.0.1:8080` (nginx terminates TLS and proxies) |
| Runs as | user `sparklab`, systemd unit `sparklab` |
| Public URL | `https://chg.portal.wec.slb.com` |

---

## Start, stop, restart

```bash
sudo systemctl status sparklab      # is it running
sudo systemctl restart sparklab     # after a config change
sudo systemctl stop sparklab        # planned maintenance
sudo systemctl start sparklab
```

`Restart=always` means a crash restarts it within 3 seconds. If it is not running,
`systemctl status` shows the last exit reason.

## Logs

```bash
journalctl -u sparklab -n 100        # last 100 lines
journalctl -u sparklab -f            # follow
journalctl -u sparklab --since "1 hour ago"
```

Every request logs one line with the actor and the route. A refused write logs `403` and
the reason; a failed sign-in logs the callback error.

## Is it alive

```bash
curl -s http://127.0.0.1:8080/health     # {"status":"ok",...}
curl -s http://127.0.0.1:8080/whoami     # who this request is, and whether sign-in is on
```

Through nginx: `curl -sI https://chg.portal.wec.slb.com/health`

---

## Data

```
/data/spark-lab/data/records.json     the records (the spine)
/data/spark-lab/data/audit.json       append-only trail, capped at 5000 entries
/data/spark-lab/data/roles.json       who holds which panel role
/data/spark-lab/data/config.json      gate weights and thresholds
/data/spark-lab/data/uploads/         evidence photographs
/data/spark-lab/data/files/           attachments
/data/spark-lab/data/session-secret   signs session cookies
```

Writes are atomic: the service writes a temporary file and renames it, so a crash
mid-write leaves the previous version intact.

**Backup.** The CommVault policy covers `/data`. For an ad-hoc copy:

```bash
sudo tar czf /tmp/sparklab-data-$(date +%F).tgz -C /data/spark-lab data
```

**Restore.** Stop the service, replace the directory, start it:

```bash
sudo systemctl stop sparklab
sudo tar xzf sparklab-data-YYYY-MM-DD.tgz -C /data/spark-lab
sudo chown -R sparklab:sparklab /data/spark-lab/data
sudo systemctl start sparklab
```

---

## Retention

The DPQP remediation task requires a defined retention period with a process that enforces
it. `tools/retention.js` is that process; `sparklab-retention.timer` runs it daily at 02:30
and catches up after a missed run.

| Data | Period | Enforced by |
|---|---|---|
| Unsubmitted drafts (SharePoint import) | 90 days | `retention.js`, one log line each |
| Records, with names, email addresses and evidence photographs | 3 years after the last change | `retention.js`, record and its attachment directory |
| Audit trail | 5 years | `retention.js`, one summary line per run |
| Backups | 5 years | CommVault policy, aligned to the longest period |

```bash
node tools/retention.js             # dry run: says what it would remove, removes nothing
sudo -u sparklab node tools/retention.js --apply
journalctl -u sparklab-retention    # what the last run did
tail /data/spark-lab/data/retention.log   # one JSON line per deletion
```

Dry by default on purpose: a person typing the command sees the list before it goes. The
timer passes `--apply`.

## Secrets

| Secret | Where | What happens if it is wrong |
|---|---|---|
| Entra client secret | `sparklab.env` (`SPARKLAB_OIDC_CLIENT_SECRET`) | Sign-in fails at the token exchange; every user sees a generic error |
| Session secret | `data/session-secret` | Everyone is signed out; it regenerates on first start |
| `data/.oidc-secret` | not used here; the env file is authoritative | — |

The Entra client secret expires (the current one on 4 November 2027). **A month before
that date**, create a new secret in the Entra portal, put the new value in
`sparklab.env`, `systemctl restart sparklab`, confirm sign-in, then delete the old secret.
Creating before deleting avoids a window where nobody can sign in.

## If the network inspects TLS

Some corporate networks terminate and re-sign TLS. If so, Node's token request to
`login.microsoftonline.com` fails with `UNABLE_TO_VERIFY_LEAF_SIGNATURE` or
`self-signed certificate in certificate chain`, and every sign-in fails while everything
else looks healthy.

Fix, without touching code:

```bash
# export the corporate root from the browser (or ask IT for the bundle)
sudo mkdir -p /data/spark-lab/certs
sudo cp slb-root.pem /data/spark-lab/certs/
sudo chown -R sparklab:sparklab /data/spark-lab/certs
# then uncomment in sparklab.env:
#   NODE_EXTRA_CA_CERTS=/data/spark-lab/certs/slb-root.pem
sudo systemctl restart sparklab
```

Symptom to look for in the log: `journalctl -u sparklab | grep -i certificate`.

## Certificate

Installed at `/etc/pki/tls/certs/chg.portal.wec.slb.com.fullchain.pem`, key beside it.
Renewal is a request to the PKI team (internal CA); the certificate itself is not
renewed automatically.

```bash
openssl x509 -in /etc/pki/tls/certs/chg.portal.wec.slb.com.fullchain.pem -noout -dates
```

After replacing it: `sudo systemctl reload nginx`. Check with
`curl -sI https://chg.portal.wec.slb.com/health` — no certificate warning.

---

## Port 80 is deliberately not open

The nginx server block answers port 80 with a redirect to https, but no firewall rule admits
80. A user who types `http://chg.portal.wec.slb.com` will wait until the browser gives up.

This is a known and accepted behaviour, not a fault: every path into the application uses
the certificate, and a plaintext port on a SINet service is one more thing to explain.
If somebody reports a page that "just spins" with no error, this is why.

If it ever needs to work: one inbound rule for TCP 80 from the same LDAP group, and nothing
else changes - the redirect is already configured.

## First start on a new deployment

Start with an **empty** data directory. Test records, test rosters and seeded figures are
the one thing that makes a new deployment look finished when it is not.

1. `SPARKLAB_DATA_DIR=/data/spark-lab/data`, empty.
2. Open every page once. Any number that is not zero is a sample: either remove it or label
   it as an example. The Sandbox and Catalog pages deliberately carry flagged examples.
3. Confirm the roster: who is DGM, who signs which gate. A temporary seat left in from a
   test is a permission nobody meant to grant.

## When the VM is rebuilt

The code is disposable; the data is not.

1. Mount the data disk at `/data` (the records are already on it).
2. Unpack the release into `/data/spark-lab/app`.
3. Restore `sparklab.env` (it holds the secret, and it is not in the release).
4. `sudo ./deploy/install.sh` — it checks the mount, the env file and the placeholder
   secret before doing anything.
5. Reinstall the nginx server block and the certificate.

## Troubleshooting

| Symptom | Likely cause | Action |
|---|---|---|
| Page loads, sign-in fails generically | client secret wrong or expired, or redirect URI not registered | `journalctl -u sparklab -n 40`, look for `token exchange failed` / `AADSTS…` |
| `403` on a write | the person is not on the panel for that gate | ask the DGM to add the role in Admin → Roles |
| Everyone signed out at once | `session-secret` changed or `/data` was not mounted at start | check the mount, then check the file exists |
| `413` when attaching a photograph | body larger than `client_max_body_size` | raise it in the nginx block, reload nginx |
| Certificate warning in the browser | full chain missing | the PEM must contain the leaf **and** the intermediate |
| Service restarts in a loop | `sparklab.env` unreadable, or `/data` missing | `systemctl status sparklab` shows the last error |

## What this service is not

No database to back up separately, no worker to drain, no cache to warm. Restarting it
loses nothing that was already written, and nothing depends on it being drained first.
