# 6-Pager Audit — SLB-WEC-CHG-2026-0001

**What this document is.** Not a six-pager. It is an **audit** of what a six-pager would require for
this idea today, and it exists to show the mechanism rather than to support a decision. It must not
be read as a build recommendation: three of its nine sections cannot be written at all.

**Record:** `SLB-WEC-CHG-2026-0001` · Standardised digital guided experience
**Stage:** `prioritised` · **Gate 1:** advance · **Reason recorded:** "CHG Standard Base Presentation"
**Business line:** WCD · **Priority:** Double The Value · **Type:** process

---

## Completion

| # | Section | Status |
|---|---|---|
| 0 | Summary | ◐ partial |
| 1 | Context and problem | ◐ partial |
| 2 | What we validated | ⬜ **cannot be written** |
| 3 | Goals and success metrics | ◐ partial |
| 4 | Proposed approach | ◐ partial |
| 5 | Alternatives considered | ⬜ **cannot be written** |
| 6 | Risks and guardrails | ⬜ **cannot be written** |
| 7 | Compliance and data | ⬜ **cannot be written** |
| 8 | Cost, resources, timeline | ⬜ **cannot be written** |

**0 of 9 complete. 4 partial. 5 cannot be written.** That is the correct state for an idea that has
passed Gate 1 and has not entered the Sandbox. A six-pager is a build-decision document, and this
idea has not been tested yet.

---

## 0 · Summary — ◐ partial

**Must contain.** The ask in one page: what, why, what it costs, what happens if we don't.

**What exists.** The idea is legible from the Gate 1 record:

> A standardised digital guided experience for the Chengdu Well Construction base, so every visitor
> receives the same professional introduction rather than one that depends on which guide is on duty.

**What is missing.** There is no cost, no timeline and no decision to ask for, because none of those
exist yet.

## 1 · Context and problem — ◐ partial

**Must contain.** What is broken, for whom, and **how we know**.

**What exists.** The problem is stated clearly by the submitter:

> The quality of a visit depends on which guide is available, so the same facilities are explained
> differently from one visit to the next.
>
> Displays, signage, meeting-room screens and visitor headsets already exist at the base, but they
> are not connected into one experience.

**What is missing.** *How we know.* There is no count of visits, no observed instance of the same
facility being explained two ways, and no record of a visitor noticing. The section currently
contains an assertion and no evidence — which is the exact thing the adequacy test is designed to
expose.

## 2 · What we validated — ⬜ cannot be written

**Must contain.** The Gate 3 result, over what period, and what artefact lets someone re-run it.

**Why it cannot be written.** No experiment has run. The record is at `prioritised`; Gate 2 (Sandbox
Admission) has not been recorded and no pilot has been defined. There is nothing to validate.

## 3 · Goals and success metrics — ◐ partial

**Must contain.** Baseline → target → date, per metric.

**The contradiction that had to be resolved first.** The record asserted:

```
Expected Time Savings   160 hours per year
```

and, in the same record, under Current State:

```
Effort is not quantified in the description.
```

Both cannot be true, and the 160 hours could not survive the question *where did this come from?*
It is a template estimate from the structuring engine, not a measurement.

**Now measured — volume.** Two files from the office director, analysed 2026-10-22. All figures
below are computed from those files, not estimated.

| Measure | Value | Source |
|---|---|---|
| Registration records (Jan–Oct 2026) | 124 over 10 months | visitor registration export |
| Distinct companies | 93 (95 raw spellings) | normalised for case and spacing |
| **Hosted visit groups** | **108 · 10.8 per month** | one company on one day |
| **Visit groups that included 参观 (a tour)** | **13 · 1.3 per month · ~15.6 per year** | the addressable population — but see the October cross-check below |
| Formal receptions (2025, curated) | 13 | office director's list; 62 visitors, 49 staff |
| Of those, receptions with a base tour | **2** | 2025-04-09 and 2025-10-15 only |

**Two volume estimates, and they disagree by a factor of four.**

The registration data gives 13 tour groups over 10 months: **1.3 per month, ~15.6 a year**. But the
HSE manager reported **4 tours in October alone** — three times that monthly average. October 2026
had only **17 actual working days** (22 weekdays less 5 that fell in the National Day holiday), so
four tours in that month annualises to:

| Basis | Tours per year | 160 hours ÷ that |
|---|---|---|
| Registration, 10-month average | 15.6 | **10.3 h per tour** — not credible for a 1–2 hour event |
| October, normalised by working days (4/17 × 256) | **60.2** | **2.7 h per tour** — entirely credible |
| October, naive × 12 | 48 | 3.3 h per tour |

