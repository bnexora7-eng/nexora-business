import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const html = await readFile(new URL("../../app/index.html", import.meta.url), "utf8");
const inlineScripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((match) => match[1]);
const script = inlineScripts.join("\n");

test("ALPINOSS workspace inline JavaScript parses", () => {
  assert.equal(inlineScripts.length, 1, "expected one inline workspace controller");
  assert.doesNotThrow(() => new Function(script));
});

test("ALPINOSS workspace markup has unique IDs", () => {
  const ids = [...html.matchAll(/\bid=["']([^"']+)["']/g)].map((match) => match[1]);
  assert.equal(new Set(ids).size, ids.length, "duplicate HTML IDs found");
});

test("all six accessible module tabs point to their matching panels", () => {
  const tabs = [...html.matchAll(/<button\b[^>]*role=["']tab["'][^>]*>/g)].map((match) => match[0]);
  const panels = [...html.matchAll(/<section\b[^>]*role=["']tabpanel["'][^>]*>/g)].map((match) => match[0]);
  assert.equal(tabs.length, 6);
  assert.equal(panels.length, 6);
  for (const tab of tabs) {
    const controls = tab.match(/aria-controls=["']([^"']+)["']/)?.[1];
    const tabId = tab.match(/\bid=["']([^"']+)["']/)?.[1];
    assert.ok(controls, "tab is missing aria-controls");
    assert.ok(tabId, "tab is missing an ID");
    assert.ok(panels.some((panel) =>
      panel.includes('id="' + controls + '"') &&
      panel.includes('aria-labelledby="' + tabId + '"')
    ), "tab and panel ARIA references do not match");
  }
});

test("workspace forms and primary controls have JavaScript handlers", () => {
  for (const id of ["workspace-form", "post-form", "listing-form"]) {
    assert.match(script, new RegExp('\\$\\("' + id + '"\\)\\.addEventListener\\("submit"'));
  }
  for (const id of ["api-check", "back-to-platform", "signout", "security-signout"]) {
    assert.match(script, new RegExp('\\$\\("' + id + '"\\)\\.addEventListener\\("click"'));
  }
  assert.match(script, /querySelectorAll\("\[data-tab\]"\)/);
  assert.match(script, /addEventListener\("keydown"/);
});

test("demo mode is session-only and reduced-motion preferences are respected", () => {
  assert.match(script, /sessionStorage/);
  assert.match(script, /TRYB DEMONSTRACYJNY/);
  assert.match(script, /not published|not sent|not saved/i);
  assert.match(html, /prefers-reduced-motion:\s*reduce/);
});

test("ALPINOSS intro does not present an unapproved image as official and hides failed images", () => {
  assert.match(html, /aria-label="ALPINOSS opening artwork"/);
  assert.doesNotMatch(html, /aria-label="ALPINOSS — official opening artwork"/);
  assert.match(script, /introImage\.complete&&introImage\.naturalWidth>0/);
  assert.match(script, /else if\(introImage\.complete\)\{hideIntro\(\);\}/);
});
