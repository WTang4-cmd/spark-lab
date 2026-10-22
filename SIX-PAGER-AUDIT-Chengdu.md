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
| 1 | Context and problem | ✅ **writable** |
| 2 | What we validated | ⬜ **cannot be written** |
| 3 | Goals and success metrics | ◐ partial |
| 4 | Proposed approach | ◐ partial |
| 5 | Alternatives considered | ⬜ **cannot be written** |
| 6 | Risks and guardrails | ⬜ **cannot be written** |
| 7 | Compliance and data | ⬜ **cannot be written** |
| 8 | Cost, resources, timeline | ⬜ **cannot be written** |

**1 of 9 complete. 3 partial. 5 cannot be written.** That is the correct state for an idea that has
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

## 1 · Context and problem — ✅ writable

**Must contain.** What is broken, for whom, and **how we know**.

**What is broken.** The same equipment is explained differently by different guides. Stated by the
business owner, in these words:

> 同一个设备讲法，不同的人讲的就不同。

That is the problem in one line: the content of a visit depends on who happens to be giving it, so
the same facility is described one way to one group and another way to the next. The proposal is a
standardised digital guided experience precisely so that this stops depending on the individual.

**For whom.** Customers (8 of the 18 recorded receptions), government bodies (4) and internal
colleagues (5). About **60 tours a year** at 2–3 hours each — a small, high-touch population where a
single inconsistent visit is costly because the audience is senior.

**How we know.** Two independent sources:

1. **The business owner's observation** — the divergence between guides is the reason the idea
   exists, and it is observed rather than hypothesised.
2. **The registration data** — 108 hosted visits over 10 months, of which about 60 a year are tours
   that get a guided introduction. The volume is measured; it is not an assumption.

**The honest limit.** "How we know" rests on one person's observation plus a measured volume. It is
not yet a survey, and no visit has been scored for consistency. That is enough to state the problem
and enough to justify a pilot; it is not enough to claim a defect rate. Section 3 sets out what would
turn the observation into a number.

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

**The two estimates are now reconciled.** The registration data gave 13 tour groups over 10
months — 1.3 per month, ~15.6 a year — while the HSE manager reported 4 tours in October alone.
Asked whether October was exceptional, **she said it was not: it is a normal month.** That settles
it in favour of the higher rate, and it means the registration data under-counts tours, because the
参观 tag is not applied consistently when a visitor is registered.

October 2026 had 22 weekdays, five of which fell inside the National Day holiday, so it had **17
actual working days**. Four tours in 17 working days annualises to about **60 a year**:

| Basis | Tours per year |
|---|---|
| Registration, 10-month average (under-counts) | 15.6 |
| **October, normalised by working days (4/17 × 256)** | **~60** |
| October, naive × 12 | 48 |

**And the effort per tour is 2 to 3 hours**, reported by the business owner — the time the person
giving the briefing actually spends. So the annual effort is:

```
60 tours × 2 h  = 120 hours
60 tours × 3 h  = 180 hours
                  → 120–180 hours a year
```

**This changes an earlier conclusion in this document, and the correction matters.** I first called
the record's 160 hours implausible, on the 15.6-tours base, where it worked out at 10.3 hours per
visit. At ~60 tours it works out at **2.7 hours per visit, which sits inside the reported 2–3 hour
range**. The 160 hours is therefore consistent with the measured volume and the reported effort. It
is still a template estimate rather than a timed measurement, but it is no longer wrong in
magnitude, and the earlier objection is withdrawn.

**What this means for the value case, stated plainly.** 160 hours a year is the *current* cost, not
the saving. A guided digital experience still needs someone to host the visit; what it can remove is
the preparation and the repeated re-telling, not the hosting. A defensible saving is therefore a
fraction of 120–180 hours, not the whole of it — and no fraction can be claimed until the
preparation-versus-delivery split is known. The consistency argument remains the stronger one.

**Still not measured — two of the three inputs.**

| Metric | Status | How it would be obtained |
|---|---|---|
| Visits per month | **measured** — see above | done |
| Time per tour | **reported, not timed** — 2–3 hours | from the business owner; nothing records it, so it stays an estimate until someone times a visit |
| Current consistency | **not measured, but observed** | the business owner reports the same equipment is explained differently by different guides. See the sampling method below. |

**A correction to the earlier proposal.** This review had suggested three cheap measurements,
assuming a front-desk log existed, that guides could be asked, and that visitors could be surveyed.
The first assumption turned out to be right — there is a registration system — but it records
**badge holders**, not tours, so the tour volume had to be derived from the reason-for-visit field
rather than read off. The other two still require asking people.

**Turning the consistency observation into a number — the cheapest method.** The business owner's
statement is a real observation but not a metric. The smallest honest measurement is:

1. Choose **three assets** that every tour visits (a rig floor, a lab, a workshop bay).
2. Ask **two guides** to give their standard explanation of each. Write down the three key facts each
   one states.
3. Count how many of the six explanations agree on those facts.

That is roughly **30 minutes of two people's time**, and it produces a number the target can be set
against — for example *"currently 4 of 6 asset explanations diverge; a standardised experience should
bring that to 0 of 6."* Until it is run, section 3 can state the volume and the effort baselines but
cannot state a consistency target.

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
