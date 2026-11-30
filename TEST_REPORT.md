# MarginLeak AI — Test Report

## What is and is not verified
| Item | Status |
|---|---|
| Maestro **Automate** project created with `uip maestro flow init --automate` | **Done** (local project under `maestro/`) |
| `flow check` / `compile` / `validate` | **Done** — 0 errors, 0 warnings, `Valid` (13 nodes, 12 edges; topology matches spec §2) |
| Script + Decision logic extracted from the compiled `.flow`, run offline for TC01–TC06 and post-review scripts | **Done** — `node tests/run-tests.js`: 28 passed, 0 failed |
| Uploaded to Studio Web / debugged in the tenant | **Not done** — no interactive `uip login` available to the authoring session |
| Agent behaviour (model `gpt-5.4` availability), Quick Form task, three review outcomes in Maestro | **Not run** |

Offline results prove calculation and routing logic only. They are not Maestro execution traces.

## Offline results (`node tests/run-tests.js`, scripts taken from the compiled .flow)
| Case | Expected | Result |
|---|---|---|
| TC01 correct billing | ₹0, clean, False branch | PASS (expected = billed = ₹25,000) |
| TC02 API at ₹90 | pricing ₹1,000 | PASS |
| TC03 storage qty 150 | usage ₹2,500 | PASS |
| TC04 onboarding omitted | missed ₹5,000 | PASS |
| TC05 combined | ₹8,500 (1,000+2,500+5,000), 25,000 / 16,500, 34%, 3 findings | PASS |
| TC06a rule missing / TC06b overlapping rules | REVIEW_REQUIRED, routes to investigation | PASS / PASS |
| Approve / Reject / Request-evidence scripts | APPROVED_FOR_RECOVERY / REJECTED / PENDING_EVIDENCE | PASS (mocked inputs) |
| Extra guards X1–X10 | void ignored; string payload parsed; bad payload throws; review flagged for mid-period rate, overbilling, amount mismatch, currency, duplicate invoice/usage, billed-without-usage | PASS |

Spec-original script vs hardened: identical on TC01–TC06. The spec script returned
`NO_LEAKAGE_FOUND` for a USD-invoice mismatch (X4) and for a billed item with no usage (X7), and
`LEAKAGE_FOUND` (no review flag) for amount mismatch (X3) and duplicate usage (X8); the hardened script
returns `REVIEW_REQUIRED` for all four.

## In-tenant results (fill in after building)
| Test | Maestro run ID / trace | Result |
|---|---|---|
| TC01–TC06, Approve, Reject, RequestEvidence | _pending_ | _pending_ |

## Limitations
Synthetic data; billed revenue ≠ cash; no ERP writeback, emails or invoice changes; single full-period
rate per item; single currency; contract is a reference ID only (agent must not claim to have read it).
