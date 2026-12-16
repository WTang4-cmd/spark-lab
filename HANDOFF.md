# Spark Lab — handoff

**Written 28 November 2026.** For whoever picks this up next — a person or an assistant.
Read §1–§4 to understand what exists, §7–§8 to know what is blocking it, and §10 if you
are about to touch Azure, CyberArk or the FQDN validator, because those are the four
places where time gets lost.

---

## 0. Before any Azure command — set the subscription

Every new Cloud Shell session starts on the wrong subscription. Nothing below works until this
line has been run in that session; the Azure CLI does not remember it between sessions.

```bash
az account set --subscription "cn101830-p-wcd-bsys-30907"
az account show --query id -o tsv   # must print 9594704f-0552-42ac-9500-69a7918e96d0
```

Then, if the error is `AuthorizationFailed`, the Contributor activation (PIM) has expired — it
lasts 4–8 hours and is granted on the resource group `rg-30907-prd-vm`, not on the subscription.

---

---

## 1. What this is

An innovation operating system for **CHG Well Construction** at SLB. An idea enters as
one paragraph, is structured, scored, tested, validated, productised, deployed, and its
benefit is measured — with the decision rights and the evidence recorded at every step.

The operating model is `Foundry → Sandbox → Cognitive Studio → Deployment`, with six
gates between the stages. It is deliberately **not** a project-management portal and not
a SharePoint site; the distinguishing claim is that the governance is executable — nine
invariants (I1–I9) are enforced in code, each with a test that proves the gate closes.

- 17 static pages, one Node.js process, **zero runtime dependencies**, no build step.
- State lives in JSON files on the VM's data disk. No database.
- Sign-in is Microsoft Entra (OIDC, authorization code + PKCE).

## 2. Run it locally

```bash
cd spark-lab
node server.js                 # http://127.0.0.1:3002, zero install
PORT=3010 node server.js       # a second instance, no sign-in required
./tools/run-oidc-local.sh      # with real Entra sign-in (reads data/.oidc-secret)
node tools/smoke.js            # 15 checks, ~4 s
./tools/regression.sh          # 791 checks, ~3 min, starts its own server
./tools/package.sh             # builds dist/*.zip AND runs it from a temp dir
```

Node 18+. Nothing to `npm install`. The suites are discovered by filename
(`tools/*-verify.js`), so a new suite is picked up by `regression.sh` automatically.

Environment variables that matter:

| Variable | Meaning |
|---|---|
| `PORT`, `HOST` | listen address; `HOST=127.0.0.1` behind nginx |
| `SPARKLAB_DATA_DIR` | where the JSON state lives (default `./data`) |
| `SPARKLAB_REQUIRE_AUTH=1` | every read and write needs an identity |
| `SPARKLAB_OIDC*` | issuer, client id, secret, redirect URI, scopes |
| `SPARKLAB_DEMO_IDENTITY=1` | **never in a deployment** — `/demo-as?actor=X` becomes anyone |
| `SPARKLAB_TRUSTED_PROXY` | IPs allowed to assert an identity header |

## 3. Repository map

```
server.js              HTTP service: static pages, record API, gates, roles, settings,
                       tray, model registry, exports, OIDC callbacks
store.js               the record spine (atomic writes, serialised), audit, photos, files
settings.js            gate configuration; merged from data/config.json, injected into HTML
oidc.js                discovery, PKCE, token exchange, JWKS verification, signed cookies
assignment-matrix.js   who assesses what (role → gate)
site/                  17 pages + assets; no external requests, self-hosted fonts
  assets/gate-exit.js  dual-mode: exit rules, required by server.js and by the browser
  assets/gate-verdict.js, gate1-review.js, gate4.js   same pattern — one implementation
deploy/                install.sh, sparklab.service, sparklab.env.example, nginx, RUNBOOK
tools/                 suites (*-verify.js), smoke, package, regression, backup, healthcheck
design/                screenshots, DGM deck, approved homepage reference
```

## 4. How the pieces relate

- **The record is the spine.** Everything (idea, scores, decisions, model cards, benefit
  cases) hangs off a record in `records.json`. Read models are derived, never stored twice.
- **`store.js` is the only writer.** Writes are serialised and atomic (temp file + rename).
- **Gate rules live in shared modules**, loaded by both the server and the browser. The
  server recomputes a position rather than trusting the client. When a rule changes, it
  changes in one file.
