# Spark Lab — Innovation Operating System for CHG Well Construction
## Architecture Proposal v1.0 — for DGM approval

**Status:** Draft for approval · **No code will be generated against this document until approved**
**Owner:** Lead Software Architect · **Visual source of truth:** `design/reference-homepage.jpg` (approved DGM direction)

---

## 0. Product Vision (the thing everything else must serve)

> **Spark Lab is the Innovation Operating System for CHG Well Construction.**
> Mission: accelerate the transformation of ideas into deployed solutions that generate revenue, reduce cost and enable digital leadership.

### 0.1 What Spark Lab is NOT (scope guardrails)

| It is not | Why this matters architecturally |
|---|---|
| A project management portal | We do not model Gantt, WBS, resource levelling, timesheets. "Projects" exist only as *innovation records moving through a lifecycle*. |
| A SharePoint site | SharePoint may remain a document store behind an integration boundary, but it is **not** the information architecture, the navigation model, or the data model. |
| A ticket/ITSM queue | Intake is *idea → experiment → product*, not incident/problem/change. |
| A static brochure site | Every number on the homepage (234 ideas, $12.7M revenue enabled) must be a live projection of the operational database. |

### 0.2 The one-sentence architecture thesis

**Spark Lab is a lifecycle engine with four operating layers, one canonical Innovation Record that flows between them, and a projection layer that renders executive impact from the same data the teams work in daily.**

### 0.3 Design principles

1. **One record, one lifecycle.** An idea never becomes "another system's record". It is the *same* Innovation Record whose `stage` advances Foundry → Sandbox → Cognitive Studio → Deployment.
2. **Every stage produces evidence.** A stage gate cannot be passed without an artefact (prioritisation score, test result, model card, deployment telemetry). Evidence gates are the product.
3. **Glass, not walls.** The glass-layered visual language is the product metaphor: each layer is transparent, inputs are visible from every layer, and value accumulates downward.
4. **Metrics are projections, not data entry.** Nobody types "$12.7M". It is derived from validated benefit cases attached to deployed products.
5. **Two audiences, one system.** Executives consume *Impact*; practitioners consume *Foundry / Sandbox / Cognitive Studio*. Same records, different projections.
6. **Federated by default.** Spark Lab orchestrates; it does not re-host the rig, the historian, or the data lake.

---

## 1. Information Architecture

### 1.1 IA model — five planes

The IA is layered the same way the approved hero panel stack is layered. Content belongs to exactly one plane.

```
┌─────────────────────────────────────────────────────────────────────┐
│ PLANE 5 · IMPACT PLANE      "What value did we create?"             │
│ Executive metrics, benefit realisation, portfolio performance       │
├─────────────────────────────────────────────────────────────────────┤
│ PLANE 4 · MARKETPLACE PLANE "What can I adopt today?"               │
│ Deployed solutions, reusable digital products, automation catalogue │
├─────────────────────────────────────────────────────────────────────┤
│ PLANE 3 · DELIVERY PLANE    "How is it being built?"                │
│ Foundry · Sandbox · Cognitive Studio workspaces, stage evidence     │
├─────────────────────────────────────────────────────────────────────┤
│ PLANE 2 · GOVERNANCE PLANE  "Who decides, and against what?"        │
│ Strategic priorities, scoring, gates, roles, decisions, audit       │
├─────────────────────────────────────────────────────────────────────┤
│ PLANE 1 · INTENT PLANE      "What are we trying to achieve?"        │
│ Missions, value themes, strategic priorities, ideation campaigns    │
└─────────────────────────────────────────────────────────────────────┘
```

### 1.2 Content inventory → plane → owner

| Content object | Plane | Primary owner role | Consumed by |
|---|---|---|---|
| Strategic Priority (Half the Cost / Double the Value / Continuous Improvement) | 1 | DGM / Portfolio Council | Everyone |
| Mission / Challenge brief | 1 | Portfolio Council | Foundry |
| Idea | 1 → 3 | Any employee (Contributor) | Foundry, Sandbox |
| Idea Score / Prioritisation | 2 | Foundry Lead, Council | Foundry |
| Stage Gate Decision | 2 | Domain Owner, Council at 4 | All layers |
| Experiment (Test Run) | 3 | Sandbox Engineer | Cognitive Studio |
| Validation Result / Model Card | 2 → 3 | Domain Owner, Data Scientist | Marketplace, Governance |
| Digital Product / Automation | 3 → 4 | Solution Owner | Marketplace, Consumers |
| Deployment Record | 3 → 4 | Solution Owner, Platform Ops | Impact |
| Benefit Case | 4 → 5 | Finance Partner, Solution Owner | Impact |
| Impact Metric (Cost / Revenue / Hours) | 5 | Derived | Executives |
| Marketplace Listing + Consumption Request | 4 | Marketplace Curator | All business units |
| Reuse Pattern / Asset | 4 | Cognitive Studio | Foundry (new ideas) |

### 1.3 IA rules (binding)

- **R-IA-1** Every screen answers one of the five plane questions. A screen that answers two questions must be split or explicitly declared a *composite view* (Home, Impact Dashboard).
- **R-IA-2** Navigation labels come from the approved design: Overview, Engines, Marketplace, Priorities, Pipeline, Impact, About. No synonyms in the UI ("Solutions" never appears as a nav label — it appears as Marketplace content).
- **R-IA-3** Every Idea is reachable by three axes: by stage (Pipeline), by priority (Priorities), by domain (Engines). Deep links use the canonical `/ideas/:id`.
- **R-IA-4** No orphan artefacts: every experiment, model, product and benefit case is attached to exactly one Innovation Record.
- **R-IA-5** Progressive disclosure: the homepage shows counts and highlights; the plane workspace shows the record; the record shows the evidence.

---

## 2. Site Map

### 2.1 Public / unauthenticated (read-only, curated)

```
/
├── /                       Home (approved glass-layered design)
├── /about                  About Spark Lab · operating model · governance
├── /engines                Engines overview (3-layer explainer)
├── /marketplace            Public solution catalogue (published listings only)
│   └── /marketplace/:slug  Solution detail (sanitised)
├── /priorities             Strategic priorities (3 approved priorities)
├── /pipeline               Public pipeline (aggregate, anonymised)
├── /impact                 Impact dashboard (executive metrics)
└── /submit                 Idea intake (public/guest submission → moderation)
```

### 2.2 Authenticated workspace (role-scoped)

