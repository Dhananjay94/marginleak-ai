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