- **Settings are injected, not fetched.** Every HTML response carries
  `window.__SPARKLAB_SETTINGS__` from `settings.js`, so a page renders against the rule the
  server enforces.
- **Every write is attributed.** A write with no identity is refused when sign-in is on;
  a decision with no named decider and no reason is refused by the store.

## 5. What is built

| Area | State |
|---|---|
| Foundry intake | One text box → 13 fields, all editable, corrections marked |
| Gate 1 prioritise | Panel scoring, quorum, DGM decision, override may not alter scores (I9) |
| Gate 2 admission | BLM decision, evidence grading, parked ≠ rejected |
| Experiment workbench | Runs, readings with who/when, reproducibility artefact |
| Gate 3 validate | Independent reviewer (refuses the owner), HSE for ops-facing work |
| Gate 4 productise | Two signatures, model card (I6), TCC classification before export (I7) |
| Model registry `/models` | Card age against 180 days, missing fields, egress flag |
| Delivery, Gates 5–6 | Release + rollback + named ops owner (I4); finance-validated benefit (I5) |
| Impact cockpit | Two value bases, kept apart; **Excel export + print view** |
| Solution Catalog | 8 listed, 3 in pipeline, adoption and reuse |
| Administration | Roles editable (DGM only), gate settings persisted, audit CSV export |
| Tray | "What is waiting on you", computed from the store, seat-based |
| Deployment | `deploy/` + `tools/package.sh` which builds and then runs the archive |

791 automated checks pass (`./tools/regression.sh`), 22 suites.

## 6. What changed recently, and why

- **Impact export** — a real `.xlsx` built in the browser from the same modules the page
  renders from, plus a print view. Numbers are numeric cells; every sheet carries its basis.
- **Roles administration** — the roster was a hand-edited file; now editable in Admin,
  DGM-only, audited per change, with a "last DGM cannot stand down" invariant.
- **Gate settings persisted** — they used to write to `sessionStorage`: the page showed a
  weight the engines never saw. Now they live in `data/config.json`, are validated on the
  server, and are injected into every page.
- **Tray** — decisions waiting on the signed-in person, derived from the store; the DGM
  does not see Gate 2 because the DGM does not sign Gate 2.
- **Model registry** — and it exposed a real defect: `daysBetween()` subtracted an ISO
  string from a number, so `stale` was never true and I6 never fired. Fixed.
- **Deployment package** — `deploy/` added; `package.sh` was shipping without
  `settings.js` and `assignment-matrix.js`, so the archive built, reported its size and
  died on start. The script's own verify step caught it.

## 7. Where the infrastructure stands

### The domain model, settled (2 Dec)

**On-prem AD only.** The servers are deployed in the `DIR.slb.com` domain. Entra ID is for Azure
resources and cannot be used to join or administer them — confirmed by the Linux team, who had to
be asked twice because the answer had been assumed.

Consequence worth knowing before repeating the mistake: a group called **`SparkLab VM Admins`
was created in Entra ID first** (Source: Cloud, object id `8828a58d-4f28-4c02-b243-955b98df178a`).
It is invisible in ADUC, cannot be found by `In: slb.com`, and grants nothing on the VM. Do not add
people to it expecting anything.

**The on-prem group now exists** (created by the AD team, 2 Dec):

```
Name   SparkLab VM Admins
Type   Group
DN     OU=EAR-AA-30907,OU=Applications,OU=Groups,DC=DIR,DC=slb,DC=com
Use    administrator (sudo) access on the host
```

Still open, and a domain join needs all of them:

- **members** — the people who administer the host, added to that group (not the Entra one);
- **the computer account**: pre-staged in an OU, or a join account with permission to create it,
  plus the OU's distinguished name so the result can be checked rather than guessed;
- **DNS on the VM pointing at the domain controllers** (below);
- **clocks within five minutes** (below).

### Where the join actually stands (3 Dec)

Checked, not assumed:

| Thing | State | How it was checked |
|---|---|---|
| DNS to the domain controllers | **Resolves** | `nslookup -type=SRV _ldap._tcp.dir.slb.com` from the Windows host |
| Computer account `azr30907prdap01` | **Pre-staged 26 Nov, never claimed** | ADUC → Find → Computers → Entire Directory. `OperatingSystem`, `OperatingSystemVersion`, `Description` all empty and no service principal names — a joined machine fills those in |
| Group `SparkLab VM Admins` | **Both members in it** | `Get-ADGroupMember`. But `SNagarajan11` (personal) and `adm-WTang4` (the PAM account) — see below |
| The join itself | **Not done** | nothing to show `realm list` output |

