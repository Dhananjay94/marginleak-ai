// @decompiled-from MarginLeakAI.flow sha256:955a25fd6c0c9898662c4d7fbe3835521e6c25eef3bf2115b59cc521790f049f scripts=function fetch
import {
  flow, manual, script, inlineAgent, hitl, js, out, lit, types, type FlowVars,
} from "@uipath/maestro-builder-sdk";

/**
 * MarginLeak AI — Maestro Automate flow.
 * ManualTrigger(start) -> ReconcileRevenue -> HasLeakage
 *   false -> NoLeakageSummary -> End
 *   true  -> InvestigateLeakage -> FinanceReview
 *              ApproveRecovery -> PrepareRecoveryCase -> End
 *              Reject          -> RejectRecovery      -> End
 *              RequestEvidence -> RequestEvidence     -> End
 * Money amounts come only from ReconcileRevenue; the agent explains, never calculates.
 */
export default flow("cf62bb11-b35c-4901-9e68-34c70b96056d")
  .schemaVersion("1.9")
  .name("MarginLeakAI")
  .input({ auditPayload: types.object })
  .output({ caseStatus: types.string, result: types.object })
  .trigger(manual(), { version: "1.0" })

  .step("ReconcileRevenue", script(reconcileRevenue, {
    returns: {
      auditId: "string", customerId: "string", contractId: "string",
      billingPeriod: "string", currency: "string",
      expectedRevenue: "number", actualBilledRevenue: "number",
      pricingLeakage: "number", usageLeakage: "number", missedCharges: "number",
      totalPotentialLeakage: "number", leakagePercentage: "number",
      findingCount: "number", findings: "array", dataQualityIssues: "array",
      evidenceRefs: "object", auditStatus: "string",
    },
  }))

  .branch(
    "HasLeakage",
    js`${out("ReconcileRevenue", "totalPotentialLeakage")} > 0 || ${out("ReconcileRevenue", "dataQualityIssues")}.length > 0`,

    // TRUE: leakage or data-quality issues -> investigate and send to Finance
    (yes) => yes
      .step("InvestigateLeakage", inlineAgent({
        model: "gpt-5.4",
        mode: "standard",
        systemPrompt: [
          "You are MarginLeak AI, an enterprise Revenue Assurance Investigator.",
          "",
          "Your responsibility is to investigate potential revenue leakage identified by a deterministic financial reconciliation engine.",
          "",
          "You investigate three categories:",
          "1. Pricing leakage: contractual prices not correctly reflected in invoices.",
          "2. Usage leakage: delivered or consumed quantities that were not billed.",
          "3. Missed charges: contractual fees or services that were not billed.",
          "",
          "STRICT RULES:",
          "- Never invent contract terms, invoice values, dates or evidence.",
          "- Never recalculate or override the financial calculations.",
          "- Treat the supplied reconciliation output as the authoritative source of financial amounts.",
          "- Clearly distinguish confirmed discrepancies from potential discrepancies requiring further evidence.",
          "- If evidence is incomplete, explicitly say so. If data quality issues are listed, say the audit needs review and do not present the amounts as final.",
          "- Only evidence reference IDs were supplied. Never state that you inspected a contract, usage log or invoice document.",
          "- Identify the likely operational root cause.",
          "- Explain the business impact in language a CFO understands.",
          "- Recommend a practical corrective action.",
          "- Draft a professional customer clarification message.",
          "- Never send messages or issue invoices.",
          "- Never approve revenue adjustments.",
          "- Never claim money has been recovered merely because a discrepancy has been identified.",
          "",
          "Return a result conforming to the output schema. Fill every field.",
          "executiveSummary: short business explanation.",
          "rootCauseAnalysis: likely cause for each finding.",
          "evidenceToVerify: evidence references supporting each finding and evidence still needed.",
          "recommendedAction: the suggested next action.",
          "customerMessageDraft: a draft message only; it will not be sent.",
          "confidence: a number from 0 to 1.",
          "priority: High, Medium or Low.",
        ].join("\n"),
        userPrompt: [
          "Investigate this revenue audit.",
          "",
          "Customer: {{input.customerId}}",
          "Contract: {{input.contractId}}",
          "Billing period: {{input.billingPeriod}}",
          "Currency: {{input.currency}}",
          "",
          "Financial reconciliation (complete output):",
          "{{input.reconciliation}}",
          "",
          "Identify:",
          "1. Each leakage category.",
          "2. Root cause of each discrepancy.",
          "3. Evidence supporting each finding.",
          "4. Additional evidence needed.",
          "5. Recommended corrective action.",
          "6. A professional customer clarification draft.",
          "",
          "Use only the supplied reconciliation results.",
          "Do not invent missing information.",
        ].join("\n"),
        inputs: {
          customerId: out("ReconcileRevenue", "customerId"),
          contractId: out("ReconcileRevenue", "contractId"),
          billingPeriod: out("ReconcileRevenue", "billingPeriod"),
          currency: out("ReconcileRevenue", "currency"),
          reconciliation: out("ReconcileRevenue"),
        },
        returns: {
          executiveSummary: "string",
          rootCauseAnalysis: "string",
          evidenceToVerify: "string",
          recommendedAction: "string",
          customerMessageDraft: "string",
          confidence: "number",
          priority: "string",
        },
      }))

      .stepSwitch("FinanceReview", hitl({
        variant: "quick-form",
        title: "MarginLeak AI - Finance review of potential revenue leakage",
        priority: "High",
        fields: [
          { id: "customerId", label: "Customer ID", type: "string", direction: "input", value: out("ReconcileRevenue", "customerId") },
          { id: "contractId", label: "Contract ID", type: "string", direction: "input", value: out("ReconcileRevenue", "contractId") },
          { id: "billingPeriod", label: "Billing period", type: "string", direction: "input", value: out("ReconcileRevenue", "billingPeriod") },
          { id: "currency", label: "Currency", type: "string", direction: "input", value: out("ReconcileRevenue", "currency") },
          { id: "expectedRevenue", label: "Expected revenue", type: "number", direction: "input", value: out("ReconcileRevenue", "expectedRevenue") },
          { id: "actualBilledRevenue", label: "Actual billed revenue (invoiced, not cash collected)", type: "number", direction: "input", value: out("ReconcileRevenue", "actualBilledRevenue") },
          { id: "totalPotentialLeakage", label: "Total potential leakage (not recovered revenue)", type: "number", direction: "input", value: out("ReconcileRevenue", "totalPotentialLeakage") },
          { id: "pricingLeakage", label: "Pricing leakage", type: "number", direction: "input", value: out("ReconcileRevenue", "pricingLeakage") },
          { id: "usageLeakage", label: "Usage leakage", type: "number", direction: "input", value: out("ReconcileRevenue", "usageLeakage") },
          { id: "missedCharges", label: "Missed charges", type: "number", direction: "input", value: out("ReconcileRevenue", "missedCharges") },
          { id: "dataQualityIssues", label: "Data-quality issues (audit is NOT clean if any)", type: "string", controlType: "textarea", direction: "input",
            value: js`${out("ReconcileRevenue", "dataQualityIssues")}.join("; ")` },
          { id: "evidenceRefs", label: "Evidence references", type: "string", controlType: "textarea", direction: "input",
            value: js`JSON.stringify(${out("ReconcileRevenue", "evidenceRefs")})` },
          { id: "executiveSummary", label: "AI executive summary", type: "string", controlType: "textarea", direction: "input", value: out("InvestigateLeakage", "executiveSummary") },
          { id: "rootCauseAnalysis", label: "Root cause analysis", type: "string", controlType: "textarea", direction: "input", value: out("InvestigateLeakage", "rootCauseAnalysis") },
          { id: "evidenceToVerify", label: "Evidence supporting / still required", type: "string", controlType: "textarea", direction: "input", value: out("InvestigateLeakage", "evidenceToVerify") },
          { id: "recommendedAction", label: "Recommended action", type: "string", controlType: "textarea", direction: "input", value: out("InvestigateLeakage", "recommendedAction") },
          { id: "customerMessageDraft", label: "Customer message draft (DRAFT - not sent)", type: "string", controlType: "textarea", direction: "input", value: out("InvestigateLeakage", "customerMessageDraft") },
          { id: "reviewerComment", label: "Reviewer comment", type: "string", controlType: "textarea", direction: "output" },
          { id: "recoveryReference", label: "Recovery reference (optional)", type: "string", direction: "output" },
        ],
        outcomes: ["ApproveRecovery", "Reject", "RequestEvidence"],
      }), [
        {
          value: "ApproveRecovery",
          body: (b) => b
            .step("PrepareRecoveryCase", script(prepareRecoveryCase))
            .return({
              caseStatus: out("PrepareRecoveryCase", "caseStatus"),
              result: out("PrepareRecoveryCase"),
            }),
        },
        {
          value: "Reject",
          body: (b) => b
            .step("RejectRecovery", script(rejectRecovery))
            .return({
              caseStatus: out("RejectRecovery", "caseStatus"),
              result: out("RejectRecovery"),
            }),
        },
        {
          value: "RequestEvidence",
          body: (b) => b
            .step("RequestEvidence", script(requestEvidence))
            .return({
              caseStatus: out("RequestEvidence", "caseStatus"),
              result: out("RequestEvidence"),
            }),
        },
      ]),

    // FALSE: clean, fully validated audit
    (no) => no
      .step("NoLeakageSummary", script(noLeakageSummary))
      .return({
        caseStatus: out("NoLeakageSummary", "auditStatus"),
        result: out("NoLeakageSummary"),
      }),
  )
  .build();

