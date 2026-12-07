import test from "node:test";
import assert from "node:assert/strict";
import { recommendNextAction } from "../src/project-engine.js";
const p = (stage = "idea", description = "") => ({ id: "p1", stage, description });
test("requires a project and handles completed projects", () => { assert.throws(() => recommendNextAction(), /project is required/); assert.equal(recommendNextAction({project:p("completed")}).status, "complete"); });
test("identifies the Smart Conversion Engine and its deterministic decision", () => {
  const r = recommendNextAction({ project: p("idea", "An app") });
  assert.equal(r.engine.name, "ALPINOSS Smart Conversion Engine");
  assert.equal(r.engine.mode, "deterministic");
  assert.equal(r.engine.decision, "recommend_next_step");
  assert.equal(r.engine.project_stage, "idea");
  assert.equal(r.action.code, "clarify_project_brief");
});
test("reports completion without proposing an unnecessary conversion", () => {
  const r = recommendNextAction({ project: p("completed") });
  assert.equal(r.status, "complete");
  assert.equal(r.engine.decision, "project_complete");
  assert.equal(r.action, null);
});
test("resolves blocked tasks before selecting open work", () => { const r = recommendNextAction({project:p("action"),tasks:[{id:"t1",title:"Blocked",status:"blocked"}]}); assert.equal(r.action.code,"resolve_blocked_task"); });
test("selects highest-priority open task", () => { const r = recommendNextAction({project:p("action"),tasks:[{title:"Low",status:"todo",priority:"low"},{title:"Critical",status:"todo",priority:"high"}]}); assert.equal(r.action.suggested_task,"Critical"); });
test("tests unverified assumptions before generic validation", () => { const r = recommendNextAction({project:p("validation"),assumptions:[{id:"a1",assumption:"Customers will pay",status:"untested"}]}); assert.equal(r.action.code,"test_assumption"); });
test("requests evidence during validation when none is saved", () => { assert.equal(recommendNextAction({project:p("validation")}).action.code,"collect_first_evidence"); });
test("reviews evidence and does not mutate input", () => { const input={project:p("validation"),evidence:[{id:"e1"}]}; const before=structuredClone(input); const r=recommendNextAction(input); assert.equal(r.action.code,"review_validation_evidence"); assert.deepEqual(input,before); });