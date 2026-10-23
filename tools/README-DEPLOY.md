# Spark Lab — deployment package

**No build step. No dependencies. Node 18 or later.**

```bash
PORT=8080 HOST=0.0.0.0 node server.js
```

Then open `http://<host>:8080`.

Health check: `GET /health` returns `{"status":"ok","service":"spark-lab-preview","port":8080}`.

---

## What is in this package

```
server.js          HTTP service: static files and /api/v1/*
store.js           the record store (file-backed, atomic writes)
site/              the entire front end — 12 pages, no external requests
data/              records.json and audit.json
README-DEPLOY.md   this file
```

Everything the browser needs is inside `site/`. Fonts are self-hosted, icons are inline SVG,
there is no CDN, no build, no npm install. It will run on a server with no internet access.

## What is not in this package

| Excluded | Why |
|---|---|
| `design/` | screenshots and handover material, 75 MB |
| `tools/` | the automated test suites, not needed at runtime |
| the documentation set | architecture, audits, demo script — kept with the project |
| `.git/` | history |

---

## Endpoints

| Path | What it does |
|---|---|
| `GET /health` | liveness |
| `GET /api/v1/records` | every record |
| `GET /api/v1/records/<code>` | one record |
| `POST /api/v1/records` | create |
| `PATCH /api/v1/records/<code>` | update |
| `GET /api/v1/stats` | counts and counts by stage |
| `GET /api/v1/audit` | the mutation trail |
| `GET /api/v1/projections/homepage` | the homepage read model |

---

## Data

`data/records.json` holds the current records and `data/audit.json` the mutation trail.

**Check what is in `data/` before exposing this.** The packaged copy contains whatever was in the
source directory at build time, which may include records created while testing. To start clean,
empty the directory and the service will create both files on first write.

To put data somewhere else:

```bash
SPARKLAB_DATA_DIR=/var/lib/sparklab PORT=8080 HOST=0.0.0.0 node server.js
```

The directory must exist and be writable by the process.

---

## Configuration

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `3002` | listen port |
| `HOST` | `127.0.0.1` | bind address — set `0.0.0.0` to accept remote connections |
| `SPARKLAB_DATA_DIR` | `./data` | where `records.json` and `audit.json` live |
| `LIVE_PROJECTION` | unset | set to `1` to serve the homepage projection from the store |

---

## Known limits — read before exposing this

**There is no authentication.** Anyone who can reach the port can read every record and submit,
score and decide on them. Names on decisions are typed by hand, not derived from a sign-in. This is
the open item with IT: the store already prefers an authenticated actor over a typed one, so wiring
SSO does not require a data model change.

**Until SSO is in place, do not expose this beyond a controlled network.**

**Single writer.** The store serialises writes through a promise chain within one process and uses
atomic rename to replace files. Two instances against the same `data/` directory will corrupt each
other. Run exactly one.

**Not sized for concurrent use.** It is a file-backed store for a small number of records, not a
database. Fine for a pilot; not fine for an organisation.

---

## Verifying the package

```bash
curl -s localhost:8080/health
curl -s localhost:8080/api/v1/records | head -c 200
```

Then open the site and check that `/inbox` lists the records in `data/`.
