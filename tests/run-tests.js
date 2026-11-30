// Offline verification of the Maestro Script/Decision logic (NOT a replacement for running the Flow).
// Extracts the script bodies and the Decision expression from the COMPILED .flow (what ships)
// and runs them with a mocked $vars. Also writes the TC payloads to tests/payloads/.
const fs = require("fs"), path = require("path");
const FLOW = path.join(__dirname, "..", "maestro", "MarginLeakAISolution", "MarginLeakAI", "MarginLeakAI.flow");
const flow = JSON.parse(fs.readFileSync(FLOW, "utf8"));
const node = id => flow.nodes.find(n => n.id === id);
const SPEC = fs.readFileSync(path.join(__dirname, "..", "flow", "scripts", "ReconcileRevenue.spec-original.js"), "utf8");
// "spec" = the spec's literal script (reads $vars.ManualTrigger); anything else = a node id in the compiled flow
const body = id => id === "spec" ? SPEC : node(id).inputs.script;
const run = (id, vars) => new Function("$vars", body(id))(vars);
const clone = o => JSON.parse(JSON.stringify(o));

const base = {
  auditId: "AUD-2026-11001", customerId: "CUST-001", billingPeriod: "2026-11",
  periodStart: "2026-11-01", periodEnd: "2026-11-30", currency: "INR",
  contract: { contractId: "CTR-2026-041", customerId: "CUST-001",
    pricingRules: [
      { itemCode: "API_CALL", unitPrice: 100, effectiveFrom: "2026-11-01", effectiveTo: "2026-11-30" },
      { itemCode: "CLOUD_STORAGE", unitPrice: 50, effectiveFrom: "2026-11-01", effectiveTo: "2026-11-30" }],
    fixedCharges: [{ chargeCode: "ONBOARDING", description: "Monthly onboarding service fee", amount: 5000, duePeriod: "2026-11" }] },
  usageRecords: [
    { itemCode: "API_CALL", quantity: 100, billingPeriod: "2026-11", sourceRef: "USG-001" },
    { itemCode: "CLOUD_STORAGE", quantity: 200, billingPeriod: "2026-11", sourceRef: "USG-002" }],
  invoices: [{ invoiceNumber: "INV-9001", billingPeriod: "2026-11", status: "issued", lines: [
    { itemCode: "API_CALL", quantity: 100, unitPrice: 90, amount: 9000 },
    { itemCode: "CLOUD_STORAGE", quantity: 150, unitPrice: 50, amount: 7500 }] }],
  evidenceRefs: { contract: "CTR-2026-041", usage: ["USG-001", "USG-002"], invoices: ["INV-9001"] }
};
const lines = p => p.invoices[0].lines;
const tc = {};
tc.TC01 = clone(base); lines(tc.TC01)[0] = { itemCode: "API_CALL", quantity: 100, unitPrice: 100, amount: 10000 };
lines(tc.TC01)[1] = { itemCode: "CLOUD_STORAGE", quantity: 200, unitPrice: 50, amount: 10000 };
lines(tc.TC01).push({ chargeCode: "ONBOARDING", quantity: 1, amount: 5000 });
tc.TC02 = clone(tc.TC01); lines(tc.TC02)[0] = { itemCode: "API_CALL", quantity: 100, unitPrice: 90, amount: 9000 };
tc.TC03 = clone(tc.TC01); lines(tc.TC03)[1] = { itemCode: "CLOUD_STORAGE", quantity: 150, unitPrice: 50, amount: 7500 };
tc.TC04 = clone(tc.TC01); lines(tc.TC04).pop();
tc.TC05 = clone(base);
tc.TC06a = clone(tc.TC05); tc.TC06a.contract.pricingRules = tc.TC06a.contract.pricingRules.filter(r => r.itemCode !== "API_CALL");
tc.TC06b = clone(tc.TC05); tc.TC06b.contract.pricingRules.push({ itemCode: "API_CALL", unitPrice: 110, effectiveFrom: "2026-11-01", effectiveTo: "2026-11-30" });
// extra guard cases (mine, not in spec)
tc.X1_midPeriodRate = clone(tc.TC01); tc.X1_midPeriodRate.contract.pricingRules[0].effectiveTo = "2026-11-15";
tc.X2_overbilled = clone(tc.TC01); lines(tc.X2_overbilled)[1] = { itemCode: "CLOUD_STORAGE", quantity: 250, unitPrice: 50, amount: 12500 };
tc.X3_amountMismatch = clone(tc.TC01); lines(tc.X3_amountMismatch)[0].amount = 9500;
tc.X4_currency = clone(tc.TC01); tc.X4_currency.invoices[0].currency = "USD";
tc.X5_dupInvoice = clone(tc.TC01); tc.X5_dupInvoice.invoices.push(clone(tc.TC01.invoices[0]));
tc.X6_voidIgnored = clone(tc.TC01); tc.X6_voidIgnored.invoices.push({ ...clone(tc.TC01.invoices[0]), invoiceNumber: "INV-VOID", status: "void" });
tc.X7_billedNoUsage = clone(tc.TC01); lines(tc.X7_billedNoUsage).push({ itemCode: "SUPPORT", quantity: 1, unitPrice: 10, amount: 10 });
tc.X8_dupUsage = clone(tc.TC01); tc.X8_dupUsage.usageRecords.push(clone(tc.TC01.usageRecords[0]));
tc.X9_stringPayload = JSON.stringify(tc.TC05);

