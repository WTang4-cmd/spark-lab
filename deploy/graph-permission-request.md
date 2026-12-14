# Graph permissions for Spark Lab — what is being asked for and why

App registration: **Spark Lab** (`4c3cadaf-5c7a-4fc9-8a06-500f86c7bcf2`)
Tenant: `41ff26dc-250f-4b13-8981-739be8610c21`
Environment: production, `https://chg.portal.wec.slb.com`, VM `azr30907prdap01` (10.194.40.180)

Two capabilities are needed. They share one approval because both are Graph application permissions
and both need admin consent.

## 1. Read the membership of WEC-CHG-All

| | |
|---|---|
| Permission | `GroupMember.Read.All` (application) |
| Also needed | `User.Read.All` (application) — to resolve a member id to a name and an address |
| Group | WEC-CHG-All, object id `2fcb2c24-91dd-4ac5-a9fb-c4d3d82b99e9` (M365 group, ~800 members) |
| Used for | The "Sandbox Engineer" picker at Gate 2, and the "Who" suggestions when assigning work |

**Why.** The portal may only offer people it knows. Today it knows the 13 people in its own roster, so
the business line manager cannot find the engineer they want to name — the person who can sign in
to the portal is not necessarily searchable in it. The picker should list the people who can enter
the portal, which is exactly this group.

**Read-only.** No directory write, no mailbox access, no group changes.

## 2. Write the innovation register to SharePoint

| | |
|---|---|
| Permission | `Sites.Selected` (application), granted read/write on one site only |
| Site | `https://slb001.sharepoint.com/sites/SparkLab` |
| List | a new list in that site, `Spark Lab Register` (the site's existing `Project Register` is a different thing and is left alone) |
| Used for | Keeping the register in SharePoint so Copilot Studio can read it and write back |

**Why.** The portal stays the system of record; SharePoint is the store Copilot can reach. The
portal writes the record to a SharePoint list, Power Automate watches it, Copilot Studio answers
from it, and changes come back to the portal. No Azure OpenAI, no model hosted by us.

**Least privilege.** `Sites.Selected` is chosen over `Sites.ReadWrite.All` on purpose: the app is
granted exactly one site, and the administrator can revoke it without affecting any other site.

## What is deliberately not requested

- `Mail.Send` — email goes through the internal relay (`smtp.mail.slb.com`), which already accepts
  the shared mailbox as sender. No mailbox permission is needed.
- `Sites.ReadWrite.All` — the broader permission is not needed if `Sites.Selected` is granted.
- `User.ReadWrite.All`, `Directory.ReadWrite.All` — nothing here writes to the directory.
- `Chat.ReadWrite`, `ChannelMessage.*` — the portal does not post to Teams.

## Flow, end to end

```
portal (system of record)  →  SharePoint list  →  Power Automate  →  Copilot Studio
        ↑                                                                │
        └──────────────────────── write-back  ←──────────────────────────┘
```

## Scope of data

- Group membership: names, addresses, group id. Read only.
- SharePoint: one site, one list holding the innovation record fields.

## Who to ask

Entra application administrator for admin consent on the app registration, and the SharePoint site
owner for the `Sites.Selected` grant on the site.
