# Reply to ACE — ready to send

**To:** Hatem Abuelenain
**CC:** Swayan Jeet Mishra · Gokulnath · [DGM]
**Subject:** RE: Spark Lab — Workspaces test done, one question remains
**Attachment:** `ACE-INTERFACE-SPEC.md`, printed to PDF

---

Hi Hatem,

Yes to the call — I will send an invite. Swayan, Gokulnath, good to have you on it.

**I took your suggestion.** I built a workspace with the structuring instructions and ran a real paragraph through it — a description of the guided visitor experience at our Chengdu base. What came back:

- all thirteen fields present, spelled correctly
- the four grade fields carry valid values, capitalised as specified
- the three code fields use the allowed codes rather than free text
- no prose around the JSON

So the structuring itself is settled. You were right that a workspace can do it, and I would rather say so than have argued about it.

**One result deserves your attention.** The paragraph says a guide spends "two to three hours each time" and that nothing is recorded for the next visit. Our own deterministic engine turns that into **"149 hours per year"** — it silently assumes a visit frequency in order to annualise. The workspace returned **"2 to 3 hours per visit"**. It quoted the source instead of inventing a rate.

That matters more than it sounds. A director looking at 149 will ask where it came from, and the honest answer is that we guessed the frequency. Your model declined to guess, in a field where guessing is the most damaging thing it could do. **That is better than what I had.**

For completeness, one difference that is not a problem: it chose `continuous-improvement` where our engine chose `double-the-value`. In our flow the submitter selects the alignment, so the model's answer there is advisory either way.

**What remains is one thing, and it is not about quality.**

Nobody is present at the point where the structuring happens. A colleague types a paragraph into our portal's form and presses submit. The portal needs the JSON back inside that same request, so it can write the record and move on. A workspace is a place a person goes — which is exactly the capture problem, not the solution to it.

So the question I still cannot answer from outside:

> **Is there a non-interactive way to call ACE — an endpoint authenticated with a service credential, that accepts the text and returns the structured output — separate from the Workspaces web application?**

If there is, I will use it. The workspace and the prompt already exist, so the work on my side is the server route and nothing else. If there is not, then that route is what I am asking for, and the attached page says precisely what shape it needs to be — one page: the request body, the thirteen fields with their permitted values, a worked example and an acceptance test.

Either answer is a good outcome for the call. I would genuinely prefer "here is how to call it" over anything bespoke.

Fifteen minutes with the three of you is enough.

Best regards,

Tang Wei
Spark Lab · CHG Well Construction
WTang4@slb.com

---

## Before you send

**Fill in the three things marked in bold brackets:** the DGM's address in CC, and nothing else — the body is complete.

**Print the spec to PDF** if a PDF is expected, or paste the *Request* and *Acceptance test* sections into the body if attachments get filtered. Those two sections are enough for an engineer to judge it.

**Do not remove the paragraph about 149 versus "2 to 3 hours".** It is the strongest thing in the email. It says the model was more careful than our own code, which is rare to be able to say honestly — and it reframes the whole conversation from "give me access" to "here is evidence, help me connect it".

## What changed from the earlier draft

**The earlier draft asked whether a Workspace can be called.** The screenshot settled that the Workspaces *site* cannot be — it is an interactive SSO session belonging to a person. Asking it now would invite the same advice again. The question is narrower: whether a **separate** programmatic surface exists.

**The earlier draft did not mention the test.** It does now, because doing what was suggested is worth more than any argument about it.

## If they answer

| They say | What to do |
|---|---|
| "Yes, here is the endpoint and the credential process" | Ask for the auth model and the lead time; the server route is a few days |
| "Workspaces can be published as an API" | Ask for the exact call shape; use it, drop our spec |
| "There is no programmatic access yet" | Ask for the route and a date **in writing on the ticket**, and say plainly that voice and capture stay blocked until then |
| "You can copy the output manually" | Decline once, calmly, with the sentence about nobody being present at submission |

## Something to say on the call, if it helps

> "I am not asking ACE to build anything for me. I am asking to be a consumer of what you already run."

That is true, it is the whole ask, and it removes the usual objection before it is raised.