```
/app
├── /app/foundry                     FOUNDRY — Idea Generation & Prioritisation
│   ├── /app/foundry/inbox           New & unmoderated ideas
│   ├── /app/foundry/capture         Structured idea capture + AI assist
│   ├── /app/foundry/challenge       Challenge briefs & campaigns
│   ├── /app/foundry/prioritise      Scoring board (value × feasibility × priority)
│   ├── /app/foundry/council         Gate 0/1 decision queue
│   └── /app/foundry/ideas/:id       Innovation Record · Foundry tab
│
├── /app/sandbox                     SANDBOX — Rapid Experimentation & Validation
│   ├── /app/sandbox/queue           Admitted experiments
│   ├── /app/sandbox/experiments/:id Experiment workbench
│   ├── /app/sandbox/datasets        Approved data products & lineage
│   ├── /app/sandbox/environments    Compute/notebook environments
│   └── /app/sandbox/validation      Validation results & peer review
│
├── /app/studio                      COGNITIVE STUDIO — AI, Automation, Digital Products
│   ├── /app/studio/models           Model registry (versions, drift, model cards)
│   ├── /app/studio/automation       Automation catalogue & run health
│   ├── /app/studio/products         Product build workspaces
│   ├── /app/studio/insights         Analytics / decision-support surfaces
│   └── /app/studio/agents           Agentic workflows & tool registry
│
├── /app/deploy                      DEPLOYMENT
│   ├── /app/deploy/readiness        Production readiness checklist (Gate 4)
│   ├── /app/deploy/releases         Release & rollout records
│   ├── /app/deploy/operations       Telemetry, adoption, incidents
│   └── /app/deploy/benefits         Benefit case capture & finance validation
│
├── /app/marketplace                 Marketplace operations
│   ├── /app/marketplace/manage      Curate listings, versions, entitlements
│   ├── /app/marketplace/requests    Consumption / reuse requests
│   └── /app/marketplace/assets      Reusable patterns, models, connectors
│
├── /app/impact                      Impact cockpit
│   ├── /app/impact/portfolio        Portfolio by priority / domain / stage
│   ├── /app/impact/value            Cost, revenue, hours, risk
│   └── /app/impact/reporting        Board-ready exports
│
└── /app/admin                       Administration
    ├── /app/admin/roles             Roles, domains, permissions
    ├── /app/admin/taxonomy          Domains, categories, tags, priorities
    ├── /app/admin/gates             Gate definitions & scoring weights
    ├── /app/admin/integrations      Connectors, secrets, sync health
    └── /app/admin/audit             Immutable audit trail
```

### 2.3 Ecosystem / machine surfaces

```
/api/v1/...        REST/JSON public contract (versioned, documented)
/graphql           Optional read-optimised aggregate endpoint (Phase 3)
/.well-known/...   Service discovery for SLB platform integration
/health, /metrics  Ops endpoints
```

### 2.4 Information-flow sitemap (the operating model, made navigable)

```
        Capture              Admit             Build              Ship             Prove
  ┌───────────────┐   ┌───────────────┐   ┌──────────────┐   ┌───────────┐   ┌───────────┐
  │   FOUNDRY     │──▶│   SANDBOX     │──▶│  COGNITIVE   │──▶│ DEPLOYMENT│──▶│  IMPACT   │
  │ /app/foundry  │   │ /app/sandbox  │   │    STUDIO    │   │ /app/deploy│  │ /app/impact│
  └───────┬───────┘   └───────┬───────┘   └──────┬───────┘   └─────┬─────┘   └─────┬─────┘
          │                   │                  │                 │               │
          └───────────────────┴──────────────────┴─────────────────┴───────────────┘
                       every stage emits the artefacts the next stage consumes,
                       and publishes what is reusable to /marketplace
```

---

## 3. User Roles

### 3.1 Role model method

**CHG Well Construction mapping.** Roles are capability bundles, not job titles, so one
person may hold several. In this organisation: Foundry Lead = **DGM**; Challenger/SME =
**CHG A&I Services Lead** (part-time, so confined to the two bounded review gates, 1 and 3);
Domain Owner = **BLM**; Product Owner = **OUPSD**; Sandbox Engineer = a **field engineer,
named per experiment**. Two roles are deliberately held by the same person and one
deliberately is not: the DGM is Foundry Lead *and* chairs the Council, while the G3 reviewer
must be independent of whoever ran the experiment (I3).

Roles are **capability bundles**, not job titles. A person may hold several roles across domains (e.g. Sandbox Engineer *and* Solution Owner). Authorisation is `Role × Scope`, where scope = Domain (Well Construction sub-domain) and/or Asset/Region.

### 3.2 Role catalogue

| # | Role | Purpose in the OS | Key capabilities | Primary planes |
|---|---|---|---|---|
| R1 | **Contributor** (every employee) | Feed the top of funnel | Submit idea, comment, vote, follow, adopt a marketplace solution, log a reuse request | 1, 4 |
| R2 | **Foundry Lead** (per domain) | Own ideation health | Moderate inbox, run challenges, triage, assign challengers | 1, 3 |
| R3 | **Challenger / SME** (= CHG A&I Services Lead) | Stress-test ideas | Score, critique, sponsor or reject, attach domain constraints | 1, 2 |
| R4 | **Sandbox Engineer** | Prove it fast | Create experiments, define hypotheses, run test runs, upload results | 3 |
| R5 | **Data Scientist / AI Engineer** | Build intelligence | Train models, publish model cards, monitor drift, build agents | 3 |
| R6 | **Automation Developer** | Remove manual work | Build/maintain automations, connectors, RPA + agentic workflows | 3, 4 |
| R7 | **Product Owner / Solution Owner** (= OUPSD) | Own the product end-state | Own product backlog, releases, adoption, benefit case | 3, 4, 5 |
| R8 | **Domain Owner** (= BLM) | Business accountability | Approve stage gates, own domain budget, accept deployment into operations | 2 |
| R9 | **Portfolio Council** (DGM + leads) | Portfolio allocation | Set priorities, set scoring weights, fund/kill at gates (2, 4, 5), resolve conflicts | 2, 4, 5 |
| R10 | **DGM / Executive** | Sponsorship & value | View impact, approve strategic priorities, board reporting | 5 |
| R11 | **Finance Partner** | Validate value | Validate benefit cases, confirm cost/revenue baselines, audit claims | 5 |
| R12 | **Marketplace Curator** | Make reuse safe | Approve listings, manage versions, entitlements, deprecations | 4 |
| R13 | **Platform / Ops Engineer** | Keep it running & secure | Environments, CI/CD, secrets, integration health, telemetry | 3, 4 |
| R14 | **Data Steward / Governance** | Data trust & compliance | Data access approvals, lineage, retention, AI ethics review | 2, 3 |
| R15 | **HSE / Risk Reviewer** | Protect the operation | Safety/regulatory review of automation touching ops | 2, 4 |
| R16 | **Administrator** | Configure the OS | Roles, taxonomy, gate definitions, integrations, audit | 2 |
| R17 | **External Partner** (vendor/university) | Co-innovation, gated | Scoped collaboration rooms, no portfolio visibility | 1, 3 |

### 3.3 Role × stage responsibility (RACI-style, simplified)

| Lifecycle stage | Accountable | Responsible | Consulted | Informed |
|---|---|---|---|---|
| Idea Submission | Contributor | Contributor | Domain SME | Foundry Lead |
| Prioritisation (Gate 1) | Foundry Lead (= DGM) | Scorer panel: TDM, BLM, HRM, plus the Domain SME (= A&I Services Lead) | Portfolio Council | Contributor |
| Sandbox Admission (Gate 2) | Domain Owner (= BLM) | Sandbox Engineer (a field engineer, named at admission) | Platform Ops, Data Steward, **TDM** (workshop capacity) | Foundry Lead |
| Validation (Gate 3) | Domain Owner (= BLM) | Sandbox Engineer, Data Scientist | HSE/Risk when ops-facing; **A&I Services Lead as independent reviewer** | Product Owner |
| Productisation (Gate 4) | Product Owner (= OUPSD) | Studio teams | Marketplace Curator, **Portfolio Council (fund/kill)** | Domain Owner |
| Deployment (Gate 5) | Domain Owner (= BLM) | Solution Owner, Platform Ops | HSE/Risk, Data Steward | Portfolio Council |
| Benefit Realisation (Gate 6) | Finance Partner | Solution Owner | Portfolio Council | DGM |

