const DECISION_OPTIONS = ["continue", "revise", "stop"];
const EXPERIMENT_STATUSES = ["planned", "running", "completed", "cancelled"];
const EVIDENCE_SOURCES = ["customer_interview", "survey", "analytics", "market_research", "competitor", "document", "other"];

/** Summarize saved project evidence without inventing a market conclusion. */
export function buildValidationReport({ projectId, experiments = [], interviews = [], evidence = [], decisions = [] } = {}) {
  const experimentSummary = Object.fromEntries(EXPERIMENT_STATUSES.map(status => [status, 0]));
  for (const item of experiments) {
    if (item && Object.hasOwn(experimentSummary, item.status)) experimentSummary[item.status] += 1;
  }
  const evidenceSummary = {};
  for (const source of EVIDENCE_SOURCES) evidenceSummary[source] = { low: 0, medium: 0, high: 0 };
  for (const item of evidence) {
    if (!item || !EVIDENCE_SOURCES.includes(item.source_type) || !["low", "medium", "high"].includes(item.confidence)) continue;
    evidenceSummary[item.source_type][item.confidence] += 1;
  }
  return {
    project_id: projectId,
    experiments: experimentSummary,
    interview_count: interviews.length,
    evidence: evidenceSummary,
    latest_decision: decisions[0] || null,
    decision_history_count: decisions.length,
    decision_options: DECISION_OPTIONS,
    requires_owner_decision: true,
    notice: "This report summarizes records supplied by the project owner. It does not verify demand or choose continue, revise or stop automatically."
  };
}