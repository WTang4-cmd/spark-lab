# Spark Lab — Innovation Operating System
### CHG Well Construction · Phase 0 build (design-locked homepage + architecture proposal)

> **Spark Lab is the Innovation Operating System for CHG Well Construction.**
> Mission: accelerate the transformation of ideas into deployed solutions that generate revenue, reduce cost and enable digital leadership.

---

## 1. Read this first — the architecture proposal

**➡️ [`SPARK-LAB-ARCHITECTURE.md`](./SPARK-LAB-ARCHITECTURE.md)**

It contains the eight deliverables requested before any code:

| # | Deliverable | Section |
|---|---|---|
| 0 | Product vision, scope guardrails ("not a PMO portal, not a SharePoint site") | §0 |
| 1 | Information Architecture (5 planes, content inventory, binding rules) | §1 |
| 2 | Site Map (public, workspace, ecosystem, lifecycle flow) | §2 |
| 3 | User Roles (17 capability roles, RACI, access-control requirements) | §3 |
| 4 | Navigation Structure (approved global nav, hierarchy rules, homepage contract) | §4 |
| 5 | Product Data Model (InnovationRecord spine, stage→artefact matrix, derived metrics) | §5 |
| 6 | Marketplace Data Model (Listing contract, entitlements, adoption, reuse loop) | §6 — still the architecture term; the UI calls it the Solution Catalog |
| 7 | Innovation Lifecycle Model (6 gates, state machine, cycle-time SLAs, metrics) | §7 |
| 8 | Recommended Technical Architecture (stack, NFRs, phases, risks, approvals) | §8 |

**No production code should be written against this until §8.8 is approved.**

---

## 2. What is already built

### 2.1 The approved homepage (design-locked — do not redesign)

The homepage is implemented exactly against the DGM-approved visual direction
(`design/reference-homepage.jpg`, the seedance render), with the **glass-layered
architecture preserved** as a structural element, not a decoration:

| Approved element | Implementation |
|---|---|
| Header: SLB mark · Spark Lab · Overview/Engines/Catalog/Priorities/Pipeline/Impact · About, help, avatar | `site/index.html` header block, scroll-spy nav |
| Hero copy + `Explore Innovation` / `Submit Idea` | hero section, `Submit Idea` opens the Foundry intake form |
| **Glass layer stack** — Foundry (IDEAS/STATUS/TIMELINE) → Sandbox (TEST RUN/VALIDATION/DATA FLOW) → Cognitive Studio (MODELS/INSIGHTS/AUTOMATION) → Products | `.layer-stack` + `.layer` components, connectors, live-projected numbers |
| Three engines (Idea Factory / Experimentation Hub / AI & Digital Intelligence with capture·prioritize·challenge, prototype·pilot·validation, automation·digital products·decision support) | `#engines` |
| Solution Catalog preview: DPC, Drilling Engineering Plus, Surface Data Portal, Failure Report Generator | `#marketplace` section id (unchanged, approved layout), now the minimal card contract |
| Strategic priorities: Half The Cost · Double The Value · Continuous Improvement | `#priorities` |
| Pipeline: Idea → Foundry → Sandbox → Cognitive Studio → Deployment with live project chips | `#pipeline`, interactive stage tabs + gate detail |
| Impact: 234 Ideas · 56 Validated · 32 Deployed · 18K Hours · $4.2M Cost · $12.7M Revenue | `#impact`, animated count-up from a projection |
| Footer: One Platform · One Pipeline · Infinite Innovation | `#about` |

### 2.2 The Solution Catalog — the deployment layer

> **These are not projects. These are solutions available for adoption and reuse.**

`site/catalog.html` — an internal App Store for innovation products, in the same
blue/white glass language, with the same spacing, shadows and whitespace as the homepage.

| Requested capability | Implementation |
|---|---|
| **KPI header** — Products Deployed · Products in Pilot · Hours Saved · Cost Reduction · Revenue Enabled | `.kpi-strip`, projected from `MP.kpis()` with animated count-up |
| **Featured Products** — large hero cards (DGE, Failure Report Generator, Morning Meeting AI, Surface Data Portal, Drilling Engineering Plus) | `.featured-scroller`; the first card spans two columns |
"| **Product Types** — AI Solutions · Automation · Digital Operations · Customer Facing Solutions · Internal Productivity | `.cat-grid`; each tile shows its live count and acts as a one-click filter |
| **Search and Filters** — Business Line · Development Stage · Strategic Alignment · Category | `.filter-panel` with live per-facet counts, `/` to focus search, removable filter chips, empty state |
| **Product Cards** — Title · Short Description · Business Line · Stage · Strategic Alignment · Users · Locations · **Open Product** | `.product-card`, deliberately minimal so the catalogue stays scannable |
| **Reuse and Adoption** — users, locations, business value, time saved | `.adoption-strip` on every card + `.adoption-band` on the detail page |
| **Product Details Experience** — Overview, Problem Statement, Business Value, Screenshots, Product Sponsor, Deployment Status, Related Products | `site/product.html?p=<slug>` (and the clean route `/catalog/<slug>`) |

#### The three axes, kept strictly separate

This is the correction that matters most, because getting it wrong makes the catalogue
unreadable:

| Axis | Values | What it answers |
|---|---|---|
| **Business Line** | WCD · WCF · WCM · WCE | Which part of CHG Well Construction owns the outcome |
| **Development Stage** | Foundry · Sandbox · Cognitive Studio | **Which operating engine owns the solution — i.e. can I use it today?** |
| **Strategic Alignment** | Half The Cost · Double The Value · Continuous Improvement | Which homepage priority it serves |
| **Status** | Pilot · Active · Scaled | Commercial maturity (shown on the card, not a filter) |
| **Product Type** | AI Solutions · Automation · Digital Operations · Customer Facing · Productivity | What kind of product it is |

Foundry, Sandbox and Cognitive Studio are **the three operating engines** (architecture §0),
not categories and not business lines. They are the primary readiness signal, so they
appear on every card and drive the "which engine owns it" filter.

Every card therefore states, in full:

```
Failure Report Generator
Business Line: WCF          Stage: Sandbox
Status: Pilot               Strategic Alignment: Half The Cost
Product Sponsor: Sarah Chen (Business Owner) · Omar Haddad (Technical Owner)
```

#### Product Sponsor

Each product carries the enterprise accountability pair — a **Business Owner** (adoption,
benefit case) and a **Technical Owner** (releases, model governance, support) — replacing
the single "owner" field. Both are shown on the card, in a dedicated panel on the detail
page, and in the hero.

#### The Pipeline — where the rest of the work lives

`site/pipeline.html` shows all four operating layers as a journey, so the solutions
deliberately kept out of the catalog are still visible and accounted for:

| Layer | Count | Note shown |
|---|---|---|
| Foundry | 0 | "no ideas in validation right now" |
| Sandbox | 3 | the pilots — marked **Not in the catalog yet**, each offering *Join the pilot* |
| Cognitive Studio | 0 | "nothing waiting — all 9 graduated to Deployment" |
| Deployment | 9 | all catalog-listed, each offering *Request access* |

