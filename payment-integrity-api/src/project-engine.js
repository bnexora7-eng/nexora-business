const PRIORITY = { high: 0, medium: 1, low: 2 };
const VALID_STAGES = ["idea", "understanding", "validation", "planning", "creation", "action", "learning", "completed"];
function result(code, title, reason, effort, outcome, task, stage, basis) {
  return {
    status: "action_required",
    engine: { name: "ALPINOSS Smart Conversion Engine", version: "1.1.0", mode: "deterministic", decision: "recommend_next_step", project_stage: stage, decision_basis: basis },
    action: { code, title, reason, estimated_effort: effort, expected_outcome: outcome, suggested_task: task, current_stage: stage, basis, engine_version: "1.1.0", source: "deterministic_project_rules" },
    engine_version: "1.1.0"
  };
}
/** Pure deterministic next-action selection. No network, AI calls, I/O or mutation. */
export function recommendNextAction(input = {}) {
  const project = input.project;
  if (!project || typeof project !== "object") throw new TypeError("project is required");
  const stage = VALID_STAGES.includes(project.stage) ? project.stage : "idea";
  const tasks = Array.isArray(input.tasks) ? input.tasks : [];
  const assumptions = Array.isArray(input.assumptions) ? input.assumptions : [];
  const evidence = Array.isArray(input.evidence) ? input.evidence : [];
  if (stage === "completed") return {
    status: "complete",
    engine: { name: "ALPINOSS Smart Conversion Engine", version: "1.1.0", mode: "deterministic", decision: "project_complete", project_stage: stage, decision_basis: ["stage:completed"] },
    action: null,
    explanation: "This project is marked completed.",
    engine_version: "1.1.0"
  };
  const blocked = tasks.filter(x => x && x.status === "blocked").sort((a,b) => (PRIORITY[a.priority] ?? 3) - (PRIORITY[b.priority] ?? 3))[0];
  if (blocked) return result("resolve_blocked_task", "Resolve the blocked task", "A task is blocked. Resolve or document the obstacle before adding more work.", "depends_on_blocker", "The task is unblocked or the obstacle is documented.", blocked.title, stage, ["blocked_task:" + String(blocked.id || blocked.title)]);
  const open = tasks.filter(x => x && ["todo","in_progress"].includes(x.status)).sort((a,b) => (PRIORITY[a.priority] ?? 3) - (PRIORITY[b.priority] ?? 3) || Number(a.position || 0) - Number(b.position || 0))[0];
  if (open) return result("complete_existing_task", "Continue the highest-priority unfinished task", "An unfinished task already exists; complete it before creating more work.", "set_by_project_owner", "The task is completed or its blocker is documented.", open.title, stage, ["task:" + String(open.id || open.title)]);
  const untested = assumptions.find(x => x && x.status === "untested");
  if (untested && ["understanding","validation","planning"].includes(stage)) return result("test_assumption", "Test an unverified assumption", "This project still relies on an untested assumption. Test it before treating it as true.", "small_experiment", "An observation is recorded and the assumption is updated only when evidence supports the change.", "Design and run a low-cost test: " + untested.assumption, stage, ["assumption:" + String(untested.id || untested.assumption)]);
  if (["idea","understanding"].includes(stage)) {
    if (typeof project.description !== "string" || project.description.trim().length < 40) return result("clarify_project_brief", "Clarify the idea and the person it helps", "The project brief needs a target customer, their problem and the intended result.", "10_to_20_minutes", "A concise brief names the customer, problem and intended result.", "Write a one-paragraph project brief", stage, ["project_description:missing_or_short"]);
    if (!assumptions.length) return result("capture_first_assumption", "Record the riskiest assumption", "Make the biggest uncertainty explicit before investing more effort.", "5_to_10_minutes", "At least one testable assumption is recorded.", "Record the riskiest assumption about customer, problem or demand", stage, ["assumptions:0"]);
    return result("move_to_validation", "Prepare the first customer validation", "The brief and assumptions exist. The next step is to seek evidence from real target customers.", "30_to_60_minutes", "A small measurable validation experiment is defined.", "Define a low-cost customer validation experiment", stage, ["brief:present","assumptions:present"]);
  }
  if (stage === "validation") {
    if (!evidence.length) return result("collect_first_evidence", "Collect real-world evidence", "No evidence is attached yet. Gather customer feedback or another credible source before deciding whether demand exists.", "1_to_2_hours", "A dated evidence record includes its source and findings.", "Speak with target customers or collect credible market evidence", stage, ["evidence:0"]);
    return result("review_validation_evidence", "Review evidence against assumptions", "Compare what the evidence actually shows with the assumptions; evidence volume alone is not proof of demand.", "20_to_30_minutes", "Tested assumptions have reasoned outcomes and a recorded next decision.", "Review evidence and update tested assumptions", stage, ["evidence_count:" + evidence.length]);
  }
  const plans = { planning: ["Create a small costed action plan","A short plan identifies milestones, owners, costs and success measures."], creation: ["Build the smallest usable version","A testable minimum version is ready for feedback."], action: ["Put the offer in front of potential customers","A measurable outreach or sales activity is completed and recorded."], learning: ["Review outcomes and choose an improvement","A decision is recorded based on observed results."] };
  const plan = plans[stage] || plans.planning;
  return result("stage_specific_next_step", plan[0], "There are no unfinished tasks or higher-priority validation gaps. Move forward with one measurable step.", "one_work_session", plan[1], plan[0], stage, ["stage:" + stage, "open_tasks:0"]);
}