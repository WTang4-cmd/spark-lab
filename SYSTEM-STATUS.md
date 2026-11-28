# Spark Lab — System Status

**Purpose of this document:** a complete, accurate inventory of what the Spark Lab portal
currently does, what distinguishes it, and what remains. Written for review and direction-setting.

**Date:** 2026-10-15 · **Repo:** `github.com/WTang4-cmd/spark-lab` (private) · **Latest commit:** `3a8137d`

---

## 1. What it is

Spark Lab is an **Innovation Operating System for CHG Well Construction**. It takes an idea from a
single free-text submission through prioritisation, experimentation, validation, productisation,
deployment and benefit realisation — with the governance recorded at every step.

It is deliberately **not** a project-management portal and **not** a SharePoint site. The operating
model is `Foundry → Sandbox → Cognitive Studio → Deployment`, with gates between the stages.

**Scale:** ~11,700 lines of source · 12 pages · 28 JS modules · 14 stylesheets · zero runtime
dependencies · no build step.

---

## 2. Lifecycle coverage

| Stage / Gate | Question it answers | Decision rights | Status |
|---|---|---|---|
| **Foundry capture** | Structure a paragraph into 13 fields | — (structuring only) | ✅ Built |
| **Gate 1 Prioritise** | Is this worth scarce capacity? | Foundry Lead (= DGM) + panel (TDM·BLM·HRM) | ✅ Built |
| **Sandbox Admission (Gate 2)** | Can we test this in 6 weeks? | Domain Owner | ✅ Built |
| **Experiment Workbench** | What did the experiment show? | — (validation) | ✅ Built |
| **Gate 3 Validate** | Did it work, reproducibly? | Domain Owner + reviewer | ✅ Built |
| **Gate 4 Productise** (Cognitive Studio) | Should we build it for real? | Product Owner + Council | ✅ Built |
| **Gate 5 Deploy** | Can operations safely carry it? | Platform Ops + HSE | ✅ Built |
| **Gate 6 Benefit Realisation** | Did we get the value? | Finance Partner | ✅ Built |
| **Impact Cockpit** | What is the portfolio worth? | — (read model) | ✅ Built |
| **Administration** | The rules the engines read | Administrator | ✅ Built |

**Every stage in the architecture now has a surface.** The lifecycle is complete end to end.

---

## 3. Feature inventory

### Foundry — idea capture
- **One free-text box.** No form: field engineers will not fill a 20-field template.
- Structures the text into **13 fields** (overview, problem statement, current state, proposed
  solution, business value, cost/revenue potential, time savings, strategic alignment, business
  line, stage, complexity, risk).
- **All 13 fields are editable by the submitter**, because the structuring engine is good but not
  perfect. Corrected fields are marked `corrected` so a reader can distinguish model output from
  human input.
- Closed vocabularies only: grades, stages, business lines and priorities are chosen from a list,
  so an invalid value cannot be recorded.
- **Submissions persist to the server** and are attributed. Drafts survive a page reload.
- Value is **graded, never invented**: no currency figure appears anywhere at intake.

### Foundry Inbox — Gate 1 triage
- Lists every submission from the record store, newest first, with search and stage filters.
- **Panel scoring** by TDM, BLM and HRM across value, feasibility, effort, risk and confidence,
  each with a justification.
- **I2 enforced as a hard gate**: no advance without three scores including a domain SME, and one
  person cannot supply two of the three.
- The failure message names exactly what is missing, not "incomplete".
- **Foundry Lead override** in either direction (advance a low score, park a high one).
- **Invariant I9**: an override must not alter the recorded scores — it overrides the verdict, not
  the evidence. The decision is marked as an override, never passed off as a normal result.
- An override **cannot** bypass I2.

### Sandbox Admission — Gate 2
- Eight sections: read-only summary, pilot definition (hypothesis, smallest experiment), success
  metrics (≥1 with baseline/target/unit), pilot scope, resources, automatic readiness,
  recommendation, actions.
- Readiness grades five dimensions live as the pilot is defined.
- Recommendation: `Ready For Sandbox · Needs Pilot Revision · Return To Foundry`.
- Decisions: `Admit To Sandbox · Defer · Decline And Park` — **parked, not deleted**, because a
  recorded no is a healthy signal.

### Experiment Workbench
- Editable reading per metric against baseline and target; validation recalculates live without
  re-rendering the form.
- Outcomes: `In Progress · Validated · Partially Validated · Not Validated`.
- Four graded dimensions: hypothesis answered, metric outcome, evidence strength, operational fit.
- Parser handles free-text metrics (`14 days`, `0.5 h/day`), refuses to compare mismatched units,
  and treats an unparseable metric as *unmeasurable* rather than failed.

### Gate 3 Validate
- **I3 enforced**: no reproducibility artefact means no validation, whatever the outcome. A
  notebook alone is insufficient — the code must be pinned to a commit or digest.
- **The reviewer may not be the Domain Owner.** Two distinct signatures are required.
- Disagreeing runs grade *inconclusive* and cannot be validated — the ambiguity is the finding.
- **HSE/Risk clearance** required for ops-facing experiments, detected from scope *or* the
  experiment description.

