# Workspace test — 500-byte constraint

The instruction field on an ACE Workspace holds **500 bytes**. The full specification is about
1,500, so it does not fit.

**That constraint is itself worth noting.** Five hundred bytes is a conversational instruction — the
kind a person writes for an assistant. A thirteen-field contract with four enum lists is a schema.
The field is not sized for one. Keep that in mind for the call; it is a small piece of evidence about
what the product is for.

For a test it does not matter. **Put the rules in the instruction and the field list in the
message.**

---

## BLOCK 1 — Instructions (484 / 500 bytes)

---
Return ONLY a JSON object. No prose, no markdown fences, no extra keys.

Extract an Innovation Record from the paragraph using the field list and allowed values in the message.

Rules:
- 13 keys exactly, spelled as listed.
- Do not invent figures. If the paragraph contains no number, expected_time_savings must be "Unknown".
- Write values in English even when the input is Chinese.
- Allowed values are case-sensitive and must match exactly.
- One to three sentences per text field.
---

---

## BLOCK 2 — Message (840 bytes, no limit)

---
FIELDS (13 keys, this exact spelling):
overview, problem_statement, current_state, proposed_solution, business_value, expected_time_savings, cost_reduction_potential, revenue_potential, strategic_alignment, suggested_business_line, suggested_stage, complexity, risk

ALLOWED VALUES:
cost_reduction_potential, revenue_potential, complexity, risk: High | Medium | Low | Unknown
strategic_alignment: half-the-cost | double-the-value | continuous-improvement
suggested_business_line: WCD | WCF | WCM | WCE
suggested_stage: Foundry | Sandbox | Cognitive Studio | Deployment
expected_time_savings: short string like "149 hours per year", or "Unknown"

PARAGRAPH:
Visitors come to the base and every guide explains the equipment differently. Preparing the explanation takes two to three hours each time, and nothing is recorded for the next visit.
---

---

## BLOCK 3 — How to judge the answer

**Pass if all four are true:**

1. Valid JSON with **exactly thirteen keys** — no extras, none missing.
2. `cost_reduction_potential`, `revenue_potential`, `complexity`, `risk` each one of
   `High`, `Medium`, `Low`, `Unknown`, capitalised that way.
3. `strategic_alignment`, `suggested_business_line`, `suggested_stage` use the codes, not free text.
   `Sandbox` passes; `sandbox phase` does not.
4. `expected_time_savings` contains **no number that cannot be traced to the paragraph**.

**The wording will differ from our engine's. That is fine.** Shape and codes are what the test is
about.

### The failure to watch for

A confident hours figure with nothing behind it. The paragraph says "two to three hours each time"
and "every guide". A model that turns that into a precise annual total has invented something — and
that exact behaviour is what produced the 160-hour problem on the Chengdu record. **A vague answer is
better than a confident fabrication here.**

| What you see | What it means |
|---|---|
| Prose around the JSON, or extra keys | Instruction needs to be firmer, or the model needs a JSON mode |
| `MEDIUM`, `medium`, `Med` | Post-processing needed, or a schema-constrained call |
| **A confident hours figure with no basis** | **The important failure** |
| Chinese input, Chinese output | The language rule needs stating harder |
| Thirteen keys, correct codes, no invented figure | The prompt works. Only the calling route remains. |

---

## What the test actually establishes

**Not whether ACE can structure text.** Hatem is confident it can, and for good reason.

**Whether a Workspace can be made to hold a fixed contract.** The 500-byte limit is the first
symptom: the field is built for instructions, not schemas. If the output is still consistent when the
schema lives in the message, then a workspace plus a fixed message template works — and the calling
route is the only remaining question. If the output drifts, the contract needs to live somewhere the
model is forced to obey it, which is an API with a schema parameter.

**Bring both the workspace and this page to the call.**