Two lessons worth keeping:

- **A computer object in AD does not mean the machine joined.** Pre-staging creates the object;
  the machine claims it at join time. Read `operatingSystem` and `servicePrincipalName`, not just
  the presence of the object.
- **Check DNS from the machine, not from Windows.** The SRV records resolving on a corporate
  Windows host says nothing about a VM whose subnet may point at public resolvers.

**Membership mixes two kinds of identity**, which the sudo log will show as an account rather than
a person: `adm-WTang4` is the PAM account, checked out of the safe `named-WTang4`, while Samritha's
`SNagarajan11` is her personal account. Decide one convention before people start using sudo.

**Getting onto the box without SSH** was tried and failed: Azure Run Command's blade would not
load and its Run button stayed disabled (the VM agent answers nothing), and the Cloud Shell icon
opened the Entra enterprise-application page instead. The machine has to be reached by whoever
already has an account on it until the join and sshd are settled.

A domain join needs four things, and the group is only one of them:

1. An **on-prem AD security group** in `dir.slb.com` for the VM administrators.
2. The **computer account** either pre-staged in the right OU, or a join account with permission
   to create it — and the OU's distinguished name, so the result can be verified rather than
   guessed.
3. **DNS on the VM pointing at the domain controllers.** `_ldap._tcp.dir.slb.com` and
   `_kerberos._tcp.dir.slb.com` must resolve. A subnet whose DNS is public resolves the web and
   cannot find a DC; the group will look like the problem when it is not.
4. **Time within five minutes of the DCs**, or Kerberos fails with an error that says nothing
   about clocks.

Once joined, the group is used for `sudo` (`%domain\\group ALL=(ALL) ALL`) and SSH access control,
so its name matters: use whatever the AD team uses for this pattern rather than inventing one.

| Step | State | Reference |
|---|---|---|
| Subscription RBAC | Done — Contributor / Network Contributor for the ops groups | `REQ1459949` |
| Resource group | Done — `RG-30907-PROD-CX` (note: DPM **number**, not `EAR-AA-30907`) | — |
| VNet + subnet | Done by the network team — `VNET-SINetlaaS-PROD-EAR-AA-30907-IE0001`, `subnet01-…` `10.194.40.176/28` | — |
| VM | Built — `azr30907prdap01`, private IP `10.194.40.180`, no public IP | `SCTASK1844011` |
| Domain join | **Group and computer account ready; the join itself is the last step.** See §7 | — |
| DNS record | Submitted — `chg.portal.wec.slb.com → 10.194.40.180`, SINet visibility | `REQ1486077` |
| Vulnerability scan | Ran, `NO REPORT` / pass-fail queued — the host could not be reached | job `F2894F5E…45C0D` |
| Firewall | **Not submitted** — needs a passing scan first | draft in FireFlow |
| TLS certificate | **Blocked** — two separate problems, see below | `INC014852766` |
| HHO onboarding | Submitted — infrastructure support only, not app support | — |

## 8. What is blocking, and precisely what is needed

1. **Domain join** (Samritha / Linux team). Nothing downstream is meaningful until the
   machine is a managed host. Do not chase scan diagnostics before this lands.
2. **Qualys scan must pass.** FireFlow rejects a request whose target has no scan data.
   A host with no inbound rule cannot be scanned — either the scanner scope must include
   `10.194.40.176/28`, or a temporary scanner rule is needed. Ask the network team.
3. **AppViewX — two problems that keep being confused with each other.**
   - *Authentication:* sign-in fails with `AADSTS75011` — the application requires the `Password`
     method and the account authenticates with `MultiFactor, PasswordlessPhoneSignIn`. It worked
     from the Windows machine (a device broker supplies the claim) and fails from a Mac browser.
     Request id from the last failure: `34a2d3c1-7d09-4ccb-ade8-097fd7537800`.
     Application: `AppViewX Production - EAR-AA-2057`.
   - *Authorisation:* after a successful sign-in the CA dropdown offers **only the DigiCert
     group**. The internal CA group is missing — a group the account is not in, which no amount of
     re-signing-in will fix.
   The Linux team reproduced the sign-in failure on **their own** account, which moves it from
   "this person's account" to "the PAM service in front of AppViewX". The PAM-brokered account is
   `adm-WTang4`, checked out of the safe `named-WTang4`; if that account is locked or mid-rotation
   the sign-in fails for everybody.

   **Do not wait for AppViewX to fix the certificate.** `INC014852766` (EMC-L1, Batrisiya Bakry)
   is the certificate request and it does not need the portal: the CSR is ready at
   `certs/chg.portal.wec.slb.com.csr` (CN and SAN `chg.portal.wec.slb.com`, 2048-bit RSA, key
   generated on the server). DPM `EAR-AA-30907`. The team only needs the CSR and the five facts:
   CN, SAN, PEM with the intermediate chain, nginx, one year.
