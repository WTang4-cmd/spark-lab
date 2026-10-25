# Two emails: ACE approval, and the IT ticket that was parked

---

# Email 1 · ACE — formal approval request

**To:** Hatem Wahba (ACE Product Owner) · Swayan Jeet Mishra
**CC:** DGM
**Subject:** Spark Lab — request to integrate ACE, and what it gives ACE back

Hatem, Swayan,

Sagar Vidhate asked me to put this in writing. I have tried to make it worth your ten minutes by
saying what is in it for ACE, not only what we need.

## What Spark Lab is

An internal portal for **the whole of Well Construction** — the field, supervisors, leaders,
sales, PSD, line management. They share one problem: a good idea arrives in a meeting or an email
and is lost. The portal gives it a record, a priority, a six-week test and a decision trail.

## What we are asking ACE for

**One endpoint.** Text in, structured JSON out, against a schema we provide. No chat, no
retrieval, no agent, no state. The model reads one paragraph and proposes the fields. It does not
decide, score or approve anything.

## Why this is worth ACE's time

**Every idea from every layer of WEC becomes an ACE call.** A leader at a review, a supervisor
flagging a delay, sales relaying what a customer keeps asking for, a PSD engineer describing a
recurring failure — all capture, all routed here. Your team is working to get internal AI adopted
across the business; this is a standing channel into a business function, not another pilot.

**It gives you a reference deployment.** Demos are common. A business unit running an internal
product on ACE, in its own workflow, is not. Use it as you like.

**It uses the AI SLB has already funded.** Every submission here is a call that does not go to an
external model. The alternative for us is a third-party provider — per-call cost, plus an approval
path ACE does not need.

**It keeps the data inside.** The text is a staff member describing a work problem. On the SLB
estate there is no egress assessment, no third-party review, no new contract — which removes the
largest source of delay on our side and of risk on yours.

**It is evidence from operational text, not an IT use case.** If ACE performs on this, you have a
class of use case, not one application.

## The honest limitation

This is early: one record in the system today, and the portal runs without the model because a
deterministic engine produces the fields. I am not promising volume — I am asking whether ACE is
the route when it arrives.

## What I am asking you to decide

1. Whether ACE can support this requirement.
2. If yes, which access route and what lead time to plan for.
3. If no, a named reason — so I can choose between an on-premises fallback and deferring capture.

Fifteen minutes on Teams is enough if that is easier than writing. Happy to show the portal.

Best regards,
Tang Wei
Spark Lab · CHG Well Construction · WTang4@slb.com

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

**Before sending, check one thing in the email above: "the marginal spend is zero" is true only if
ACE is funded centrally rather than charged back per call. If your organisation charges ACE usage
to the requesting function, soften that line to "already funded" and drop the cost claim.**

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
