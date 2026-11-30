# MarginLeak AI — Maestro Automate flow: status and how to run it

## Status (honest)
| Step | State |
|---|---|
| Maestro **Automate** project authored with the official `uip` CLI + builder SDK | **Done** — `maestro/MarginLeakAISolution/MarginLeakAI/` (`.maestro_automate` marker, `operate.json` automate profile) |
| `uip maestro flow check` / `compile` / `validate` | **Clean** — 0 errors, 0 warnings, `Status: Valid`, 13 nodes / 12 edges |
| Shipped script + Decision logic run offline against TC01–TC06 | **Passed** (`node tests/run-tests.js`, 28/28) |
| Uploaded to Studio Web / debugged / run in a tenant | **NOT DONE** — needs an interactive `uip login` (see below) |
| Agent model `gpt-5.4`, Quick Form task in Action Center | **Unverified in tenant** |

Source of truth: `maestro/MarginLeakAISolution/MarginLeakAI/.flow-sdk/MarginLeakAI.flow.ts`.
Never hand-edit the compiled `MarginLeakAI.flow`; edit the `.ts` and recompile.

## Flow
`start` (Manual trigger, input `auditPayload`: object) → `ReconcileRevenue` (Script) → `HasLeakage` (Decision:
`totalPotentialLeakage > 0 || dataQualityIssues.length > 0`) →
- false → `NoLeakageSummary` → End
- true → `InvestigateLeakage` (inline Autonomous Agent, Standard, no tools, typed returns) → `FinanceReview` (Quick Form):
  `ApproveRecovery` → `PrepareRecoveryCase` → End · `Reject` → `RejectRecovery` → End · `RequestEvidence` → `RequestEvidence` → End

Flow outputs on every path: `caseStatus` (string), `result` (object).
Spec deviation: guards added to `ReconcileRevenue` (flag-only; amounts unchanged) — see `TEST_REPORT.md`.

## Run it (needs a person to sign in once)
`uip login` opens a browser OAuth sign-in; run it in **your own terminal**:
```bash
git checkout claude/marginleak-ai-maestro-flow-mfh5as && git pull
npm i -g @uipath/cli @uipath/maestro-tool @uipath/maestro-builder-sdk
uip login --organization dj_personal --tenant DefaultTenant
cd maestro/MarginLeakAISolution
uip maestro flow validate MarginLeakAI/MarginLeakAI.flow --output json
uip solution resources refresh --solution-folder . --output json
uip solution upload . --output json                      # -> Studio Web URL
uip agent model list                                      # confirm gpt-5.4 exists; else edit model in the .ts, recompile
uip maestro flow debug MarginLeakAI --output json \
  --inputs @../../tests/payloads/TC05.json                # REAL run; pauses at FinanceReview (Action Center task)
```
Debug inputs are the flow's inputs, so wrap the payload: `{"auditPayload": <contents of TC05.json>}`.
Run TC01–TC06, then complete the review task with each outcome, and fill the table in `TEST_REPORT.md`.
If you change the `.ts`: `( cd MarginLeakAI && uip maestro flow check .flow-sdk/MarginLeakAI.flow.ts --source && uip maestro flow compile .flow-sdk/MarginLeakAI.flow.ts -o MarginLeakAI.flow && uip maestro flow validate MarginLeakAI.flow --output json )`.