fs.mkdirSync(path.join(__dirname, "payloads"), { recursive: true });
for (const [k, v] of Object.entries(tc)) if (k.startsWith("TC")) fs.writeFileSync(path.join(__dirname, "payloads", k + ".json"), JSON.stringify(v, null, 2));

const rec = (p, id = "ReconcileRevenue") => id === "spec"
  ? run("spec", { ManualTrigger: { output: { auditPayload: p } } })
  : run(id, { start: { output: { auditPayload: p } } });
// Decision expression read from the compiled HasLeakage node
const decide = r => new Function("$vars", "return " + node("HasLeakage").inputs.expression + ";")({ ReconcileRevenue: { output: r } });

let pass = 0, fail = 0; const rows = [];
const check = (id, name, cond, detail) => { (cond ? pass++ : fail++); rows.push(`${cond ? "PASS" : "FAIL"}  ${id.padEnd(18)} ${name}${cond ? "" : "  -> " + detail}`); };

const expect = {
  TC01: { total: 0, status: "NO_LEAKAGE_FOUND", route: false, exp: 25000, act: 25000 },
  TC02: { total: 1000, status: "LEAKAGE_FOUND", route: true, pricing: 1000 },
  TC03: { total: 2500, status: "LEAKAGE_FOUND", route: true, usage: 2500 },
  TC04: { total: 5000, status: "LEAKAGE_FOUND", route: true, missed: 5000 },
  TC05: { total: 8500, status: "LEAKAGE_FOUND", route: true, pricing: 1000, usage: 2500, missed: 5000, exp: 25000, act: 16500, pct: 34, n: 3 },
};
for (const [id, e] of Object.entries(expect)) for (const file of ["spec", "ReconcileRevenue"]) {
  const r = rec(tc[id], file), tag = id + (file === "spec" ? " [spec]" : " [hard]");
  const ok = r.totalPotentialLeakage === e.total && r.auditStatus === e.status && decide(r) === e.route &&
    (e.pricing === undefined || r.pricingLeakage === e.pricing) && (e.usage === undefined || r.usageLeakage === e.usage) &&
    (e.missed === undefined || r.missedCharges === e.missed) && (e.exp === undefined || r.expectedRevenue === e.exp) &&
    (e.act === undefined || r.actualBilledRevenue === e.act) && (e.pct === undefined || r.leakagePercentage === e.pct) &&
    (e.n === undefined || r.findingCount === e.n) && r.dataQualityIssues.length === 0;
  check(tag, `total=${r.totalPotentialLeakage} status=${r.auditStatus} -> ${decide(r) ? "investigate" : "clean"}`, ok, JSON.stringify(r.dataQualityIssues));
}
for (const id of ["TC06a", "TC06b"]) for (const file of ["spec", "ReconcileRevenue"]) {
  const r = rec(tc[id], file);
  check(id + (file === "spec" ? " [spec]" : " [hard]"), `status=${r.auditStatus} route=${decide(r)} issues=${r.dataQualityIssues.length}`,
    r.auditStatus === "REVIEW_REQUIRED" && decide(r) === true && r.dataQualityIssues.length > 0, "");
}
// Guard cases: hardened must be REVIEW_REQUIRED; report whether original would have caught it
const guards = { X1_midPeriodRate: "full-period", X2_overbilled: "exceeds", X3_amountMismatch: "amount does not equal", X4_currency: "currency",
  X5_dupInvoice: "Duplicate invoice", X7_billedNoUsage: "no usage record", X8_dupUsage: "Duplicate usage" };
