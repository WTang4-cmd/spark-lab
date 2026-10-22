# ESM ticket · paste sheet

Open `esm.slb.com`, then paste from the blocks below in this order. Nothing here needs editing
except the owner question at the end.

---

## 1 · What do you need help with

Search the catalogue for any of these, in this order:

```
application access
identity and access management
SSO
single sign on
```

If nothing matches, request a **general IT request** and put the text in the description. Do not
spend more than a minute searching — the description carries the ask either way.

---

## 2 · Short description

```
Internal web app - standard SSO integration and app registration
```

---

## 3 · Description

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

---

## 4 · If there is an urgency or impact field

```
Urgency:  4 - Low
Impact:   4 - Low
```

It genuinely is low: nothing is broken, and nothing is in production.

---

## 5 · If there is a category field

```
Identity and Access Management
```

Failing that:

```
Software > Access request
```

---

## 6 · If there is an owner or business contact field

```
Business unit:  CHG Well Construction
Business contact: <your name>
Manager:        <your manager>
```

---

## 7 · Attachments

**None.** Do not attach the application or anything from the project. It is a question about a
standard, and attachments invite a review you are not ready for.

---

## What to expect

Most likely first reply is a **form**: an application registration request. That is a good sign —
it means the pattern exists and you are inside it.

Two fields on that form will need a real answer:

| Field | What to put |
|---|---|
| Owner | yourself, until a business sponsor is named |
| Hosting | "an SLB-managed server, location to be agreed" |

If they ask what the app does, answer in one sentence: *it records who decided what, and what they
decided on.*

---

## After you send it

Note the ticket number here so it can be tracked:

```
Ticket: ____________________   opened: __________
```
