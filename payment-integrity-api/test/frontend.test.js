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
  assert.match(script, /if\(!token\)\{app\.classList\.remove\("hidden"\);gate\.classList\.add\("hidden"\);/, "no-session demo must reveal the workspace without requiring sign-in");
  assert.match(script, /Changes stay in this browser session and are not saved to your ALPINOSS account/, "demo mode must clearly state that workspace changes are local only");
  assert.match(script, /try\{await request\("\/v1\/auth\/me"\);gate\.classList\.add\("hidden"\);app\.classList\.remove\("hidden"\);\$\("signout"\)\.hidden=false;/, "authenticated workspace must remain hidden until the API verifies the session");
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
  assert.match(account, /function safeSessionSet\(key,value\)/);
  assert.match(account, /safeSessionSet\(["']alpinoss_web_token["']/);
  assert.match(account, /safeSessionSet\(["']alpinoss_web_email["']/);
  assert.match(account, /safeSessionGet\(["']alpinoss_web_token["']/);
  assert.match(account, /safeSessionRemove\(["']alpinoss_web_token["']/);
  assert.match(workspace, /function safeSessionGet\(key\)/);
  assert.match(workspace, /safeSessionGet\(["']alpinoss_web_token["']/);
  assert.match(workspace, /safeSessionRemove\(["']alpinoss_web_token["']/);
  assert.match(workspace, /safeSessionRemove\(["']alpinoss_web_email["']/);
  assert.doesNotMatch(account, /(?<!window\.)sessionStorage\.(?:getItem|setItem|removeItem)\(/);
  assert.doesNotMatch(workspace, /(?<!window\.)sessionStorage\.(?:getItem|setItem|removeItem)\(/);
  assert.doesNotMatch(workspace, /nexora_web_token|nexora_web_email/);
});

test("Payment Integrity browser demo uses ALPINOSS event identifiers", async () => {
  const demoScript = await readFile(new URL("../../payment-integrity-demo/app.js", import.meta.url), "utf8");
  assert.match(demoScript, /alpinoss-accept-/);
  assert.match(demoScript, /alpinoss-review-/);
  assert.match(demoScript, /alpinoss-reject-/);
  assert.match(demoScript, /alpinoss-duplicate-/);
  assert.doesNotMatch(demoScript, /nexora-(?:accept|review|reject|duplicate)-/);
});
