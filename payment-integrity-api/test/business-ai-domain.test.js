import test from "node:test";
import assert from "node:assert/strict";
import { createBusinessAIHandlers } from "../src/domains/business/ai-plan.js";

function response() {
  return { status: 0, body: "", writeHead(status) { this.status = status; }, end(body) { this.body = body; } };
}
function makeHandler({ apiKey = "", monthlyTokenLimit = 0, method = "POST", body = "{}" } = {}) {
  const sendJson = (res, status, value) => { res.writeHead(status); res.end(JSON.stringify(value)); };
  const handlers = createBusinessAIHandlers({
    pool: () => ({ connect: async () => { throw new Error("quota should not be reached"); } }),
    requireUser: async () => ({ id: 1 }),
    readRequestBody: async () => Buffer.from(body),
    sendJson,
    config: { apiKey, apiUrl: "https://provider.invalid", model: "test-model", monthlyTokenLimit }
  });
  return { handler: handlers.handleBusinessAIPlan, req: { method } };
}

test("Business Studio AI endpoint rejects methods other than POST", async () => {
  const { handler, req } = makeHandler({ method: "GET", apiKey: "test-key", monthlyTokenLimit: 1000 });
  const res = response();
  await handler(req, res);
  assert.equal(res.status, 405);
});

test("Business Studio AI endpoint remains disabled without a provider key", async () => {
  const { handler, req } = makeHandler();
  const res = response();
  await handler(req, res);
  assert.equal(res.status, 503);
  assert.match(JSON.parse(res.body).error, /secure model key/);
});

test("Business Studio AI endpoint validates the required planning context", async () => {
  const { handler, req } = makeHandler({ apiKey: "test-key", monthlyTokenLimit: 1000, body: JSON.stringify({ business_name: "Test", customer: "Local firms" }) });
  const res = response();
  await handler(req, res);
  assert.equal(res.status, 422);
});