### Cognitive Studio — Gate 4 Productisation
- Five artefacts graded: business case, architecture & interfaces, model card, guardrails, trade
  compliance.
- **I6 enforced**: an AI model carries a model card **current within 180 days**. A card never
  reviewed, or older than 180 days, or missing `purpose`/`intended_use`/`out_of_scope_use`/
  `approved_by` **cannot** pass — and the gate names the specific missing fields.
- **I7 enforced**: no productisation without DPM registration. `requested` is **not** a
  classification, so the TCC lead time becomes a visible delivery constraint.
- **I8**: a model running outside the estate needs a recorded egress assessment.
- Approval creates a `DigitalProduct` carrying the model card and TCC classification forward.

### Delivery — Gate 5 Deployment
- Six-item readiness checklist, rollback plan, **named** operational owner, telemetry, compliance.
- **I4 enforced**: a Release, a rollback plan and a named owner. Software nobody owns is nobody's
  responsibility when it breaks.
- **I7**: TCC classification required before any deployment.
- Approval writes a §5.2.8 Release with the checklist result and a reversion reference.

### Delivery — Gate 6 Benefit Realisation
- A `BenefitCase` with measured baseline and actual, stated source, measurement method, adoption
  data, and **Finance validation**.
- **I5 enforced**: the Finance validation is the gate.
- **Direction is not assumed.** A target of 4 → 1 is a *reduction*, so an actual of 2.5 is a miss
  even though 2.5 > 1. Both directions are handled and tested.

### Impact Cockpit
- The approved value contract, value per priority, portfolio by stage and business line, funnel,
  kill discipline, reuse multiplier, SLA.
- **Two value bases printed side by side and never merged**: the approved contract total
  ($16.90M) and attributed value per listing ($17.71M), with the difference and a plain-language
  explanation of why they differ.
- **Cycle time reported as "Not instrumented"** rather than invented.

### Administration
- **Gate 1 weights, Gate 2 thresholds, the panel quorum, and axis display names — and the engines
  read them.** This is not decoration: a test proves a change here changes what an engine reports.
- Validation that blocks a bad save: weights must total 100%, no negatives, the marginal overrun
  must be at or beyond the admission window, and reducing the panel below 3 is refused with a
  message saying it changes the invariant rather than a setting.
- **Every changed field appended to an audit trail** (from → to, by whom). An unattributed change
  is refused.

### Record store and API (the write path)
- **Colleagues' submissions persist on the server** and are shared, not held in one browser.
- Zero dependencies (Node `fs` only), atomic single-file writes (tmp + rename), all mutations
  serialised so concurrent submissions cannot lose each other (verified with 25 simultaneous
  writes).
- **The server owns `id`, `code`, `created_at` and the transition log** — a client cannot choose
  its own identity or forge history.
- Endpoints: `POST/GET/PATCH /api/v1/records`, `/api/v1/stats`, `/api/v1/audit`,
  `/api/v1/projections/homepage`.
- **The projection endpoint is the §5.4 payoff**: homepage figures are derived from records that
  exist. Validated BenefitCases become real observations; anything without an observation keeps
  its approved contract figure and is **labelled `seeded`**. Every tile reports its own basis, so
  a viewer can always tell evidence from targets.

---

## 4. Distinguishing characteristics

**1. The governance is executable, not documentation.**
Nine invariants (I1–I9) are enforced as hard gates in code, each with a test that proves the gate
closes. The distinction matters: a rule in a document is advice; a rule in the engine is a
constraint.

**2. Honest degradation instead of false assurance.**
- The homepage projection labels every figure `observed` or `seeded`.
- Cycle time is reported as *not instrumented* rather than estimated.
- `dataResidency()` returns **unconfirmed** for cloud paths rather than asserting they are safe.
- The mock is retained permanently as a deterministic fallback, so a provider outage degrades the
  product instead of breaking it.

**3. Separation of recommendation from decision.**
Every gate states its readiness as **advisory** and records the decision as a **named human's**.
Gate 2's panel says so explicitly: *"This is a readiness statement, not a decision."*

**4. Two signatures on the gates that need them.**
Gate 3 refuses a reviewer who is also the Domain Owner. Gate 4 refuses a Council member who is also
the Product Owner. An override is marked as an override.

**5. No approval language where it does not belong.**
`Approve`/`Reject` appear nowhere in the Foundry or Sandbox flow. Gate 2's negative outcome is
**Parked**, not rejected — parkable records can return with new evidence. Automated tests assert
the absence.

**6. The production constraint is designed for, not discovered.**
TCC requires classification before any export activity, **including beta testing**, via DPM
registration with a 3–4 week lead time. This is modelled as invariant I7 and surfaces during
`productising`, so a slip is visible while there is still time to act.

**7. Data residency as a first-class property.**
`dataResidency(provider)` reports per provider whether content leaves the estate, and returns
`unconfirmed` where it cannot be guaranteed. The recorded assumption that idea text may reach an
external AI service is documented with its own invalidation trigger (customer-identifying data,
well or field data, controlled technical detail).