### 3.4 Access control requirements

- **Least privilege + scope-aware**: `permission = f(role, scope_domain, scope_asset, record_sensitivity)`.
- **Record-level sensitivity**: ideas may be `open`, `domain-restricted`, or `confidential (IP)`. Confidential records are invisible below Domain Owner unless explicitly invited.
- **Separation of duties**: the person who builds a model cannot be the sole approver of its deployment; benefit claims require a Finance Partner who is not the Solution Owner.
- **Break-glass**: DGM-level override with mandatory reason, notified to Admin, written to immutable audit.
- **Identity**: enterprise SSO (Entra ID) with SCIM provisioning; MFA enforced; no local passwords in production.

---

## 4. Navigation Structure

### 4.1 Global navigation (approved, from the reference design)

**Primary bar (left → centre → right):**

```
[SLB logo] Spark Lab    |  Overview  Engines  Marketplace  Priorities  Pipeline  Impact  |  About  (?)  (avatar)
```

| Item | Target | Plane | Answers | Content contract |
|---|---|---|---|---|
| **Overview** | `/` | composite | Where am I? What matters now? | Hero, 3 engines, marketplace highlights, priorities, pipeline snapshot, impact snapshot, CTA |
| **Engines** | `/engines` | 3 | How does Spark Lab work? | Foundry / Sandbox / Cognitive Studio deep-dive, capabilities, gates |
| **Marketplace** | `/marketplace` | 4 | What can I adopt? | Published solutions, filters (domain, type, priority, maturity), "Request access" |
| **Priorities** | `/priorities` | 1–2 | What are we optimising for? | Half The Cost, Double The Value, Continuous Improvement + alignment rules |
| **Pipeline** | `/pipeline` | 3 | How far along is everything? | Stage board, record counts, in-flight projects, gate queues |
| **Impact** | `/impact` | 5 | What did we get? | Ideas submitted, projects validated, products deployed, hours saved, cost reduction, revenue enabled |
| **About** | `/about` | — | Who runs this and how? | Operating model, governance, contacts, submission guidance |
| **(?)** | `/about#help` | — | Contextual help | Guided tours per role |
| **(avatar)** | account menu | — | Identity | Profile, my ideas, my products, role switcher, sign out |

### 4.2 Navigation hierarchy rules

1. **Maximum depth: 3** (Global → Section → Record). The workspace uses Global → Engine → Record.
2. **Every nav item is a plane**, except About/help (utility).
3. **The persistent left rail** appears only inside `/app/*`, grouped by lifecycle order (Foundry, Sandbox, Studio, Deploy, Marketplace, Impact, Admin) with a live stage-count badge.
4. **Contextual actions** live in the record header (Advance Stage, Request Review, Publish to Marketplace), never in the global nav.
5. **Search is global** (`⌘K`): searches ideas, experiments, models, products, people, priorities — with facets by plane.
6. **Mobile**: primary nav collapses to a sheet; the lifecycle rail becomes a segmented control.
7. **Deep-link stability**: `/ideas/:id` is the canonical record URL from every plane; stage tabs are query params (`?tab=sandbox`), not separate routes.

### 4.3 Homepage section contract (matching the approved design, top → bottom)

| # | Section (eyebrow → heading) | Purpose | Feeds from |
|---|---|---|---|
| 0 | Header `/ SLB | Spark Lab / nav` | Orientation | static |
| 1 | `SPARK LAB` → **Accelerating Innovation Through Ideas, Experimentation and AI** + 2 CTAs + **glass layer stack** | Promise + operating model at a glance | static copy + live counters |
| 2 | `THREE CORE ENGINES` → **Three engines. One platform.** | Explain the OS | Engine config |
| 3 | `INNOVATION MARKETPLACE` → **Solutions built to scale.** | Demand generation for reuse | Published listings |
| 4 | `STRATEGIC PRIORITIES` → **Focus areas that drive impact.** | Alignment | Priority entities |
| 5 | `INNOVATION PIPELINE` → **From idea to impact.** | Momentum & transparency | Innovation Records by stage |
| 6 | `IMPACT DASHBOARD` → **Impact at a glance.** | Executive proof | Metric projections |
| 7 | Footer `ONE PLATFORM · ONE PIPELINE · INFINITE INNOVATION` | Identity close | static |

**Hero glass stack (must be preserved verbatim as a structural element):**

```
┌─ Foundry ────────── IDEAS │ STATUS │ TIMELINE ─┐   ← intake & prioritisation
└──────────────▼───────────────────────────────┘
┌─ Sandbox ────── TEST RUN │ VALIDATION │ DATA FLOW ─┐  ← experimentation
└──────────────▼───────────────────────────────────┘
┌─ Cognitive Studio ── MODELS │ INSIGHTS │ AUTOMATION ─┐ ← AI / automation
└──────────────▼────────────────────────────────────┘
┌─ Products ── solution thumbnails ──────────────────┐  ← deployment & reuse
└───────────────────────────────────────────────────┘
```

Each glass panel must expose live data: Foundry = ideas captured + status mix; Sandbox = test runs + validation state + data flow; Cognitive Studio = models + insights + automations; Products = latest deployed solutions.

---

## 5. Product Data Model

### 5.1 Conceptual model

```
StrategicPriority 1──* Mission 1──* Idea
                                    │ (canonical: InnovationRecord)
                                    ▼
                              InnovationRecord ──1──* StageTransition (audit of every gate)
                                    │ 1
                    ┌───────────────┼────────────────┬──────────────────┐
                    ▼               ▼                ▼                  ▼
              Prioritisation   Experiment      DigitalProduct      BenefitCase
                    │               │                │                  │
                    │               ▼                ▼                  ▼
                    │        ValidationResult   Release/Deployment   MetricObservation
                    │               │                │
                    │               ▼                ▼
                    │         ModelCard        ConsumptionRecord
                    │               │
                    └───────────────┴──▶ MarketplaceListing ──* ReuseRequest
```

### 5.2 Entity definitions

#### 5.2.1 `InnovationRecord` (the spine)