4. **DNS approval** (`REQ1486077`), 2–5 working days, self-service queue.

## 9. Conventions

- **Sentence case** everywhere; no marketing vocabulary; a number or a comparison instead
  of an adjective.
- **Never invent a figure.** If something is not measured, say "not instrumented" — the
  cockpit does exactly that about cycle time.
- **Say what a number measures.** Two value totals exist and are never merged.
- **A field that names a person's act is written by the server, never by the client.** The
  session writes it when the act is a request (`prepared_by`, `tcc.recorded_by`); the gate
  writes it when the act is a decision (`validated_by` on Gate 6, `decided_by` on any gate).
  A client-supplied value is dropped and replaced, not merged in. Two defects came from
  breaking this rule: Gate 4–6 evidence that the browser kept in `sessionStorage` never
  reached the server at all, and a benefit case could claim `validated_by: "someone"` before
  Finance had looked at it — which also put the number on the DGM's Impact page. If a new
  field answers "who did this?", it goes in the server's write path, and the projection that
  reads it asks the record's stage before it asks the field.
- **A refusal must explain itself** — naming the roles the caller does hold, for example.
- **A new capability gets a `tools/<area>-verify.js`** with the failure it prevents written
  at the top. `regression.sh` picks it up by filename.
- **Shared modules stay dual-mode**: they assign to `window` in the browser and export via
  `module.exports` under Node. The server installs a `window` shim before requiring them.

## 10. Gotchas, in the order they cost time

1. **The ADM password rotates daily, around 02:00.** CyberArk's `Copy` can return a stale
   version; read the value from **Versions → Show** on the newest row instead. **Never click
   `Change` to fix a failed login** — it rotates the password and invalidates what you just
   copied. After a `Reconcile`, wait ~10 minutes for AD → Entra sync before trying.
   Azure shows "account or password is incorrect" for a wrong password, a locked account
   *and* a disabled one — the message tells you nothing. Stop after two attempts.
2. **A created group is not a membership.** Also: the app-registration redirect URI, the DNS
   record and the certificate all carry the hostname — change it in all four places or none.
3. **The FQDN validator rejects product names.** `sparklab` was flagged; the hostname is now
   `chg.portal.wec.slb.com`. Hostname ≠ product name.
4. **Azure resource group naming for the network automation is
   `RG-<DPM number>-<ZONE>-CX`** → `RG-30907-PROD-CX`. `RG-EAR-AA-30907-PROD-CX` fails.
5. **A new VM cannot be scanned before it has a firewall rule.** The Qualys record then says
   `FINISHED / NO REPORT / queued`, which reads like a failure but is an empty scan.
6. **The Sandbox page used to run on seeded examples**, and the Gate 2 queue used to ignore the
   record store entirely. Both are fixed: the queue is the records at `prioritised` / `sandbox` /
   `parked`, examples are a fallback used only when there are none, and one record
   (`SLB-WEC-CHG-2026-0184`) has been walked through Gate 1 and Gate 2 with an experiment, a run
   and two readings so the live path can be demonstrated.
7. **This Mac mini has no SINet path.** Intranet tools (forms, portals) work on the VPN Mac
   only; the CLI on this machine cannot resolve `*.slb.com` internal names.
8. **An Entra ID group is not an AD group, and the picker on the VM form does not say so.**
   `SparkLab VM Admins` was created in Entra ID (Source: Cloud) for a VM that lives in
   `DIR.slb.com`. ADUC cannot see it, `In: slb.com` cannot find it, and it grants nothing on the
   host. Check the Source of a group — *Cloud* versus *on-premises* — before promising it to
   anybody, and remember that a domain join needs the group **and** a computer account **and**
   DNS pointing at the DCs.
9. **`AADSTS75011` is not a wrong password, and re-signing-in cannot fix it.** The application
   requires the `Password` method; an account on MultiFactor + PasswordlessPhoneSignIn has no
   password claim to present. A Windows client supplies it through its device broker, a Mac
   browser does not — so the same account works in one place and fails in the other, which is
   what made it look intermittent. Quote the request id in the ticket instead of retrying.
