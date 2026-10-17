# The 6-Pager — section template

**What this is.** The structure for the build-decision document at **Gate 4 (Productise)**. Written
as prose, not slides, and with a word budget per section so that a thin section is visibly thin.

**Why prose.** A bullet list hides the reasoning that connects the bullets. A paragraph cannot: if
the causal chain is broken, the prose breaks with it. That is the whole point of the format.

**Why at Gate 4 and not at Foundry.** At the idea stage there is no experiment result, no cost, no
architecture, no alternatives and no classification. Six pages of an idea can only be padding. The
document length has to match the weight of the decision, and the build decision is the only one that
carries six pages.

---

## 1. Structure and budget

Six pages ≈ 3,000 words. The one-page summary sits at the front and counts toward the six.

| # | Section | Words | What makes it adequate |
|---|---|---|---|
| 0 | **Summary** | 400 | The ask in one page: what, why, what it costs, what happens if we don't. Written **last**, read first. |
| 1 | **Context and problem** | 350 | What is broken, for whom, and **how we know**. Evidence, not assertion. |
| 2 | **What we validated** | 350 | The Gate 3 result and its reproducibility. This section is why we are not guessing. |
| 3 | **Goals and success metrics** | 300 | Baseline → target → date, per metric. A goal without a baseline is a wish. |
| 4 | **Proposed approach** | 450 | Architecture, interfaces, and what is built versus reused. |
| 5 | **Alternatives considered** | 400 | **At least two, each with the reason it was rejected.** Mandatory. |
| 6 | **Risks and guardrails** | 350 | Each risk named, each mapped to a specific control. "Risk assessed as Medium" is not a section. |
| 7 | **Compliance and data** | 250 | TCC classification, DPM reference, model card where an AI component is involved. |
| 8 | **Cost, resources, timeline** | 250 | Who, how long, how much — and the decision being asked for. |
|   | **Total** | **≈3,100** | ≈6.2 pages |

## 2. The adequacy test

A section is complete when it can survive the question a sceptical reader would ask. These are the
questions, so they can be answered in advance.

| Section | The question that exposes a thin section |
|---|---|
| 1 | *"How do you know that is broken?"* — a problem statement with no evidence fails here |
| 2 | *"Would this reproduce if someone else ran it?"* — the reproducibility artefact must be named |
| 3 | *"What is the number today, and what should it be?"* — no baseline, no section |
| 5 | *"What else did you consider, and why not that?"* — **this is where most documents collapse** |
| 6 | *"What specifically stops that happening?"* — a grade is not a control |
| 8 | *"What exactly are you asking me to decide?"* — an ask that is not a decision wastes the meeting |

## 3. What Spark Lab already supplies

The document is not a new form to fill. Gate 4 already collects five items, and each maps to a
section:

| Gate 4 evidence | Feeds section |
|---|---|
| Business case (baseline and target) | 3, 8 |
| Architecture and interfaces | 4 |
| Model card (purpose, limits, oversight, review date) | 7 |
| Guardrails | 6 |
| Trade compliance (DPM, classification) | 7 |
| *(from Gate 3)* validation result and reproducibility artefact | 2 |
| *(from Gate 1)* the scored, prioritised idea | 1 |

## 4. What must be added

Two sections have no source in the system today, and they are the two that carry the argument:

- **Alternatives considered (§5).** Nothing in Gates 1–3 captures what else was weighed. Without it
  the document cannot show that this was a choice rather than the first thing that came to mind.
- **Cost, resources and timeline (§8) as prose.** The pilot duration exists; the build cost, the team
  and the delivery window do not.

That is the honest gap. Filling it is not a rendering problem — the information has to be supplied by
the people who would do the work.

## 5. The ritual

The document is written to be **read, not presented**. The meeting opens with ~20 minutes of silence
while everyone reads, then discusses. This is not ceremony: it means the author cannot steer the room
with a slide order, and every reader meets the same argument.

In Spark Lab terms: the 6-pager is available as print/PDF at Gate 4, and the gate is decided in the
meeting that follows the reading — not before it.

## 6. Skeleton for the Chengdu record

The shape of a real document for `SLB-WEC-CHG-2026-0001`, with the questions each section must
answer. Not written yet — the answers require the Gate 2–4 evidence.

```
0  SUMMARY                                             [400 words]
   The decision requested, in one page. Written after the other sections.

1  CONTEXT AND PROBLEM                                [350 words]
   Who visits the Chengdu base, how often, and what actually goes wrong today?
   Evidence: what is the observed inconsistency, and where is it recorded?

2  WHAT WE VALIDATED                                  [350 words]
   What did the pilot measure, over what period, and what was the result?
   Reproducibility: what artefact lets someone else re-run it?

3  GOALS AND SUCCESS METRICS                          [300 words]
   Baseline → target → date, per metric. E.g. visitor-rating consistency,
   content reuse across locations, guide preparation hours.

4  PROPOSED APPROACH                                  [450 words]
   What is built, what reuses the existing displays, signage and headsets,
   what are the interfaces, and what is explicitly out of scope.

5  ALTERNATIVES CONSIDERED                            [400 words]  ← mandatory
   At least two. For example: a written guide standard; a train-the-guide
   programme; a single fixed video. Why was each rejected?

6  RISKS AND GUARDRAILS                               [350 words]
   Content becoming stale; a standardised experience feeling impersonal;
   equipment failure during a visit. Control for each.

7  COMPLIANCE AND DATA                                [250 words]
   TCC classification; DPM reference; model card if AI narration is used;
   where the content is stored and who may see it.

8  COST, RESOURCES, TIMELINE                          [250 words]
   Who builds it, over what window, at what cost — and the decision asked for.
```

## 7. What the document is not

- **Not a slide deck.** If it needs a presenter, it is the wrong artefact.
- **Not six pages because six is the target.** If the decision is small, it is a 1-pager at Gate 1
  and that is the correct answer.
- **Not a form.** A form asks for entries; this asks for an argument.

---

*The 1-pager at Gate 1 and the 6-pager at Gate 4 are the same discipline at two weights: state the
case in prose, match the length to the decision, and let a thin argument look thin.*
