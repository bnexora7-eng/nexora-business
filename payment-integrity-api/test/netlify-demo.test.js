import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import demoEvents from "../../netlify/functions/demo-events.mjs";

const previewOrigin = "https://deploy-preview-47--nexora-business-2026.netlify.app";

async function call(method, body, origin = previewOrigin) {
  const request = new Request("https://demo.test/v1/demo/events", {
    method,
    headers: {
      origin,
      ...(body ? { "content-type": "application/json" } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  const response = await demoEvents(request);
  return { response, body: await response.json() };
}

test("Netlify demo function serves health and screening requests from the ALPINOSS deploy preview", async () => {
  const health = await call("GET");
  assert.equal(health.response.status, 200);
  assert.equal(health.response.headers.get("access-control-allow-origin"), previewOrigin);
  assert.equal(health.body.status, "ok");

  const prefix = "netlify-preview-" + Date.now();
  const cases = [
    { label: "ACCEPT", status: "succeeded", expected: "ACCEPT" },
    { label: "REVIEW", status: "pending", expected: "REVIEW" },
    { label: "REJECT", status: "failed", expected: "REJECT" }
  ];

  for (const item of cases) {
    const result = await call("POST", {
      provider_id: "alpinoss-preview-test",
      event_id: prefix + "-" + item.label.toLowerCase(),
      amount: 25,
      currency: "EUR",
      status: item.status
    });
    assert.equal(result.response.status, 200, item.label + " request should succeed");
    assert.equal(result.response.headers.get("access-control-allow-origin"), previewOrigin);
    assert.equal(result.body.decision, item.expected);
  }

  const duplicate = {
    provider_id: "alpinoss-preview-test",
    event_id: prefix + "-duplicate",
    amount: 25,
    currency: "EUR",
    status: "succeeded"
  };
  const first = await call("POST", duplicate);
  const replay = await call("POST", duplicate);
  assert.equal(first.body.decision, "ACCEPT");
  assert.equal(replay.body.decision, "REJECT");
  assert.equal(replay.body.duplicate, true);
});

test("Netlify demo function rejects POST requests from unrelated origins", async () => {
  const result = await call("POST", {
    provider_id: "alpinoss-preview-test",
    event_id: "blocked-origin-" + Date.now(),
    amount: 25,
    currency: "EUR",
    status: "succeeded"
  }, "https://unrelated.example");
  assert.equal(result.response.status, 403);
  assert.match(result.body.error, /Origin not allowed/);
});

test("demo configuration selects the correct API host for Netlify and GitHub Pages", async () => {
  const configUrl = new URL("../../payment-integrity-demo/config.js", import.meta.url);
  const source = await readFile(configUrl, "utf8");
  const loadConfig = (hostname, origin) => {
    const window = { location: { hostname, origin } };
    vm.runInNewContext(source, { window });
    return window;
  };

  const preview = loadConfig(
    "deploy-preview-47--nexora-business-2026.netlify.app",
    "https://deploy-preview-47--nexora-business-2026.netlify.app"
  );
  assert.equal(preview.ALPINOSS_API_BASE_URL, preview.location.origin);
  assert.equal(preview.ALPINOSS_DEMO_API_MODE, "netlify");

  const mainSite = loadConfig(
    "nexora-business-2026.netlify.app",
    "https://nexora-business-2026.netlify.app"
  );
  assert.equal(mainSite.ALPINOSS_API_BASE_URL, mainSite.location.origin);
  assert.equal(mainSite.ALPINOSS_DEMO_API_MODE, "netlify");

  const pages = loadConfig("bnexora7-eng.github.io", "https://bnexora7-eng.github.io");
  assert.equal(pages.ALPINOSS_API_BASE_URL, "https://nexora-payment-integrity-api.onrender.com");
  assert.equal(pages.ALPINOSS_DEMO_API_MODE, "render");
});


test("Netlify demo bounds temporary memory and expires stale entries", async () => {
  const source = await readFile(new URL("../../netlify/functions/demo-events.mjs", import.meta.url), "utf8");
  assert.match(source, /MAX_TRACKED_CLIENTS = 10000/);
  assert.match(source, /MAX_DEMO_EVENTS = 5000/);
  assert.match(source, /DEMO_EVENT_TTL_MS = 60 \* 60 \* 1000/);
  assert.match(source, /requests\.delete\(client\)/);
  assert.match(source, /events\.delete\(eventKey\)/);
  assert.match(source, /events\.size >= MAX_DEMO_EVENTS/);
});
