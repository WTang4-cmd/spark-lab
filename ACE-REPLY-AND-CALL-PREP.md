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

## Reply email

**To:** Hatem Abuelenain · **CC:** Swayan Jeet Mishra, Gokulnath, DGM
**Subject:** RE: Spark Lab — happy to take the call; one question on Workspaces

Hi Hatem,

Thanks for reading it properly, and yes — let us take the call. Swayan, Hatem, Gokulnath: I will
send an invite for a slot that suits you.

You have the requirement right: structure free text into an Innovation Record. And you are right
that there is no data extraction here. The SAP requirement we may bring later is a separate idea —
this one only needs the structuring.

One distinction I should have made clearer, because it decides whether Workspaces fits.

**No person is in the loop at the point where the structuring happens.** A colleague types one
paragraph into our form and presses submit. The portal needs the structured JSON back inside that
same request so it can write the record. If someone has to open a workspace, paste the paragraph and
copy the result back, we have added a step to capture rather than removed one — and capture is the
whole problem we are trying to solve.

So the question I could not answer from outside is:

> **Can a Workspace be called programmatically — an endpoint that takes the text and returns the
> structured output — or is it a place a person goes?**

If it can be called, Workspaces is exactly the right route and I would much rather use it than
build anything bespoke. If it cannot, then what I need is the server-side endpoint, and the attached
page says precisely what shape it has to be. It is one page: the request body, thirteen fields, a
worked example and an acceptance test.

Either answer moves us forward. I would genuinely prefer "use Workspaces, here is how to call it".

Fifteen minutes with the three of you is enough.

Best regards,
Tang Wei
Spark Lab · CHG Well Construction · WTang4@slb.com

**Attachment:** `ACE-INTERFACE-SPEC.md` as a PDF, or pasted into the body if they prefer.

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

1. **Can a Workspace be called programmatically?** Ask it plainly, first, before any architecture
   discussion. Everything else follows from the answer.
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