**Correction to an earlier claim in this document.** I first called the 160 hours implausible. That
held only on the 15.6 base. At the holiday-normalised October rate it is **2.7 hours per tour**,
which is reasonable for preparation plus delivery. The 160 hours is still not a measurement — it is
a template estimate — but its magnitude is no longer the objection.

**What the disagreement means.** Either October was a peak (in which case a normal month is closer
to 2 tours and the annual figure is nearer 24), or the registration system's 参观 tag is applied
inconsistently by hosts (in which case the true rate is nearer 60 and the registration data
under-counts tours badly). One question to the HSE manager resolves it: **was October typical, and
does every tour get tagged 参观 in the system?**

**What does not change.** The volume is somewhere between roughly 16 and 60 a year, not hundreds.
Either way this is a small, high-touch population, which is why the value case still rests on
consistency and experience rather than on hours returned.

**Still not measured — two of the three inputs.**

| Metric | Status | How it would be obtained |
|---|---|---|
| Visits per month | **measured** — see above | done |
| Guide preparation time per visit | **not measured** | ask two guides directly; no system records it |
| Current consistency | **not measured** | a visitor rating, or one recorded instance of the same facility being explained differently |

**A correction to the earlier proposal.** This review had suggested three cheap measurements,
assuming a front-desk log existed, that guides could be asked, and that visitors could be surveyed.
The first assumption turned out to be right — there is a registration system — but it records
**badge holders**, not tours, so the tour volume had to be derived from the reason-for-visit field
rather than read off. The other two still require asking people.

**What this does and does not unlock.** Section 3 can now state a real baseline for volume, and
section 1 gains its evidence. It cannot yet state a target, because a target needs the
preparation-time and consistency baselines. Two conversations remain, not one.

## 4 · Proposed approach — ◐ partial

**Must contain.** Architecture, interfaces, what is built versus reused.

**What exists.** The intent is described:

> Combining video, audio narration, display content and interactive elements… content that is
> reusable across locations instead of rebuilt for each visit.

Reuse of existing equipment is explicit, which is the strongest part of the proposal.

**What is missing.** No architecture, no interfaces, no statement of what is bought versus built,
and no definition of the content model that would make it reusable across locations.

## 5 · Alternatives considered — ⬜ cannot be written

**Must contain.** At least two alternatives, each with the reason it was rejected.

**Why it cannot be written.** Nothing in Gates 1–3 captures alternatives, and none were recorded.
The document would have to imply that a standardised digital experience was the only option
considered, which is not credible for a decision of this size. Plausible alternatives that a reader
will expect to see addressed:

- a written guide standard with no technology
- a train-the-guide programme
- a single fixed video per venue

## 6 · Risks and guardrails — ⬜ cannot be written

**Must contain.** Each risk named, each mapped to a specific control.

**Why it cannot be written.** The record carries `risk: Low` and `complexity: Low`. **A grade is not
a control.** No specific risk has been named and no guardrail has been proposed. For this idea the
risks that a reader would expect to see addressed are concrete:

- content going stale after the first year
- a standardised experience feeling impersonal, and making visits worse
- equipment failure during a visit with no fallback

## 7 · Compliance and data — ⬜ cannot be written

**Must contain.** TCC classification, DPM reference, model card where an AI component is involved.

**Why it cannot be written.** None of this has been assessed. Worth noting honestly: this idea may
not need an export classification at all if the content and narration stay inside the estate — but
that has to be **established**, not assumed, and it becomes material at Gate 4 rather than now.

## 8 · Cost, resources, timeline — ⬜ cannot be written

**Must contain.** Who, how long, how much — and the decision being asked for.

**Why it cannot be written.** No build estimate exists. The record's `expected_time_savings` is the
only number on it, and section 3 explains why that number cannot be used.

---

## What this audit demonstrates

Three things, none of which require the idea to be good or bad:

1. **A gate can refuse.** Six of nine sections are visibly absent rather than plausibly filled. A
   document that looked complete here would be a document that had invented its own evidence.

2. **The record already tells a reviewer where to look.** The contradiction between "160 hours" and
   "effort is not quantified" is visible inside the record itself, in two adjacent fields.

3. **The path to a real document is short and specific.** Three measurements take an afternoon and
   make sections 1 and 3 writable. A pilot of one venue, one fixed narration and two or three visits
   makes section 2 writable. Nothing about this requires a quarter of work to begin.

## Next actions

| Action | Owner | When |
|---|---|---|
| Capture the three baseline measurements | Business owner | This week |
| Define a bounded pilot (one venue, one narration, 2–3 visits) | BLM | After baseline |
| Record Gate 2 admission against this record | BLM | After pilot definition |
| Write sections 1 and 3 with the real numbers | Foundry Lead | After baseline |

---

*The six-pager is at Gate 4 because that is the only decision that weighs six pages. This idea is at
Gate 1. The gap between the two is not a form-filling gap — it is one experiment wide.*