`LAYERS`/`LAYER_META` drive the journey; `STAGES` is the catalog **filter axis** and
stays the three engines. Layer notes explain an empty layer instead of leaving a bare
zero, and each project carries its sponsor pair and pilot figures.

#### The catalog gate — only built products are listed

`showInMarketplace` is an explicit per-listing governance flag, not a stage check.
A solution is listed only once it has graduated to **Cognitive Studio** (or beyond);
Foundry and Sandbox work belongs to the **Pipeline**, not the shop window. Both
surfaces agree because both read the same flag.

| Set | Count | Members |
|---|---|---|
| Pipeline (not listed) | 3 | Failure Report Generator, Well Integrity Sentinel, Rig Move Optimizer |
| **Listed in the catalogue** | **9** | the Cognitive Studio products |

Consequences, all deliberate: the catalogue filter shows `Foundry 0 / Sandbox 0 /
Cognitive Studio 9` (the empty options stay visible and disabled, so the axis still
reads truthfully); rankings, filters, category counts and the homepage preview all
operate on `listed()`; and the featured set contains no Sandbox product.
`pipelineItems()` already feeds those three to the Pipeline view when it is built.

#### Catalogue card = eight fields

Exactly what the card shows: **Title · Short Description · Business Line · Stage ·
Strategic Alignment · Users · Locations · Open Product**. The Product Sponsor pair,
business impact, adoption value and time saved were removed from these cards and live
on the product page and the featured cards instead — the catalogue stays scannable.

#### Why Featured

Every featured product states its reason, derived from its own ranking so a slot can
never be decorative: **Most Adopted · Highest Impact · Most Time Saved · Newest Launch ·
Widest Reach**, with the underlying figure as the detail. If none applies, it falls back
to the product's single strongest ranking rather than a generic label.

#### Adoption ranking (derived, not authored)

`SPARKLAB_MARKETPLACE.rankings()` computes three lists from measured usage —
**Most Used** (users), **Most Valuable** (attributed value), **Recently Launched**
(go-live date) — plus each listing's position on them. Nothing is hard-coded, so a
product cannot claim a rank it has not earned (architecture §6.4 R-MKT-4).

Featured cards therefore state their standing: a `#N deployed` badge (with the rank as
a tooltip), a **value-generated hero figure**, and a stat line carrying the adoption
rank. A featured slot is evidence, not decoration.

#### One source of truth

The homepage preview grid is a **reference into the catalogue**
(`catalogPreview` in `data.js` holds only slugs and the approved card labels).
Stage, status, strategic alignment, sponsors and artwork are resolved from
`SPARKLAB_CATALOG`, so the homepage and the catalog can never disagree again —
which was the root cause of the missing Stage information.

**12 published solutions** across the five categories, each carrying real provenance:
named owner and role, business lines, maturity, version, deployment environment, scope,
operations owner, support route, telemetry, data classification and rollback plan.

Product artwork is **procedurally generated SVG** (`catalog-art.js`) — type-specific
imagery with no bitmap assets, no network cost and no broken images. The three detail
screenshots (Operations view / Insights & trends / Evidence & audit) come from the
same generator, so every product has an evidence pack even before real captures exist.

### Why the numbers are not hard-coded
Every metric is a **projection** (`site/assets/data.js`, `site/assets/catalog-data.js`).
At runtime the homepage asks `GET /api/v1/projections/homepage`; if that endpoint is not
available it falls back to the embedded contract values, so the approved design always
renders. This is the architectural commitment in §5.4: *the UI renders a read model,
never OLTP.*

### Shared shell, one icon set
`site/assets/base.css` holds the tokens and glass primitives; `style.css` is homepage-only
so the approved design stays frozen; `catalog.css` and `pipeline.css` are the deployment layer.
`site/assets/icons.svg` is the single icon definition file, fetched by `app.js` for every
page (verified: 50 icons, no unresolved `<use>`). `app.js` also exposes
`window.SPARKLAB.ui` (toast, icon, money/hours/number formatters, reveal, count-up) that
page modules build on — `catalog.js`, `pipeline.js` and `product.js`.

---

## 3. Run it locally

```bash
cd spark-lab
node server.js              # → http://localhost:3002
PORT=3010 node server.js    # any other port
```

Port **3002** is used because 3000 is often occupied by another local app.

| Endpoint | Purpose |
|---|---|
| `http://localhost:3002/` | Homepage (public plane) |
| `/health` | Liveness probe |
| `/api/v1/projections/homepage` | Read-model contract; returns `204` unless started with `LIVE_PROJECTION=1` |

```bash
LIVE_PROJECTION=1 node server.js   # serve live projection values from the stub
```

No build step and no npm dependencies — the page is plain HTML/CSS/JS so the visual
direction can be reviewed immediately. The Phase 1 stack (Next.js + TypeScript +
the token/glass component library, per architecture §8.3–8.4) consumes the same
design tokens and the same projection contract.

---

## 4. Routes and repository layout

### 4.1 Routes

| Route | Surface |
|---|---|
| `/` | Homepage (approved, design-locked) |
| `/catalog` | **Solution Catalog** — KPIs, adoption ranking, featured, product types, search + filters |
| `/catalog/<solution-slug>` | Solution detail (clean route) |
| `/pipeline` | **Innovation Pipeline** — all four operating layers, including work not yet in the catalog |
| `/product.html?p=<slug>` | Solution detail (same page, flat route) |
| `/marketplace[...]` | Permanent 308 redirect to `/catalog[...]` (old links and bookmarks keep working) |
| `/health` | Liveness probe |
| `/api/v1/projections/homepage` | Read-model contract (`204` unless `LIVE_PROJECTION=1`) |

### 4.2 Layout

