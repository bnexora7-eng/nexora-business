import test from "node:test";
import assert from "node:assert/strict";
import { createPaymentIntegrityHandlers } from "../src/domains/payment-integrity/handlers.js";

function response() {
  return { status: 0, body: "", writeHead(status) { this.status = status; }, end(body) { this.body = body; } };
}
function makeHandlers(config = {}) {
  const sendJson = (res, status, value) => { res.writeHead(status); res.end(JSON.stringify(value)); };
  return createPaymentIntegrityHandlers({
    pool: () => null,
    sendJson,
    readRequestBody: async () => Buffer.from("{}"),
    screenEvent: () => ({ decision: "ACCEPT", reason: "test" }),
    verifySignature: () => false,
    config: { providerSecrets: {}, enabledPublicDemo: false, demoOrigin: "https://demo.example", reviewThreshold: 10000, maxTrackedClients: 100, maxDemoEvents: 100, demoEventTtlMs: 60000, ...config }
  });
}

test("provider event endpoint fails closed without a database", async () => {
  const { handleEvent } = makeHandlers();
  const res = response();
  await handleEvent({ headers: {} }, res);
  assert.equal(res.status, 503);
});

test("public demo endpoint stays disabled unless explicitly enabled", async () => {
  const { handleDemoEvent } = makeHandlers();
  const res = response();
  await handleDemoEvent({ headers: {}, socket: {} }, res);
  assert.equal(res.status, 404);
});

test("public demo endpoint enforces the configured origin", async () => {
  const { handleDemoEvent } = makeHandlers({ enabledPublicDemo: true });
  const res = response();
  await handleDemoEvent({ headers: { origin: "https://untrusted.example" }, socket: {} }, res);
  assert.equal(res.status, 403);
});