// ---------------------------------------------------------------------------
// Script bodies. Never called: each body becomes the node's script verbatim.
// They may read only the Script runtime ($vars) and built-ins.
// ---------------------------------------------------------------------------

function reconcileRevenue($vars: FlowVars) {
  const raw = $vars.start.output.auditPayload;
  const p = typeof raw === "string" ? JSON.parse(raw) : raw;

  if (!p || !p.contract || !Array.isArray(p.usageRecords) ||
      !Array.isArray(p.invoices)) {
    throw new Error("Invalid audit payload");
  }

  const contract = p.contract;
  const period = p.billingPeriod;
  const issues: string[] = [];
  const findings: any[] = [];

  // --- Data-quality guards (flags only; no change to any amount) ---
  if (!period || !p.periodStart || !p.periodEnd) {
    throw new Error("Invalid audit payload: billingPeriod/periodStart/periodEnd required");
  }
  if (!p.currency) {
    issues.push("Audit payload has no currency");
  }
  if (contract.currency && contract.currency !== p.currency) {
    issues.push("Contract currency " + contract.currency +
      " differs from audit currency " + p.currency);
  }
  const knownStatuses = ["issued", "posted", "paid", "open", "sent"];

  const num = (v: any, label: string) => {
    const n = Number(v);
    if (!Number.isFinite(n) || n < 0) {
      throw new Error("Invalid numeric value: " + label);
    }
    return n;
  };

  const round = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

  // Filter invoices to the audit period; ignore draft and void invoices.
  const activeInvoices: any[] = [];
  const seenInvoices = new Set();

  for (const invoice of p.invoices) {
    if (invoice.billingPeriod !== period) continue;

    const status = String(invoice.status || "").toLowerCase();
    if (status === "void" || status === "draft") continue;

    if (knownStatuses.indexOf(status) < 0) {
      issues.push("Unrecognised invoice status '" + invoice.status +
        "' on " + invoice.invoiceNumber);
    }
    if (invoice.currency && invoice.currency !== p.currency) {
      issues.push("Invoice " + invoice.invoiceNumber + " currency " +
        invoice.currency + " differs from audit currency " + p.currency);
    }

    if (seenInvoices.has(invoice.invoiceNumber)) {
      issues.push("Duplicate invoice number: " + invoice.invoiceNumber);
      continue;
    }

    seenInvoices.add(invoice.invoiceNumber);
    activeInvoices.push(invoice);
  }

  const allLines: any[] = activeInvoices.flatMap((invoice: any) =>
    (invoice.lines || []).map((line: any) => ({
      ...line,
      invoiceNumber: invoice.invoiceNumber
    }))
  );

  // Invoice amount consistency: amount must equal quantity x unitPrice.
  for (const line of allLines) {
    if (line.amount !== undefined && line.unitPrice !== undefined &&
        line.quantity !== undefined &&
        Math.abs(Number(line.amount) - Number(line.quantity) *
          Number(line.unitPrice)) > 0.01) {
      issues.push("Invoice " + line.invoiceNumber + " line " +
        (line.itemCode || line.chargeCode) +
        ": amount does not equal quantity x unitPrice");
    }
  }

  // Aggregate valid usage by item code.
  const usageByItem = new Map<string, number>();
  const seenUsageRefs = new Set();

  for (const record of p.usageRecords) {
    if (record.billingPeriod !== period) continue;

    const item = record.itemCode;
    if (!item) {
      issues.push("Usage record has no itemCode");
      continue;
    }

    if (record.sourceRef) {
      if (seenUsageRefs.has(record.sourceRef)) {
        issues.push("Duplicate usage sourceRef: " + record.sourceRef);
      }
      seenUsageRefs.add(record.sourceRef);
    }

    usageByItem.set(item, (usageByItem.get(item) || 0) +
      num(record.quantity, "usage quantity"));
  }

  let expectedUsageRevenue = 0;
  let actualUsageRevenue = 0;
  let pricingLeakage = 0;
  let usageLeakage = 0;

  for (const [itemCode, usageQty] of Array.from(usageByItem.entries())) {
    const rules = (contract.pricingRules || []).filter((rule: any) =>
      rule.itemCode === itemCode &&
      rule.effectiveFrom <= p.periodStart &&
      rule.effectiveTo >= p.periodEnd
    );

    if (rules.length !== 1) {
      issues.push("No unique full-period contract rate for " + itemCode);
      continue;
    }

    const rate = num(rules[0].unitPrice, "contract rate");
    const lines = allLines.filter((line: any) => line.itemCode === itemCode);

    const totalBilledQty = lines.reduce(
      (sum: number, line: any) => sum + num(line.quantity, "invoice quantity"), 0
    );

    if (totalBilledQty > usageQty) {
      issues.push("Billed quantity exceeds recorded usage for " + itemCode);
    }

    let remainingUsage = usageQty;
    let itemPriceLeakage = 0;
    let itemActualRevenue = 0;

    for (const line of lines) {
      const qty = num(line.quantity, "invoice line quantity");
      const amount = line.amount !== undefined
        ? num(line.amount, "invoice amount")
        : qty * num(line.unitPrice, "invoice unit price");

      const eligibleQty = Math.min(qty, remainingUsage);
      const allocatedAmount = qty > 0
        ? amount * eligibleQty / qty
        : 0;

      const expectedForBilledQty = eligibleQty * rate;

      itemPriceLeakage += Math.max(
        0,
        expectedForBilledQty - allocatedAmount
      );

      itemActualRevenue += allocatedAmount;
      remainingUsage -= eligibleQty;
    }

    const itemUsageLeakage = Math.max(
      0,
      usageQty - totalBilledQty
    ) * rate;

    const itemExpectedRevenue = usageQty * rate;

    expectedUsageRevenue += itemExpectedRevenue;
    actualUsageRevenue += itemActualRevenue;
    pricingLeakage += itemPriceLeakage;
    usageLeakage += itemUsageLeakage;

    if (itemPriceLeakage > 0) {
      findings.push({
        type: "PRICING_LEAKAGE",
        itemCode,
        expectedRate: rate,
        usageQuantity: usageQty,
        leakageAmount: round(itemPriceLeakage),
        explanation: "Billed rate or amount is below the contract rate."
      });
    }

    if (itemUsageLeakage > 0) {
      findings.push({
        type: "USAGE_LEAKAGE",
        itemCode,
        expectedQuantity: usageQty,
        billedQuantity: totalBilledQty,
        unbilledQuantity: round(Math.max(0, usageQty - totalBilledQty)),
        contractRate: rate,
        leakageAmount: round(itemUsageLeakage),
        explanation: "Recorded usage exceeds billed quantity."
      });
    }
  }

  // Billed item lines with no usage record in the period are not auditable here.
  const billedItems = new Set(
    allLines.filter((l: any) => l.itemCode).map((l: any) => l.itemCode)
  );
  for (const itemCode of Array.from(billedItems)) {
    if (!usageByItem.has(itemCode as string)) {
      issues.push("Invoice bills " + itemCode + " but no usage record exists");
    }
  }

  let expectedFixedCharges = 0;
  let actualFixedCharges = 0;
  let missedCharges = 0;

  for (const charge of (contract.fixedCharges || [])) {
    if (charge.duePeriod !== period) continue;

    const expected = num(charge.amount, "fixed charge amount");

    const billed = allLines
      .filter((line: any) => line.chargeCode === charge.chargeCode)
      .reduce((sum: number, line: any) => {
        const qty = num(line.quantity === undefined ? 1 : line.quantity,
          "charge quantity");
        const amount = line.amount !== undefined
          ? num(line.amount, "charge amount")
          : qty * num(line.unitPrice, "charge unit price");
        return sum + amount;
      }, 0);

    const gap = Math.max(0, expected - billed);

    expectedFixedCharges += expected;
    actualFixedCharges += Math.min(expected, billed);
    missedCharges += gap;

    if (gap > 0) {
      findings.push({
        type: "MISSED_CHARGE",
        chargeCode: charge.chargeCode,
        description: charge.description,
        expectedAmount: expected,
        billedAmount: billed,
        leakageAmount: round(gap),
        explanation: "Contractual charge is missing or underbilled."
      });
    }
  }

  const totalPotentialLeakage = round(
    pricingLeakage + usageLeakage + missedCharges
  );

  const expectedRevenue = round(
    expectedUsageRevenue + expectedFixedCharges
  );

  const actualBilledRevenue = round(
    actualUsageRevenue + actualFixedCharges
  );

  return {
    auditId: p.auditId,
    customerId: p.customerId,
    contractId: contract.contractId,
    billingPeriod: period,
    currency: p.currency,

    expectedRevenue: round(expectedRevenue),
    actualBilledRevenue: round(actualBilledRevenue),

    pricingLeakage: round(pricingLeakage),
    usageLeakage: round(usageLeakage),
    missedCharges: round(missedCharges),
    totalPotentialLeakage,

    leakagePercentage: expectedRevenue > 0
      ? round(totalPotentialLeakage / expectedRevenue * 100)
      : 0,

    findingCount: findings.length,
    findings,
    dataQualityIssues: issues,
    evidenceRefs: p.evidenceRefs || {},

    auditStatus: issues.length > 0
      ? "REVIEW_REQUIRED"
      : totalPotentialLeakage > 0
        ? "LEAKAGE_FOUND"
        : "NO_LEAKAGE_FOUND"
  };
}