```
spark-lab/
├── SPARK-LAB-ARCHITECTURE.md       The architecture proposal (8 deliverables)
├── README.md
├── server.js                       Zero-dependency preview server (:3002), routes + projection stub
├── verify.js                       Homepage verification suite (15 checks)
├── catalog-verify.js               Catalog + solution detail + pipeline verification suite
├── site/
│   ├── index.html                  Homepage (approved, design-locked)
│   ├── catalog.html                Solution Catalog — the deployment layer
│   ├── pipeline.html               Innovation Pipeline — all four operating layers
│   ├── product.html                Solution detail experience
│   └── assets/
│       ├── base.css                Tokens + reset + glass primitives + header/footer/toast (shared)
│       ├── product-components.css  Identity grid, sponsor block, stage chips (shared by home + catalog)
│       ├── style.css               Homepage sections only (frozen with the approved design)
│       ├── catalog.css             Catalog + solution detail sections
│       ├── pipeline.css            Pipeline layer strip + project blocks
│       ├── icons.svg               Single icon definition file (50 icons), fetched by every page
│       ├── data.js                 Homepage projection contract (impact, preview, stages, lanes)
│       ├── catalog-data.js         Catalog: 12 solutions, facets, KPIs, reuse/adoption, pipeline
│       ├── catalog-art.js          Procedural artwork + detail screenshots (SVG)
│       ├── app.js                  Shell: shared ui API, sprite, toasts, modal, homepage rendering
│       ├── gate5.js                Gate 5 deployment readiness (I4, I7)
│       ├── gate6.js                Gate 6 benefit realisation (I5) + the §5.4 projection
│       ├── delivery-ui.js          Delivery queue + workbenches rendering
│       ├── gate1-review.js         Gate 1 scoring, I2 quorum and the I9 override
│       ├── inbox-ui.js             Foundry inbox list + triage workbench
│       ├── gate4.js                Gate 4 productisation (I6 model card, I7 DPM/TCC)
│       ├── gate4-ui.js             Cognitive Studio queue + workbench rendering
│       ├── gate3.js                Gate 3 validation engine (I3 gate, HSE, peer review)
│       ├── gate3-ui.js             Gate 3 queue + validation workbench rendering
│       ├── admin.js                Governance config (weights, thresholds, taxonomy) + audit
│       ├── admin-ui.js             Administration rendering
│       ├── impact.js               Impact read model (value bases, funnel, discipline)
│       ├── impact-ui.js            Impact Cockpit rendering
│       ├── impact-export.js        Impact export: workbook sheets + print view
│       ├── xlsx.js                 Minimal XLSX writer (no dependency, browser + Node)
│       ├── gate2.js                Gate 2 evidence grading + decision recording
│       ├── gate2-ui.js             Gate 2 queue + review workbench rendering
│       ├── sandbox-pilot.js        Experiment validation engine (outcomes + dimensions)
│       ├── sandbox.js              Experiment list + workbench rendering
│       ├── sandbox-admission.js    Sandbox Admission record, readiness + recommendation
│       ├── sandbox-admission-ui.js The eight-section workflow and the admission pack
│       ├── foundry-intake.js       Foundry generation (mock + llm seam, keyword routing)
│       ├── foundry-intake-ui.js    Intake → structuring → Foundry Review Pack → six-pager
│       ├── foundry-intake.css      Foundry modal screens (homepage tokens reused)
│       ├── catalog.js              Browsing: KPIs, ranking, featured, product types, filters
│       ├── pipeline.js             Layer strip, per-layer projects, pilot actions
│       ├── product.js              Detail: overview, value, screenshots, deployment, related
│       └── img/                    Homepage listing artwork: dpc · drill · surface · failure (SVG)
├── tools/
│   ├── browser.js                  Hermetic headless Chrome + bounded CDP client (used by the suites)
│   ├── dom-check.js                Live DOM evidence for all surfaces (one session, JSON report)
│   ├── foundry-verify.js           Foundry Intake + Gate 1 suite
│   ├── sandbox-verify.js           Sandbox Admission suite (32 checks)
│   ├── workbench-verify.js         Sandbox Experiment Workbench suite (39 checks)
│   ├── gate2-verify.js             Gate 2 suite (39 checks)
│   ├── impact-verify.js            Impact Cockpit suite (26 checks)
│   ├── impact-export-verify.js     Impact export suite (26 checks: writer + download + print)
│   ├── roles-admin-verify.js       Roster administration suite (27 checks)
│   ├── settings-verify.js          Gate configuration suite (20 checks: does it reach the gates)
│   ├── tray-verify.js              Waiting-on-you tray suite (15 checks)
│   ├── models-verify.js            Model registry suite (17 checks: I6 states)
│   └── (deploy/)                   systemd unit, env template, nginx server, runbook
│   ├── admin-verify.js             Administration suite (23 checks)
│   ├── gate3-verify.js             Gate 3 suite (38 checks)
│   ├── store-verify.js             Record store / write path suite (45 checks)
│   ├── gate4-verify.js             Gate 4 suite (47 checks)
│   ├── intake-verify.js            Intake corrections suite (9 checks)
│   ├── inbox-verify.js             Foundry inbox suite (47 checks)
│   ├── delivery-verify.js          Gate 5 + 6 + projection suite (50 checks)
│   ├── capture-all.js              Full-page screenshots of every surface (one Chrome session)
│   └── art-probe.js                Loads every generated artwork in-browser and reports failures
└── design/
    ├── reference-homepage.jpg      Approved DGM / seedance reference (source of truth)
    └── shots/                      Verification screenshots (desktop 1440, mobile 430)
```

### 4.3 Verifying

```bash
node tools/dom-check.js                        # live DOM evidence for all three surfaces
node tools/capture-all.js                      # refresh design/shots
node verify.js        http://127.0.0.1:3002    # homepage suite
node catalog-verify.js http://127.0.0.1:3002   # catalog + solution detail + pipeline suite
node tools/foundry-verify.js                  # Foundry Intake + Gate 1 suite (51 checks)
node tools/sandbox-verify.js                  # Sandbox Admission suite (32 checks)
node tools/workbench-verify.js                # Experiment Workbench suite (39 checks)
node tools/gate2-verify.js                    # Gate 2 suite (39 checks)
node tools/impact-verify.js                   # Impact Cockpit suite (26 checks)
node tools/impact-export-verify.js            # Impact export suite (26 checks)
node tools/admin-verify.js                    # Administration suite (23 checks)
node tools/gate3-verify.js                    # Gate 3 suite (38 checks)
node tools/store-verify.js                    # Record store / API suite (45 checks)
node tools/gate4-verify.js                    # Gate 4 suite (47 checks)
node tools/inbox-verify.js                    # Foundry inbox / I2 / I9 suite (47 checks)
node tools/intake-verify.js                   # Intake corrections suite (9 checks)
node tools/delivery-verify.js                 # G5 + G6 + projection suite (50 checks)
```

`tools/browser.js` launches headless Chrome with a **timestamped throwaway profile**,
`--no-proxy-server` and bounded CDP calls. Both matter on this host: launching against a
profile that still holds a `SingletonLock` makes the new process attach to an existing
Chrome, after which `Page.navigate` swaps the document in a browser we do not own and
every later CDP call goes unanswered. Suites use `127.0.0.1` rather than `localhost` so no
DNS resolution is involved. `tools/dom-check.js` is the quickest way to prove the rendered
contract end to end.

---

## 5. Design tokens (so the look can never drift)

All visual values live in `:root` in `site/assets/base.css`: brand ramp
`--brand-900 … --brand-050`, ink ramp, glass surfaces (`--glass-bg`, `--glass-border`,
`--glass-blur`), shadows (`--shadow-glass`, `--shadow-float`), radii, layout
(`--maxw: 1180px`, `--gutter`, `--sec-gap`) and the local-first font stack.

The signature "glass layer" is a **component**, not a style: `.layer` inside
`.layer-stack`, with a connector rail and mini-modules. In Phase 1 this becomes
`components/glass/GlassLayerStack.tsx` so every plane in the workspace reuses it.

**Blue and white only** — there is no second accent colour and no dark mode anywhere
(Brand ramp → ink ramp → glass. That is the whole palette.)

### Foundry Intake — AI structuring behind Submit Idea

The homepage **layout** is untouched; the *flow* behind `Submit Idea` changed. One
required human input, then generated output:

| Step | What happens |
|---|---|
| 1 · Intake | A single textarea — `Describe your idea in your own words.` — with a muted example and **Generate Innovation Brief**. Validate to one field. |
| 2 · Structuring | A real generation state with progressive field reveal (~1.5s), then 13 fields: Overview, Problem Statement, Current State, Proposed Solution, Business Value, **Cost Reduction Potential**, **Revenue Potential**, Time Savings, Strategic Alignment, **Suggested Business Line (+ Confidence)**, Suggested Stage, Complexity, Risk. Read-only, each with an **Adjust** affordance. |
| 3 · Foundry Review Pack | The executive decision artifact: summary on the left, **Executive Assessment** on the right (Business Value · Implementation Complexity · Risk · Strategic Fit + Suggested Next Step), then the **Gate 1 Assessment** (five graded dimensions, Overall Readiness, Rationale), then the Foundry Actions. Fits one screen at 1440×900 with no internal scroll — measured, not assumed. |
| 4 · Actions | **Foundry Actions — Move to Sandbox · Request Clarification · Keep in Foundry** — labels only, each ending in the existing toast. **No Approve / Reject anywhere**: Foundry generates and prioritises, Sandbox validates (§0). Gate 1 prioritisation stays with the Foundry Lead and the challenger panel; Gate 2 admission with the domain owner. |
| 5 · Detailed Brief | A scrollable, printable six-pager: Executive Summary, Problem Statement, Current State, Future State, Business Value, Cost Reduction, Revenue Opportunity, Resources Required, Risks, Success Metrics, Implementation Path. |

**The generated object is an Innovation Record draft**, not an ad-hoc brief:
`stage: 'foundry'`, `type: 'idea'`, `status: 'draft'`, with `code`, `problem_statement`,
`hypothesis`, `priority_id`, `domain`, `value_thesis` and a `derived` block for the
presentation fields — shaped per `SPARK-LAB-ARCHITECTURE.md` §5 so it can be promoted
through Gate 1. `domain` is drawn from the existing `SPARKLAB_CATALOG.BUSINESS_LINES`
(WCD/WCF/WCM/WCE); no second vocabulary exists.

#### Administration — governance configuration

§2.2 `/app/admin/gates` (*"Gate definitions & scoring weights"*) and `/app/admin/taxonomy`.
These knobs were hardcoded in the engines; an admin surface that does not feed the engines
would be theatre, so **`admin.js` is authoritative and the engines read from it**:

| Configured | Read by | Effect |
|---|---|---|
| Gate 1 dimension weights | `foundry-intake.js` (`GATE1.dimensions` getter) | changes stated priority |
| Gate 2 admission window / marginal overrun | `gate2.js` `prepare()` | changes how a duration is graded |
| Gate 2 decision SLA | `gate2.js` `sla()` | changes the overdue target |
| Priority display names | `admin.js` `alignmentLabelFor()` | changes labels only — keys stay fixed |

**One honest constraint:** Gate 1 grades each dimension High/Medium/Low by explicit *rule*,
not by computing a weighted score. So changing a weight does **not** re-grade anything — it
changes stated priority and is retained for the internal reasoning model. The page says so
rather than implying otherwise. A test asserts that wording, and another asserts the page
never presents a numeric score (the Gate 1 definition forbids it).

Validation that actually blocks a bad save: weights must total 100% (float-tolerant),
no negative weights, no empty dimension list, positive thresholds, and the marginal overrun
must be at or beyond the admission window. **Every changed field is appended to an audit
trail with from → to and who made the change**, and a change with no named administrator is
refused.

#### Provider seam — mock, Azure/ACE, and a permanent fallback

Research into mock→LLM migrations produced one architectural conclusion worth acting on:
**keep the deterministic mock permanently rather than deleting it once a real provider
arrives**, because every eval gate needs the same input to give the same output, and a
provider outage should degrade the product rather than break it.

`CONFIG.provider` now accepts `'mock' | 'llm' | 'azure'`, with:

- `fallback_to_mock` (default **on**) — a failed call, a non-2xx response, or a response that
  fails the field contract degrades to the deterministic engine and records why
  (`record.derived.provider_fallback`), instead of throwing at the user
- `STRUCTURE_FIELDS` — the 13-field contract declared once, sent as the schema and validated
  on return
- `validateStructured()` — because **strict JSON schemas cannot express numeric bounds or
  patterns**, grade values are checked in application code, not trusted from the provider
- `prompt_version` / `model_version` — recorded on every call so an output regression is
  attributable to a prompt or model change

**No vendor is hardcoded, and the engine does not depend on which one is permitted.** Four
providers reach the same server route:

| Provider | Data leaves the estate? | Needs a new vendor? |
|---|---|---|
| `mock` | No — runs in the browser | No |
| `local` | **No** — on-premises model server | No |
| `llm` | Depends on the endpoint (internal gateway → no) | No |
| `azure` | Depends on tenant and network path | Probably not (Microsoft is already in use) |

Three of the four keep data inside the boundary, so a vendor restriction does not block the
fix. `dataResidency(provider)` reports this **per provider**, and returns `null` — *unconfirmed*,
with a note to check — for `azure` and `llm` rather than claiming they are safe. It records
residency on the fallback record instead of asserting it.

The genuinely strongest structural guarantee available is a **`local` provider with
grammar-constrained decoding** (Ollama `format: json_schema`, vLLM `guided_json`): the decoder
is constrained during generation, so a malformed response is not merely unlikely but
unproducible — and nothing leaves the estate. That is a better fit for a restricted estate
than any cloud API.

For completeness on the cloud path: **Azure OpenAI / Microsoft Foundry with Structured
Outputs** (`response_format: { type: 'json_schema', strict: true }`) is the schema-guaranteed
option. **Microsoft 365 Copilot is not usable** for this — it now has a callable Chat API
(preview), but it requires a per-user licence, carries no JSON-Schema guarantee, and is a
*grounding* API rather than a model endpoint. Copilot Studio agents are externally invocable
but return conversational text. If the internal "ACE" platform exposes an OpenAI-compatible
endpoint it can be pointed at directly; if it only offers "integrate an agent", the ask must be
the **model endpoint base URL and key**, not the agent.