| Field | Type | Req | Notes |
|---|---|---|---|
| `id` | uuid | ✔ | Immutable, canonical. The only ID in the system. |
| `code` | string | ✔ | Human key, e.g. `SLB-WC-2026-0042`. |
| `title` | string | ✔ | ≤120 chars |
| `problem_statement` | text | ✔ | The pain, quantified if possible |
| `hypothesis` | text | ✔ | Falsifiable statement (Gate 2 requires it) |
| `stage` | enum | ✔ | `idea · prioritised · sandbox · validated · productising · deployed · realised · parked · rejected` |
| `status` | enum | ✔ | `draft · active · blocked · on_hold · closed` |
| `priority_id` | fk | ✔ | One of the three strategic priorities |
| `domain` | enum | ✔ | Well Construction sub-domain (Drilling, Completions, Well Integrity, Well Construction Ops…) |
| `type` | enum | ✔ | `digital_product · ai_model · automation · analytics · process` |
| `owner_id` | fk User | ✔ | Accountability |
| `contributors[]` | fk User[] | | |
| `sponsor_id` | fk User | | Domain Owner / Council member |
| `scores` | embedded | | `value, feasibility, effort, risk, confidence, priority_weight, weighted_total` |
| `value_thesis` | embedded | | `cost_reduction, revenue_enablement, hours_saved, risk_reduction, capability` |
| `maturity` | enum | ✔ | Derived from stage + evidence completeness |
| `sensitivity` | enum | ✔ | `open · domain · confidential` |
| `kpis[]` | embedded | | Target metrics with baseline & target |
| `linked_assets[]` | embedded | | Rigs, wells, systems, datasets, applications |
| `artefacts[]` | fk | | Evidence links (docs, notebooks, model cards) |
| `stage_entered_at` | datetime | ✔ | Drives ageing/cycle-time |
| `cycle_time_days` | number | derived | ideation → deployment |
| `created_at/updated_at/created_by` | audit | ✔ | |
| `external_refs[]` | embedded | | SharePoint/Jira/ServiceNow/Historian links (integration, not ownership) |

**Invariants**
- I1: `stage` may only advance through the defined lifecycle transitions (§7) or be explicitly parked/rejected with a reason.
- I2: Transition to `prioritised` requires ≥3 scores and a recorded decision.
- I3: Transition to `validated` requires ≥1 `ValidationResult` with `outcome = passed` and a reproducibility artefact (notebook/commit).
- I4: Transition to `deployed` requires a `Release` + rollback plan + named operational owner.
- I5: Transition to `realised` requires ≥1 Finance-validated `BenefitCase`.
- I6: `type = ai_model` always carries ≥1 `ModelCard`, current within 180 days.
- I7: Transition to `deployed` requires a **Trade Compliance (TCC) classification** in state `classified`, or a recorded exemption, referenced by `DPM` id. No export activity — **including beta testing** — precedes classification.
- I8: Any flow of record content to a service outside the SLB estate (including a model endpoint) requires a recorded **egress assessment** and, where TCC applies, a classification that permits it.
- I9: The Gate 1 decision may be **overridden** by the Foundry Lead (DGM) in either direction, but an override **must not remove or alter the recorded scores** — it overrides the verdict, not the evidence. An override requires a reason and is recorded as a distinct decision, not as a normal one.

#### 5.2.2 `Idea` vs `InnovationRecord`
An `Idea` is the *pre-admission* view: unstructured submission (problem, who feels it, rough value). On Gate 1 admission it is promoted in place — the same row gains a hypothesis, scores and stage. No copy, no second system.

#### 5.2.3 `Prioritisation`
`value` (1–5), `feasibility` (1–5), `effort` (S/M/L/XL), `risk` (1–5), `confidence` (1–5), `weighted_total` (weights from Priority config, editable by Council, versioned), `scored_by[]`, `decision` (`advance · park · reject`), `decision_reason`, `decided_at`.

#### 5.2.4 `Experiment` (Sandbox)
`id`, `record_id`, `hypothesis`, `method`, `environment_id`, `dataset_ids[]`, `started_at`, `completed_at`, `test_runs[] (id, params_hash, outcome, duration, cost_units)`, `result_summary`, `reproducibility` (`notebook_url`, `commit_sha`, `container_digest`), `cost_estimate`, `status`.

#### 5.2.5 `ValidationResult`
`id`, `experiment_id`, `outcome` (`passed · failed · inconclusive`), `evidence[]`, `metrics_before/after`, `reviewed_by[]`, `peer_review_state`, `hse_review_state` (when ops-facing), `validated_at`.

#### 5.2.6 `ModelCard`
`model_id`, `version`, `purpose`, `intended_use`, `out_of_scope_use`, `training_data_lineage[]`, `evaluation_metrics{}`, `bias_checks{}`, `drift_policy (metric, threshold, monitor_window)`, `human_in_the_loop` (bool), `approved_by[]`, `last_reviewed_at`, `next_review_due`.
`egress_assessment` (where the model runs, what content reaches it, which classification permits it, and who accepted that), `provider_classification_ref` (TCC/DPM reference when the provider is outside the estate).

#### 5.2.7 `DigitalProduct`
`id`, `record_id`, `name`, `description`, `category`, `components[] (model | automation | ui | connector)`, `interfaces[] (api, event, ui)`, `dependencies[]`, `data_classification`, `release_channel`, `adoption_metrics{}`, `sla`, `rollback_plan`, `owner_id`, `operations_owner_id`, `status` (`build · pilot · live · deprecated · retired`).
`dpm_id`, `tcc_classification` (`unregistered · requested · classified · exempt · restricted`), `tcc_restrictions[]` (movement / use / support), `tcc_reviewed_at`, `tcc_next_review_due`, `tcc_ref`.

#### 5.2.8 `Deployment` / `Release`
`id`, `product_id`, `version`, `scope` (`global · region · asset · rig`), `rollout_plan`, `readiness_checklist_result`, `deployed_at`, `deployed_by`, `telemetry_connector`, `adoption_snapshot{}`, `incidents[]`, `rollback_ref`.

#### 5.2.9 `BenefitCase` / `MetricObservation`
`BenefitCase`: `id`, `record_id`/`product_id`, `baseline_value`, `baseline_source`, `target_value`, `actual_value`, `unit` (`USD · hours · % · count`), `value_type` (`cost_reduction · revenue_enablement · hours_saved · risk_avoided`), `measurement_method`, `period`, `validated_by` (Finance Partner), `validated_at`, `confidence`.
`MetricObservation`: time-series facts (`metric_key`, `period`, `value`, `source_system`, `ingested_at`) — the raw material that makes the homepage counters real.

#### 5.2.10 Supporting entities
`StageTransition` (from, to, gate, decided_by, reason, evidence_refs, at), `Comment`, `Attachment`, `Challenge`/`Campaign`, `Team`, `Domain`, `Tag`, `Notification`, `AuditEvent`, `IntegrationLink`.

### 5.3 Stage → required artefacts matrix

| Stage | Entry artefacts required | Exit gate | Approver |
|---|---|---|---|
| `idea` | problem statement, priority, domain | Gate 1 Prioritisation | Foundry Lead + panel |
| `prioritised` | scores ≥3, hypothesis, value thesis | Gate 2 Sandbox Admission | Domain Owner |
| `sandbox` | experiment plan, data access approval | Gate 3 Validation | Domain Owner + reviewer |
| `validated` | validation result, reproducibility artefact | Gate 4 Productisation | Product Owner + Council |
| `productising` | model card (if AI), architecture, interfaces, **DPM registration + TCC classification requested** | Gate 5 Deployment Readiness | Platform Ops + HSE if ops-facing |
| `deployed` | release, rollback plan, ops owner, telemetry, **TCC classification (I7)** | Gate 6 Benefit Realisation | Finance Partner |
| `realised` | validated benefit case + metric observations | — (continuous) | Portfolio Council |

### 5.4 Derived metrics (the homepage contract)

