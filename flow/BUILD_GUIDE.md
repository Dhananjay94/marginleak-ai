# MarginLeak AI — Maestro Automate build guide (manual canvas steps)

**Status: NOT BUILT in a UiPath tenant.** The authoring session had no UiPath access
(no CLI, no credentials, `cloud.uipath.com` blocked by the sandbox proxy). Everything in
`flow/scripts/` is verified offline in Node (see `TEST_REPORT.md`); nothing here has run
inside Maestro. Follow the steps in order and stop at each gate.

## Step 0 — Verify the tenant (do this before pasting anything)
Create a **Maestro Automate** project (not Maestro Orchestrate Flow). Then record answers to:
1. Exact node palette names (Manual Trigger / Script / Decision / Autonomous Agent / Quick Form / End?).
2. Script node language + entry point. Does it accept a top-level `return`? Is it JS? Is `$vars` available?
3. How a node output is referenced — use the variable picker and note the real path.
   The scripts assume `$vars.<NodeName>.output.<field>`. **If the real path differs, edit only the
   first lines of each script** (the `const r = ...` bindings); calculations don't depend on it.
4. Manual Trigger input types: Object/JSON supported? If not, use a String input and keep
   `typeof raw === "string" ? JSON.parse(raw)` (already in the script).
5. Quick Form: are outcomes separate output handles? What is the path of the selected outcome and the form fields?
6. Agent node: structured-output schema editor, harness options, tool-less mode.
7. How termination works (End node vs implicit).

## Step 1 — Trigger
`ManualTrigger` with input `auditPayload` (Object, else String `auditPayloadJson`).
Paste `tests/payloads/TC05.json` as the test value.

## Step 2 — `ReconcileRevenue` (Script)  **GATE: must output 8500 for TC05**
Paste `flow/scripts/ReconcileRevenue.js`. Run with TC05. Expect
`expectedRevenue 25000, actualBilledRevenue 16500, pricingLeakage 1000, usageLeakage 2500,
missedCharges 5000, totalPotentialLeakage 8500, leakagePercentage 34, findingCount 3, LEAKAGE_FOUND`.
Do not continue until this matches. (`ReconcileRevenue.spec-original.js` is the spec's literal script, kept for diffing.)

## Step 3 — `HasLeakage` (Decision)
Condition (build via expression editor/picker):
`ReconcileRevenue.totalPotentialLeakage > 0  ||  ReconcileRevenue.dataQualityIssues.length > 0`
True → `InvestigateLeakage`; False → `NoLeakageSummary`.
Run TC01 → False branch; TC06a/TC06b → True branch.

## Step 4 — `NoLeakageSummary` (Script) → end
Paste `flow/scripts/NoLeakageSummary.js`.

## Step 5 — `InvestigateLeakage` (Autonomous Agent)
Standard harness if offered; **no tools**. Input: the full `ReconcileRevenue` output (picker, serialised).
System prompt and user prompt: spec §6 verbatim. Add this one line to the system prompt
(spec §10 item 8): *"Only evidence reference IDs were supplied; never state that you inspected a
contract, usage log or invoice document."*
Output schema: `executiveSummary`, `rootCauseAnalysis`, `evidenceToVerify`, `recommendedAction`,
`customerMessageDraft` (String); `confidence` (Number 0–1); `priority` (String High/Medium/Low).
If the schema editor can't take Number, use String and note it.

## Step 6 — `FinanceReview` (Quick Form)
Display (read-only, bound by picker): customerId, contractId, billingPeriod, currency, expectedRevenue,
actualBilledRevenue, totalPotentialLeakage, pricingLeakage, usageLeakage, missedCharges,
dataQualityIssues, agent executiveSummary / rootCauseAnalysis / evidenceToVerify / recommendedAction /
customerMessageDraft, evidenceRefs.
Inputs: `reviewerComment` (String), `recoveryReference` (String, optional).
Outcomes: `ApproveRecovery`, `Reject`, `RequestEvidence`. If outcomes are not separate handles,
add one Decision on the selected-outcome field (the only permitted extra Decision).
Label the approve button "Approve to prepare recovery case" — approval ≠ revenue recovered.

## Step 7 — Outcome scripts → end
`ApproveRecovery`→`PrepareRecoveryCase.js`, `Reject`→`RejectRecovery.js`, `RequestEvidence`→`RequestEvidence.js`.
Fix the `$vars.FinanceReview.output.reviewerComment` path if the form exposes it elsewhere.
Name the node `RequestEvidence` only if the tenant allows it to share the outcome's name; otherwise
use `RecordPendingEvidence` and update the binding.

## Step 8 — Run and capture
Run TC01–TC06 (`tests/payloads/`), then approve / reject / request-evidence on TC05. Save the Flow.
Screenshot the debug trace for each. Fill in the "In-tenant results" table in `TEST_REPORT.md`.

## Deviations from the spec script (additive, flag-only)
`ReconcileRevenue.js` adds data-quality flags for: currency mismatch, invoice amount ≠ qty × unitPrice,
unrecognised invoice status, duplicate usage `sourceRef`, billed item with no usage record, missing
period fields. No amount formula changed; TC01–TC05 numbers are identical to the spec's script.
Delete these guards only if you accept the spec's original behaviour (see `TEST_REPORT.md`, X3/X4/X7/X8).