10. **Two AppViewX problems, one symptom.** Sign-in failing and the CA dropdown offering only
    DigiCert are authentication and authorisation, in that order. Fixing one never fixes the
    other, and a ticket that describes only "AppViewX does not work" will be routed twice.
11. **The "AD Admin Group" field on the VM request is a picker, not free text.** It searches
   existing AD groups and answers `no matching group` on a fresh subscription whose admin
   account is in no group - there is nothing to type, so the request ends up naming an ADM
   account instead. Create the group *before* raising a VM request if the server will need
   administrative access.
12. **The effort scale tops out at two months.** There is no "programme" tier: a piece of
   work that needs longer is not one this table funds.
13. **`data/` never goes to git.** It holds colleagues' ideas, the audit trail, the roster,
   the OIDC secret and the session secret.

## 11. Next steps, in order

### Access today (15 Dec)

The VM runs and the portal is live. **Use Azure Cloud Shell, not CyberArk PSM SSH** — PSM still
does not paste and still drops the session, and nothing about the service needs a shell session.

```bash
az vm run-command invoke -g rg-30907-prd-vm -n azr30907prdap01 \
  --command-id RunShellScript --scripts "cd /opt/sparklab && git pull && systemctl restart sparklab"
```

Cloud Shell was tried on 5 Dec and failed because `waagent` was not answering; it answers now, so
the earlier note about it is obsolete. Raise no further FireFlow for port 22 unless a real
interactive session is needed.

### Where the deployment actually is (5 Dec)

The application runs on the VM. Not "is ready to run" - runs, under systemd, on port 80, with the
seed in its store, reachable from the SLB network at `http://chg.portal.wec.slb.com`.

| Layer | State |
|---|---|
| Application | systemd unit, `enabled`, restarts on failure; `/opt/sparklab`, data in `/var/lib/sparklab` |
| Host firewall | `firewalld` with `http` and `https` open (it ships with `ssh` only - this is the layer people forget) |
| Network firewall | FireFlow `#357109` approved; nmap from Perimeter Security shows `80/tcp open` |
| Web proxy | not blocking (it did for a while; resolved without a ticket, so be ready to re-check a URL before declaring it broken) |
| TLS certificate | **blocked**: AppViewX offers only the DigiCert group to this account |
| SSO | **not enabled on the VM** - and it cannot be, until HTTPS exists |

### What is blocked, and where the next hour goes

1. **Certificate.** Logging into AppViewX works now (the earlier failure was a bad link, not the
   account). `AppViewX SSL Admin` membership is confirmed in on-prem AD, but the portal only offers
   the DigiCert group, so the Microsoft Enterprise CA is not selectable. The ask to `icrm@slb.com`:
   issue from the CSR directly, or say what group mapping is missing. Fallback question: is a
   DigiCert OV certificate acceptable for an internal-only host, accepting that the hostname then
   appears in certificate transparency logs.

2. **Getting a command onto the box.** This is the daily friction, not a one-off:
   - native `ssh` from the corporate LAN **times out** - port 22 has no network rule yet;
   - Azure Run Command needs `waagent`, which is not running;
   - so CyberArk PSM SSH is the only way in, and it does not paste.
   **Next week: start `waagent` and raise a FireFlow for TCP 22 from one named jump host.** A rule
   with one source is approved far faster than a subnet.

3. **SSO.** Entra registration exists (`client_id 4c3cadaf-…`, tenant `41ff26dc-…`), but the
   redirect URI must be `https://chg.portal.wec.slb.com/auth/callback`, so OIDC cannot be switched
   on until the certificate lands. Until then the portal is open to anyone who can reach it - only
   acceptable because the store holds demo records, not colleagues' ideas.

### Scoring on the VM needs an identity, and there is none there

`SPARKLAB_REQUIRE_AUTH` is not set, so the portal runs without sign-in - and the score form refuses
to record, because a score has to belong to somebody. For a demonstration, one line in the unit
fixes it:

    Environment=SPARKLAB_DEMO_IDENTITY=WTang4

Restart, and the page scores as that alias. **This makes anyone who can reach the site able to act
as that person** - acceptable for a demo behind the corporate firewall, not acceptable once the
store holds anything real. Remove the line when sign-in is switched on.