| Homepage tile | Formula | Source entities |
|---|---|---|
| **234 Ideas Submitted** | `count(InnovationRecord where stage >= idea, created within period)` | InnovationRecord |
| **56 Projects Validated** | `count(distinct record_id where ValidationResult.outcome = passed)` | ValidationResult |
| **32 Products Deployed** | `count(DigitalProduct where status in (live, pilot))` | DigitalProduct |
| **18K Hours Saved** | `sum(BenefitCase.actual_value where value_type = hours_saved and validated)` | BenefitCase |
| **$4.2M Cost Reduction** | `sum(BenefitCase.actual_value where value_type = cost_reduction and validated)` | BenefitCase |
| **$12.7M Revenue Enabled** | `sum(BenefitCase.actual_value where value_type = revenue_enablement and validated)` | BenefitCase |

> Architectural consequence: **the numbers on the glass are not content — they are a read model.** Phase 1 may seed them; Phase 2 replaces them with projections without changing the UI contract.

---

## 6. Marketplace Data Model

### 6.1 Purpose

The Marketplace is the **reuse plane**: it turns one team's validated solution into every team's starting point, and it is the primary mechanism for *Double The Value* (more production, better outcomes) and *Continuous Improvement* (incremental impact at scale).

### 6.2 Marketplace conceptual model

```
DigitalProduct / ModelCard / Automation / Pattern / Dataset(view)
        │  publish
        ▼
   Listing (versioned, curated, discoverable) ──1──* ListingVersion
        │                                          │
        │                                          ├── Entitlement (who may use it)
        │                                          └── Asset (package/connector/endpoint)
        ▼
   ReuseRequest ──▶ Approval ──▶ ConsumptionRecord ──▶ AdoptionMetric
        │
        └──▶ Feedback / Rating / Issue ──▶ Product backlog (closes the loop)
```

### 6.3 Entities

#### 6.3.1 `Listing`
| Field | Type | Notes |
|---|---|---|
| `id`, `slug` | uuid / string | Slug is public URL key |
| `title`, `tagline`, `description` | string/text | Copy contract for the card: title ≤48 chars, tagline = subtitle line, description ≤200 chars |
| `kind` | enum | `digital_product · ai_model · automation · analytics_app · reusable_pattern · connector · dataset` |
| `source_record_id` | fk InnovationRecord | Traceability back to the lifecycle |
| `thumbnail_asset_id` | fk | Drives the card image (glass-blue artwork) |
| `domain`, `tags[]`, `priority_ids[]` | | Facets |
| `maturity` | enum | `pilot · live · scaled · deprecated` |
| `rating`, `rating_count` | number | From feedback |
| `status` | enum | `draft · in_review · published · suspended · retired` |
| `visibility` | enum | `all_wc · domain · named_units · private` |
| `curator_id` | fk User | Marketplace Curator |
| `published_at`, `updated_at` | datetime | |
| `adoption_count`, `active_consumers` | number | Derived |

#### 6.3.2 `ListingCard` (the approved card contract — 4-up grid)

The design fixes the card anatomy; the data model must supply exactly these slots:

| Card slot (per approved design) | Data field |
|---|---|
| Title — `DPC` / `Drilling Engineering Plus` / `Surface Data Portal` / `Failure Report Generator` | `Listing.title` |
| Subtitle — `Digital Guided Experience` etc. | `Listing.tagline` |
| Owner with avatar — e.g. `John Doe` | `Listing.owner_id → User(display_name, avatar)` |
| Domain with icon — e.g. `Production`, `Engineering`, `Operations`, `Reliability` | `Listing.domain` |
| Criticality with bolt icon — `High` / `Critical` | `Listing.criticality` |
| Capability with chip icon — e.g. `Well Construction`, `Well Integrity`, `Surface Systems` | `Listing.capability` |
| State pill (blue) — `Active` | `Listing.maturity` (rendered as Active/Pilot/Scaled) |
| Hero artwork | `Listing.thumbnail_asset_id` |

Required fields for publish: title, tagline, kind, domain, capability, criticality, maturity, owner, thumbnail, version, support contact, data classification, entitlement policy.

#### 6.3.3 `ListingVersion`
`listing_id`, `version` (semver), `changelog`, `assets[]`, `compatibility[]`, `deprecation_notice`, `released_at`, `approved_by`.

#### 6.3.4 `Asset`
`id`, `listing_version_id`, `type` (`container · model_artifact · notebook · connector · api_endpoint · ui_bundle · pattern_doc`), `location_ref` (registry URL), `checksum`, `size`, `license`, `scan_result` (security/vuln), `sbom_ref`.

#### 6.3.5 `Entitlement`
`listing_id`, `principal` (`user · team · domain · business_unit`), `access_level` (`view · pilot · production · admin`), `granted_by`, `granted_at`, `expires_at`, `conditions` (e.g. "requires Data Steward approval").

#### 6.3.6 `ReuseRequest`
`id`, `listing_id`, `requested_by`, `team`, `asset_scope` (rig/well/region), `business_justification`, `requested_access_level`, `state` (`submitted · approved · rejected · provisioned`), `approver_id`, `decided_at`, `provisioning_ref`.

#### 6.3.7 `ConsumptionRecord` / `AdoptionMetric`
`ConsumptionRecord`: `id`, `entitlement_id`, `consumed_at`, `surface` (`ui · api · automation_run`), `volume`, `outcome_ref`.
`AdoptionMetric`: `listing_id`, `period`, `active_users`, `invocations`, `value_attributed`, `nps` — this is what converts marketplace reuse into *Double The Value* evidence.

#### 6.3.8 `Feedback`
`id`, `listing_id`, `type` (`rating · defect · enhancement · pattern_idea`), `by`, `body`, `severity`, `state`, `linked_issue_ref`. Enhancement and defect feedback must be able to create work on the source Innovation Record — reuse feeds the pipeline back into Foundry.

### 6.4 Marketplace rules

- **R-MKT-1** Nothing is listed without a source `InnovationRecord` in `deployed` or later (no shadow catalogue).
- **R-MKT-2** Every listing carries a named owner and a support route (no orphan products).
- **R-MKT-3** Model listings require a current `ModelCard`; listings with stale cards are auto-flagged in review.
- **R-MKT-4** Consumption is the metric that matters: listings show `adoption_count` and `active_consumers`, not just downloads.
- **R-MKT-5** Deprecation is a first-class state with migration guidance — retired listings remain visible (greyed) so historical benefit cases stay intact.
- **R-MKT-6** Entitlement follows least privilege; production access to an AI listing requires human-in-the-loop declaration from the model card.

---

## 7. Innovation Lifecycle Model

### 7.1 Canonical stages and gates