for (const [id, needle] of Object.entries(guards)) {
  const h = rec(tc[id]), o = rec(tc[id], "spec");
  check(id, `hardened=${h.auditStatus} (spec-original=${o.auditStatus})`,
    h.auditStatus === "REVIEW_REQUIRED" && h.dataQualityIssues.some(i => i.includes(needle)) && decide(h), JSON.stringify(h.dataQualityIssues));
}
{ const h = rec(tc.X6_voidIgnored); check("X6_voidIgnored", `void invoice ignored, status=${h.auditStatus}`, h.auditStatus === "NO_LEAKAGE_FOUND" && h.dataQualityIssues.length === 0, ""); }
{ const h = rec(tc.X9_stringPayload); check("X9_stringPayload", `JSON-string input parsed, total=${h.totalPotentialLeakage}`, h.totalPotentialLeakage === 8500, ""); }
{ let threw = false; try { rec({ foo: 1 }); } catch (e) { threw = /Invalid audit payload/.test(e.message); } check("X10_invalid", "malformed payload throws validation error", threw, ""); }

// Post-review scripts
const R = rec(tc.TC05);
const A = { executiveSummary: "summary", rootCauseAnalysis: "root", evidenceToVerify: "ev", recommendedAction: "act", customerMessageDraft: "draft", confidence: 0.8, priority: "High" };
const vars = { ReconcileRevenue: { output: R }, InvestigateLeakage: { output: A }, FinanceReview: { output: { reviewerComment: "ok", recoveryReference: "REC-1" } } };
const pr = run("PrepareRecoveryCase", vars), rj = run("RejectRecovery", vars), re = run("RequestEvidence", vars), nl = run("NoLeakageSummary", { ReconcileRevenue: { output: rec(tc.TC01) } });
check("PrepareRecovery", `${pr.caseStatus} ${pr.potentialLeakage}, externalBillingActionPerformed=${pr.externalBillingActionPerformed}`,
  pr.caseStatus === "APPROVED_FOR_RECOVERY" && pr.potentialLeakage === 8500 && pr.externalBillingActionPerformed === false && pr.caseId === "ML-AUD-2026-11001" && pr.breakdown.usage === 2500, JSON.stringify(pr));
check("RejectRecovery", `${rj.caseStatus}`, rj.caseStatus === "REJECTED" && rj.reviewerComment === "ok", JSON.stringify(rj));
check("RequestEvidence", `${re.caseStatus}`, re.caseStatus === "PENDING_EVIDENCE" && re.potentialLeakage === 8500, JSON.stringify(re));
check("NoLeakageSummary", `${nl.auditStatus} leakage=${nl.potentialLeakage}`, nl.auditStatus === "NO_LEAKAGE_FOUND" && nl.potentialLeakage === 0, JSON.stringify(nl));

console.log(rows.join("\n")); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