---

## 5. Invariants enforced

| # | Invariant | Enforced at |
|---|---|---|
| I1 | Stage advances only through defined transitions, or is explicitly parked with a reason | Record store |
| I2 | `prioritised` requires ≥3 scores including a Domain SME, and a recorded decision | Gate 1 inbox |
| I3 | `validated` requires a passed ValidationResult **and** a reproducibility artefact | Gate 3 |
| I4 | `deployed` requires a Release + rollback plan + **named** operational owner | Gate 5 |
| I5 | `realised` requires ≥1 Finance-validated BenefitCase | Gate 6 |
| I6 | `ai_model` carries a ModelCard current within 180 days | Gate 4 |
| I7 | No export activity — including beta testing — before TCC classification | Gates 4, 5 |
| I8 | Content reaching a service outside the estate needs an egress assessment | ModelCard, provider seam |
| I9 | An override may change the verdict but **must not alter the recorded scores** | Gate 1 inbox |

---

## 6. Technical characteristics

| Property | Value |
|---|---|
| Dependencies | **None.** No npm, no build step, no database engine |
| Server | Single Node process, `server.js` (static host + record API) |
| Storage | JSON file per collection, atomic writes, serialised mutations |
| Front end | Plain HTML/CSS/JS. No framework |
| Deployment footprint | **216 KB** (`server.js` + `store.js` + `site/`) |
| Routes | `/` `/inbox` `/catalog` `/pipeline` `/sandbox` `/gate2` `/gate3` `/gate4` `/delivery` `/impact` `/admin` |
| Attribution | Resolves from the authenticated HTTP Basic username when a proxy authenticates the caller |

**Why zero dependencies:** the target is a colleague's server that must run with nothing installed.
That constraint is now a feature — the whole system is auditable by reading it.

---

## 7. Verification

**486 automated checks across 11 browser and API suites, all green.**

| Suite | Checks | Covers |
|---|---|---|
| Foundry Intake (+ Gate 1, provider seam, editing, drafts) | 100 | capture, structuring, corrections, persistence |
| Gate 5 + Gate 6 + projection | 50 | deployment, benefit, the §5.4 payoff |
| Gate 1 Inbox (I2, I9) | 47 | scoring quorum, decisions, overrides |
| Gate 4 / Cognitive Studio (I6, I7, I8) | 47 | model card currency, DPM, egress |
| Record store / write path | 45 | concurrency, atomicity, API behaviour |
| Sandbox Experiment Workbench | 39 | validation rules, live recalc |
| Gate 2 | 39 | admission, readiness, SLA |
| Gate 3 (I3) | 38 | reproducibility gate, peer review |
| Sandbox Admission | 32 | the eight-section workflow |
| Impact Cockpit | 26 | value bases, funnel, discipline |
| Administration | 23 | config validation, audit, engine coupling |

Every governance rule is tested **at the rule level**, not only through an input, so a rule cannot
silently collapse into another.

---

## 8. What is NOT built / needs completing

### 8.1 The end-to-end chain is not yet wired through the store

**This is the most significant gap.** The Inbox reads and writes real records on the server, but
**Gates 2–6 read example data from the browser session**, not from the store. Consequences:

- An idea advanced past Gate 1 **does not automatically appear** in the Gate 2 queue.
- Gate 6's queue uses example codes that do not exist in the store, so the benefit write-back
  fails — meaning **the homepage payoff cannot currently be demonstrated through the UI**, only
  through the API.
- Each gate is individually demonstrable and its rules are enforced, but the chain has a break
  after Gate 1.

**Fix:** have Gates 2–6 read the store and filter by stage, so a record carries forward. This is a
moderate change (each queue reads `/api/v1/records` and filters).

### 8.2 Authentication

**There is no login.** `created_by` is either an explicit header or the proxy's Basic-Auth
username, and every record states `identity_note: "self-declared — no login is wired up yet"`.
Real identity needs an IT decision (Entra SSO). This is the honest largest hole in the system.

### 8.3 The structuring engine is a rules engine, not AI

The 13-field structuring uses keyword routing plus templates. It **fails on technical content**: a
nuclear calibration description is summarised as drilling content, and a stated figure can be
overwritten by an invented one. The submitter-editing feature mitigates this — any field can be
corrected and the correction is marked and persisted — but it does not fix the engine.

**The provider seam is ready and provider-agnostic** (`mock | llm | azure | local`) with a permanent
deterministic fallback, awaiting an approved endpoint. Blocked on IT.

### 8.4 Cycle time is not instrumented

Stage durations are not recorded, so median/p90 cycle time cannot be reported. The cockpit says so
rather than estimating. Fix: record `stage_entered_at` transitions (partly done) and compute
durations.

### 8.5 Administration depth