```
                    ┌──────────────────────────────────────────────────────────────┐
                    │                     IDEA (any employee)                      │
                    └───────────────────────────┬──────────────────────────────────┘
                                                │
   FOUNDRY        ┌─────────────────────────────▼─────────────────────────────┐
   Idea Factory   │  INTAKE → TRIAGE → CHALLENGE → PRIORITISE                 │
                  └─────────────────────────────┬─────────────────────────────┘
                                        GATE 1  │  Prioritisation decision
                  ┌─────────────────────────────▼─────────────────────────────┐
   SANDBOX        │  ADMITTED → EXPERIMENT → TEST RUN → VALIDATE              │
   Experiment Hub │  (hypothesis, dataset, environment, reproducibility)      │
                  └─────────────────────────────┬─────────────────────────────┘
                                        GATE 2  │  Admit to sandbox  / GATE 3 Validation
                  ┌─────────────────────────────▼─────────────────────────────┐
   COGNITIVE      │  PRODUCTISE → BUILD MODEL / AUTOMATION / DIGITAL PRODUCT  │
   STUDIO         │  (model card, interfaces, architecture, guardrails)       │
                  └─────────────────────────────┬─────────────────────────────┘
                                        GATE 4  │  Productisation approval
                  ┌─────────────────────────────▼─────────────────────────────┐
   DEPLOYMENT     │  READINESS → RELEASE → OPERATE → ADOPT                    │
                  └─────────────────────────────┬─────────────────────────────┘
                                        GATE 5  │  Deployment readiness
                  ┌─────────────────────────────▼─────────────────────────────┐
   IMPACT         │  BENEFIT CASE → FINANCE VALIDATION → REALISED             │
                  └─────────────────────────────┬─────────────────────────────┘
                                        GATE 6  │  Benefit realisation (continuous)
                                                ▼
                              ┌──────────────────────────────────┐
                              │  MARKETPLACE (reuse & scale)      │──▶ new ideas (loop)
                              └──────────────────────────────────┘
```

### 7.2 Stage definitions, entry/exit criteria, SLAs

| Stage | Enter when | Exit when | Target cycle time | Owner |
|---|---|---|---|---|
| `idea` | Submitted with problem + priority + domain | Triaged (≤5 working days) | 5 d | Foundry Lead |
| `prioritised` | Scored by ≥3 (incl. 1 SME), decision = advance | Admitted with owner + experiment plan, or parked with reason | 10 d | Foundry Lead / Domain Owner |
| `sandbox` | Owner + hypothesis + data access + environment | ValidationResult recorded or hypothesis falsified | 6 weeks | Sandbox Engineer |
| `validated` | ≥1 passed validation + reproducibility artefact | Productisation approved (business case + design) | 3 weeks | Product Owner |
| `productising` | Build plan + guardrails + model card (AI) + DPM registration | Readiness checklist passed, **TCC classification granted** | 8–12 weeks + TCC lead time | Studio teams |
| `deployed` | Release live with rollback + ops owner + telemetry + **TCC classification** | Benefit case validated by Finance | 1–2 quarters | Solution Owner |
| `realised` | Validated benefit + metric observations | Continuous; re-scored quarterly | ongoing | Finance Partner |
| `parked` / `rejected` | Decision recorded with reason and review date | Re-enter `prioritised` if conditions change | — | Council |

### 7.3 Gate definitions

| Gate | Question | Evidence required | Decision rights |
|---|---|---|---|
| **G1 Prioritise** | Is this worth scarce capacity? | Scores ≥3 (incl. 1 SME), value thesis, priority alignment, duplication check | Foundry Lead (= DGM) + scorer panel (TDM · BLM · HRM) |
| **G2 Admit to Sandbox** | Can we test this in 6 weeks? | Hypothesis, data access, environment, effort estimate | Domain Owner |
| **G3 Validate** | Did it actually work, reproducibly? | Test runs, metrics before/after, reproducibility artefact, peer review | Domain Owner + reviewer |
| **G4 Productise** | Should we build it for real? | Business case, architecture, interfaces, model card (AI), guardrails | Product Owner + Council |
| **G5 Deploy** | Can operations safely carry it? | Readiness checklist, rollback, ops owner, telemetry, HSE/risk sign-off, **TCC classification (I7)** | Platform Ops (+HSE, +TCC) |
| **G6 Realise** | Did we get the value? | Benefit case with baseline/actual, finance validation, adoption data | Finance Partner |

### 7.4 Lifecycle state machine (binding transitions)

```
idea ──▶ prioritised ──▶ sandbox ──▶ validated ──▶ productising ──▶ deployed ──▶ realised
  │           │             │            │               │             │
  └───────────┴─────────────┴────────────┴───────────────┴─────────────┴──▶ parked
                                                                        └──▶ rejected
parked ──▶ prioritised   (re-entry with new evidence)
realised ──▶ productising (next version / continuous improvement loop)
```

Every transition writes a `StageTransition` row: `from, to, gate, decided_by, reason, evidence_refs, at`. **The lifecycle is the audit trail.**

### 7.5 Lifecycle metrics (what the OS must always be able to answer)

- Funnel conversion: ideas → prioritised → sandbox → validated → deployed → realised.
- Cycle time: median/p90 per stage and end-to-end (ideation → first value).
- Kill discipline: % parked/rejected and the reasons (a healthy signal, not a failure).
- Reuse multiplier: % of deployments that consume a marketplace listing (the "Double The Value" engine).
- Value per priority: allocation vs realised benefit for Half The Cost / Double The Value / Continuous Improvement.

---

### 7.6 Trade compliance (TCC)

**TCC** (Trade & Compliance) operates the *Software Classification Request Portal*. Its rule is
unconditional:

> "All software, products, and technologies developed by Schlumberger companies must be
> classified for Trade Compliance purposes **before any export activity — including Beta
> Testing**."

Spark Lab is SLB-developed software, so this applies to the portal itself and to anything it
produces. Three consequences shape the design:

**1. Registration precedes classification.** Software must be registered in **DPM** (Digital
Portfolio Management); since April 2024 a classification request is initiated in DPM
automatically when the application is registered. Only **major versions** require
classification.

**2. Classification has a lead time.** TCC review is quoted at **3–4 weeks**, or **4–6 weeks**
in busy periods. This is a delivery constraint, not a formality: a release date planned without
it will slip. The lifecycle therefore records classification state from `productising`, so a
missing classification is visible while there is still time to act.

**3. "Including Beta Testing" extends the gate upstream.** If a pilot or beta spans borders or
entities, classification is required **before the pilot**, not before general availability. On
that reading Gate 2 can be blocked by an outstanding classification even though §7.3 lists TCC
at Gate 5. The rule is stated at G5; the pilot-level case is confirmed per experiment with TCC.

| `tcc_classification` | Meaning |
|---|---|
| `unregistered` | Not in DPM. No export activity, including beta testing. |
| `requested` | In review. Lead time applies. |
| `classified` | Satisfies I7. `tcc_restrictions[]` must be read and respected. |
| `exempt` | A recorded exemption, with the reason and the authority who gave it. |
| `restricted` | Classified **with restrictions** — movement, use or support limits apply. |

`tcc_restrictions[]` records **movement / use / support** constraints, which are country- and
sanctions-driven and change without notice. They are export-control restrictions only: BIS/OFAC
lists (denied party, MEU, entity lists) are **not** reflected in a TCC classification and must be
checked separately. Related questionnaires — **DPQP, SAQP, LegalQP and Cyber Hygiene QP** —
are separate reviews reached through DPM, not substitutes.

#### Data egress to an AI service

Invariant **I8** requires a recorded `egress_assessment` whenever record content reaches a
service outside the SLB estate. This is the point where the trade-compliance question and the
AI-integration question are the same question.

