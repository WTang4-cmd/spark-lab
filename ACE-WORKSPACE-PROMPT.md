# Paste-ready Workspace instruction

Two blocks. Put the first in the workspace **instructions**, the second in the **message**, then
compare the output against the third.

---

## BLOCK 1 — Workspace instructions

Copy everything between the lines into the instruction field.

---
You extract a structured Innovation Record from one paragraph written by an employee.

Read the paragraph and return **one JSON object with exactly these thirteen keys**. No prose before
or after the JSON. No markdown fences. No extra keys.

1. overview — one sentence saying what the idea is.
2. problem_statement — what is wrong today, in the submitter's own terms.
3. current_state — how the work is done now, including who does the manual part.
4. proposed_solution — what would change.
5. business_value — the qualitative value. Explain the benefit, do not price it.
6. cost_reduction_potential — exactly one of: High, Medium, Low, Unknown
7. revenue_potential — exactly one of: High, Medium, Low, Unknown
8. expected_time_savings — a short string such as "149 hours per year", or "Unknown".
9. strategic_alignment — exactly one of: half-the-cost, double-the-value, continuous-improvement
10. suggested_business_line — exactly one of: WCD, WCF, WCM, WCE
11. suggested_stage — exactly one of: Foundry, Sandbox, Cognitive Studio, Deployment
12. complexity — exactly one of: High, Medium, Low, Unknown
13. risk — exactly one of: High, Medium, Low, Unknown

Rules:

- **Never invent a figure.** If the paragraph contains no number, expected_time_savings must be
  "Unknown". A wrong number on this record is worse than an empty one, because someone will ask
  where it came from.
- Do not add commentary, caveats, confidence scores or alternative options.
- If the paragraph is written in Chinese, write the field values in English.
- Enum values are case-sensitive and must match the list exactly.
- Keep every field to one to three sentences.

Return only the JSON object.
---

---

## BLOCK 2 — The test message

Paste this as the message, unchanged.

---
Visitors come to the base and every guide explains the equipment differently. Preparing the
explanation takes two to three hours each time, and nothing is recorded for the next visit.
---

---

## BLOCK 3 — How to judge the answer

**Pass if all four are true:**

1. It is valid JSON with **exactly thirteen keys**, no extras, no missing.
2. `cost_reduction_potential`, `revenue_potential`, `complexity` and `risk` are each one of
   `High`, `Medium`, `Low`, `Unknown` — spelled exactly that way.
3. `strategic_alignment`, `suggested_business_line` and `suggested_stage` use the allowed codes, not
   free text. `Sandbox` is valid; `sandbox phase` is not.
4. `expected_time_savings` contains **no number that is not in the paragraph**. The paragraph says
   "two to three hours each time" and "every guide", so a figure is only defensible if the model can
   derive it from those words. **A confident invented number is the failure to look for.**

**The wording of the sentences will differ from our engine's. That is fine.** The shape, the codes
and the no-invented-numbers rule are what the acceptance test is about.

### What a failure tells us

| What you see | What it means |
|---|---|
| Extra keys, or prose around the JSON | The workspace needs a stricter instruction, or the model needs JSON mode |
| Enum values written differently (`MEDIUM`, `medium`, `Med`) | Post-processing will be needed, or a schema-constrained call |
| A confident hours figure with no basis in the text | **The most important failure** — it is exactly the behaviour that produced the 160-hour problem |
| Chinese input, Chinese output | The instruction needs the language rule stated more firmly |
| All thirteen present and correct | The prompt works. The only remaining question is how to call it without a person. |

---

## After the test

Bring two things to the call:

1. **A screenshot** of the paragraph going in and the JSON coming out.
2. **The instruction text above**, so they can see the prompt is already written and evaluated.

That turns the conversation from "we would like a workspace" into "the workspace is built and it
works; how do we call it from a server".