### What is live on the VM now (9 Dec)

    https://chg.portal.wec.slb.com
      certificate   SLB Issuing CA1, valid to 2028-01-02, fullchain in deploy/certs/
                    private key generated on the VM and never left it
      nginx         443 terminates, 80 redirects, app on 127.0.0.1:8080 under systemd
      sign-in       Entra OIDC, client id 4c3cadaf-...; secret in /etc/sparklab/oidc-secret
                    (chmod 600, owned by sparklab) because the PSM terminal cannot paste
      who may in    /etc/sparklab/access.conf - SPARKLAB_ALLOWED_GROUPS with WEC-CHG-All
                    (2fcb2c24-91dd-4ac5-a9fb-c4d3d82b99e9) and a small Asia HQ group;
                    SPARKLAB_ALLOWED_USERS kept as one emergency door

**How access is actually decided** (settled 10 Dec): not by the groups claim. WEC-CHG-All is a
Microsoft 365 group and the users are in enough groups that Entra stops emitting the claim at all
(overage - `groups: []` in the token, with groups claim set to `All` in the manifest). So the gate
moved to where Entra enforces it anyway: both groups are assigned to the enterprise application, and
`Assignment required? = Yes`. Nobody outside them can obtain a token - they see `AADSTS50105`. The
portal's own list in `/etc/sparklab/access.conf` is therefore empty on purpose: a token means the
person was assigned. `/whoami` reports the caller's groups, which is how the overage was found.

**Open question worth settling before the audience widens**: WEC-CHG-All is 800+ people, so
"CHG region + Asia HQ" as implemented means every one of them can read every idea, score and
rejection. That is a management decision, not a technical one - ask the DGM whether the list should
be the region's leadership instead.

**Two credentials facts to carry forward**: the client secret expires 2027-11-04, and its value now
sits in the Azure activity log (it was written through Run Command, because typing 40 characters
into PSM produced three wrong variants). Rotating it is cheap; moving the app to certificate
credentials removes the class of problem entirely.

### The loop to use until 22 exists

Develop on the laptop, deploy through the repository:

```bash
# on the laptop
SPARKLAB_DATA_DIR=./demo-data node server.js      # fast local check, port 3002

# on the VM (three short lines, typed in CyberArk)
git -C /opt/sparklab pull
sudo systemctl restart sparklab
curl -sS -o /dev/null -w '%{http_code}\n' http://127.0.0.1/
```

Do not edit files on the VM. It has no history, no rollback, and will drift from the repository
within a week.

The four firewall rules, for when the scan passes:

| Direction | Source | Destination | Port |
|---|---|---|---|
| Inbound | employee LDAP group | `10.194.40.180` | TCP 443 |
| Inbound | jump host | `10.194.40.180` | TCP 22 |
| Outbound | `10.194.40.180` | `login.microsoftonline.com` | TCP 443 |
| Outbound | `10.194.40.180` | internal DNS | TCP/UDP 53 |

## 12. Secrets and data

| Item | Where | Committed? |
|---|---|---|
| Entra client secret | `data/.oidc-secret` (local) / `SPARKLAB_OIDC_CLIENT_SECRET` on the VM | never |
| Session signing key | `data/session-secret`, generated on first start | never |
| Records, audit, roster | `data/*.json` | never |
| Certificate key | `/etc/pki/tls/private/…` on the VM | never |

`deploy/sparklab.env.example` documents every variable with a placeholder secret;
`install.sh` refuses to proceed while the placeholder is still there.

## 13. Who is who

| Person / queue | Owns |
|---|---|
| Samritha Nagarajan | VM provisioning, handover, and now the domain join question — she confirmed the model is on-prem AD, not Entra |
| Batrisiya Bakry (EMC-L1) | Certificate intake; forwards to the PKI team. Is not the issuer — send the CSR to the ticket, not to the chat |
| AD team (via Samritha) | On-prem groups, computer accounts, OUs in `dir.slb.com` |
| PAM platform team | The services in front of AppViewX; the sign-in defect is theirs to fix |
| Sandra Milena Ovallos Gaona, Heredia Sudarsyah | VNet, subnets, network infrastructure |
| PKI-L3 (`icrm@slb.com`) | Internal CA, AppViewX group membership |
| DNS team (`dns-changes@slb.com`) | DNS records, naming guidance |
| HHO OpsInfrastructure | Infrastructure onboarding, standard tooling, CommVault |
| Wei Tang (WTang4) | **COORD** on the panel, and the application, its deployment and this document. Operational and commercial judgements at Gate 3 come here; technical ones go to the CIC. |