Credit where due: [cadence `MockLLM`/`OpenAILLM`](https://github.com/rohitguta2432/cadence/blob/main/cadence/llm.py),
[LiteObject/llm-provider-abstraction](https://github.com/LiteObject/llm-provider-abstraction),
[Vercel AI SDK structured data](https://ai-sdk.dev/docs/ai-sdk-core/generating-structured-data),
[LiteLLM Proxy](https://docs.litellm.ai/docs/proxy/quick_start),
[Azure APIM AI gateway](https://learn.microsoft.com/en-us/azure/api-management/genai-gateway-capabilities),
[promptfoo deterministic assertions](https://www.promptfoo.dev/docs/configuration/expected-outputs/deterministic/).

#### Gate 3 — Validate

Architecture §7.3: *"Did it actually work, reproducibly?"* — evidence required: test runs,
metrics before/after, reproducibility artefact, peer review. **Decision rights: BLM
+ reviewer.** §3.3 adds HSE/Risk as consulted when the experiment is ops-facing.

**Invariant I3 is enforced as a hard gate, not as advice:**

> *"Transition to `validated` requires ≥1 ValidationResult with outcome = passed AND a
> reproducibility artefact (notebook/commit)."*

A result with a perfect outcome but no artefact **cannot** be validated. Neither can one with
a notebook but no pinned commit — a notebook alone is not reproducible.

| Evidence | High | Blocked |
|---|---|---|
| Test Runs | ≥2 runs with parameter hashes, ≥1 passing | no run passed |
| Metrics Before/After | ≥2 metrics recorded both sides | either side missing |
| Reproducibility Artefact | notebook **and** a pinned commit or digest | neither present (I3) |
| Peer Review | independently reviewed | challenged, or not reviewed |

**The reviewer may not be the BLM.** A validation naming the same person twice is
refused, because a review by the owner of the result is not a review.

Additional gates: disagreeing runs are graded *inconclusive* and cannot be validated (the
ambiguity is the finding); a failed hypothesis is returned to Sandbox rather than validated;
and an ops-facing experiment — recognised from its **scope or its experiment description** —
needs HSE/Risk clearance before it can pass.

A successful validation writes the §7.4 transition `sandbox → validated` with the artefacts as
`evidence_refs`, and records both signatures.

> **Example data.** The queue is seeded from the same Sandbox-stage experiments as the
> workbench, flagged **Example** on every card.

#### Deploying it

`deploy/` holds everything the VM needs, and it travels inside the release archive:

| File | What it is |
|---|---|
| `install.sh` | idempotent install/upgrade; `--check` reports without changing anything |
| `sparklab.env.example` | the four OIDC values, the data path, and the two switches that must stay empty |
| `sparklab.service` | systemd unit: `Restart=always`, runs as `sparklab`, writes only under `/data/spark-lab/data` |
| `nginx-sparklab.conf` | TLS termination, `X-Forwarded-Proto`, 20 MB uploads |
| `RUNBOOK.md` | start/stop, logs, backup, secret rotation, certificate renewal, what to do when the VM is rebuilt |

`tools/package.sh` builds the archive **and runs it** from a temporary directory before
reporting success. That check earned its place: the package once shipped without
`settings.js` and `assignment-matrix.js`, built cleanly, reported its size, and died on
start. It now copies every module `server.js` requires at load time.



`/models` (in the Studio menu) answers one question: which AI models carry a card, and is it
current. Invariant I6 allows 180 days; Gate 4 refuses an approval without a current card. A
refusal is only half a rule — without a view, the first time anyone learns a card is stale is
at the gate.

| Shown | Meaning |
|---|---|
| **Current** | reviewed inside 180 days |
| **Review due** | inside the limit, but within 30 days of it |
| **Stale** | beyond 180 days, or never reviewed |
| **Incomplete** | missing one of the four fields I6 requires |
| **No card** | an AI model with no model card at all |

A record that is not an AI model is **counted, not listed** — nine empty rows would read as nine
problems. The state is produced by `gate4.js`'s own `gradeModelCard`, loaded server-side, so the
registry and the gate cannot drift.

#### The tray — what is waiting on you

The header carries one number: how many decisions are waiting on the person signed in. It is
computed from the record store and the roster, not from a notifications table — a notification
that can disagree with the records is a second source of truth, and it will disagree.

Two seats have a decision nothing else can make, so two things appear:

| What | Waits on | Where it links |
|---|---|---|
| An `idea` with no recorded decision | DGM and the Gate 1 panel | `/inbox.html` |
| A `prioritised` record with no admission decision | BLM (Gate 2) | `/gate2.html` |

Deliberate omissions, because a tray that lists everything is a tray nobody reads:

- **the DGM does not see Gate 2** — the DGM does not sign it, and being told about work you
  cannot act on is noise;
- **a decided record is not waiting on anyone**, whatever its stage says;
- **"ready" means the evidence reached the configured quorum** (`gate1_review.required_scores`),
  and a record short of it says so rather than pretending to be ready;
- **the age is measured against the live SLA** from `data/config.json`, so tightening the SLA
  changes the red flag on the next request.

`tools/tray-verify.js` covers it (15 checks: who sees what, the decided-record exclusion, the
quorum wording, and the SLA flag following the configuration).

#### Administration — roles and the audit export

The admin page used to show the roster and let you change weights and thresholds — but the
weights were saved in the browser's session storage, so a reload lost them, and the roster
could only be changed by editing `data/roles.json` on the server. Two things were added:

**Roles and permissions (editable).** A table of people and panel roles, with add and remove.
The rule the gates read is now visible and changeable in the product:

- reading is open to anyone signed in — in a place that records who decided what, who *may*
  decide is not a secret;
- writing is the DGM's, enforced by the server (403 naming the roles you do hold, because
  "forbidden" with no reason is a support ticket);
- every change is audited with the roles before and after, and written to disk before the
  response returns, so the roster cannot be half-applied;
- **the last DGM cannot stand down.** A roster with no DGM is a system where the rule can no
  longer be changed by anybody — the same failure as a gate that refuses everything.

**Gate configuration (now real).** Weights, the panel quorum, the Gate 2 SLA and the two
windows were previously written to the browser's session storage — a page that showed a
changed weight the engines never used. They now live in `data/config.json`:

- `GET /api/v1/settings` — the effective configuration, and whether you may change it;
- `POST /api/v1/settings` — DGM only, validated on the server (weights must sum to 100%,
  the marginal window cannot be shorter than the admission window), audited per field with
  before and after;
- every HTML page is served `window.__SPARKLAB_SETTINGS__` by the same module that enforces
  it, so the browser never renders against a rule the server does not hold;
- a hand-edited `config.json` whose weights do not sum to 1 falls back to the defaults rather
  than producing a score nothing can be compared with.

**Audit export (CSV).** `GET /api/v1/audit.csv` streams the server's trail — one row per
event, with a fixed set of columns (`at, action, code, by`) and a `detail` column carrying
whatever else that entry has. A UTF-8 BOM is prepended because the file contains people's
names and Excel on Windows would otherwise read them as mojibake.

The page says which is which: the list on screen is configuration changed in *this session*,
the export is the governed trail.

`tools/roles-admin-verify.js` covers it (27 checks: who may write, the last-DGM invariant, the
audit rows, the CSV's headers and quoting).

#### Impact Cockpit

§2.2 `/app/impact` — portfolio by priority / domain / stage, value, and reporting.
§7.5 is the binding contract: the OS *must always be able to answer* five questions.

**The rule this surface is built around: a figure must state what it measures.** Two
totals exist and they are genuinely different, so they are never merged:

| Basis | What it is |
|---|---|
| **Approved value contract** ($16.90M) | Finance-validated benefit, exactly the five homepage tiles from §5.4 |
| **Attributed value per listing** ($17.71M) | Summed across 9 listings on adoption — broader, and includes value finance has not validated |

The cockpit prints both, prints the $810K difference, and explains in plain language why
they differ. The headline tiles are read from the **same** `SPARKLAB_CATALOG.kpis()` the
homepage uses, so the cockpit and the homepage cannot drift.

What it answers:

- **Value per priority** — Half The Cost 28% · Double The Value 56% · Continuous Improvement 16%, each with listings, hours and users
- **Portfolio by stage and business line** — with the caveat that a listing can serve several lines, so per-line figures do not sum to the portfolio total
- **Reuse multiplier** — 75% of products are available to reuse rather than rebuild
- **Kill discipline** — parked count and the recorded reasons (§7.5 calls a recorded no a healthy signal)
- **Gate 2 SLA** — decisions inside the 10-day target

**Two things are deliberately reported as missing rather than invented:**

- **Cycle time** is *not instrumented*. Stage durations are not recorded, so median/p90 cannot be reported, and the cockpit says so instead of showing a number it cannot support.
- The **session funnel counts live records only**. Seeded examples are excluded, because counting them would report invented activity as recorded flow.

The portfolio is also **not presented as a funnel**: Sandbox and Cognitive Studio are parallel
engines, not sequential steps, so their counts are shown as a mix with no implied conversion.

**Taking the numbers somewhere.** The cockpit exports a real `.xlsx` and a print-to-PDF view.
Two rules made this worth building rather than screenshotting the page:

- **One source.** The workbook is built in the browser from `SPARKLAB_IMPACT` — the same module
  the page renders from — so an export cannot disagree with the screen it came from.
- **The basis travels with the figure.** Every sheet carries which reading it belongs to
  (approved contract / attributed per listing / live record store / this session), the two
  totals stay apart, and the notes sheet repeats what is *not* measured — including that cycle
  time is not instrumented. A spreadsheet with no provenance is the artefact that gets
  forwarded and misquoted.

Seven sheets: Summary · By priority · By business line · By stage · Flow · Record store · Notes.
Numbers are stored as numbers, so a reader can re-total them. The writer is
`site/assets/xlsx.js` — no dependency, no build step, consistent with everything else here;
`tools/impact-export-verify.js` proves the file opens as a workbook and carries the page's figures.

#### Gate 2 — Admit to Sandbox

Architecture §7.3: *"Can we test this in 6 weeks?"* — evidence required: hypothesis,
data access, environment, effort estimate. **Decision rights: the BLM.**
Responsible: Sandbox Engineer.

**This module draws a hard line that the rest of the flow does not.** Gate 1 asks the
system to prioritise and recommend. Gate 2 is a *decision*, and the decision belongs to
a named human. So `gate2.js` does two separate things and never blurs them:

1. `prepare()` — grades the four required evidence items and states a readiness. Advisory.
2. `record()` — writes down the BLM's decision, **who** made it, **when**, and
   **why**. That record is the audit trail (§7.4).

The UI enforces the same separation: the panel is headed *BLM decision*, the
readiness is labelled *"This is a readiness statement, not a decision"*, and recording a
decision requires **both a named decider and a reason** — an unnamed decision is refused.

| Readiness (advisory) | When |
|---|---|
| Ready To Admit | no evidence item is Low, and a measurable metric exists |
| Needs Domain Review | exactly one item is Low — the owner judges whether it can be cleared |
| Evidence Incomplete | two or more items Low, or no measurable metric |

| Decision (the BLM's) | Effect |
|---|---|
| **Admit To Sandbox** | transitions `prioritised → sandbox` |
| **Defer For More Evidence** | stays in the queue |
| **Decline And Park** | transitions `prioritised → parked` |

*Parked, not deleted:* §7.5 treats a recorded no as a healthy signal, and a parked idea
can re-enter prioritisation with new evidence, so nothing is lost. The three decision
labels are the only ones in the flow — "reject" is deliberately absent.

Each decision writes the §7.4 transition row — `from · to · gate · decided_by · reason ·
at` — and the workbench renders it. The 10-day SLA from §7.2 is shown per item, with
overdue items sorted to the top.

#### Delivery — Gate 5 Deployment and Gate 6 Benefit Realisation

**Gate 5** (§7.3, *"Can operations safely carry it?"*, Platform Ops +HSE): readiness checklist,
rollback plan, **named** operational owner, telemetry, compliance. **I4** requires a Release, a
rollback plan and a named owner — software nobody owns is nobody's responsibility when it
breaks. **I7** requires the TCC classification before any deployment.

**Gate 6** (§7.3, *"Did we get the value?"*, Finance Partner): a `BenefitCase` with a measured
baseline and actual, a stated source, the measurement method, adoption data, and **Finance
validation**. **I5** makes the validation the gate.

**Direction is not assumed.** A target of 4 → 1 is a *reduction*, so an actual of 2.5 is a miss
even though 2.5 > 1. The direction is taken from baseline versus target, and both directions are
tested — because assuming "higher wins" would report a failed saving as a success.

##### The §5.4 payoff: the numbers become a read model

> §5.4: *"the numbers on the glass are not content — they are a read model. Phase 1 may seed
> them; Phase 2 replaces them with projections without changing the UI contract."*

This is Phase 2. `/api/v1/projections/homepage` now derives its figures from records that exist:

| Metric | Basis |
|---|---|
| Ideas submitted | **observed** — the real count in the record store |
| Hours saved / cost reduction / revenue enabled | **observed** — summed from **finance-validated** BenefitCases |
| Anything with no validated observation | **seeded** — the approved contract figure, labelled as such |

Every tile reports its own `basis`, so a viewer can always tell which numbers are **evidence**
and which are still **targets**. A metric with no observation keeps its contract figure rather
than silently dropping to zero. Gate outcomes are written back to the record, because the record
is the spine (§5.2.1) — a decision that lives only in a browser tab can never make the homepage
real.

#### Foundry inbox — Gate 1 review

This is where a submitted idea is actually triaged, and it closes a gap that existed
until now: submissions were **persisted but not viewable**, and the lifecycle had no way
to move a record from `idea` to `prioritised`.

§5.2.3 `Prioritisation` is stored on the record: `value`, `feasibility`, `effort`,
`risk`, `confidence`, `weighted_total`, `scored_by[]`, `decision`, `decision_reason`.
**§7.2** gives `prioritised` the entry condition *"scored by ≥3 (incl. 1 SME), decision
= advance"* and **invariant I2** makes it a hard gate.

| Panel role | Who |
|---|---|
| TDM · BLM · HRM | the CHG Well Construction scorer panel |
| Domain SME | the specialist §7.2 requires |

The quorum is **configurable in `/admin`** (required scores, SME mandatory), and lowering
it below 3 is refused with a message saying it changes the invariant rather than a setting.

**I2 is enforced, not documented.** A record cannot advance without three scores including
a domain SME — and **one person cannot supply two of the three scores**, because a quorum
one person can fake is not a quorum. The failure message names what is missing
(*"1 more score (has 2 of 3); a domain SME must score it"*) rather than saying "incomplete".

##### The override, and the line it does not cross

The Foundry Lead (= **DGM** in CHG Well Construction) may override the panel **in either
direction** — advance a low-scoring idea, or park a high-scoring one. **Invariant I9** sets
the limit:

> An override **must not remove or alter the recorded scores** — it overrides the verdict,
> not the evidence.

So the scores are preserved byte-for-byte (asserted by test), the decision is stored
separately, and the record is marked *"Overridden by the Foundry Lead"* rather than being
passed off as a normal result. The reason is mandatory.

**An override cannot bypass I2.** If the evidence is not there, no override makes it
decidable — otherwise I2 would be decorative. §7.5 measures *"kill discipline: % parked and
the reasons"*, and that measurement would be wrong if an override could rewrite the scores.

#### Cognitive Studio — Gate 4 Productisation

§7.3: *"Should we build it for real?"* — evidence: business case, architecture, interfaces,
model card (AI), guardrails. **Decision rights: Product Owner + Council.**

A validated result is evidence, not a product. Five artefacts, each graded:

| Artefact | High when |
|---|---|
| Business Case | a value thesis with **baseline, target and unit** — so Gate 6 can validate it later |
| Architecture & Interfaces | components and interfaces both specified |
| **Model Card** | required only for `ai_model`, and then it must be **complete and current** |
| Guardrails | recorded (an AI model needs more than one) |
| **Trade Compliance** | DPM registered and classification granted |

**Three invariants are enforced here, not documented:**

- **I6** — an `ai_model` carries a ModelCard, **current within 180 days**. A card that was never
  reviewed, or last reviewed 200 days ago, **cannot** satisfy the gate. So can a card missing
  `purpose`, `intended_use`, `out_of_scope_use` or `approved_by` — and the gate names the
  specific missing fields rather than saying "incomplete".
- **I7** — no productisation without DPM registration (§7.6). `requested` is **not** a
  classification, so the 3–4 week TCC lead time becomes a visible delivery constraint.
- **I8** — a model that runs outside the SLB estate needs a recorded egress assessment.

**One judgement worth stating:** a classification **with restrictions still permits**
productisation. TCC `restricted` means movement/use/support limits apply, not that the software
is forbidden — so the restrictions are carried forward and displayed rather than blocking the
gate. Blocking would have been the easy and wrong choice.

Approving creates a `DigitalProduct` in status `build`, carrying the model card and the TCC
classification forward, and writes the transition `validated → productising`.

#### Trade compliance (TCC)

Architecture §7.6. TCC (Trade & Compliance) requires that **all SLB software be classified before
any export activity — including beta testing**. This is a delivery constraint, not a formality:
classification runs through **DPM** registration with a quoted **3–4 week lead time** (4–6 when
busy), so the lifecycle records classification state from `productising` rather than discovering
the gap at release.

Written into the architecture as **invariant I7** (no `deployed` without a classification or a
recorded exemption) and **I8** (content reaching a service outside the estate needs a recorded
egress assessment). `DigitalProduct` carries `dpm_id`, `tcc_classification`, `tcc_restrictions[]`
and review dates; `ModelCard` carries `egress_assessment`.

> **Recorded assumption (business owner).** Sending an employee's idea description to an external
> AI service is accepted, because submissions are ideas about SLB's own business and contain no
> customer data. Recorded explicitly because it is the precondition for the provider seam, with a
> stated revisit trigger — customer-identifying data, well or field data, or controlled technical
> detail would invalidate it. The provider seam already returns `unconfirmed` for cloud paths
> rather than asserting them safe.

**Current status: Spark Lab is not classified, so no export activity including beta testing.**
Registration is pending the replacement TCC portal.

#### The write path — record store and API

Until this existed the portal could only **demonstrate**: a colleague's submission lived in
their own browser's memory, so nobody else could see it and a refresh lost it. "Colleagues log
in and submit ideas" was not functionally true.

`store.js` + `/api/v1/records` make it true, with deliberate constraints:

- **Zero dependencies** — Node's `fs` only, so the colleague's server needs nothing installed
- **One JSON file per collection, written atomically** (tmp + rename) — a crash mid-write cannot
  leave a half-written `records.json`
- **All mutations serialised through one promise chain** — Node interleaves `await`, so two
  simultaneous submissions would otherwise read the same array and one would vanish
- **The data directory is outside the static root**, so it can never be fetched as an asset
- **The server owns `id`, `code`, `created_at` and the transition log** — a client cannot choose
  its own identity or forge history. Verified by test.

| Endpoint | Purpose |
|---|---|
| `POST /api/v1/records` | Submit an idea. Returns `201` with the server-assigned code. `422` on invalid, `413` on an oversized body, `400` on malformed JSON |
| `GET /api/v1/records?stage=&status=&priority_id=&q=` | Inbox listing, newest first |
| `GET /api/v1/records/:code` | One record |
| `PATCH /api/v1/records/:code` | Edit, or move stage — a stage change **appends** a §7.4 transition rather than overwriting |
| `GET /api/v1/stats` · `GET /api/v1/audit` | Collection stats · the mutation trail |

The Foundry submission now POSTs the structured record, adopts the server's code, and reports
its own state in the header — *Saved as SLB-WC-2026-0001*, or **"Not saved — kept in this
browser only"** with a toast. A server failure never loses the user's work and never silently
pretends the idea was shared.

> **Not done, deliberately not faked:** there is no login. `created_by` comes from an
> `x-sparklab-actor` header and every record carries `identity_note: "self-declared — no login
> is wired up yet"`. Real identity needs an IT decision (SSO/Entra). Claiming otherwise would be
> a false assurance.

**Pointing at a different data directory:** `SPARKLAB_DATA_DIR=/var/lib/sparklab node server.js`.

#### Sandbox Experiment Workbench

Admission defines what we will try to prove; the workbench is where it is actually
proven or disproven. It is the stage the flow previously ended before.

Surfaces:

| Route | What it is |
|---|---|
| `/sandbox` | The experiments in the Sandbox now — KPI strip, outcome filters, one card per experiment with live metric progress |
| `/sandbox?e=<code>` | The workbench for one experiment |

The workbench shows the hypothesis and the smallest proving experiment, then one
**editable reading per metric** with its baseline and target. Typing a reading
recalculates the validation live, without re-rendering the form. Observations and
one-blocker-per-line are also captured.

**Outcome** — the result of the experiment:

| Outcome | Rule |
|---|---|
| **In Progress** | no reading recorded against a measurable metric yet |
| **Validated** | every measurable metric reached target, with no blocker recorded |
| **Partially Validated** | some target met or some movement toward it |
| **Not Validated** | no metric moved toward its target |

**Result dimensions** — Hypothesis Answered, Metric Outcome, Evidence Strength,
Operational Fit — graded High / Medium / Low with no score and no percentage.
Partial progress grades Medium, never Low; a blocker forces Operational Fit Low.

**Recommendation** — Continue To Deployment Review · Iterate The Experiment · Stop
And Record The Learning. *Stop is reserved for a negative result or a blocker — never
for a governance decision.* Sandbox validates; deployment decides.

Metric readings are free text ("14 days", "0.5 h/day"), so the engine parses a leading
number plus an optional `/unit`, refuses to compare mismatched units, and treats an
unparseable metric as *unmeasurable* rather than as a failure.

> **Example data.** Four experiments are seeded from the real Sandbox-stage products in
> the catalog so the workbench can be demonstrated before pilots complete. They are
> flagged **Example** on every card and in a banner, and the banner states plainly that
> nothing shown is a real measurement. An experiment admitted from the Foundry in the
> same session appears alongside them and is flagged **Live**.

#### Sandbox Admission

Begins after Foundry selects **Move to Sandbox** on the Review Pack. Foundry answers *is
this idea worth exploring?*; Sandbox answers **what exactly are we trying to prove?**
Sandbox is a controlled experimentation environment for rapid prototyping, field
validation and fail-fast testing — not deployment, not funding, not governance.

Eight sections, in the order specified: read-only **Sandbox Summary** (idea title, business
line, Foundry recommendation, strategic alignment, suggested stage, owner status, created
date, innovation code) → **Pilot Definition** (hypothesis, min 50 chars with a live counter;
smallest proving experiment) → **Success Metrics** (≥1 required, each with baseline, target
and unit; add/remove rows) → **Pilot Scope** (five business scopes, five durations) →
**Resources Required** (people · budget · systems access · data availability, each graded) →
**Sandbox Readiness Assessment** → **Sandbox Recommendation** → **Sandbox Admission Actions**.

**Readiness** grades five dimensions — Problem Clarity, Pilot Scope Definition, Metric
Quality, Resource Availability, Validation Potential — High / Medium / Low, with **no score
and no percentage**, and updates live as the pilot is defined.

**Recommendation** logic, applied in precedence:

| Output | Rule |
|---|---|
| **Return To Foundry** | Problem Clarity Low, or Validation Potential Low |
| **Needs Pilot Revision** | a CHG-wide scope, or one Low dimension, or a missing measurable metric |
| **Ready For Sandbox** | no Low, a bounded scope, and at least one measurable metric |

Submitting generates the **Sandbox Admission Pack** — Executive Summary · Hypothesis · Pilot
Scope · Success Metrics · Resources Required · Sandbox Readiness · Recommendation — which is
the official Sandbox record, scrollable and printable. Every rule is covered by a direct test
of the rule function.

#### Gate 1 Prioritization Engine

Foundry **structures, prioritizes and recommends**. It does not approve, reject, fund or
authorise — Gate 1 is not governance and not a funding decision. Foundry owns
prioritisation; Sandbox owns validation.

Five dimensions, each graded **High / Medium / Low**. Weights live in the engine and are
**never rendered** — no score, no percentage:

| Dimension | Weight | High means |
|---|---|---|
| Strategic Alignment | 30% | directly supports a stated priority *and* the link is explicit |
| Business Value | 25% | major cost, productivity, customer or differentiation impact |
| Feasibility | 20% | deliverable in 6 months on Copilot / Power Automate / Power Apps and existing data |
| Scalability | 15% | multi-location, multi-country or CHG-wide reuse |
| Evidence Quality | 10% | measured waste, operational metrics, field examples, data references |

**Overall Readiness** — the four published states, applied in this precedence:

| State | Rule |
|---|---|
| **Need Clarification** | Evidence Quality Low, or Business Value undeterminable |
| **Keep In Backlog** | Business Value Low *and* Strategic Alignment Low |
| **Sandbox Ready** | at least 4 dimensions High *and* no dimension Low |
| **Foundry Review Required** | at least one Low against otherwise promising value — and the fallback when nothing is Low but the case is not yet strong |

Every rule is covered by a direct test of the rule function, so the four states cannot
silently collapse into one. Readiness, the five grades and the **Rationale** (3 sentences
covering value, complexity, evidence and strategic fit) render in the Gate 1 Assessment
directly below the Executive Assessment on the Foundry Review Pack.

> **Forbidden strings, enforced by test:** `Approve`, `Reject`, `Approved`, `Rejected`
> appear nowhere in the panel, the modal, or any button.

#### Value is graded, never invented

No currency figure is shown at intake. `Cost Reduction Potential` and `Revenue Potential`
report **High / Medium / Low / Unknown**; complexity, risk, business value and strategic fit
are graded the same way. A dollar estimate that no one can source invites "where did this
come from?" and answers it with false precision — so the numeric model still runs
underneath to choose the grade (`derived._basis`, internal) and **is never rendered**.
The suite asserts no `$<number>` appears anywhere in the intake output or the six-pager.

`Suggested Business Line` carries a **Confidence** grade derived from how many domains the
description matches — High for one clear match, Medium for two, Low when it spans several
or has no domain vocabulary at all — with the reason attached as a tooltip.

`Suggested Next Step` is one of **Remain in Foundry / Move to Sandbox / Need Clarification**,
chosen from complexity, routing confidence and how specific the description is. None of
these is an approval.

> **Not built, deliberately:** any approval or decision authority. The Gate 1 engine grades and
> recommends; prioritisation stays with the Foundry Lead and the challenger panel (§7 RACI),
> and Sandbox admission is a Gate 2 decision for the domain owner. The grades are never
> collapsed into a composite score — a reader sees the five judgements, not a number.

#### The mock must not repeat itself

`site/assets/foundry-intake.js` exports `generateBrief(ideaText)` and
`generateDetailedBrief(brief)` behind one provider flag:

```js
window.SPARKLAB_FOUNDRY = { provider: 'mock' }   // default; 'llm' is the real seam
```

The mock is **deterministic and keyword-routed**: signals (reporting & consolidation,
drilling performance, failure analysis, data access, safety & compliance, logistics,
procedural knowledge) are ranked — domain signals outrank generic activities, because a
spreadsheet turns up in most ideas — and the matched template supplies the domain copy.
Every rendered sentence then carries the idea's own fragments and figures, so the same
input always yields the same brief while **12 different ideas produce 12 different
briefs with zero overlapping fields** (covered by the suite). The `llm` provider is a
stub that reads its key from the existing secret config, documented and off by default;
switching providers requires no UI change.

### Naming

The deployment surface is the **Solution Catalog** (`/catalog`), not a "marketplace" —
that word carried e-commerce connotations the DGM did not want. `Marketplace` survives
only as a 308 redirect from the old paths, and the data module is
`window.SPARKLAB_CATALOG`; the word appears nowhere else in the UI.

### Responsive, not a separate mobile site

There is **one implementation** of each page (`index.html`, `catalog.html`,
`product.html`) that adapts through media queries — no `m.` subdomain, no mobile
template, no user-agent branching. Breakpoints: 1180 / 1024 / 940 / 900 / 720 / 480 / 360 px.

Verified at 430 px on both pages: `document.scrollWidth === clientWidth` (no horizontal
overflow) and zero elements extending past the viewport.

Behaviour worth knowing when editing:

| Component | Phone behaviour |
|---|---|
| Global nav | collapses to the brand + About + help + avatar + menu button |
| Glass layer stack | layer title above its mini-modules, single column |
| KPI strip / impact tiles | 2 columns |
| Filters | single column list above the results (no longer a sticky rail) |
| Product card | **the four facts stay 2×2** — stacking them to four rows made every card ~200 px taller; only ≤360 px falls back to one column |
| Thumbnail indicators | Stage top-left · Status top-right · Category bottom-left, each owning an edge so they can never collide |
| Product detail | single column, side rail below the main content |

> Because a chip is positioned with `left`/`bottom` in one sheet, override it in the
> **same** sheet. Setting `top: auto; bottom: …` from `product-components.css` silently
> lost the cascade to `catalog.css` (`top: 12px`), which stretched the chip to the full
> media height. Chip geometry lives in `catalog.css`.

---

## 6. Next step (pending approval)

1. DGM approves `SPARK-LAB-ARCHITECTURE.md` §8.8 (operating model, guardrails, gates, roles, marketplace, tech direction, metric definitions).
2. Then Phase 1 begins: **Foundry** — idea capture, triage, scoring, Gate 1, and the Innovation Record workspace — on the Next.js + PostgreSQL foundation, reusing these tokens and this projection contract.
3. Marketplace follow-ons already anticipated by the data model: entitlement request workflow (currently a Curator notification), real telemetry in place of the adoption projections, and publishing from the Innovation Record so listings can never be hand-authored (§6.4 R-MKT-1).

