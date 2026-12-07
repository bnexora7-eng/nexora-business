import test from "node:test";
import assert from "node:assert/strict";
import { buildValidationReport } from "../src/project-validation.js";

test("summarizes experiment status, evidence quality and interview count", () => {
  const report = buildValidationReport({
    projectId: "project-1",
    experiments: [{status:"planned"},{status:"completed"},{status:"completed"},{status:"unknown"}],
    interviews: [{id:"i1"},{id:"i2"}],
    evidence: [
      {source_type:"customer_interview",confidence:"high"},
      {source_type:"market_research",confidence:"medium"},
      {source_type:"market_research",confidence:"low"},
      {source_type:"unknown",confidence:"high"}
    ]
  });
  assert.equal(report.project_id, "project-1");
  assert.deepEqual(report.experiments, {planned:1,running:0,completed:2,cancelled:0});
  assert.equal(report.interview_count, 2);
  assert.equal(report.evidence.customer_interview.high, 1);
  assert.equal(report.evidence.market_research.medium, 1);
  assert.equal(report.evidence.market_research.low, 1);
  assert.equal(report.decision_history_count, 0);
});

test("keeps decision ownership with the user and does not infer a business outcome", () => {
  const report = buildValidationReport({projectId:"project-2",evidence:[{source_type:"survey",confidence:"high"}]});
  assert.deepEqual(report.decision_options, ["continue","revise","stop"]);
  assert.equal(report.requires_owner_decision, true);
  assert.equal(report.latest_decision, null);
  assert.match(report.notice, /does not verify demand/);
});