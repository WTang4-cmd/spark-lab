# IT ask · SSO for Spark Lab

**One ask**: let the portal sign people in, so a decision record carries a real name instead of
a typed one.

Three ways to send it, depending on who you can reach. **The ticket is the one to use today.**

| Route | When to use it | Section |
|---|---|---|
| **ESM ticket** | the default — starts a queue clock | §2 |
| **Email** | if a person is already in the conversation | §3 |
| **Ask a person first** | always worth ten minutes before the ticket | §4 |

---

## 1 · The ask, in one paragraph

Spark Lab records who decided what. It cannot, because nobody is signed in: the person scoring a
record types their own name into a box. That is a self-declaration, not an audit trail.

We want to consume the SSO that internal web apps already use here. Not a new identity system, not
user provisioning, not anything built for us. A registration and two claim names.

---

## 2 · ESM ticket — paste blocks

Open `esm.slb.com`. Paste in this order.

**Catalogue search terms**, in order: `application access` · `identity and access management` ·
`SSO` · `single sign on`. If nothing matches, raise a general IT request — the description carries
the ask either way. Do not spend more than a minute searching.

**Short description**

```
Internal web app - standard SSO integration and app registration
```

Do not put "new system" or "new platform" in the title. That routes to a different queue with a
different approver, and this is not a new system — it is asking to consume an existing one.

**Description**

```
I have built a small internal web tool for CHG Well Construction. It captures ideas and records
the decisions made on them, so that each decision carries the name of the person who made it.

It currently has no sign-in. Every name is typed in by hand, which means a decision is
self-declared rather than attributed. That is the only thing stopping it from being usable.

I would like to integrate the standard SSO that internal web applications use here. I am not
asking for anything to be built for me - I am asking to be a consumer of whatever already exists.

Specifically:

1. Which SSO / OIDC registration internal web apps use here, and how to request one.
2. The claim names for the user's email and display name.
3. How internal applications are registered as an identity - whether as an app registration, a
   service account, or something else - and who becomes the accountable owner.
4. Whether there is a standard hosting option for a small internal app on an SLB-managed server.

Item 3 matters most. It is the question my own organisation asks and I cannot answer: whose system
is this? Any internal tool needs a registered identity and a named owner. I am asking what the
standard is, not for an exception.

What I will do myself: the application, its front end, the redirect URI handling, the session, and
the role mapping from the signed-in identity.

What I cannot answer myself: which registration to use and who approves it, whether an app on an
SLB-managed server may reach the identity endpoint, and what the owner field should contain for a
tool built by a business function rather than by IT.

This is not urgent. It blocks one capability, not the work.
```

**Urgency / Impact** — `4 - Low` for both. It genuinely is low: nothing is broken and nothing is
in production.

**Category** — `Identity and Access Management`, or failing that `Software > Access request`.

**Attachments** — none. Do not attach the application or any project material. This is a question
about a standard, and attachments invite a review you are not ready for.

---

## 3 · Email version

For when a person is already in the conversation rather than a portal.

**Subject:** Spark Lab (CHG Well Construction) — request for the standard SSO registration

Hello,

I am building an internal portal for CHG Well Construction. It captures ideas, runs them through
prioritisation and a six-week experiment, and records each decision with the person who made it.

**The problem:** a decision record is only worth something if the name on it is real. Today there
is no sign-in, so the person scoring a record types their own name into a box. That is a
self-declaration, not an audit trail, and it is the part of the design I cannot finish without you.

**What I need:** the standard SSO for an internal web application, so that when a colleague opens
the portal their identity is attached to everything they do.

Please point me at **whatever the standard internal pattern is**, and the registration it uses. I
do not need anything built for this — if a standard pattern exists, and I assume it does because
every internal tool signs people in somehow, I would like to be a consumer of it.

| Item | Detail |
|---|---|
| Protocol | OIDC / SAML, whichever is standard here |
| Claims needed | the user's email (UPN) and display name |
| Claims nice to have | group or role membership, if groups already exist per business line |
| Where it lands | a single authenticated identity on each request |
| Hosting | an SLB-managed server, not a laptop, once approved |

**What I am not asking for:** no new identity provider, no directory, no provisioning from your
side.

I control the app and the service, so the redirect URI, session handling and role mapping are mine
to build. I only need the registration and the claim names.

Happy to walk through it in ten minutes if that is faster.

---

## 4 · Before the ticket: ask a person

Ten minutes on Teams usually beats a ticket that gets routed twice. In order of what actually works:

**① Ask who owns an existing internal tool.** Not "can I have SSO" — "which internal app do you
know of, and who owns its sign-in?" Whoever answers knows the pattern and can say it in one line.

**② Your local IT business partner.** They cannot approve it, but they know who does.

**③ ACE** — already in contact about the AI endpoint (see `IT-RESPONSE-ACE.md`). They do not own
identity, but they know how internal tools get connected.

**④ Escalate through the sponsor** — only if the first three fail. If a business director says
"this should exist", the ticket moves. As a request from one person it will sit.

---

## 5 · Do not say

| Don't | Why |
|---|---|
| "new platform", "new system" | different queue, different approver |
| "copy the one in another region" | make it about the standard, not about another team |
| "urgent" | it is not; it blocks one capability |
| "I built it myself" | invites a review of how, which is not the question |

**On the second one specifically.** Citing another region's implementation looks like leverage and
behaves like a liability — it invites a copying conversation and buys nothing. The ask works
perfectly well without it: *what is the standard here* is an ordinary question, because every
internal tool has to sign people in somehow. Knowing a precedent exists is useful because it tells
you the thing is possible. That does not mean citing it.

---

## 6 · What to expect

Most likely first reply is a **form**: an application registration request. That is a good sign —
it means the pattern exists and you are inside it.

Two fields will need a real answer:

| Field | What to put |
|---|---|
| Owner | yourself, until a business sponsor is named |
| Hosting | "an SLB-managed server, location to be agreed" |

If they ask what the app does, one sentence: *it records who decided what, and what they decided
on.*

---

## 7 · What this does not do

**It does not get the project sponsored.** IT can tell you how to sign people in. It cannot say
whose system this is. That answer has to come from inside the business.

So the order that works is: demo → sponsor says "this should exist" → then ask IT with a business
need attached. Asking first is not wrong, and the ticket should still go now because it starts the
clock — but do not expect it to solve the sponsorship question.

---

## 8 · Track it

```
Ticket: ____________________   opened: __________
```

---

## 9 · In the demo

At the scoring panel, say it before it is asked:

> *"These names are typed in today, because there is no sign-in yet. That is the one piece I need
> from IT."*

Said first, it reads as a known limitation being managed. Asked as a question, it reads as a gap.
