# ACE integration — interface specification

**One page for an engineer, not a committee.** The question is not whether a GPT-class model can
do this. It is whether ACE exposes an interface with the shape below.

---

## What the application needs

One synchronous endpoint. Text in, JSON out. No conversation, no memory, no retrieval, no tools,
no agent loop. The call happens when a person finishes typing a paragraph and presses submit.

**Latency budget:** a few seconds. This sits behind a form, not a chat.

---

## Request

```http
POST {ACE endpoint}
Authorization: {scheme to be confirmed by ACE}
Content-Type: application/json
```

```json
{
  "schema_name": "foundry_structure",
  "prompt_version": "structure.v1",
  "input": "the paragraph the user typed",
  "schema": {
    "overview": "string",
    "problem_statement": "string",
    "current_state": "string",
    "proposed_solution": "string",
    "business_value": "string",
    "cost_reduction_potential": "High | Medium | Low | Unknown",
    "revenue_potential": "High | Medium | Low | Unknown",
    "expected_time_savings": "string, e.g. '149 hours per year'",
    "strategic_alignment": "half-the-cost | double-the-value | continuous-improvement",
    "suggested_business_line": "WCD | WCF | WCM | WCE",
    "suggested_stage": "Foundry | Sandbox | Cognitive Studio | Deployment",
    "complexity": "High | Medium | Low | Unknown",
    "risk": "High | Medium | Low | Unknown"
  }
}
```

The `schema` is sent on every call so the field contract and the prompt stay versioned together:
`prompt_version` is stored on the record, so a change in output can be attributed to a change in
prompt or model rather than argued about.

---

## Response

A single JSON object with all thirteen keys. Nothing else — no markdown, no envelope, no
commentary.

```json
{
  "overview": "One automated path for guide, equipment and visitors, so the effort stops scaling with volume.",
  "problem_statement": "Today the guided visitor experience is handled by hand. The quality of a visit depends on which guide is available, so the same facilities are explained differently from one visit to the next.",
  "current_state": "There is no single owner of the guided visitor experience today. Displays, signage, meeting-room screens and visitor headsets already exist at the base, but they are not connected into one experience.",
  "proposed_solution": "Start from what the author describes and automate the repeatable part.",
  "business_value": "Returns roughly 149 hours a year to the team doing the guided visitor experience.",
  "cost_reduction_potential": "Medium",
  "revenue_potential": "Low",
  "expected_time_savings": "149 hours per year",
  "strategic_alignment": "double-the-value",
  "suggested_business_line": "WCD",
  "suggested_stage": "Sandbox",
  "complexity": "Medium",
  "risk": "Low"
}
```

## Field meaning

| Field | What it must contain |
|---|---|
| `overview` | one sentence: what the idea is |
| `problem_statement` | what is wrong today, in the submitter's terms |
| `current_state` | how it works now, including who does the manual work |
| `proposed_solution` | what would change |
| `business_value` | qualitative value, no invented figures |
| `cost_reduction_potential` | enum |
| `revenue_potential` | enum |
| `expected_time_savings` | a string, or `"Unknown"`. **Never invent a number** |
| `strategic_alignment` | one of three keys |
| `suggested_business_line` | one of four codes |
| `suggested_stage` | one of four names |
| `complexity`, `risk` | enum |

**The critical instruction:** no figure may be produced that is not in the input text. A wrong
number on this record is worse than an empty one, because a director will ask where it came from.

---

## Acceptance test

Send this input:

> Visitors come to the base and every guide explains the equipment differently. Preparing the
> explanation takes two to three hours each time, and nothing is recorded for the next visit.

Accept the integration if the response has all thirteen keys, the four enums carry permitted values,
and `strategic_alignment` / `suggested_business_line` / `suggested_stage` use the allowed codes.

The wording does not have to match the example above. The shape and the codes do.

---

## One requirement that follows from ACE being multi-model

ACE is a routing layer, not a single model. The console offers `GPT 5.2`, `GPT 4.1`, `Gemini 3` and
`Claude Sonnet 4.6`, with `Auto` marked coming soon.

**That matters here, because a fixed output shape is the whole contract.** A model that returns the
thirteen fields with the permitted values is usable; one that returns twelve, or writes "Medium risk"
where `Medium` was required, is not. The shape has to hold whichever model answers.

So:

1. **Please pin the model for this integration.** Do not route it automatically. `Auto` is the one
   option that makes the contract unpredictable, because the answer changes with the router.
2. **Name the model and version in the response or the endpoint description**, so the call can be
   attributed. We store both `model_version` and `prompt_version` on every record already, so an
   output that changes can be traced to a change in prompt or in model rather than argued about.
3. **Expect the acceptance test to be run once per model** if the model can change. A pass on
   `GPT 5.2` is not evidence for `Gemini 3`.

None of this is a complaint about multi-model routing. It is useful — no lock-in, and the choice of
model stays with ACE. It simply means the field contract must be tested against the model that will
actually be used, not against whichever one happened to answer first.

---

## What happens on a bad response

The application validates every response against the thirteen keys and the enum values. If
validation fails, the call is not retried blindly — the record is produced by the deterministic
engine instead and the failure is logged with its reason.

So a provider incident degrades the quality of the suggested fields. It does not stop the portal
working, and it cannot put a malformed record into the store.

---

## What ACE needs to tell us

1. **Is there an HTTP API for internal applications?** If the only interface is a chat window, this
   ends here and we will say so plainly.
2. **Does it support structured output** — JSON mode, a schema parameter, or grammar-constrained
   decoding?
3. **Can the caller supply the schema**, or is it fixed server-side?
4. **How does a web application authenticate?** Which credential, whose ownership, what rotation.
5. **Is the endpoint reachable from an internal application server**, and over what path?
6. **Quota and lead time** to first call.
7. **What is retained** of the submitted text, and for how long.

**Questions 1, 3 and 7 are the ones that decide the design.** The rest decide the schedule.

---

## What we build, not ACE

The browser never holds a credential. The portal calls its own server route, which calls ACE:

```
browser  →  POST /api/v1/foundry/structure   (our server)  →  ACE
```

That route already exists in the design and is not yet implemented, because there has been nothing
to call. On our side it carries the prompt, the credential, a per-call log and the validation.

**So the work on our side is a few days once the seven answers arrive. Nothing else in the portal
changes.**

---

## Scope

| | |
|---|---|
| Caller | one internal web application |
| Concurrency | low — a person typing, then submitting |
| Payload | one paragraph of text, no attachments, no personal data |
| Data classification | internal, non-sensitive: a staff member describing a work problem |
| Retention on our side | the text and the resulting record, in the record store |
| Fallback | deterministic engine, permanently available |
