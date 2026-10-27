# ACE reply and call prep

## What they said

**Swayan (ML Manager):** wants a call, with Hatem and Gokulnath included.

**Hatem (ACE Product Owner):** reads the requirement as structuring free text into a formatted
record, notes there is no data extraction from other systems, and suggests **ACE Workspaces** as an
easy way to achieve it.

## What he got right, and the one thing he could not see

He read the requirement correctly. He is also right that nothing in our email asks to extract data
from a system — the SAP idea is a different one.

**What is missing from his picture is that nobody is in the loop at the point where structuring
happens.** A colleague types one paragraph into our form and presses submit. The portal has to have
the JSON back inside that request, to write the record. If a person has to open a workspace, paste
the paragraph and copy the result back, we have added a step to capture rather than removed one —
and capture is the entire problem.

So the single question that decides the route:

> **Can a Workspace be called programmatically, or is it a place a person goes?**

If it can be called, Workspaces is the right answer and better than anything bespoke. If it cannot,
the server-side endpoint in the attached specification is what we need.

---

## The Workspaces screen, and what it settles

`https://ace.slb.com/#/workspace` shows Workspaces as a browser application behind SSO: a sidebar
with New Chat, Workspaces and a Prompt library, and workspaces marked Private.

**That settles half the question and none of the other half.**

**Settled:** the Workspaces *site* cannot be called by our server. It is an interactive SSO session
belonging to a person — redirect, session cookie, MFA, and a second sign-in off the corporate
network. Automating it would mean driving a person's credentials through a UI, which is brittle and
a policy problem of its own.

**Not settled:** whether ACE exposes a separate API with a service credential. A product can have a
web UI and a programmatic surface; the UI being unreachable says nothing about the API.

| Question | Answered by |
|---|---|
| Can our portal call the Workspaces web page? | **No — settled** |
| Is there a non-interactive ACE API with a service credential? | **Only Hatem and Swayan can say** |

### Use it anyway, for a different purpose

Accept the suggestion rather than argue with it. Build the structuring prompt **inside a Workspace**,
tune it until the output is good, and bring two things to the call:

1. **The working prompt**, with the instructions that produce the thirteen fields.
2. **A screenshot** of the same paragraph going in and the structured output coming out.

Then the sentence that changes the conversation:

> "I did what you suggested. Here is a workspace that produces exactly the thirteen fields, and here
> is the output quality. The prompt works. **The only thing missing is that it needs a person in
> front of it.**"

That moves the position from *"the business side ignored our advice"* to *"the advice was taken, and
one step remains"*. It also produces a real asset: **a validated prompt**, which is needed whichever
route is finally approved.

---

## Reply email

**To:** Hatem Abuelenain · **CC:** Swayan Jeet Mishra, Gokulnath, DGM
**Subject:** RE: Spark Lab — happy to take the call; one question on Workspaces

Hi Hatem,

Thanks for reading it properly, and yes — let us take the call. Swayan, Hatem, Gokulnath: I will
send an invite for a slot that suits you.

You have the requirement right: structure free text into an Innovation Record. And you are right
that there is no data extraction from another system in this request — the SAP requirement we may
bring later is a separate idea.

I have spent some time in Workspaces since your note. **It is straightforward to get the structuring
right there**, and I will bring the workspace and its output to the call so we can look at the
quality together rather than describe it.

The gap is narrower than it probably looked in my first email, and it is worth being precise about
it.

**No person is present at the point where the structuring happens.** A colleague types one paragraph
into our form and presses submit. The portal needs the structured JSON back inside that same request
so it can write the record. Workspaces is a place a person goes — which is exactly the problem
capture has today, not the solution to it.

So the one question I cannot answer from the outside:

> **Is there a non-interactive way to call ACE — an endpoint with a service credential that accepts
> the text and returns the structured output — separate from the Workspaces web application?**

If there is, I will use it rather than build anything, and the workspace I have already built gives
us the prompt to run on it. If there is not, then what I need is that route, and the attached page
says precisely what shape it has to be — one page: request body, thirteen fields, a worked example
and an acceptance test.

Either answer moves us forward.

Fifteen minutes with the three of you is enough.

Best regards,
Tang Wei
Spark Lab · CHG Well Construction · WTang4@slb.com

**Attachment:** `ACE-INTERFACE-SPEC.md` as a PDF.

---

## Call prep

### The three people

| Person | Role | What they will care about |
|---|---|---|
| Hatem Abuelenain | ACE Product Owner | adoption, whether ACE is being used for the right jobs |
| Swayan Jeet Mishra | Machine Learning Manager | model quality, evaluation, prompt versioning |
| Gokulnath | unknown | find out in the first minute |

**For Swayan, have the evaluation story ready:** every response is validated against thirteen fields
and four enums in application code, not trusted from the model; the prompt version is stored on the
record so a change in output can be attributed to a change in prompt or model; and a deterministic
engine always sits underneath, so a provider failure degrades quality rather than breaking the form.

### What to bring

- The portal itself, working, and a live submission. **This is the fastest way to kill the
  "use a workspace" suggestion** — they will see that a person never leaves the form.
- The one-page interface specification.
- The Chengdu record with its measured baseline, if numbers come up.

### Three questions to ask

1. **Is there a non-interactive ACE API with a service credential?** Ask it first, before any
   architecture discussion. Do not ask "can a Workspace be called" — the screenshot settles that the
   *site* cannot be. The question is whether a separate programmatic surface exists.
2. **If yes, what does the call look like?** Endpoint shape, auth, whether the schema can be passed
   per request, and latency.
3. **If no, what is the route to a server-side endpoint?** Named owner and rough lead time.

### One thing not to do

**Do not argue that a workspace is unsuitable.** If they suggest it and it turns out to be callable,
they are right. Argue only the specific fact: no human is present at submission time. Let the
demonstration make the point rather than the argument.

### What to listen for

| They say | What it means |
|---|---|
| "Yes, a workspace can be published as an API" | best outcome — use it, do not build |
| "Workspaces is a UI, but there is a separate API route" | second best — take the API route |
| "There is no programmatic access yet" | ask for the route and the lead time in writing |
| "You could copy the output manually" | decline politely; explain the capture problem once, with the demo |

---

## What not to overstate

**Do not claim Workspaces cannot do this.** I have not seen it. The user is providing the ACE library
material, and the answer may well be that it can be called — in which case the right move is to use
it and drop our own spec entirely.
