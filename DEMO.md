# Demonstration — the route through the portal

Ten minutes, one story, no slide deck. Each screen says one thing; the sentences below are what
that thing is.

## Before anyone walks in

- [ ] The portal is open at the **Foundry** page (`/inbox.html`), signed in if sign-in is on.
- [ ] The record store holds the seed: three records — one running in the sandbox, one waiting to
      be triaged, one parked with a reason.
- [ ] A second tab open on the **Gate 2** queue (`/gate2.html`).
- [ ] A third tab on the **Sandbox** overview (`/sandbox.html`).
- [ ] If the machine is the VM, keep one terminal with `systemctl status sparklab` and
      `curl -sS localhost:8080/api/v1/records | head -c 120` ready. That is the deployment evidence.

## The route

### 1. Foundry · the inbox (`/inbox.html`)

> "Every idea that anyone has submitted. Four numbers at the top: what came in, what is waiting for
> the panel, what advanced, what was parked. The counts come from the record store, and clicking one
> filters the list to it."

**Do:** click *Awaiting Triage*, then *All*. Open the seeded *Automated PRC assembly* record.

### 2. A record · the submission (`/inbox.html?code=…`)

> "One page per idea. On the left, what was submitted, in the author's words and in structured
> fields. On the right, the panel scores — three seats are required, one of them the D&A Lead, and
> the record will not advance until they are in."

**Do:** point at *Invariant I2* on the scores panel. It says how many are still missing.

### 3. Submit one live

> "I will add one now, because the point is that this is a write path, not a fixture."

**Do:** go to `/index.html`, type a one-line idea, submit. It appears in the inbox immediately.
Then find it in the list and open it.

### 4. Gate 1 · the DGM decides (`/inbox.html?code=…`)

> "The panel scores; the DGM decides. The decision records who, when and why — and it can depart
> from the panel's position, in which case it is marked as an override rather than hidden."

### 5. Gate 2 · the queue (`/gate2.html`)

> "Everything waiting to be admitted to the sandbox. Each card states what the server will actually
> check — not a summary, the same list that decides whether the move is allowed. 'Eight of ten still
> missing' is a fact about the record, not a label."

**Do:** click *Waiting for a decision* at the top; then open a record.

### 6. Gate 2 · the workbench (`/gate2.html?a=…`)

> "The proposal: what would prove it wrong, where the data comes from, how long, and the indicators
> with a baseline and a target. Below that, what is still missing, and the three possible decisions.
> The decider and the reason are recorded with the decision."

### 7. Sandbox · the experiment (`/experiment?code=…`)

> "Once admitted, the period is dated by the server — forty-two days — and the countdown runs down
> on its own. What is being tested is read-only: the question cannot move after the test starts.
> The owner writes what happens next, and it shows who wrote it and when."

**Do:** point at the countdown, then at *What happens next*.

### 8. The readings (`/experiment?code=…`, the progress table)

> "One row per indicator: where it started, where it is now, how far it moved, and how many times it
> was measured. The two indicators moved the right way; one reached the target, the other did not."

### 9. Gate 3 · the judgement (close the experiment, then `/gate3.html`)

> "The rule is the readings: every indicator against the target that was admitted. Technical work is
> judged by the CIC, operational work by the COORD. What a reviewer needs is written down — where the
> material is and how somebody else would repeat it — not a notebook URL."

### 10. Back to the sandbox (`/sandbox.html`)

> "The same four numbers, counted from the same records: what is waiting, what is running, what is
> waiting to be validated, what is finished."

## If the portal is on the VM and the browser cannot reach it

Say it plainly and show the evidence instead:

> "The application is deployed and running on the server — systemd service, starts on boot, its own
> record store. Two things are still with IT: the TLS certificate and the firewall rule that lets
> people reach it. So today I am showing the same build from this laptop; the server is one rule
> away from being reachable."

Evidence to show, in a terminal:

```bash
systemctl status sparklab | head -5
curl -sS localhost:8080/api/v1/records | head -c 120
```

## Three questions to expect

| Question | Answer |
|---|---|
| "Who can see my idea?" | The panel seats assigned to its category, and the DGM. Scores are blind until every assessing seat has scored. |
| "Can someone override the panel?" | Yes — the DGM, and the override is recorded with a reason and marked as an override. It overrides the verdict, not the requirement for evidence. |
| "Where does the data live?" | A JSON file on the server, written atomically, with an audit trail of every decision. No database, by design: it can be backed up with a copy. |
