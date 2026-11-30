const r = $vars.ReconcileRevenue.output;
const review = $vars.FinanceReview.output;

return {
  caseId: "ML-" + r.auditId,
  caseStatus: "REJECTED",
  potentialLeakage: r.totalPotentialLeakage,
  reviewerComment: review.reviewerComment,
  nextAction: "Retain audit record; no recovery action"
};