> **Recorded assumption (2026-10-14, business owner).** Sending an employee's idea description
> to an external AI service is accepted, on the basis that submissions are ideas about SLB's own
> business and **contain no customer data**. Recorded here rather than left implicit, because it
> is a judgement a reviewer will ask about and it is the precondition for the provider seam.
>
> **Revisit if:** a submission begins to carry customer-identifying data, well or field data,
> third-party confidential material, or controlled technical detail. At that point the assumption
> fails and the flow must be re-assessed before further use — the provider seam already returns
> `unconfirmed` for cloud paths rather than asserting they are safe.

#### Current status

| Item | State |
|---|---|
| Spark Lab DPM registration | **not yet requested** — awaiting the new portal |
| Spark Lab TCC classification | **not classified** — so no export activity, including beta testing |
| Target hosting | an **SLB-managed server (Beijing)**. The current public address is a **test deployment only** and is not the production target. Reachability from a given network is a network fact, not a compliance clearance. |
| AI provider (ACE) | endpoint request outstanding with IT; classification path depends on the answer |

**Open actions:** register in DPM and request classification once the replacement portal is live;
confirm with the TCC representative whether a cross-border pilot needs classification at Gate 2;
and settle the provider question with IT so that I8 can be satisfied with a named, classified
endpoint rather than an assumption.

---

## 8. Recommended Technical Architecture

### 8.1 Architectural style

**Modular monolith first, service extraction by evidence.**
A lifecycle product has one strongly-consistent invariant: *the Innovation Record and its stage transitions*. Microservices at v1 would fragment the very thing that makes the product work. Therefore:

- **Phase 1 (0–6 months):** modular monolith (clear bounded modules: Foundry, Sandbox, Studio, Deploy, Marketplace, Impact) + a separate projection/read model for the homepage.
- **Phase 2 (6–18 months):** extract the two genuinely independent workloads — **Sandbox/experiment compute** (bursty, GPU/notebook, different scaling profile) and **Cognitive Studio model serving** (latency- and GPU-bound) — behind the same API facade.
- **Phase 3 (18 months+):** event-driven integrations with SLB platform data (historian, WITSML, rig telemetry) and a GraphQL/OLAP aggregate read path for the executive cockpit.

