const raw = $vars.ManualTrigger.output.auditPayload;
const p = typeof raw === "string" ? JSON.parse(raw) : raw;

if (!p || !p.contract || !Array.isArray(p.usageRecords) ||
    !Array.isArray(p.invoices)) {
  throw new Error("Invalid audit payload");
}

const contract = p.contract;
const period = p.billingPeriod;
const issues = [];
const findings = [];

// --- Added data-quality guards (flags only; no change to any amount) ---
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
const KNOWN_STATUSES = ["issued", "posted", "paid", "open", "sent"];

const num = (v, label) => {
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) {
    throw new Error("Invalid numeric value: " + label);
  }
  return n;
};

const round = n => Math.round((n + Number.EPSILON) * 100) / 100;

// Filter invoices to the audit period; ignore draft and void invoices.
const activeInvoices = [];
const seenInvoices = new Set();

for (const invoice of p.invoices) {
  if (invoice.billingPeriod !== period) continue;

  const status = String(invoice.status || "").toLowerCase();
  if (status === "void" || status === "draft") continue;

  if (!KNOWN_STATUSES.includes(status)) {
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

const allLines = activeInvoices.flatMap(invoice =>
  (invoice.lines || []).map(line => ({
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
const usageByItem = {};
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

  usageByItem[item] = (usageByItem[item] || 0) +
    num(record.quantity, "usage quantity");
}

let expectedUsageRevenue = 0;
let actualUsageRevenue = 0;
let pricingLeakage = 0;
let usageLeakage = 0;

for (const [itemCode, usageQty] of Object.entries(usageByItem)) {
  const rules = (contract.pricingRules || []).filter(rule =>
    rule.itemCode === itemCode &&
    rule.effectiveFrom <= p.periodStart &&
    rule.effectiveTo >= p.periodEnd
  );

  if (rules.length !== 1) {
    issues.push("No unique full-period contract rate for " + itemCode);
    continue;
  }

  const rate = num(rules[0].unitPrice, "contract rate");
  const lines = allLines.filter(line => line.itemCode === itemCode);

  const totalBilledQty = lines.reduce(
    (sum, line) => sum + num(line.quantity, "invoice quantity"), 0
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
for (const itemCode of new Set(
  allLines.filter(l => l.itemCode && !(l.itemCode in usageByItem))
          .map(l => l.itemCode))) {
  issues.push("Invoice bills " + itemCode + " but no usage record exists");
}

let expectedFixedCharges = 0;
let actualFixedCharges = 0;
let missedCharges = 0;

for (const charge of (contract.fixedCharges || [])) {
  if (charge.duePeriod !== period) continue;

  const expected = num(charge.amount, "fixed charge amount");

  const billed = allLines
    .filter(line => line.chargeCode === charge.chargeCode)
    .reduce((sum, line) => {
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
