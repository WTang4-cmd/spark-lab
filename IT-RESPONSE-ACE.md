**Subject:** Spark Lab — business requirement and intended use case

Hello,

Thanks for coming back on this. Here is the business requirement and the intended use
case, and — more usefully — the exact technical ask, which is deliberately small.

## 1. What the tool is

Spark Lab is an internal portal for CHG Well Construction. A colleague describes a
problem or an idea in one paragraph. The portal turns that paragraph into a structured
Innovation Record, which then moves through prioritisation, a six-week experiment,
validation, productisation, deployment and benefit realisation — with each decision
recorded, attributed and auditable.

It is **in development**, not in production. It will be hosted on an SLB-managed server.
A colleague runs a test instance today so the workflow can be reviewed.

## 2. The business requirement

**Field engineers will not fill in a twenty-field form, and they should not have to.**

The problem we are solving is capture: ideas currently arrive as an email, a slide, or a
sentence in a meeting, and are lost or re-typed later. Requiring a structured submission
guarantees low participation and poor data.

So the portal asks for **one free-text paragraph** and does the structuring itself. Without
that step the portal is a form nobody fills in; with it, the barrier to contributing is a
paragraph.

## 3. The intended use case

```
Colleague types one paragraph  →  language model  →  13 structured fields  →  submitter
   (their own words)                (schema-bound)     in the submitter's      reviews and
                                                         own words              corrects
```

**The model does not decide anything, recommend anything, or score anything.** It
reorganises the submitter's own text into fields: overview, problem statement, current
state, proposed solution, expected value, cost/revenue potential, time savings, strategic
priority, business line, stage, complexity and risk.

Every field is then shown to the submitter, who can edit any of them. Nothing is stored
until they are content with it, and their corrections are what the review panel sees.
All grading and all gate decisions happen afterwards, in ordinary rules code, and are
made by named people — never by the model.

**Volume:** roughly `[FILL IN: e.g. 20–50 submissions per month]` at full adoption.
**Latency tolerance:** seconds, not milliseconds. This is a form, not a live system.

## 4. What we are asking ACE for

**One thing:** a REST endpoint that accepts text and returns **JSON conforming to a schema
we supply**.

If ACE can do that, all we need is the **endpoint base URL and the authentication
method**. We are not asking for an agent, a framework, a platform, a pilot programme or a
new tool — we are asking for a model endpoint. Our client already speaks the OpenAI-style
`chat/completions` contract and also supports Azure OpenAI Structured Outputs, so either
would work as-is.

**If an external endpoint cannot be approved**, our design also supports an on-premises
model server (Ollama, vLLM or similar). That path keeps everything inside the estate. We
would rather know which of the two is available than assume either.

**Two questions we have not been able to answer internally:**

1. Is the restriction on **AI suppliers**, or on **data leaving the company**? The answer
   determines whether we need an external endpoint at all.
2. Can ACE return **structured JSON against a schema**? If it can only return free prose we
   would have to parse it, which is exactly the fragility we are trying to remove.

## 5. Data handling

**What is sent:** the submitter's own paragraph describing a problem. It contains no
customer data, no well or field data, no personal data, and no controlled technical
detail. Typically two to five sentences about a workflow that is slow or manual.

**What comes back:** the same content, reorganised into named fields. No new facts are
introduced, and nothing is scored.

**What is stored:** the paragraph, the structured fields and any submitter corrections, in
the portal's own record store on an SLB-managed server.

## 6. Controls already in place

These are built and enforced in code, not aspirational:

- **Model card (I6)** — an AI component cannot pass productisation without a model card,
  and a card older than 180 days is rejected. Missing fields are named explicitly.
- **Egress assessment (I8)** — any flow of content to a service outside the SLB estate
  requires a recorded assessment. The client reports per provider whether content leaves
  the estate, and returns **"unconfirmed"** rather than asserting safety where it cannot
  guarantee it.
- **Trade compliance (I7)** — no export activity, **including beta testing**, precedes a TCC
  classification. We are not treating this pilot as exempt.
- **A permanent deterministic fallback.** The rules-based implementation stays in the
  product. If the model endpoint is unavailable, the portal degrades to it rather than
  failing. This is why we can adopt a model endpoint without becoming dependent on it.

## 7. Why we are asking now, with evidence

We built the structuring ourselves first, without AI, to see how far rules would get. They
get a fair distance and then fail in a specific way that matters:

> A description of a visitor experience at the Chengdu base was summarised as drilling
> procedural guidance for rig crews, and a figure the author had stated was replaced with
> an invented one.

The submitter can correct every field, and the correction is recorded — but the corrected
output is still wrong to begin with, and we would rather it were right.

## 8. What we need from you to proceed

1. Whether an **external model endpoint** is permissible for this data, or whether we
   should plan for **on-premises**.
2. If external: the **base URL and authentication method**.
3. Whether ACE can return **structured JSON against a supplied schema**.

Happy to walk anyone through the portal if that is easier than reading this. Thank you.

`[YOUR NAME]`
`[ROLE] · CHG Well Construction`