### 8.2 Logical architecture (layers)

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ EXPERIENCE LAYER                                                             │
│  Public site (approved glass design) · Practitioner workspace · Impact cockpit│
│  Design system: SLB brand tokens, glass-layer components, charts             │
├──────────────────────────────────────────────────────────────────────────────┤
│ EDGE / BFF LAYER                                                             │
│  BFF (public projections · role-scoped aggregation) · CDN · WAF · SSO gateway │
├──────────────────────────────────────────────────────────────────────────────┤
│ APPLICATION LAYER (bounded modules, one deployable at v1)                    │
│  Foundry · Sandbox · Studio · Deploy · Marketplace · Impact · Identity · Admin│
│  Domain services own their data; cross-module calls go through contracts      │
├──────────────────────────────────────────────────────────────────────────────┤
│ DOMAIN / EVENT LAYER                                                         │
│  InnovationRecord aggregate · StageTransition ledger · Gate engine · Scoring  │
│  Domain events: IdeaSubmitted, IdeaPrioritised, ExperimentValidated,          │
│  ProductDeployed, ListingPublished, BenefitValidated ...                      │
├──────────────────────────────────────────────────────────────────────────────┤
│ DATA LAYER                                                                   │
│  OLTP: PostgreSQL (records, lifecycle, marketplace)                          │
│  Object store: artefacts, notebooks, model binaries, thumbnails              │
│  Vector store: pattern/document retrieval for AI assist                      │
│  OLAP/materialised projections: impact metrics, adoption, funnel             │
│  Search index: hybrid keyword+vector across all planes                       │
│  Cache/queue: Redis + durable event bus                                      │
├──────────────────────────────────────────────────────────────────────────────┤
│ INTEGRATION LAYER                                                            │
│  Entra ID (SSO/SCIM) · SharePoint/M365 (docs) · Azure ML / Databricks (MLOps)│
│  Power Platform / RPA (automation) · Historian/WITSML (well data) ·           │
│  ServiceNow/Jira (optional ITSM handoff) · Finance GL (benefit validation)    │
├──────────────────────────────────────────────────────────────────────────────┤
│ PLATFORM LAYER                                                               │
│  Containers + IaC · CI/CD with gates-as-code · Observability · Secrets ·      │
│  Policy-as-code · Immutable audit log · Backup/DR                            │
└──────────────────────────────────────────────────────────────────────────────┘
```

### 8.3 Recommended stack (pragmatic, enterprise-friendly)

| Concern | Recommendation | Rationale |
|---|---|---|
| Web experience | **Next.js (App Router) + TypeScript + Tailwind + design tokens** | Server-rendered public pages (SEO/speed), interactive workspace, component reuse from the approved design |
| Server-side design system | Shared token package + `glass` primitives (panel, card, pill, layer-stack) | The glass-layered look must be *componentised*, not copy-pasted per page |
| API | **REST/JSON first** (`/api/v1`), OpenAPI-generated client types | Simple contract, easy partner integration, easy testability |
| Domain logic | Modular monolith, **domain-driven bounded modules**, hexagonal ports | Lifecycle invariants stay transactional and testable |
| Data | **PostgreSQL** (primary), `jsonb` for flexible score/embedded structures, temporal tables for stage history | One transactional truth; strong relational integrity for the lifecycle spine |
| Read models | Materialised views / incremental projections (`impact_*`, `adoption_*`) exposed to the homepage | Homepage never queries OLTP aggregates at request time |
| Async | Domain event outbox → queue (Service Bus / RabbitMQ) → workers (scoring, notifications, metric ingestion, model drift monitors) | Reliable side effects without distributed transactions |
| Search | Hybrid search index (keyword + vector) over all planes | "Have we already built something like this?" is a core product behaviour |
| AI/ML | Model registry (MLflow-compatible) + feature store + drift monitoring; model cards as governed metadata | Governance is a product requirement, not an afterthought |
| Automation | Workflow engine (Durable Functions / Temporal-style) + RPA connectors | Long-running gates, approvals, provisioning |
| Identity | Entra ID + SCIM, OIDC, MFA; policy engine for role×scope | Enterprise requirement |
| Hosting | Cloud container platform (AKS/App Service) with per-environment IaC; regional data residency | SLB standard patterns, DR-ready |
| Observability | OpenTelemetry traces + structured logs + product analytics (funnel events) | Cycle-time and adoption metrics need instrumentation, not guesswork |
| CI/CD | Pipeline with automated tests, IaC plan/apply, **gate checks as code**, SBOM + vuln scan | A lifecycle product should enforce its own gates |

### 8.4 Frontend architecture for the approved design (homepage)

Because the visual is approved, the homepage is implemented as a **projection surface**, not a static page:

```
apps/web
├── app/(public)/page.tsx                 Home — composites the 8 sections
├── components/glass/
│   ├── GlassPanel.tsx                    Base glass surface (blur, border, sheen)
│   ├── GlassLayerStack.tsx               Foundry → Sandbox → Studio → Products
│   ├── LayerPanel.tsx                    Title + mini-modules (IDEAS/STATUS/TIMELINE…)
│   └── MiniModule.tsx                    Dense micro-visual (chips, avatars, bars, nodes)
├── components/marketplace/SolutionCard.tsx   Fixed 8-slot card contract (§6.3.2)
├── components/pipeline/StageFlow.tsx     Idea → Deployment with floating project chips
├── components/impact/MetricTile.tsx      Value + label tiles
└── lib/projections/                      Typed adapters: read model → view props
```

Rendering strategy: **ISR / server components for public projections** (fast, cacheable, no data leakage), **client components for workspace interactions**. Metrics endpoints are cache-friendly with `revalidate` windows; the design never blocks on data — tiles show skeleton then hydrate.

### 8.5 Non-functional requirements

| NFR | Target |
|---|---|
| Public page load | LCP < 2.0 s on 4G; fully server-rendered and CDN-cached |
| Workspace interaction | p95 API < 400 ms; optimistic UI on stage transitions |
| Availability | 99.5% (public), 99.9% (workspace) — public projections degrade gracefully to last-known-good |
| Scale | 5,000 users, 20,000 innovation records, 500k metric observations/year, 200 listings |
| Security | OWASP ASVS L2, secrets in vault, encryption in transit + at rest, quarterly pen test |
| Auditability | Every stage transition and entitlement change is immutable and exportable |
| Data governance | Domain scoping, classification, lineage for AI, retention policy per class |
| Accessibility | WCAG 2.2 AA (contrast on glass surfaces explicitly tested; motion-reduce respected) |

### 8.6 Delivery phases

| Phase | Scope | Exit criteria |
|---|---|---|
| **P0 — Foundation (weeks 1–4)** | Design tokens + glass component library; Homepage projection (design-locked); data model migration v1; SSO | Approved homepage live on localhost:3002 → staging; model reviewed |
| **P1 — Foundry (weeks 5–10)** | Idea capture, triage, scoring, Gate 1, Foundry record tab, notifications | Real ideas flowing; funnel dashboard live |
| **P2 — Sandbox (weeks 11–18)** | Experiments, environments, datasets, validation, Gate 2/3 | 6-week experiment SLA measurable |
| **P3 — Cognitive Studio (weeks 19–28)** | Model registry + cards, automation catalogue, product workspaces, Gate 4 | First AI product with governed model card |
| **P4 — Marketplace + Deploy (weeks 25–34)** | Listings, entitlements, reuse requests, releases, readiness, Gate 5 | First cross-domain reuse with adoption metrics |
| **P5 — Impact (weeks 33–40)** | Benefit cases, finance validation, impact cockpit, board exports, Gate 6 | $ figures traceable to finance-validated cases |
| **P6 — Intelligence (ongoing)** | Duplication detection, idea assist, drift monitors, portfolio optimiser | Reuse multiplier + cycle-time improvements |

### 8.7 Risks and mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Drift back into "PMO portal" behaviour | Product loses its differentiator | Scope guardrails §0.1 enforced at every gate; no Gantt/timesheet features |
| Metrics become decorative (hand-typed) | Executive trust collapses | Metrics are read models; benefit cases require finance validation (§5.4, R-MKT-4) |
| Stage gates feel bureaucratic → teams bypass | Lifecycle data rots | Evidence gates are *lightweight artefacts already produced anyway* (notebook, model card, rollback plan); automate collection |
| Sandbox loads destabilise the core | Outages on the spine | Extract experiment compute early (Phase 2) |
| Glass design harms accessibility/perf | Adoption + compliance risk | Contrast-tested tokens, blur budget, server-rendered static sections, `prefers-reduced-motion` |
| Data access blocks experimentation | 6-week SLA missed | Pre-approved data products in Sandbox with standing entitlements |

### 8.8 Decisions requested from the DGM (approval checklist)

1. **Approve the operating model as the system spine** — Foundry → Sandbox → Cognitive Studio → Deployment, with Impact as the value plane. *(§0, §7)*
2. **Approve scope guardrails** — not a PMO portal, not a SharePoint site. *(§0.1)*
3. **Approve the six gates and their evidence requirements.** *(§7.3)*
4. **Approve the role model** and confirm the named Domain Owners per Well Construction domain. *(§3)*
5. **Approve Marketplace as the reuse engine** with adoption (not download) as the success metric. *(§6.4)*
6. **Approve the technical direction** — modular monolith first, Next.js + PostgreSQL + event-driven projections, Entra ID. *(§8.1, §8.3)*
7. **Confirm metric definitions** with Finance so the homepage numbers are contractually sound. *(§5.4)*
8. **Approve the trade-compliance gate (TCC)** — that no export activity, including beta testing, precedes classification; and confirm the recorded assumption that idea text may reach an external AI service because submissions carry no customer data. *(§7.6, I7, I8)*

---

## Appendix A — Homepage content contract (as approved in the reference design)

| Section | Approved content |
|---|---|
| Nav | Overview · Engines · Marketplace · Priorities · Pipeline · Impact · About · help · avatar |
| Hero eyebrow | `SPARK LAB` |
| Hero heading | Accelerating Innovation Through Ideas, **Experimentation** and AI |
| Hero body | "Transforming ideas into deployable products, automation and measurable value." |
| Hero CTAs | `Explore Innovation` (primary), `Submit Idea` (secondary) |
| Glass stack | Foundry (IDEAS/STATUS/TIMELINE) → Sandbox (TEST RUN/VALIDATION/DATA FLOW) → Cognitive Studio (MODELS/INSIGHTS/AUTOMATION) → Products |
| Engines | FOUNDRY → *Idea Factory* (Capture, Prioritize, Challenge) · SANDBOX → *Experimentation Hub* (Prototype, Pilot, Validation) · COGNITIVE STUDIO → *AI & Digital Intelligence* (Automation, Digital Products, Decision Support) |
| Marketplace | DPC · Drilling Engineering Plus · Surface Data Portal · Failure Report Generator (each: owner, domain, criticality, capability, state) |
| Priorities | **Half The Cost** "Step-change efficiency" · **Double The Value** "More production. Better outcomes." · **Continuous Improvement** "Incremental impact at scale" |
| Pipeline | Idea → Foundry → Sandbox → Cognitive Studio → Deployment, with in-flight project chips (Project 15, 13, 07, 12, 09, 09, 05) |
| Impact | 234 Ideas Submitted · 56 Projects Validated · 32 Products Deployed · 18K Hours Saved · $4.2M Cost Reduction · $12.7M Revenue Enabled |
| Footer | ONE PLATFORM · One Platform ǀ ONE PIPELINE · One Pipeline ǀ INFINITE INNOVATION · Infinite Innovation |

## Appendix B — Glossary

**Innovation Record** — the canonical, single record for one idea travelling the lifecycle. **Gate** — a decision point with mandatory evidence. **Engine** — one of the three operating layers (Foundry, Sandbox, Cognitive Studio). **Layer (glass)** — the UI metaphor for an engine, rendered as a translucent panel in the hero stack. **Listing** — a curated, versioned, entitlement-bearing marketplace entry. **Benefit Case** — a finance-validated claim of cost, revenue or hours impact. **Reuse multiplier** — deployments that consume an existing listing rather than rebuilding.