function noLeakageSummary($vars: FlowVars) {
  const r = $vars.ReconcileRevenue.output;

  return {
    auditId: r.auditId,
    customerId: r.customerId,
    auditStatus: "NO_LEAKAGE_FOUND",
    expectedRevenue: r.expectedRevenue,
    actualBilledRevenue: r.actualBilledRevenue,
    potentialLeakage: 0,
    dataQualityIssues: r.dataQualityIssues,
    message: "No revenue leakage detected in the validated audit scope."
  };
}

function prepareRecoveryCase($vars: FlowVars) {
  const r = $vars.ReconcileRevenue.output;
  const a = $vars.InvestigateLeakage.output;
  const review = $vars.FinanceReview.output;

  return {
    caseId: "ML-" + r.auditId,
    customerId: r.customerId,
    contractId: r.contractId,
    billingPeriod: r.billingPeriod,
    currency: r.currency,

    caseStatus: "APPROVED_FOR_RECOVERY",
    potentialLeakage: r.totalPotentialLeakage,

    breakdown: {
      pricing: r.pricingLeakage,
      usage: r.usageLeakage,
      missedCharges: r.missedCharges
    },

    investigation: a.executiveSummary,
    rootCause: a.rootCauseAnalysis,
    recommendedAction: a.recommendedAction,
    customerMessageDraft: a.customerMessageDraft,

    reviewerComment: review.reviewerComment,
    recoveryReference: review.recoveryReference,
    evidenceRefs: r.evidenceRefs,

    nextAction: "Prepare billing correction for authorized processing",
    externalBillingActionPerformed: false
  };
}

function rejectRecovery($vars: FlowVars) {
  const r = $vars.ReconcileRevenue.output;
  const review = $vars.FinanceReview.output;

  return {
    caseId: "ML-" + r.auditId,
    caseStatus: "REJECTED",
    potentialLeakage: r.totalPotentialLeakage,
    reviewerComment: review.reviewerComment,
    nextAction: "Retain audit record; no recovery action"
  };
}

function requestEvidence($vars: FlowVars) {
  const r = $vars.ReconcileRevenue.output;
  const review = $vars.FinanceReview.output;

  return {
    caseId: "ML-" + r.auditId,
    caseStatus: "PENDING_EVIDENCE",
    potentialLeakage: r.totalPotentialLeakage,
    reviewerComment: review.reviewerComment,
    nextAction: "Obtain missing contract, usage or billing evidence"
  };
}
