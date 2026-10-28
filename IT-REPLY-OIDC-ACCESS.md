# Reply to IT — the process page does not open

**Findings first, because they change what to send.**

1. The tracking link resolves to:
   `https://wiki.slb.com/spaces/DirectoryServices/pages/497124825/OIDC+Single+Sign-On+SSO+Flow`
2. That page is gated by the **ZT - Confluence** enterprise application, and the account
   `WTang4@slb.com` is not assigned to it:

> **AADSTS50105**: Your administrator has configured the application ZT - Confluence
> (fd66a2a1-fa3c-408b-95e2-b566512469b9) to block users unless they are specifically granted
> ('assigned') access to the application. The signed in user 'WTang4@slb.com' is blocked
> because they are not a direct member of a group with access, nor had access directly
> assigned by an administrator.

**Verify once in your own browser before sending.** If it opens there, this is a session
problem in the tool that tested it and the email below is wrong. If it shows the same
AADSTS50105, send it.

---

## The email

**Subject:** RE: INC014384827 — the OIDC process page returns AADSTS50105 for me

Hello,

Thank you for the pointer. I tried to follow the process but the page does not open for me:

`https://wiki.slb.com/spaces/DirectoryServices/pages/497124825/OIDC+Single+Sign-On+SSO+Flow`

The error is:

> AADSTS50105: Your administrator has configured the application ZT - Confluence
> (fd66a2a1-fa3c-408b-95e2-b566512469b9) to block users unless they are specifically granted
> ('assigned') access to the application. The signed in user 'WTang4@slb.com' is blocked
> because they are not a direct member of a group with access, nor had access directly
> assigned by an administrator.

So I cannot read the process you pointed me at. Either of these would unblock me:

1. Assign my account (WTang4@slb.com) to the ZT - Confluence application, or
2. Paste the relevant section of that page into this ticket.

I would genuinely rather follow the documented process than ask questions it already answers.

**One question while I have you**, because it decides whether this is half a day or a week on
my side: does the process expect SSO to terminate at our reverse proxy and pass the
authenticated user through a header, or does the application implement the OIDC client itself?
Our server already resolves the acting user from a header forwarded by a trusted peer, so the
first case is half a day. The second is about a week.

Best regards,
Tang Wei
Spark Lab · CHG Well Construction · WTang4@slb.com
REF: INC014384827

---

## Why this framing works

**It is not a question, it is a blocked attempt.** The ticket said "follow the process here" and
the process is inaccessible. That is their problem to fix, and it comes with an error code rather
than an opinion.

**Access is asked for first, the design question second.** If the access arrives, the process page
may answer the design question anyway — in which case the second paragraph is confirmatory rather
than redundant. If access does not arrive, the paste request still gets the content.

**Do not mention that another browser was used to test it.** It invites a discussion about how you
tested rather than about the access.

---

## If they grant access

Read the page and extract the ten items from `OIDC-PLAN.md`. The two that decide the work:

- **Does the process put SSO at the proxy or in the application?** Page title and audience answer
  this: a "flow" page under Directory Services is usually written for application owners, which
  means the application implements the client.
- **Does the ID token carry a `groups` claim?** Without it the roles cannot be derived and someone
  has to maintain a mapping table by hand.

## If they paste the section instead

Send it through and the same extraction applies. The email does not need changing.
