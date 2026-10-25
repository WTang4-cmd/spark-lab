# Two emails: ACE approval, and the IT ticket that was parked

---

# Email 1 · ACE — formal approval request

**To:** Hatem Wahba (ACE Product Owner) · Swayan Jeet Mishra
**CC:** DGM
**Subject:** Spark Lab — formal request for evaluation and approval of an ACE integration

Hatem, Swayan,

Sagar Vidhate asked me to send this formally, so here it is.

**What Spark Lab is.** An internal portal for CHG Well Construction. A field engineer describes a
problem in one paragraph; the portal turns it into a structured Innovation Record that then moves
through prioritisation, a six-week experiment, validation and deployment, with each decision
recorded and attributed.

**The integration we are asking you to evaluate.** One REST endpoint. It accepts a paragraph of
free text and returns JSON conforming to a schema we provide. Nothing else — no chat, no retrieval,
no agent, no state.

**Why it matters.** Field engineers will not complete a twenty-field form. If capture requires
structure, participation collapses and the innovation pipeline never fills. The model's job is
narrow: read one paragraph and propose the structured fields. It does not decide, score,
recommend or approve anything.

**Data.** The submitter's own description of a work problem. No personal data, no customer data,
no well data, no attachments. The submitted text and the structured result are stored in the
record. If an external endpoint cannot be approved, our design already supports an on-premises
model at the same seam.

**What we are asking for:**

1. Evaluation of the requirement, and a decision on whether ACE can support it.
2. If yes, an indication of which access route and what lead time we should plan for.
3. If no, a named reason, so we can decide between an on-premises fallback and deferring capture.

**Where it stands.** The portal works end to end today without the model — a deterministic engine
produces the structured fields. The integration improves the quality of capture, it does not gate
the rest of the system.

Happy to walk through it in fifteen minutes if that is faster than a written exchange.

Best regards,
Tang Wei
Spark Lab · CHG Well Construction

---

# Email 2 · IT — the ticket that was parked

**To:** the assigned group on INC014384827 — **Identity Platforms – Saviynt / IAM**
**CC:** the analyst who closed it back to me, and your DGM if you want weight
**Subject:** INC014384827 — one question remains unanswered; please reassign to an engineer

Hello,

This ticket was raised three days ago and has not yet received a technical answer. I would like
to keep it moving with a written record, so everything below is on the ticket.

**The one question.** The ticket asks a single thing:

> Which SSO / OIDC registration do internal web applications use here, and how do I request one?

That has not been answered. The response I received explained how to reach the service desk by web
chat or phone, and closed with "if the issue is already resolved, let us know so that we can close
the incident." The issue is not resolved, and the question was not answered.

**On the availability note.** The ticket records "1 no respond" against a mobile number. I am at my
desk, on Teams and on email every working day. A single call to a mobile is not a reasonable
attempt to reach someone who has an open ticket with you, and I cannot act on a call I did not
receive. **Please correspond in writing on this ticket.** I will answer within one working day.

**On remote assistance.** The ticket shows Quick Assist enabled on two devices — SLB-12G4V04 and
SLB-B4PWXYZ. I did not request remote support and the request does not need it. Please disable it
and do not enable it again without asking me first.

**What I need, specifically.** Any one of these would move this forward:

1. The name of the registration used by an existing internal web application, so I can request the
   same thing.
2. The catalogue item to raise for an application registration, if this ticket type was wrong.
3. A named engineer to speak to for ten minutes — I can work with whatever they tell me.

**Routing.** The ticket was auto-classified to "Identity Platforms – Saviynt / IAM" with 54%
confidence, which suggests the classification may be a guess. If this is the wrong group, please
reassign rather than leaving it with me.

**What I am not asking for.** Not a new identity provider. Not user provisioning. Not a
hand-built integration. I am asking to consume something that already exists, and I will build the
redirect, the session and the role mapping myself.

**On status.** Please keep this in progress. If a question is genuinely outstanding from me, say
what it is and I will answer it the same day. Please do not move it to awaiting-customer in place
of an answer.

Best regards,
Tang Wei · CHG Well Construction · WTang4@slb.com

---

# Before you press send

**Look up the two ACE addresses in the directory.** I will not guess an email format.

**Find the DGM's address** for the CC on email 1.

**Search ESM for an IAM-specific catalogue item** before sending email 2. If one exists, raising it
directly is worth more than arguing with the general desk. Search "application registration",
"identity", "SSO", "Saviynt".

**Attach nothing to either email.** Both asks are answerable in writing.

---

# Why email 2 is written that way

The pattern in your ticket is recognisable: the desk contacts you on Teams or by phone, then
records that you were unavailable, which moves the ticket to awaiting-customer and resets its
clock. The answer never comes, and the ticket looks like it is waiting on you.

Four things in the email close that route:

**It asks for correspondence in writing.** A phone call leaves no record and creates the
"unavailable" note. Writing creates one.

**It states the unanswered question verbatim.** So "we responded" cannot stand in for "we
answered".

**It offers three acceptable answers.** Any one closes it. A vague reply cannot.

**It asks for a named engineer.** A person owns the problem; a queue does not.

The remote-assistance paragraph is there because Quick Assist was enabled on two of your devices
without a request. That is worth correcting in writing whether or not it was deliberate.
