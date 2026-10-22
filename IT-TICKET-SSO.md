# IT ticket · SSO for an internal web application

Copy the fields below into the service ticket. Keep it short — the desk triages in seconds, and
a long ticket gets parked.

---

## Short description (the title field)

```
Internal web app — standard SSO integration and app registration
```

**Do not write "new system" or "new platform" in the title.** That routes to a different queue
with a different approver. You are asking how to *consume* something that already exists.

---

## Description

```
I have built a small internal web tool for CHG Well Construction. It captures ideas and records
the decisions made on them, so each decision carries the name of the person who made it.

It currently has no sign-in. Every name is typed in by hand, which means a decision is
self-declared rather than attributed. That is the only thing stopping it from being usable.

I would like to integrate the standard SSO that internal web applications use here. I am not
asking for anything to be built for me — I am asking to be a consumer of whatever already exists.
```

---

## What I am asking for

```
1. Which SSO / OIDC registration internal web apps use here, and how to request one.
2. The claim names for the user's email and display name.
3. How internal applications are registered as an identity — whether as an app registration, a
   service account, or something else — and who becomes the accountable owner.
4. Whether there is a standard hosting option for a small internal app on an SLB-managed server.
```

**Item 3 is the one that matters most.** It is the question I get asked by my own organisation and
cannot answer: *whose system is this?* Any internal tool needs a registered identity and a named
owner. I am asking what the standard is, not for an exception.

---

## What I will do myself

```
- The application and its front end. I control both.
- The redirect URI handling and the session.
- The role mapping from the signed-in identity to what the person is allowed to do.
- Loading the app onto whatever host you tell me is appropriate.
```

---

## What I cannot answer myself

```
- Which registration to use, and who approves it.
- Whether an app running on an SLB-managed server is permitted to reach the identity endpoint.
- What the accountable owner field should contain for an internal tool built by a business
  function rather than by IT.
```

---

## Do not say in the ticket

| Don't | Why |
|---|---|
| "new platform", "new system" | routes to a different queue and a different approver |
| "copy the one in another region" | make it about the standard, not about another team |
| "urgent" | it is not urgent; it is blocking one specific capability |

---

## If the first response is a form to fill in

That is a good sign — it means the pattern exists. Fill it in and answer only what is asked
for. The two fields that will need real thought are **owner** and **hosting**.

---

## What this ticket does not do

**It will not get the project sponsored.** IT can tell you how to sign people in; it cannot say
whose system this is. That answer has to come from inside the business — which is what the demo
is for.

Send this ticket regardless. It costs nothing, it starts a queue clock, and when the sponsor
question is answered you will already know the technical path.
