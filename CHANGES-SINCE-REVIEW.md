# What changed since the last review

**Review point: `fe4ca99`. Now: `34cd5d3`. 19 commits, 20 files, +2148 / −62.**

**671 automated checks pass. Nothing in this document is a claim; each item names the file or the
commit it lives in.**

---

## 1. The five gaps from the review, and what happened to each

| Review item | State now |
|---|---|
| **The gate could never admit anything** — no page wrote `kpis` or the experiment description | **Fixed.** The Gate 2 workbench has a proposal panel that PATCHes `hypothesis`, `derived.{data_access, environment, effort, duration}` and a `kpis` table. Baseline and target are number inputs with the unit in its own column. |
| **A misspelled indicator blocked the gate for ever** | **Fixed.** `store.js` keeps a dropped indicator only when a reading still points at it. |
| **Baseline/target types** | **Fixed.** Numbers in the form, numbers in `gate-exit.js`; no text parsing. |
| **A resume without a reason was accepted** | **Fixed.** Leaving `parked` needs a reason (422 otherwise), the gate is recorded as `REOPEN`, and where it returns to depends on why it stopped. |
| **`GATE_DECIDERS` for G4–G6 were unconfirmed** | **Now confirmed and set**, see §3. |

---

## 2. The pipeline is enforced, not described

**Before this round the server checked only that a stage name was known. A panel member could go
from `prioritised` to `productising` and skip two gates.**

**`store.js` now has a `TRANSITIONS` table.** An illegal move answers **409** with the allowed list.
`parked` can flow back; `deployed` can be parked, because a live application can be retired.

**`readings` and `experiments` are no longer patchable at all.** Both carry who did it and when, so a
wholesale PATCH would let the client write both. They are appended through `addReading()`,
`startExperiment()`, `addRun()` and `closeExperiment()`. A correction is a new reading with
`supersedes`, not an edit.

**`site/assets/gate-exit.js`** is UMD: the server refuses the move and the browser greys the control
from the same function, so they cannot disagree. `GateExit.check(record, 'G2')` returns per-item
results with a sentence per failure.

**Gate exits are checked before identity**, because they test completeness rather than permission.

---

## 3. Decision rights

```
G1  any panel member          (unchanged)
G2  BLM
G3  COORD or CIC              either one
G4  TDM and DA                two signatures
G5  OIC
G6  FC and DGM                two signatures
```

**`SCORING_ROLES` and `PANEL_ROLES` are now two different lists.** They were one, and the review
caught what that cost: adding COORD and CIC to the panel so they could confirm Gate 3 also made
their scores count toward the three I2 needs. A score carrying a role outside `SCORING_ROLES` is
refused with the list of what may score.

**Two-signature gates** (`store.applyApproval`): the first signature records that the record is
waiting and which seat is still needed; only the second moves it, and both names land on the
transition. One person holding two of the required roles casts one vote. A withdrawal or a rejection
needs a reason, and a withdrawal that removes the last signature clears the pending state.

**The DGM may decide any gate** over its roles, with a mandatory reason; the transition carries
`escalated: true` and the audit uses its own action. **The conflict rule runs first**: nobody decides
their own idea, and the DGM is not an exception.

**Gate 3's `partial`**, as decided: the record stays in `sandbox`, the decision is recorded, and the
owner opens another experiment. `closeExperiment` no longer sets a verdict — it records
`owner_assessment`, and the conclusion belongs to Gate 3.

---

## 4. What is deliberately switched off

**`server.js`: `if (gate && gate !== 'G3')`.** The Gate 3 exit rules are written and tested but **not
enforced**, because no page can create or close an experiment yet. Enforcing them would refuse every
record the right to leave the sandbox without offering a way to earn it. It goes on with the round
that gives it a form.

---

## 5. Known gaps — read these first

**1. Gate 4, 5 and 6 pages do not wait for the server's answer.**
`gate4.js:333` calls `persistToRecord(code, map[code])` and returns; `gate4-ui.js` has no `then`.
Now that G4 and G6 need two signatures, the server answers **202 `awaiting`** and the page shows the
record as productised anyway. **This is the same defect that was fixed in Gate 2** (`entry._send` +
`gate2-ui.js` awaits it) and it is still present in the other three.

**2. No UI for experiments or readings.** `POST /api/v1/records/:code/readings` exists, validated and
tested, with no page that calls it. `GateExit`'s G3 items therefore cannot be satisfied from the
browser, which is why §4 holds.

**3. No UI for documents or the six pages.** `POST /api/v1/records/:code/files` exists and accepts one
PowerPoint up to 20 MB; there is no button. There is no place to paste the six-page document either.

**4. Legacy records show a contradiction.** The `SME` seat was renamed to `DA`, so old records that
carry an `SME` score now report "I2 not satisfied" while also showing "Advanced". The data is
historical and correct; the display does not say so.

---

## 6. Files worth reading in this order

```
store.js          TRANSITIONS, addReading, startExperiment/addRun/closeExperiment,
                  applyApproval, addFile. The rules live here.
server.js         SCORING_ROLES vs PANEL_ROLES, GATE_DECIDERS, GATE_SIGNATURES,
                  the gate-order block, the readings/files routes.
site/assets/gate-exit.js     G2 and G3 exit items, shared by both sides.
site/assets/gate-verdict.js  recommend(record, experimentId) -> validated | partial | not_validated.
site/assets/gate2-ui.js      the proposal panel and the awaited send.
```

---

## 7. Tests

**671 checks across 18 suites.** New this round: `gate-exit-verify` (17), `gate-verdict-verify` (11),
`approvals-verify` (16), plus additions to `store-verify` (69, including indicator removal, resume
rules and the experiment lifecycle).

**`approvals-verify` owns its own roster** because `authz-verify` runs against a bare temp directory
with no seats to sign with.

---

## 8. One thing about the test runs themselves

**Three separate failures this round were stale servers, not code.** My own test servers were still
listening on the ports the suites boot on, so their health check found a server with the wrong roster.
`pkill -f "PORT=3931"` matches nothing because the port is in the environment; kill by port with
`lsof -ti tcp:PORT`.
