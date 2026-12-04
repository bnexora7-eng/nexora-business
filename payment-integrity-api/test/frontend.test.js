import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const appPath = new URL("../../app/index.html", import.meta.url);
const accountPath = new URL("../../account/index.html", import.meta.url);

test("member workspace page has valid JavaScript and all required product sections", async () => {
  const html = await readFile(appPath, "utf8");
  const script = html.match(/<script>([\s\S]*?)<\/script>/i)?.[1];
  assert.ok(script, "workspace page must include its application script");
  assert.doesNotThrow(() => new vm.Script(script), "workspace application script must parse");
  assert.doesNotMatch(script, /subscriptions\/me|29\.99|All Access required/i, "workspace must not enforce a paid membership");
  for (const id of ["workspace-form", "post-form", "listing-form"]) {
    assert.match(html, new RegExp('id="' + id + '"'), "missing UI form: " + id);
  }
  for (const endpoint of [
    "/v1/auth/me",
    "/v1/business/workspace",
    "/v1/community/posts",
    "/v1/marketplace/listings"
  ]) {
    assert.ok(html.includes(endpoint), "missing API integration: " + endpoint);
  }
  assert.doesNotMatch(html, /id="ai-form"/, "disabled AI generation must not be presented as an active form");
  assert.match(html, /Live AI planning is switched off/, "workspace must explain why live AI generation is unavailable");
  assert.match(html, /Authorization:\s*"Bearer "\s*\+\s*token/);
  assert.doesNotMatch(script, /\.innerHTML\s*=/, "untrusted API content must not be inserted as HTML");
  assert.match(html, /<section id="gate" class="panel hidden">/, "sign-in gate must start hidden");
  assert.match(html, /<div id="workspace-app" class="hidden">/, "private workspace must start hidden");
  assert.match(html, /<button id="signout" type="button" hidden>/, "sign-out must start hidden");
  assert.match(script, /if\(!token\)\{showGate/, "missing session must reveal the sign-in gate");
  assert.match(script, /gate\.classList\.add\("hidden"\);app\.classList\.remove\("hidden"\);\$\("signout"\)\.hidden=false;/, "workspace must appear only after session verification");
});

test("account dashboard links to the member workspace", async () => {
  const html = await readFile(accountPath, "utf8");
  assert.match(html, /href="\.\.\/app\/">OPEN ALPINOSS WORKSPACE/);
  assert.doesNotMatch(html, /€29\.99|ALPINOSS All Access|subscribe-button/i, "account page must not advertise or expose subscription checkout");
});

test("project enquiry form prepares a local email without a third-party form processor", async () => {
  const orderPath = new URL("../../order.html", import.meta.url);
  const html = await readFile(orderPath, "utf8");
  const script = html.match(/<script>([\s\S]*?)<\/script>/i)?.[1];
  assert.ok(script, "project enquiry page must include its form script");
  assert.doesNotThrow(() => new vm.Script(script), "project enquiry script must parse");
  assert.match(html, /Prepare email enquiry/);
  assert.match(script, /mailto:alpinoosalpinoos@gmail\.com/);
  assert.match(html, /privacy notice/);
  assert.doesNotMatch(html, /formsubmit\\.co|formsubmit|form-processing provider/i, "enquiry must not claim to use a third-party processor");
});

test("central ALPINOSS pricing page explains individually agreed project pricing", async () => {
  const homePath = new URL("../../index.html", import.meta.url);
  const pricingPath = new URL("../../pricing/index.html", import.meta.url);
  const home = await readFile(homePath, "utf8");
  const pricing = await readFile(pricingPath, "utf8");
  assert.match(home, /href="pricing\//);
  assert.match(pricing, /One-time project pricing/i);
  assert.match(pricing, /discuss the price with you before any work begins/i);
  assert.match(pricing, /the price, scope, deliverables and timeline are agreed before work starts/i);
  assert.match(pricing, /Payment method, timing and any project milestones are agreed individually/i);
  assert.doesNotMatch(pricing, /50% upfront|50% after delivery|30% upfront/i);
  assert.match(pricing, /You can review the proposal and decide whether you want to proceed/i);
  assert.doesNotMatch(pricing, /29\.99|monthly membership fee|subscription checkout/i);
  assert.match(pricing, /We do not offer a mandatory monthly membership or recurring platform fee/i);
  assert.doesNotMatch(pricing, /29\.99|monthly membership fee|subscription checkout/i);
});


test("account sign-in session is shared with the member workspace", async () => {
  const account = await readFile(accountPath, "utf8");
  const workspace = await readFile(appPath, "utf8");
  assert.match(account, /sessionStorage\.setItem\(["']alpinoss_web_token["']/);
  assert.match(account, /sessionStorage\.setItem\(["']alpinoss_web_email["']/);
  assert.match(workspace, /sessionStorage\.getItem\(["']alpinoss_web_token["']/);
  assert.match(workspace, /sessionStorage\.removeItem\(["']alpinoss_web_token["']/);
  assert.match(workspace, /sessionStorage\.removeItem\(["']alpinoss_web_email["']/);
  assert.doesNotMatch(workspace, /nexora_web_token|nexora_web_email/);
});


test("Digital Tools project estimator calculates labour hours and cost including contingency", async () => {
  const html = await readFile(appPath, "utf8");
  const script = html.match(/<script>([\s\S]*?)<\/script>/i)?.[1];
  assert.ok(script, "workspace page must include its application script");
  assert.doesNotThrow(() => new vm.Script(script), "workspace application script must parse");
  for (const id of ["estimate-hours", "estimate-rate", "estimate-buffer", "estimate-hours-result", "estimate-cost-result", "estimate-reset"]) {
    assert.match(html, new RegExp('id="' + id + '"'), "missing estimator element: " + id);
  }
  assert.match(html, /Values are not sent to ALPINOSS or stored/, "estimator must disclose local-only handling");
  assert.match(html, /excludes VAT/i, "estimator must not imply VAT is included");
  const helper = script.match(/function calculateProjectEstimate\(hours,rate,buffer\)\{const estimatedHours=hours\*\(1\+buffer\/100\);return \{hours:estimatedHours,cost:estimatedHours\*rate\};\}/)?.[0];
  assert.ok(helper, "pure estimate calculation must be available for verification");
  const calculate = vm.runInNewContext("(" + helper + ")");
  const standard = calculate(10, 75, 15);
  assert.equal(standard.hours, 11.5);
  assert.equal(standard.cost, 862.5);
  const zero = calculate(0, 100, 0);
  assert.equal(zero.hours, 0);
  assert.equal(zero.cost, 0);
  const contingency = calculate(8, 50, 25);
  assert.equal(contingency.hours, 10);
  assert.equal(contingency.cost, 500);
});

 
test("Community author names open privacy-safe public member profiles", async () => {
  const html = await readFile(appPath, "utf8");
  const script = html.match(/<script>([\\s\\S]*?)<\\/script>/i)?.[1];
  assert.ok(script);
  assert.doesNotThrow(() => new vm.Script(script), "Community profile UI script must parse");
  assert.match(html, /id="community-member-profile"/);
  assert.match(html, /id="community-member-profile-content"/);
  assert.match(html, /Select a member name to view their public profile/);
  assert.match(script, /author\.addEventListener\("click",\(\)=>loadCommunityMemberProfile\(p\.author_id\)\)/);
  assert.match(script, /request\("\/v1\/members\/"+encodeURIComponent\(memberId\)\)/);
  assert.match(script, /p\.profile_headline/);
  assert.match(script, /p\.profile_bio/);
  assert.match(script, /noopener noreferrer/);
  assert.match(script, /\["http:","https:"\]\.includes\(url\.protocol\)/);
  assert.doesNotMatch(script, /\.innerHTML\s*=/, "public profile fields must be rendered as text, not HTML");
});

test("My Space exposes private profile editing and account-owned project progress", async () => {
  const html = await readFile(appPath, "utf8");
  const script = html.match(/<script>([\s\S]*?)<\/script>/i)?.[1];
  assert.ok(script, "workspace page must include its application script");
  assert.doesNotThrow(() => new vm.Script(script), "workspace application script must parse");
  for (const id of ["profile-form", "profile-display-name", "profile-status", "project-stage", "next-step"]) {
    assert.match(html, new RegExp('id="' + id + '"'), "missing My Space element: " + id);
  }
  assert.match(html, /Your email address remains private/);
  assert.match(script, /request\("\/v1\/auth\/profile"/);
  assert.match(script, /project_stage:\$\("project-stage"\)\.value/);
  assert.match(script, /next_step:\$\("next-step"\)\.value/);
  assert.match(script, /Promise\.all\(\[loadProfile\(\),loadWorkspace\(\)/);
});

 
test("My Space includes a private persistent project task list", async () => {
  const html = await readFile(appPath, "utf8");
  const script = html.match(/<script>([\s\S]*?)<\/script>/i)?.[1];
  assert.ok(script);
  assert.doesNotThrow(() => new vm.Script(script));
  for (const id of ["task-form", "task-title", "task-status", "project-tasks"]) {
    assert.match(html, new RegExp('id="' + id + '"'));
  }
  assert.match(html, /Tasks are private to your account/);
  assert.match(script, /request\("\/v1\/business\/tasks"/);
  assert.match(script, /method:"PATCH"/);
  assert.match(script, /method:"DELETE"/);
  assert.match(script, /loadTasks\(\)/);
  assert.match(html, /id="task-priority"/);
  assert.match(html, /id="task-due-date"/);
  assert.match(script, /task\.due_date/);
  assert.match(script, /task\.priority/);
  assert.match(script, /Overdue/);
});


test("Marketplace provides a private saved offers shortlist", async () => {
  const html = await readFile(appPath, "utf8");
  const script = html.match(/<script>([\s\S]*?)<\/script>/i)?.[1];
  assert.ok(script);
  assert.doesNotThrow(() => new vm.Script(script));
  for (const id of ["saved-listings", "saved-listings-status"]) {
    assert.match(html, new RegExp('id="' + id + '"'));
  }
  assert.match(html, /private shortlist/);
  assert.match(script, /request\("\/v1\/marketplace\/saved"/);
  assert.match(script, /method:"POST"/);
  assert.match(script, /method:"DELETE"/);
  assert.match(script, /savedListingIds=new Set/);
  assert.match(script, /loadMarketplace\(\)/);
});


test("Marketplace provides account-scoped seller offer management", async () => {
  const html = await readFile(appPath, "utf8");
  const script = html.match(/<script>([\s\S]*?)<\/script>/i)?.[1];
  assert.ok(script);
  assert.doesNotThrow(() => new vm.Script(script));
  for (const id of ["my-listings", "my-listings-status"]) {
    assert.match(html, new RegExp('id="' + id + '"'));
  }
  assert.match(script, /request\("\/v1\/marketplace\/mine"/);
  assert.match(script, /function renderMyListings/);
  assert.match(script, /method:"PATCH"/);
  assert.match(script, /Pause offer/);
  assert.match(script, /Reactivate offer/);
  assert.match(script, /Editing your offer/);
  assert.match(script, /loadMyListings\(\)/);
  assert.match(html, /id="seller-profile-panel"/);
  assert.match(script, /request\("\/v1\/members\//);
  assert.match(script, /View seller profile/);
});