Built: gate weights, Gate 2 thresholds, panel quorum, axis names, audit trail,
**roles and permissions** (2026-11-23: the roster is editable in the product — DGM-only,
audited, with a last-DGM invariant), **audit export** (CSV of the server's trail, not the
browser's).
Not built: integrations and secrets, taxonomy beyond display names.

Gate weights and thresholds were the last thing still stored in the browser: the page showed a
weight, the engines never saw it, and a reload reverted it while the audit trail said otherwise.
**Fixed 2026-11-23**: the configuration lives in `data/config.json`, the administration page
writes it through `POST /api/v1/settings` (DGM only, validated server-side, audited per field),
and every page is served the effective configuration in its own HTML
(`window.__SPARKLAB_SETTINGS__`) by the same code that enforces it. The server's own Gate 1
review reads the same object, so the page and the engine cannot disagree.

### 8.6 Other

- **Model registry** (`/app/studio/models`) — **built 2026-11-23**: `/models`, linked from the
  Studio menu. Lists every record that is an AI model or carries a card, with the card's age
  against the 180-day limit, the four required fields it is missing, and whether it runs outside
  the estate without an egress assessment. The grading is `gate4.js`'s own function, loaded on
  the server, so the view and the gate cannot disagree.

  Building it exposed a real defect: `daysBetween()` subtracted an ISO **string** from a number,
  which is `NaN`, and every comparison against `NaN` is false — so a card three hundred days old
  graded as not stale and **I6 never fired when the caller passed a string**. Fixed in
  `gate4.js`; `tools/models-verify.js` covers the case.
- **Marketplace operations** (curate listings, reuse requests, asset library) — the catalog exists;
  its administration does not.
- **Packaging** — fixed 2026-11-28: `tools/package.sh` shipped without `settings.js` and
  `assignment-matrix.js`, so the archive built, reported its size, and failed on start. The
  verify step in the script is what caught it; the copy list now matches what `server.js`
  requires at load time, and `deploy/` (unit, env template, nginx, runbook) travels in the
  archive.
- **Notifications** — no email or in-app notification when a decision is required.
- **Reporting / board-ready export** — built 2026-11-20. The cockpit exports a real `.xlsx`
  (seven sheets: summary, by priority, by business line, by stage, flow, the live record store,
  and a notes sheet that carries every basis and every "not instrumented" statement), plus a
  print view for a PDF. The workbook is generated in the browser from `SPARKLAB_IMPACT`, so an
  export cannot disagree with the screen it was taken from. No dependency was added: the XLSX
  writer is `site/assets/xlsx.js`, and `tools/impact-export-verify.js` covers it (26 checks).

---

## 9. External dependencies and blockers

| Item | Status | Impact |
|---|---|---|
| **ACE / AI provider** | **No reply from IT** | Structuring stays on the rules engine. The single question outstanding: can ACE return structured JSON against a schema? If yes, the ask is the **model endpoint base URL and key, not an agent**. |
| **TCC classification** | **Not applied for** — awaiting the replacement portal | No export activity, including beta testing, is permitted until classified. Reserve 3–4 weeks. |
| **Hosting** | Nanjing private server = **test only** | The final target is an SLB-managed Beijing server. The Nanjing domain is currently blocked by the corporate web filter when on VPN. |
| **Data on the test server** | Real submissions would live on a private public-IP host | Would need migrating to Beijing. `data/` is gitignored and backed up separately. |

---

## 10. Recommended next steps

**Priority 1 — Close the chain through the store (8.1).**
Without it, no single record can be followed from idea to benefit, which is the demonstration that
matters most. Moderate effort, high narrative value.

**Priority 2 — Chase the IT/AI decision.**
Send the two questions: is the restriction on *suppliers* or on *data leaving the company*; and can
ACE return structured JSON. Model cards (I6) and the egress assessment (I8) are already the
governance evidence for that conversation.

**Priority 3 — Register in DPM and request TCC classification** once the portal is live.

**Priority 4 — Authentication.** Needed before real colleagues use it. Entra SSO has an internal
precedent (the WEC CI site is Azure-hosted with Entra).

**Priority 5 — Decide the demo scope.** For a management demonstration, the honest position is:
Gates 1 and 2 are real and enforceable; Gates 3–6 are enforced but run on example data.

---

## 11. Known limitations, stated plainly

- **No login.** Attribution is self-declared or proxy-derived.
- **Structuring is rule-based, not AI**, and demonstrably wrong on technical text.
- **Gates 2–6 are not yet fed by the record store**, so the chain breaks after Gate 1.
- **Cycle time is not measured.**
- **Deployed examples cannot write back**, so seeded figures stay `seeded` until real records exist.
- **The demo content is example data**, labelled as such wherever it appears. Nothing in the
  cockpit is a real measurement until a real BenefitCase is validated.

---

*This document describes the system as built. Where something is not done, it says so; where a
figure is seeded rather than observed, it is labelled. That is the same principle the system
applies to itself.*


---

## Dated obligations

| Date | What | Consequence if missed |
|---|---|---|
| **2027-10-04** | renew the Entra client secret (expires 2027-11-04) | **every user is locked out, with no error that names the cause** |

The reminder is a month early on purpose: on the day itself there is no time to find someone, raise a change and redeploy.


---

## Open, waiting on one small action

**The real-tenant sign-in has not been exercised yet.** Everything is in place - client ID, secret,
redirect URIs including localhost, and a tested OIDC client - but the token exchange has only been
run against a local provider, never against Entra.

**Why it matters now rather than at hosting time:** if the ID token turns out not to carry
`preferred_username`, the actor becomes a GUID, and fixing it means adding an optional claim and
redeploying - a round trip we would rather take before the host exists than after.

**To test:** save the client secret to `data/.oidc-secret`, then `tools/run-oidc-local.sh`, then open
`http://localhost:3002/auth/login` and read `http://localhost:3002/whoami`.

Three outcomes and what each means: an alias means the chain works; a GUID means `Token
configuration` needs an optional claim; `actor: null` means the cookie never arrived and the callback
logging will say why.


---

## The consent ticket exists: INC014521938

Raised 2026-11-03 through the dedicated Power App at `http://azureapirequest.es.slb.com` (http, not
https - https fails certificate validation). The form opens the ticket to Active Directory-L3 by
itself, so no generic IT incident was needed.

**What was submitted:** client ID `4c3cadaf-5c7a-4fc9-8a06-500f86c7bcf2`, API name
`Microsoft Graph - openid, profile`, API type Delegated, admin consent required Yes, exposed to
external users No, SAQP/CSQP No.

**Submit gives no feedback at all.** No confirmation, no redirect, nothing. The ticket appeared in
My Requests four minutes later, which is the only way to tell it worked. Worth knowing before
somebody submits twice.

**Waiting on:** AD-L3 review. They comment on the ticket or email ad-domain-admins@slb.com.

**The question they will answer, and it matters for everything that follows:** is admin consent
needed because of a permission, or because this tenant forbids user consent entirely? If it is the
latter, every application we ever add sign-in to needs its own consent request.


---

## 2026-11-04 — the sign-in works end to end, against the real tenant

**INC014521938 resolved:** *Microsoft Graph openid and profile consent granted at Delegated level.*
The tenant requires admin consent even for `openid profile`, which is a policy rather than a
permission - so if the tenant forbids user consent generally, every application that adds sign-in will
need its own request through `azureapirequest.es.slb.com`. That is a question for AD-L3, not something
to assume either way.

**Verified through the browser, not by reading code:**

    /auth/login             → Microsoft → back to /auth/callback → /
    /whoami                 → actor WTang4, source oidc-session, email WTang4@slb.com
    /api/v1/roles           → roles [TDM], is_panel true
    POST /api/v1/records    → record created, created_by WTang4
    PATCH scores            → 200, score stored against a panel member

**`preferred_username` is in the ID token**, so the alias arrives without any optional claim. That was
the one thing I could not predict and did not need to: the fallback chain would have produced a GUID
and we would have known from the first sign-in.

**Two mistakes cost most of the time, and both were mine to name:**

1. The sign-in was started at `127.0.0.1` while the callback is registered under `localhost`. Cookies
   do not cross host names, so the callback found no transient cookie and said "the sign-in attempt
   has expired" - which points at the clock, not at the address.
2. The secret was typed at the prompt rather than saved to `data/.oidc-secret`, so it lived only in
   the running process. Editing the file afterwards changed nothing, and because the process had not
   been restarted either, the same error kept appearing while the corrected file sat unused.

Both now produce a message that names the cause. The run script also prints which source the secret
came from and warns when the value looks like a GUID - a Secret ID rather than a Value.

**Still to do:** turn on `SPARKLAB_REQUIRE_AUTH=1` once the colleagues reviewing can sign in; remove
`WTang4` from the panel list when it is no longer needed for testing; record the new secret's expiry.


---

## 2026-11-04 — writes now require sign-in

`SPARKLAB_REQUIRE_AUTH=1` is set in `tools/run-oidc-local.sh`, so the local deployment records who
submits, scores and decides. Reading stays open: a colleague can still look at everything without
signing in.

**Verified on the running instance:**

    GET  /whoami            → actor null, require_auth true
    GET  /api/v1/records    → 200 (open)
    POST /api/v1/records    → 401, "sign in required", sign_in: /auth/login
    GET  /api/v1/roles      → 200 (new code is live)

**The interface says so before you type.** A banner sits above the header: *You are not signed in. You
can read everything, but anything you add will not be saved.* with the sign-in link beside it. A failed
write raises the same banner rather than a generic error, and does not redirect - a redirect mid-sentence
loses the sentence.

**What this changes for the temporary review deployment:** colleagues reviewing through the tunnel can
no longer submit, score or attach. If that is not wanted, set `SPARKLAB_REQUIRE_AUTH=0` in the
environment of that instance - the code path is unchanged either way.

## Known: the test suites are flaky under load

`workbench-verify` scored 29/39 inside the full loop and 39/39 twice on its own. The cause is 116 fixed
`sleep()` calls across the suites - `Page.navigate`, wait three seconds, assert. That is enough when the
machine is idle and not when it has just run fourteen other suites.

This is worth fixing properly: replacing the waits with condition-waits. It is not a broken feature, and
it is worse than a failing test, because a suite that fails at random stops being believed.


---

## Backups — what is where, and one thing already in the history

**Code** is on GitHub (`WTang4-cmd/spark-lab`), private, 144 commits. Working tree clean.

**Data is deliberately not in the repository.** `data/` holds colleague submissions, real names and
photographs; a repository keeps every version of everything forever, and that is not the right place
for it. `data/roles.json` names four people and is ignored for the same reason. `ROLES-EXAMPLE.json`
is tracked so the shape of that file survives if it is lost.

**A dated archive of `data/` is written to `backups/`, which is also ignored:**

    backups/spark-lab-data-<stamp>.tar.gz

**`session-secret` is excluded from it**, and so is `.oidc-secret`. The first signs session cookies -
anyone holding it can mint a session for any user - and the second is the client secret. Neither belongs
in a file that gets copied to OneDrive.

**A file on the same laptop is not a backup.** It has to be copied somewhere else to count, and the
steps for that are manual on purpose: there is one person maintaining this, and a script that quietly
fails is worse than a habit that visibly does not happen.

**One thing already in the history:** commit `m38` names the four panel aliases. The repository is
private, so nothing leaked, and it is left alone - rewriting 144 commits to remove four aliases that are
in the corporate directory anyway would change every hash in the repository. The rule from here is that
commit messages do not name people; the real names live in the ignored file.


---

# Where things stand — 2026-11-04, end of day

**Read this section first. Everything above is history; this is the state.**

## Working, and verified

| | Evidence |
|---|---|
| Sign-in against the real tenant | `/whoami` returns `WTang4` with `source: oidc-session` |
| Identity reaches the record | a submission is stored with `created_by: WTang4` |
| Writes require sign-in | anonymous POST answered `401` with the sign-in route named |
| Panel actions are owned | scoring and stage moves refused to anyone without a role |
| Four people hold roles | `Jliu19` TDM, `LLi14` BLM, `BXu3` SME, `QZhang5` SME |
| 585 checks across 16 suites | `./tools/regression.sh` — runs against the working tree, not a stale server |
| A deployment package that runs | `tools/package.sh` starts the packaged copy and queries four endpoints |

## The only thing that blocks going live

**A host and a hostname — and it is behind TCC, not beside it.**

The VM request asks whether the TCC assessment was completed before requesting the VM, so the order is
TCC, then VM, then DNS and certificate. There is nothing to run in parallel: a certificate for a
hostname that does not exist yet is meaningless.

**A host and a hostname.** `chg.portal.wec.slb.com` does not exist. Everything else is done:

- **DPM**: registration exists (`EAR-AA-30907`); the questionnaire is being completed by Tang Wei
- **Entra**: registered, admin consent granted (`INC014521938`), redirect URI already points at that hostname
- **Code**: finished, tested, packaged

**Because the redirect URI is already registered against the real hostname, a host is the last
dependency, not the first.** The day it exists, sign-in works with no configuration change.

## Open, and who is holding it

| Item | Waiting on |
|---|---|
| Hosting and DNS | **nothing yet, and that is correct.** The VM request form asks whether the TCC assessment was completed before requesting the VM, so TCC is the gate. The request goes in once `RITM1457283` comes back. Content is ready in `ESM-TICKET-HOSTING.md` and `VM-REQUEST-FIELDS.md`. |
| DPQP submission | blocks TCC, which blocks go-live. Three answers supplied, see the DPQP section |
| TCC: four dropdown options | screenshots from Tang Wei |
| An artwork file with no text in it | Copilot; the current one is a crop and will soften on a tall window |
| A privacy notice in the application | nobody — I offered, it was not taken up. Worth one line on the welcome page |

## Two things I got wrong today, kept because they will recur

**A stale process is indistinguishable from a broken build.** The browser suites defaulted to whatever
was running on 3002, so a red suite meant "that server is old" as often as it meant "the code is wrong".
`tools/regression.sh` now starts its own server from the tree.

**"In the DOM" is not "visible".** A banner passed every check while rendering below the fold. The cover
suite measures `getBoundingClientRect().top` against the viewport for exactly that reason.


---

## TCC submitted — RITM1457283

**Reviewer: Adrian Rotaru.** The same person who classified the WEC KSA CI Project Portal
(`EAR-AA-30318`) as `EAR99`, with `USContent 0`, `CountryOfOrigin Saudi Arabia` and
`CountryOfResidence Netherlands`.

**That is not a similar project; it is the same reviewer and a near-identical application** — a hosted
web portal, internal, Tier 3, deployed globally. Ours is simpler in every dimension that matters here:
no database, no third-party components, no bundled runtime.

**So the expected classification is EAR99.** Not stated as a certainty, because it is somebody else's
judgement, but the precedent is directly on point.

**Do not lead with the comparison.** If a question is asked, the answer is that KSA was classified EAR99
with the same platform class. Volunteering it beforehand reads as copying; offering it as an answer
reads as precedent.


---

## What "No DPQP Needed - LSPI Auth" actually means, and why it does not transfer

Read from `RITM1272969`, the KSA DPQP request. **`LSPI` is `Low Sensitive Personal Information`**, and
the waiver came from two answers on the second page:

    Does the process/system/application involve the use of any Personal Information (PII),
    such as collecting, storing, and/or processing?          ->  No
    Is PII data used for authentication only (SLB Authentication)?  ->  Yes

With the PII type recorded as `Low Sensitive Personal Information (LSPI)`.

**That combination is not true of Spark Lab.** The records store who submitted an idea and who scored
it - `created_by` and `scorer`. That is personal information stored in a business record, not personal
information used only to authenticate.

**So the honest answers are Yes, No, LSPI**: it does involve PII, it is not authentication-only, and the
PII is low-sensitivity. That probably means a DPQP at the LSPI level rather than a waiver.

**This is the one field in the whole submission where copying the precedent would be a false statement
rather than a shortcut**, and it is disproved by opening any record. A lighter DPQP costs less than an
answer that collapses the first time somebody asks how the portal knows who approved something.


---

## TCC passed — RITM1457283

**04 Nov 2026, reviewed by Adrian Rotaru, `Closed Complete`, result `Pass`.** Submitted the evening before
and closed overnight on US time.

That unblocks the VM request, which carries a `TCC Completed` field. It now answers `Yes`, so the hosting
request goes in with a clean answer rather than the weaker one.

**The order is now parallel rather than serial:** the VM form asks about TCC only, not about DPQP, so the
VM request and the DPQP request can be raised at the same time.

**Next actions:**

1. Confirm `ExportClassification` in DPM is `EAR99`. If it is, the classification matches KSA's and needs
   no explanation. If it carries conditions, those conditions constrain the VM request and need reading
   first.
2. Raise the VM request from `VM-REQUEST-FIELDS.md`, with `TCC Completed = Yes`.
3. Raise the DPQP at the LSPI level, from the answers in this document rather than the KSA waiver.


---

## The host decision, and the principle I should have applied

**An existing VM was available**: `cn0138app01`, Chengdu, Windows Server, 8 vCPU / 32GB, requested by
Chuang Wang under `RITM1084195`. It is some years old and runs somebody else's workload.

**I recommended requesting a new on-premise VM in China**, on the grounds that data staying in China
removes the PIPL cross-border question. **Local IT said the opposite and was right:** every website is
moving to the cloud, that server has a lifecycle, replacing it later carries cost, and building on it
means building against the direction the organisation is travelling.

**The principle, because I will need it again:** do not build on something that is being retired, even
when it is more convenient today. A compliance question can be answered; legacy infrastructure is a dead
end. The two costs are not comparable.

**And the specific failure**: I treated "avoid a question" as equivalent to "answer a question". It is
not. The PIPL question is answerable - SLB almost certainly already transfers employee data to EU
systems under an existing mechanism, so the question is whether that mechanism covers this application,
not whether to invent one. That is a question for Legal, and it is small.

**Decision: Azure North Europe, as originally planned.** The on-premise detour is closed. The five
region-dependent answers stay as Ireland.

**Worth naming honestly:** this is the second time in two days that somebody on the ground understood
the answer better than my reading of the documents - the first was Thao saying the app registration
team does not write application code. Documents tell you the rules; the people working inside the
organisation tell you which way it is moving. Ask about the second one.


---

## The request register — every number in one place

| Reference | What | State |
|---|---|---|
| `EAR-AA-30907` | DPM registration | Registered; questionnaire complete |
| `INC014521938` | Entra admin consent | **Resolved** - consent granted at Delegated level |
| `RITM1457283` | TCC classification | **Pass, `EAR99`**, 04 Nov, Adrian Rotaru |
| `37264630` | ADM / secondary account | **Submitted** (iam.slb.com) |
| — | Cloud Work Area | Started; blocked on the ADM alias |
| — | DPQP | Not started; LSPI level, answers prepared |
| — | Provision VM | After the Cloud Work Area |

**The critical path is now:** ADM account, then Cloud Work Area, then the VM, then DNS and the
certificate. DPQP runs beside it and does not gate the host.

**Three things that turned out to be identical and are worth keeping identical** - the region
(`North Europe` = Ireland), the data classification (`Private`), and the TCC status (`Yes`). They appear
in five different forms and any one of them changing means the other four need checking.

**What "ADM" means, because it is not what it sounds like:** a personal SLB account with elevated
rights, explicitly not a service account and not for day-to-day use. The application itself needs no
account at all - it authenticates to Entra as an app registration, not as a user or a service. The ADM
exists so a person can administer the host.


---

## 2026-11-06 — the ADM account came through, and the work area request is in

`37264630` (ADM / Secondary Account) was approved, which unblocked the Cloud Work Area form - it
required an ADM alias and would not submit without one.

**`RITM1459446` — "Request Cloud Work Area" for Tang Wei — submitted**, assigned to the IT
Customer Service Team. Confirmed by the ESM notification, not inferred from the assignment group.

**The remaining path to a live application:**

    RITM1459446  Cloud Work Area          submitted
    →            Provision Virtual Machine  needs the work area to exist (it is a documented
                                            pre-requisite on the request form)
    →            internal DNS record        chg.portal.wec.slb.com
    →            TLS certificate            Microsoft Private Internal
    →            deploy                     the package is built and verified

**Everything on our side is finished and waiting.** The application, its authentication, its access
control and its paperwork are all done; what remains is infrastructure that only IT can provide.

**The complete register:**

| Reference | What | State |
|---|---|---|
| `EAR-AA-30907` | DPM registration | Registered, questionnaire complete |
| `INC014521938` | Entra admin consent | Resolved |
| `RITM1457283` | TCC classification | Pass, `EAR99` |
| `37264630` | ADM / secondary account | Approved |
| `RITM1459446` | Cloud Work Area | Submitted |


---

## No package for the tunnel, and the production package is rebuilt

The 8888 tunnel is finished and should not be packaged for. With reads requiring sign-in, that
deployment cannot work at all: its hostname is not a registered redirect URI in Entra, so nobody can
sign in, so nobody can see anything past the cover. Re-enabling anonymous reading for it would undo the
access control answer that was just submitted.

`dist/spark-lab-20261106-0221.zip` is the package that matters - 1.4 MB, 105 files, and it verifies
itself by starting and answering /health, /api/v1/records, /api/v1/roles and /whoami. It contains the
read gate, the gate persistence and the privacy notice, none of which the previous package had.


---

## 2026-11-06 — the Cloud Work Area is provisioned

`RITM1459446` fulfilled. The email carries an obligation worth reading twice:

> **"SLB has adopted a self-service model for Cloud Work Area governance. As the owner, you are
> responsible for maintaining compliance with SLB Cloud Governance Standards and for ensuring secure,
> compliant use of your Cloud Work Area."**

Nothing checks this for us any more. That changes what the DPM registration is for: the tags on the
work area are how anybody finds out which application lives there, and if they are wrong or missing, the
work area becomes an unattributed cloud resource - which is the thing Cloud Governance looks for.

**First action on this once the VM exists: tag it with `EAR-AA-30907`** so the Cloud Discovery App maps
the resource to the application that owns it. The email names that app as the way to check.

**Next: the VM request.** Materials are complete in `VM-REQUEST-FINAL.md` - `TCC Completed = Yes`,
`North Europe`, `Standard_D2ads_v5`, no database. The one value that could not be filled before the
work area existed is its identifier, which the fulfilment email carries.

**What is left after the VM:**

    internal DNS record    chg.portal.wec.slb.com
    TLS certificate        Microsoft Private Internal
    deploy                 dist/spark-lab-20261106-0221.zip
    tag the resources      EAR-AA-30907


---

## 07 Nov — where the hosting chain actually stalls, and why it took days

The VM request cannot be raised. Not because of anything on our side, but because three required
lookups on the form return nothing:

    Subscription / Project Name (ID)    No matches found for cn101830-p-wcd-bsys-30907
    Cost Center                          no matching entry
    AD Admin Group                       does not resolve

**Everything that could be ruled out was ruled out**, in this order:

1. `Virtual Machine Environment` is set to Azure, which the Subscription lookup depends on.
2. `SSR / DPM ID` is `EAR-AA-30907`, and the subscription name `cn101830-p-wcd-bsys-30907` carries
   the same number, so they refer to the same application.
3. We held no role on the subscription because the cloud work area assigned ownership to
   `adm-wtang4@slb.com` rather than to the person who submitted the request. `WTang4` was granted
   `Reader`, active and permanent, on the subscription. **The lookups remained empty.**

So the list is not fed by Azure permissions. It is an inventory maintained elsewhere, and a work area
created on a Friday does not appear in it yet. An `HHO Generic Request` under *Cloud Governance &
security* was raised on 07 Nov, which is a Saturday - so the earliest answer is the following Monday.

**What to tell the next person: the lookups on that form are not documented anywhere.** Roughly two
days went into establishing that they are not Azure permissions and not a mistake in the form. That is
the cost of an undocumented dependency, and it will be paid again by whoever tries this next unless
the answer is written down here.

**Everything on our side is finished.** The application, its authentication, its access control, its
packaging and its compliance paperwork are complete and verified. What remains is four infrastructure
steps that depend on other teams.


---

## 10 Nov — the lookups populated, so it was propagation after all

`Cost Center` appears on the Provision Virtual Machine request. Nothing changed on our side between
Saturday and now: same subscription, same `Reader` grant, same DPM id. The list caught up over the
weekend.

**So the earlier reasoning holds, and the cost is worth naming precisely:** the subscription was created
on a Friday, the three lookups read an inventory that refreshes on its own schedule, and the only
signal available was "No matches found" - which is indistinguishable from a permissions problem, a
wrong identifier, or a form fault. Two of those were ruled out by hand.

**The lesson is not "wait longer".** It is that an empty lookup cannot say why it is empty, so the
cost of finding out is paid by whoever hits it first. Recorded here so the next person starts from
"this list refreshes, wait a business day" instead of from nothing.

**Remaining before submission:** confirm the `Subscription` and `AD Admin Group` lookups have also
populated, then submit. Everything else on the form has a fixed value in `VM-REQUEST-FINAL.md`.
