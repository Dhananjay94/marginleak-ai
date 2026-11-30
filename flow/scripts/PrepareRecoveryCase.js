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
  evidenceRefs: r.evidenceRefs,

  nextAction: "Prepare billing correction for authorized processing",
  externalBillingActionPerformed: false
};
