const r = $vars.ReconcileRevenue.output;
const review = $vars.FinanceReview.output;

return {
  caseId: "ML-" + r.auditId,
  caseStatus: "PENDING_EVIDENCE",
  potentialLeakage: r.totalPotentialLeakage,
  reviewerComment: review.reviewerComment,
  nextAction: "Obtain missing contract, usage or billing evidence"
};
