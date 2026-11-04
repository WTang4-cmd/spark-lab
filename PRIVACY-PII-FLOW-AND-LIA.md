# Spark Lab — PII Flow and Legitimate Interest Assessment

**Answers DPQP Q7 (legal basis) and Q8 (PII flowchart).**
**Application:** Spark Lab · DPM `EAR-AA-30907` · client ID `4c3cadaf-5c7a-4fc9-8a06-500f86c7bcf2`
**Date:** 2026-11-04

---

# Part 1 — PII flowchart (DPQP Q8 → Yes)

## Where personal data comes from

```
┌─────────────────────┐         ┌──────────────────────────┐
│  SLB Entra ID       │         │  The submitter           │
│  (OpenID Connect)   │         │  (browser form)          │
│                     │         │                          │
│  alias              │         │  free text: the problem, │
│  email address      │         │  the evidence, the idea  │
│  display name       │         │  photographs (up to 5)   │
└──────────┬──────────┘         └────────────┬─────────────┘
           │                                 │
           │  only after the person          │  only when they
           │  signs in                           press submit
           ▼                                 ▼
┌────────────────────────────────────────────────────────────┐
│  Spark Lab server  (SLB-hosted, single process)            │
│                                                            │
│   data/records.json   the idea, its structured fields,     │
│                       every score and every decision,      │
│                       each attributed to an alias          │
│   data/audit.json     who did what, and when               │
│   data/uploads/       the photographs, as files            │
│   data/roles.json     alias → panel role                   │
│   session cookie      alias + email, signed, 8 hours       │
└──────────┬───────────────────────────────────┬─────────────┘
           │                                   │
           ▼                                   ▼
┌──────────────────────────┐      ┌──────────────────────────┐
│  Review pack and record  │      │  Printed six-page review │
│  (visible to anyone who  │      │  document                │
│  can reach the portal)   │      │  (leaves via a printer)  │
└──────────────────────────┘      └──────────────────────────┘

           ┌──────────────────────────┐
           │  Microsoft Entra ID      │
           │  outbound: token exchange│
           │  only. No record data is │
           │  ever sent to it.        │
           └──────────────────────────┘
```

## What personal data exists

| Data | Where it lives | Why it is there |
|---|---|---|
| **Alias and email** | `records.json` (`created_by`), `audit.json`, session cookie | the record must name who submitted and who decided |
| **Display name typed by a panel member** | `records.json` (`scores[].scorer`) | a score has to be attributable to a person |
| **Scores and decisions** | `records.json` | this is the substance of the review |
| **Photographs** | `data/uploads/` | evidence of the process or equipment |
| **Draft text** | browser `sessionStorage` only | survives a refresh; discarded when the tab closes |
| **Sign-in attempt state** | `sparklab_oidc` cookie, 10 minutes | prevents a forged callback |

**There is no:** payroll data, health data, performance rating, customer data, location data, biometric
data, or special-category data of any kind.

## Where it goes

**Nowhere outside SLB.** The only outbound connection is the token exchange with
`login.microsoftonline.com`, which sends the authorisation code and receives an ID token. **No record
content, no photograph and no score ever leaves the application.**

**Photographs are stripped of embedded metadata before storage** — the browser re-encodes each image
through a canvas, which discards the EXIF block, including the GPS coordinates a phone photograph
carries. A workshop is a place.

## Two facts that belong in any honest privacy picture

**1. Reading is open; writing requires sign-in.**

Anyone who can reach the portal can read every record, every score and every photograph without
authenticating. This is deliberate — an innovation portal whose ideas are hidden cannot do its job — but
it means personal data is visible to the whole of the SLB network that can reach the application.

**2. Nothing is deleted automatically.**

There is no retention rule and no scheduled purge. Records are removed by an administrator editing the
data store, on request. Photographs can be deleted through the interface; records cannot.

---

# Part 2 — Legitimate Interest Assessment (DPQP Q7 → Legitimate Interest)

## Why not the other bases

**Consent** — inappropriate. Consent must be freely given and withdrawable, and a panel member cannot
realistically withdraw consent to being recorded as having scored an idea they were asked to score. Using
consent here would create an obligation the application cannot honour.

**Contract** — too narrow. Recording who assessed what is not necessary to perform an employment
contract; it is a governance need of the company.

**Legal obligation** — no statute requires this particular record.

**Vital interests, public interest** — not engaged.

## The legitimate interest

**The interest.** SLB commits money and engineering time to innovations. Knowing who assessed an idea,
what they assessed it on, and who decided to proceed is how that commitment is accounted for. Without it
the process is a set of opinions with no owner.

**Necessity.** The application cannot achieve that purpose with less. Anonymous scoring was considered and
rejected: the governance rule (I2) requires that a qualified person — a Domain SME or TLM Manager — is
among the scorers, and a qualification that cannot be attributed is not a qualification.

**Proportionality.** The data is minimal: an alias, a name typed by the scorer, the scores themselves, and
photographs the submitter chooses to attach. No special-category data. No monitoring of behaviour, time,
location or productivity. No automated decision-making about any person. Nothing is shared outside SLB,
and nothing is used for performance management.

**Balancing.** The individual is an SLB employee or contractor acting in a professional capacity, and would
reasonably expect that a decision they make about a colleague's proposal is recorded and attributable. The
intrusion is low and the expectation is high. **On balance the interest prevails.**

**The one place it is weaker:** a photograph may show people who have no relationship with the
application — they did not submit, did not score, and may not know the portal exists. That is the exposure
this assessment cannot fully answer, and it is why the guidance to submitters is explicit: attach what
shows the process, not the people. No photograph of any individual is required at any point.

## What this assessment obliges us to do

| Obligation | How it is met |
|---|---|
| **Tell people what happens to their data** | the notice on the welcome page (below) |
| **Keep only what is needed** | alias and name only; no contact details beyond the email in the token |
| **Not use it for anything else** | no performance management, no analytics, no profiling |
| **Answer a request to see or remove it** | manual, by the application owner, from the data store |
| **Review this assessment** | on any material change: a new data field, a new consumer, or enabling a model provider |

## The notice that makes this true

Displayed on the welcome page:

> **Spark Lab is operated by SLB. Your name, your submissions and any photographs you attach are used to
> review and govern ideas within SLB, and are not shared outside it. Attach only what is needed to show
> the process.**

**The first sentence is the important one.** It states who is responsible — the organisation, not the
person who happens to upload a photograph. A submitter does not become a data controller by attaching an
image; they act on behalf of SLB, and SLB answers for the purpose and the retention.

---

# Summary for the DPQP form

**Q7 — legal basis:** `Legitimate Interest`, for all processing purposes.

**Q8 — PII flowchart:** `Yes` — the diagram in Part 1 of this document.

**Supporting documents:** this file, plus the application's data model
(`store.js`, `CLIENT_FIELDS`) which shows the complete set of fields a record can hold.
