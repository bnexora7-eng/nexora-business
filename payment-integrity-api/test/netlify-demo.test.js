import test from "node:test";
import assert from "node:assert/strict";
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
