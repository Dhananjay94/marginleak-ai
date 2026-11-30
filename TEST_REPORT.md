# MarginLeak AI — Test Report

## What is and is not verified
| Item | Status |
|---|---|
| Maestro Automate Flow created in a UiPath tenant | **Not done** — no tenant access from the authoring environment |
| Flow saved / deployed / debugged in Maestro | **Not done** |
| Node types, `$vars` syntax, Quick Form outcome model, Agent schema | **Unverified** (assumed from spec; see BUILD_GUIDE Step 0) |
| Script logic (JS, mocked `$vars`) for TC01–TC06 + post-review scripts | **Verified offline**: `node tests/run-tests.js` → 28 passed, 0 failed |
| AI agent behaviour, Quick Form, three review outcomes in Maestro | **Not run** |

Offline results prove the calculation and routing logic only. They are not Maestro execution traces.

## Offline results (Node, `node tests/run-tests.js`)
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
